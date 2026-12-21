import * as T from '../../vendor/three/three.module.js';

// Swap only renderable surfaces during a pass. Editor helpers and saved materials stay intact.
export function clayPass(scene){
  const matte=(color,side=T.FrontSide)=>new T.MeshStandardMaterial({color,roughness:.92,side});
  const set=matte('#cbd0d7',T.DoubleSide),floor=matte('#b1b7c0',T.DoubleSide);
  const sky=new T.Color('#e0e4eb'),mist=new T.Fog('#d7dee7',10,35);
  const nightSky=new T.Color('#10182f'),nightFog=new T.Fog('#233658',5,24);
  const nightSet=matte('#414860',T.DoubleSide);
  const pavement=new T.MeshStandardMaterial({color:0x505974,roughness:.58,metalness:.18,side:T.DoubleSide});
  // World coordinates keep paving joints and the wet surface fixed during a dolly.
  pavement.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 paving;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\npaving=(modelMatrix*vec4(transformed,1.)).xz;');
    shader.fragmentShader='varying vec2 paving;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 tile=paving*vec2(.89,1.78);
      tile.x+=.5*mod(floor(tile.y),2.);
      vec2 seam=abs(fract(tile+.5)-.5)/max(fwidth(paving),vec2(.002));
      float edge=1.-smoothstep(.05,1.15,min(seam.x,seam.y));
      vec2 cell=floor(tile);
      float slab=fract(sin(dot(cell,vec2(37.7,18.9)))*758.39);
      vec2 uv=floor(paving*vec2(42.,135.));
      float grain=fract(sin(dot(uv,vec2(43.8,17.1)))*832.51);
      float detail=1.-smoothstep(.006,.035,length(fwidth(paving)));
      diffuseColor.rgb*=(.94+.1*slab-.3*edge+.14*(grain-.5)*detail);
      roughnessFactor=clamp(.49+.12*slab+.2*edge+.14*(grain-.5)*detail,.4,.96);
    `);
  };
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
    const oldSky=scene.background,oldFog=scene.fog;
    const changes=[];
    function cover(root,material){
      root.traverse(n=>{
        if(!n.isMesh||!n.material||n.material.visible===false||n.material.opacity===0)return;
        changes.push([n,n.material,n.receiveShadow,n.castShadow]);
        const night=scene.userData.nightFight;
        n.material=night?(material===floor||/广场台基|地面|地坪|floor/i.test(n.name)?pavement:nightSet):material;
        n.receiveShadow=true;
        if(material===set&&n.name!=='floor'&&!n.isInstancedMesh){
          if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();
          const bounds=n.geometry.boundingBox;
          if(bounds&&bounds.max.y-bounds.min.y<3)n.castShadow=true;
        }
      });
    }
    try{
      const plan=project.backdrop?.blueprint;
      const extent=plan?Math.max(plan.width,plan.depth):0;
      mist.near=Math.max(10,extent*.28);
      mist.far=Math.max(35,extent*.85);
      scene.background=scene.userData.nightFight?nightSky:sky;
      scene.fog=scene.userData.nightFight?nightFog:mist;
      cover(plane,floor);
      for(const child of scene.children)if(child.userData.backdrop)cover(child,set);
      let index=0;
      for(const item of project.items){
        if(item.hidden||item.type==='camera')continue;
        const root=item.visual.root;
        if(item.type==='prop')cover(root,set);
        if(item.type!=='actor'||item.pos[1]>.2)continue;
        const shadow=shadows[index++]??=new T.Mesh(geometry,shade);
        shadow.rotation.x=-Math.PI/2;
        shadow.position.set(root.position.x,.014,root.position.z);
        if(item.visual.loaded&&item.visual.pivotShadow){
          item.visual.joints.leftAnkle.getWorldPosition(shadow.position);
          shadow.position.y=.014;
        }
        const size=item.visual.height*(item.scale?.[0]||1)||1.7;
        shadow.scale.set(size*.72,size*.46,1);scene.add(shadow);
      }
      return render();
    }finally{
      for(const n of shadows)n.removeFromParent();
      for(const [n,material,receive,cast] of changes){n.material=material;n.receiveShadow=receive;n.castShadow=cast;}
      scene.background=oldSky;scene.fog=oldFog;
    }
  };
}
