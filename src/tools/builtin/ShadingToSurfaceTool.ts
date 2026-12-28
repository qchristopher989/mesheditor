import { Mesh, VertexBuffer, VertexData } from '@babylonjs/core';
import { AbstractTool } from '../AbstractTool';
import { ToolExecutionContext } from '../ToolExecutionContext';

/** Deterministic UV-space height-field displacement. Brightness is not depth. */
export class ShadingToSurfaceTool extends AbstractTool {
  public readonly name = 'modeler_shading_to_surface';
  public readonly description = 'Convert a supplied grayscale height image into real vertex displacement along existing normals using UV coordinates. White raises, black lowers around neutral. Preserves source mesh and material; creates a separate editable copy on apply. Not automatic semantic depth inference. Requires sufficient mesh density and a UV-aligned height map.';
  public readonly parameters = {
    type: 'object',
    properties: {
      meshName: { type: 'string' },
      heightDataUrl: { type: 'string', description: 'PNG/JPEG data URL of UV-aligned grayscale height map, not a perspective reference sheet.' },
      amplitude: { type: 'number', minimum: 0, description: 'Maximum absolute displacement in mesh-local units.' },
      neutral: { type: 'number', minimum: 0, maximum: 1, description: 'Height value representing no displacement (default 0.5).' },
      invert: { type: 'boolean' },
      apply: { type: 'boolean', description: 'False computes displacement statistics only; true creates a new mesh.' },
      hideSource: { type: 'boolean', description: 'Hide original after creating copy (default true).' }
    },
    required: ['meshName','heightDataUrl','amplitude']
  };
  public async execute(args: any, context: ToolExecutionContext): Promise<string> {
    const mesh = context.findMeshByNameOrId(String(args.meshName || ''));
    if (!mesh || !(mesh instanceof Mesh)) throw new Error('Static mesh not found');
    if (mesh.skeleton || mesh.morphTargetManager) throw new Error('Skinned or morph-target meshes are not supported');
    const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
    const norm = mesh.getVerticesData(VertexBuffer.NormalKind);
    const uv = mesh.getVerticesData(VertexBuffer.UVKind);
    const indices = mesh.getIndices();
    if (!pos || !norm || !uv || !indices || uv.length !== pos.length / 3 * 2) throw new Error('Mesh requires positions, normals, indices and UVs');
    const amp = Number(args.amplitude);
    const neutral = args.neutral === undefined ? 0.5 : Number(args.neutral);
    if (!Number.isFinite(amp) || amp < 0 || !Number.isFinite(neutral) || neutral < 0 || neutral > 1) throw new Error('Invalid displacement settings');
    const url = String(args.heightDataUrl || '');
    if (!/^data:image\/(png|jpeg|webp);base64,/i.test(url) || url.length > 12000000) throw new Error('Supply a PNG/JPEG/WebP data URL under 12 MB');
    const img = new Image();
    await new Promise<void>((resolve,reject) => { img.onload=()=>resolve(); img.onerror=()=>reject(new Error('Cannot decode height image')); img.src=url; });
    if (!img.width || !img.height || img.width > 4096 || img.height > 4096) throw new Error('Height image dimensions must be 1..4096');
    const canvas = document.createElement('canvas'); canvas.width=img.width; canvas.height=img.height;
    const ctx=canvas.getContext('2d'); if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,img.width,img.height).data;
    const w=img.width,h=img.height;
    const sample=(u:number,v:number) => {
      const x=Math.max(0,Math.min(w-1,u*(w-1))), y=Math.max(0,Math.min(h-1,(1-v)*(h-1)));
      const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1);
      const lum=(a:number,b:number)=>{const i=(b*w+a)*4; return (0.2126*pixels[i]+0.7152*pixels[i+1]+0.0722*pixels[i+2])/255;};
      const tx=x-x0,ty=y-y0;
      return (lum(x0,y0)*(1-tx)+lum(x1,y0)*tx)*(1-ty)+(lum(x0,y1)*(1-tx)+lum(x1,y1)*tx)*ty;
    };
    const out=Array.from(pos); let max=0, sum=0;
    for(let i=0;i<pos.length/3;i++){
      const value=sample(uv[i*2],uv[i*2+1]);
      const d=(value>=neutral ? (value-neutral)/Math.max(1e-8,1-neutral) : (value-neutral)/Math.max(1e-8,neutral))*amp*(args.invert?-1:1);
      const j=i*3, len=Math.hypot(norm[j],norm[j+1],norm[j+2])||1;
      for(let k=0;k<3;k++) out[j+k]+=norm[j+k]/len*d;
      max=Math.max(max,Math.abs(d)); sum+=d*d;
    }
    const stats={vertices:pos.length/3,maxDisplacement:max,rmsDisplacement:Math.sqrt(sum/(pos.length/3)),uvConvention:'clamped UV0, image top = V1'};
    if(args.apply !== true) return JSON.stringify({status:'preview_stats',...stats});
    const copy=mesh.clone(mesh.name+'_surface',mesh.parent,true);
    if(!copy) throw new Error('Could not clone mesh');
    copy.makeGeometryUnique();
    const normals:number[]=[];
    VertexData.ComputeNormals(out,Array.from(indices),normals);
    copy.setVerticesData(VertexBuffer.PositionKind,out,true);
    copy.setVerticesData(VertexBuffer.NormalKind,normals,true);
    copy.refreshBoundingInfo();
    copy.material=mesh.material;
    context.registerCreatedMesh(copy);
    if(args.hideSource !== false) mesh.setEnabled(false);
    return JSON.stringify({status:'ok',source:mesh.name,meshName:copy.name,sourceHidden:args.hideSource!==false,...stats});
  }
}
