import { Mesh, PBRMaterial, Texture, VertexBuffer, VertexData } from '@babylonjs/core';
import { AbstractTool } from '../AbstractTool';
import { ToolExecutionContext } from '../ToolExecutionContext';

/** Deterministic UV-space height-field displacement. Brightness is not depth. */
export class ShadingToSurfaceTool extends AbstractTool {
  public readonly name = 'modeler_shading_to_surface';
  public readonly description = 'Convert a supplied grayscale height image or PBR albedo luminance into real vertex displacement along existing normals using UV coordinates. White raises, black lowers around neutral. Preserves source mesh and material; creates a separate editable copy on apply. Not automatic semantic depth inference. Requires sufficient mesh density and a UV-aligned height map.';
  public readonly parameters = {
    type: 'object',
    properties: {
      meshName: { type: 'string' },
      heightDataUrl: { type: 'string', description: 'Optional UV-aligned grayscale image data URL. If omitted, derive luminance from the mesh PBR albedo texture (heuristic, not true depth).' },
      amplitude: { type: 'number', minimum: 0, description: 'Maximum absolute displacement in mesh-local units.' },
      neutral: { type: 'number', minimum: 0, maximum: 1, description: 'Height value representing no displacement (default 0.5).' },
      invert: { type: 'boolean' },
      detailRadius: { type: 'number', minimum: 0, maximum: 64, description: 'Optional high-pass radius in texture pixels; 0 uses raw luminance. Removes broad color gradients, not semantic depth.' },
      detailStrength: { type: 'number', minimum: 0, maximum: 2, description: 'Gain for high-pass detail, default 1.' },
      apply: { type: 'boolean', description: 'False computes displacement statistics only; true creates a new mesh.' },
      hideSource: { type: 'boolean', description: 'Hide original after creating copy (default true).' }
    },
    required: ['meshName','amplitude']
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
    let pixels: Uint8ClampedArray | Uint8Array;
    let w: number, h: number;
    if (url) {
      if (!/^data:image\/(png|jpeg|webp);base64,/i.test(url) || url.length > 12000000) throw new Error('Supply a PNG/JPEG/WebP data URL under 12 MB');
      const img = new Image();
      await new Promise<void>((resolve,reject) => { img.onload=()=>resolve(); img.onerror=()=>reject(new Error('Cannot decode height image')); img.src=url; });
      w=img.width; h=img.height;
      if (!w || !h || w>4096 || h>4096) throw new Error('Height image dimensions must be 1..4096');
      const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h;
      const ctx=canvas.getContext('2d'); if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img,0,0); pixels=ctx.getImageData(0,0,w,h).data;
    } else {
      const mat=mesh.material;
      if (!(mat instanceof PBRMaterial) || !mat.albedoTexture) throw new Error('Supply a height image or a PBR albedo texture');
      const tex=mat.albedoTexture;
      if (!(tex instanceof Texture)) throw new Error('Automatic mode requires a standard 2D texture');
      if (tex.coordinatesIndex !== 0 || tex.uOffset || tex.vOffset || tex.uScale !== 1 || tex.vScale !== 1 || tex.wAng || tex.uAng || tex.vAng) throw new Error('Automatic mode requires untransformed UV0 texture');
      const size=tex.getSize(); w=size.width; h=size.height;
      if (!w || !h || w>4096 || h>4096) throw new Error('Texture dimensions must be 1..4096');
      const raw=await tex.readPixels();
      if (!(raw instanceof Uint8Array) || raw.length !== w*h*4) throw new Error('Texture readback must be RGBA8');
      // readPixels returns GPU rows bottom-to-top; convert to image top-to-bottom.
      pixels=new Uint8Array(raw.length);
      for(let y=0;y<h;y++) pixels.set(raw.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);
    }
    const sample=(u:number,v:number) => {
      const x=Math.max(0,Math.min(w-1,u*(w-1))), y=Math.max(0,Math.min(h-1,(1-v)*(h-1)));
      const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1);
      const lum=(a:number,b:number)=>{const i=(b*w+a)*4; return (0.2126*pixels[i]+0.7152*pixels[i+1]+0.0722*pixels[i+2])/255;};
      const tx=x-x0,ty=y-y0;
      return (lum(x0,y0)*(1-tx)+lum(x1,y0)*tx)*(1-ty)+(lum(x0,y1)*(1-tx)+lum(x1,y1)*tx)*ty;
    };
    const radius=Number(args.detailRadius ?? 0), gain=Number(args.detailStrength ?? 1);
    if (!Number.isFinite(radius) || radius<0 || radius>64 || !Number.isFinite(gain) || gain<0 || gain>2) throw new Error('Invalid detail filter settings');
    const out=Array.from(pos); let max=0, sum=0;
    for(let i=0;i<pos.length/3;i++){
      const u=uv[i*2], v=uv[i*2+1];
      let value=sample(u,v);
      if (radius>0) {
        const dx=radius/Math.max(1,w-1), dy=radius/Math.max(1,h-1);
        let mean=0;
        for (const [a,b] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]) mean+=sample(u+a*dx,v+b*dy)/8;
        value=Math.max(0,Math.min(1,neutral+(value-mean)*gain));
      }
      const d=(value>=neutral ? (value-neutral)/Math.max(1e-8,1-neutral) : (value-neutral)/Math.max(1e-8,neutral))*amp*(args.invert?-1:1);
      const j=i*3, len=Math.hypot(norm[j],norm[j+1],norm[j+2])||1;
      for(let k=0;k<3;k++) out[j+k]+=norm[j+k]/len*d;
      max=Math.max(max,Math.abs(d)); sum+=d*d;
    }
    const stats={detailRadius:radius,detailStrength:gain,vertices:pos.length/3,maxDisplacement:max,rmsDisplacement:Math.sqrt(sum/(pos.length/3)),uvConvention:'clamped UV0, image top = V1'};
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
