import { Mesh, VertexBuffer, VertexData, Vector3 } from '@babylonjs/core';
import { AbstractTool } from '../AbstractTool';
import { ToolExecutionContext } from '../ToolExecutionContext';
import { captureMeshSnapshot, restoreMeshSnapshot } from '../../geometry/bevelModifier';

type Tri = [Vector3, Vector3, Vector3];

function pointTriangleDistanceSq(p: Vector3, a: Vector3, b: Vector3, c: Vector3): number {
  const ab=b.subtract(a), ac=c.subtract(a), ap=p.subtract(a);
  const d1=Vector3.Dot(ab,ap), d2=Vector3.Dot(ac,ap);
  if(d1<=0 && d2<=0) return Vector3.DistanceSquared(p,a);
  const bp=p.subtract(b), d3=Vector3.Dot(ab,bp), d4=Vector3.Dot(ac,bp);
  if(d3>=0 && d4<=d3) return Vector3.DistanceSquared(p,b);
  const vc=d1*d4-d3*d2;
  if(vc<=0 && d1>=0 && d3<=0) {
    const v=d1/(d1-d3); return Vector3.DistanceSquared(p,a.add(ab.scale(v)));
  }
  const cp=p.subtract(c), d5=Vector3.Dot(ab,cp), d6=Vector3.Dot(ac,cp);
  if(d6>=0 && d5<=d6) return Vector3.DistanceSquared(p,c);
  const vb=d5*d2-d1*d6;
  if(vb<=0 && d2>=0 && d6<=0) {
    const w=d2/(d2-d6); return Vector3.DistanceSquared(p,a.add(ac.scale(w)));
  }
  const va=d3*d6-d5*d4;
  if(va<=0 && d4-d3>=0 && d5-d6>=0) {
    const w=(d4-d3)/((d4-d3)+(d5-d6)); return Vector3.DistanceSquared(p,b.add(c.subtract(b).scale(w)));
  }
  const denom=1/(va+vb+vc), v=vb*denom, w=vc*denom;
  return Vector3.DistanceSquared(p,a.add(ab.scale(v)).addInPlace(ac.scale(w)));
}

function rayHitsPositiveX(p: Vector3, tri: Tri): boolean {
  const [a,b,c]=tri;
  const e1=b.subtract(a), e2=c.subtract(a);
  const h=Vector3.Cross(Vector3.Right(),e2);
  const det=Vector3.Dot(e1,h);
  if(Math.abs(det)<1e-8) return false;
  const inv=1/det, s=p.subtract(a), u=inv*Vector3.Dot(s,h);
  if(u<1e-7 || u>1-1e-7) return false;
  const q=Vector3.Cross(s,e1), v=inv*Vector3.Dot(Vector3.Right(),q);
  if(v<1e-7 || u+v>1-1e-7) return false;
  return inv*Vector3.Dot(e2,q)>1e-7;
}

const TETS: number[][]=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
const CORNERS: number[][]=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];

export class SculptVoxelRemeshTool extends AbstractTool {
  public readonly name='modeler_voxel_remesh';
  public readonly description='Voxel-remeshes an existing closed mesh in place using a signed-distance voxel field and surface extraction. Use before sculpting to create more even topology. Preserves mesh identity, transform, and material; supports undo/redo.';
  public readonly parameters={
    type:'object',
    properties:{
      meshName:{type:'string',description:'Name or ID of the existing mesh to remesh.'},
      resolution:{type:'integer',minimum:12,maximum:36,description:'Grid resolution along the longest axis (default 24). Higher values retain more detail and take longer.'},
      smoothing:{type:'integer',minimum:0,maximum:3,description:'Optional light vertex smoothing passes (default 1).'}
    },
    required:['meshName']
  };

  public execute(args:any, context:ToolExecutionContext):string {
    const name=String(args.meshName||'').trim();
    const mesh=context.findMeshByNameOrId(name);
    if(!mesh || !(mesh instanceof Mesh)) throw new Error(`Mesh "${name}" not found.`);
    const srcPos=mesh.getVerticesData(VertexBuffer.PositionKind);
    const srcIdx=mesh.getIndices();
    if(!srcPos || !srcIdx || srcIdx.length<3) throw new Error('Target mesh has no triangle geometry.');
    const triCount=Math.floor(srcIdx.length/3);
    if(triCount>2500) throw new Error(`Mesh has ${triCount} triangles; this first browser-safe remesher is capped at 2,500. Decimate it first.`);
    const before=captureMeshSnapshot(mesh);
    const verts:Vector3[]=[];
    for(let i=0;i<srcPos.length;i+=3) verts.push(new Vector3(srcPos[i],srcPos[i+1],srcPos[i+2]));
    const tris:Tri[]=[];
    for(let i=0;i+2<srcIdx.length;i+=3) {
      const a=verts[srcIdx[i]], b=verts[srcIdx[i+1]], c=verts[srcIdx[i+2]];
      if(a&&b&&c) tris.push([a,b,c]);
    }
    if(!tris.length) throw new Error('No valid triangles were found.');
    let min=new Vector3(Infinity,Infinity,Infinity), max=new Vector3(-Infinity,-Infinity,-Infinity);
    for(const v of verts){min=Vector3.Minimize(min,v);max=Vector3.Maximize(max,v);}
    const span=max.subtract(min), longest=Math.max(span.x,span.y,span.z);
    if(longest<1e-5) throw new Error('Mesh bounds are degenerate.');
    const resolution=Math.max(12,Math.min(36,Math.round(Number(args.resolution)||24)));
    const cell=longest/resolution, pad=cell*2;
    min.subtractInPlace(new Vector3(pad,pad,pad)); max.addInPlace(new Vector3(pad,pad,pad));
    const nx=Math.ceil((max.x-min.x)/cell), ny=Math.ceil((max.y-min.y)/cell), nz=Math.ceil((max.z-min.z)/cell);
    const sx=nx+1, sy=ny+1, sz=nz+1, total=sx*sy*sz;
    if(total>85000) throw new Error('Voxel grid exceeds the safe memory limit. Reduce resolution.');
    const field=new Float32Array(total);
    const index=(x:number,y:number,z:number)=>z*sx*sy+y*sx+x;
    let sampleCount=0;
    for(let z=0;z<sz;z++) for(let y=0;y<sy;y++) for(let x=0;x<sx;x++) {
      if(context.signal?.aborted) throw new Error('Voxel remesh cancelled.');
      const p=new Vector3(min.x+x*cell,min.y+y*cell,min.z+z*cell);
      let d2=Infinity, insideHits=0;
      for(const tri of tris) {
        d2=Math.min(d2,pointTriangleDistanceSq(p,tri[0],tri[1],tri[2]));
        if(rayHitsPositiveX(p,tri)) insideHits++;
      }
      const d=Math.sqrt(d2);
      field[index(x,y,z)]=(insideHits%2===1)?-d:d;
      sampleCount++;
    }

    const positions:number[]=[], indices:number[]=[];
    const edgeMap=new Map<string,number>();
    const point=(x:number,y:number,z:number)=>new Vector3(min.x+x*cell,min.y+y*cell,min.z+z*cell);
    const addVertex=(a:Vector3,b:Vector3,da:number,db:number)=>{
      const ka=`${a.x.toFixed(6)},${a.y.toFixed(6)},${a.z.toFixed(6)}`, kb=`${b.x.toFixed(6)},${b.y.toFixed(6)},${b.z.toFixed(6)}`;
      const key=ka<kb?ka+'|'+kb:kb+'|'+ka;
      const old=edgeMap.get(key); if(old!==undefined) return old;
      const t=Math.max(0,Math.min(1,da/(da-db)));
      const p=Vector3.Lerp(a,b,t), id=positions.length/3;
      positions.push(p.x,p.y,p.z); edgeMap.set(key,id); return id;
    };
    const emitTet=(pts:Vector3[], ds:number[])=>{
      const inside=[0,1,2,3].filter(i=>ds[i]<0), outside=[0,1,2,3].filter(i=>ds[i]>=0);
      if(!inside.length||!outside.length) return;
      const cross=(i:number,j:number)=>addVertex(pts[i],pts[j],ds[i],ds[j]);
      if(inside.length===1){const a=inside[0];indices.push(cross(a,outside[0]),cross(a,outside[1]),cross(a,outside[2]));}
      else if(outside.length===1){const a=outside[0];indices.push(cross(inside[0],a),cross(inside[2],a),cross(inside[1],a));}
      else {
        const a=cross(inside[0],outside[0]), b=cross(inside[0],outside[1]);
        const c=cross(inside[1],outside[0]), d=cross(inside[1],outside[1]);
        indices.push(a,b,c,b,d,c);
      }
    };
    for(let z=0;z<nz;z++) for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){
      const ps=CORNERS.map(c=>point(x+c[0],y+c[1],z+c[2]));
      const ds=CORNERS.map(c=>field[index(x+c[0],y+c[1],z+c[2])]);
      for(const tet of TETS) emitTet(tet.map(i=>ps[i]),tet.map(i=>ds[i]));
    }
    if(indices.length<3 || positions.length<9) throw new Error('Surface extraction produced no usable geometry. The mesh may be open or non-manifold.');
    const smooth=Math.max(0,Math.min(3,Math.round(Number(args.smoothing??1))));
    for(let pass=0;pass<smooth;pass++){
      const sums=positions.map(()=>0), counts=new Uint16Array(positions.length/3);
      const adj=Array.from({length:positions.length/3},()=>new Set<number>());
      for(let i=0;i<indices.length;i+=3) for(let e=0;e<3;e++){const a=indices[i+e],b=indices[i+(e+1)%3];adj[a].add(b);adj[b].add(a);}
      for(let i=0;i<adj.length;i++) if(adj[i].size){let x=0,y=0,z=0;for(const j of adj[i]){x+=positions[j*3];y+=positions[j*3+1];z+=positions[j*3+2];}const n=adj[i].size;sums[i*3]=x/n;sums[i*3+1]=y/n;sums[i*3+2]=z/n;counts[i]=n;}
      for(let i=0;i<counts.length;i++) if(counts[i]) for(let k=0;k<3;k++) positions[i*3+k]=positions[i*3+k]*0.65+sums[i*3+k]*0.35;
    }
    const vd=new VertexData(); vd.positions=positions; vd.indices=indices;
    const normals:number[]=[]; VertexData.ComputeNormals(positions,indices,normals); vd.normals=normals;
    vd.applyToMesh(mesh,true); mesh.refreshBoundingInfo();
    const after=captureMeshSnapshot(mesh);
    context.service.recordAction({
      name:'SculptGL-style Voxel Remesh',
      undo:()=>{if(!mesh.isDisposed()){restoreMeshSnapshot(mesh,before);context.service.updateStats();}},
      redo:()=>{if(!mesh.isDisposed()){restoreMeshSnapshot(mesh,after);context.service.updateStats();}}
    });
    context.service.updateStats();
    context.service['events']?.onSceneModified?.();
    return JSON.stringify({success:true,mesh:mesh.name,method:'signed-distance voxel remesh',sourceTriangles:triCount,resultVertices:positions.length/3,resultTriangles:indices.length/3,resolution,voxelSamples:sampleCount,undoRedo:true});
  }
}
