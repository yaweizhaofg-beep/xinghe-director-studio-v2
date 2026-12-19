import * as T from '../../vendor/three/three.module.js';

// Swap only renderable surfaces during a pass. Editor helpers and saved materials stay intact.
export function clayPass(scene){
  const matte=(color,side=T.FrontSide)=>new T.MeshStandardMaterial({color,roughness:.92,side});
  const figure=matte('#fffdf8'),set=matte('#cbd0d7',T.DoubleSide),floor=matte('#b1b7c0',T.DoubleSide);
  const sky=new T.Color('#e0e4eb'),mist=new T.Fog('#d7dee7',10,35);
  const lights=scene.children.filter(n=>n.isLight);
  const plane=scene.children.find(n=>n.isMesh&&n.geometry.type==='PlaneGeometry');
  const shadowMap=document.createElement('canvas');shadowMap.width=shadowMap.height=96;
  const ctx=shadowMap.getContext('2d'),gradient=ctx.createRadialGradient(48,48,0,48,48,48);
  gradient.addColorStop(0,'rgba(255,255,255,.48)');gradient.addColorStop(.44,'rgba(255,255,255,.2)');gradient.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);
  const shade=new T.MeshBasicMaterial({color:0x243043,map:new T.CanvasTexture(shadowMap),transparent:true,depthWrite:false});
  const geometry=new T.PlaneGeometry(1,1);
  const shadows=[];
  return (project,render)=>{
    if(!project.clay)return render();
    const oldSky=scene.background,oldFog=scene.fog,oldLights=lights.map(l=>l.intensity);
    const changes=[];
    function cover(root,material){
      root.traverse(n=>{
        if(!n.isMesh||!n.material||n.material.visible===false||n.material.opacity===0)return;
        changes.push([n,n.material,n.receiveShadow,n.castShadow]);
        n.material=material;
        n.receiveShadow=true;
        if(material===set&&n.name!=='floor'&&!n.isInstancedMesh){
          if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();
          const bounds=n.geometry.boundingBox;
          if(bounds&&bounds.max.y-bounds.min.y<3)n.castShadow=true;
        }
      });
    }
    try{
      scene.background=sky;scene.fog=mist;
      lights.forEach((light,i)=>light.intensity=[1.38,2.65,1.55][i]??light.intensity);
      cover(plane,floor);
      for(const child of scene.children)if(child.userData.backdrop)cover(child,set);
      let index=0;
      for(const item of project.items){
        if(item.hidden||item.type==='camera')continue;
        const root=item.visual.root;
        cover(root,item.type==='actor'?figure:set);
        if(item.type!=='actor'||item.pos[1]>.2)continue;
        const shadow=shadows[index++]??=new T.Mesh(geometry,shade);
        shadow.rotation.x=-Math.PI/2;
        shadow.position.set(root.position.x,.014,root.position.z);
        const size=item.visual.height*(item.scale?.[0]||1)||1.7;
        shadow.scale.set(size*.72,size*.46,1);scene.add(shadow);
      }
      return render();
    }finally{
      for(const n of shadows)n.removeFromParent();
      for(const [n,material,receive,cast] of changes){n.material=material;n.receiveShadow=receive;n.castShadow=cast;}
      scene.background=oldSky;scene.fog=oldFog;
      lights.forEach((light,i)=>light.intensity=oldLights[i]);
    }
  };
}
