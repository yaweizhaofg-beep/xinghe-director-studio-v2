import * as T from '../../vendor/three/three.module.js';
export const templates={station:'车站大厅',office:'办公室',palace:'宫殿正厅'};
export function validLayout(v){
  return v&&Object.hasOwn(templates,v.kind)&&[['width',12,60],['depth',14,80],['rows',2,10]].every(([k,min,max])=>Number.isInteger(v[k])&&v[k]>=min&&v[k]<=max);
}
export function parseLayout(text,prior){
  const s=text.replace(/\s+/g,'');
  const name=s.match(/办公室|办公区|车站大厅|车站|候车厅|宫殿正厅|宫殿|大殿/)?.[0];
  const change=/调整|改成|改为|改到|调到|加宽|调整为/.test(s);
  if(!name&&!(prior&&change&&/宽|深|排|长/.test(s)))return;
  if(!/搭建|创建|生成|布置|新建|做个|做一个|切换到|换成/.test(s)&&!change)return;
  const kind=!name?prior.kind:/办公室|办公区/.test(name)?'office':/宫殿|大殿/.test(name)?'palace':'station';
  const layout=prior?.kind===kind?{...prior}:{kind,width:20,depth:24,rows:4};
  if(/\d+\.\d+/.test(s))throw Error('尺寸和排数请使用整数');
  const pair=s.match(/(\d+)米?[×xX*](\d+)/);
  const values=[s.match(/宽(?:度)?(?:调整为|改到|改为|改成|为|到)?(\d+)/)?.[1]??pair?.[1],
    s.match(/(?:深|长|进深)(?:度)?(?:调整为|改到|改为|改成|为|到)?(\d+)/)?.[1]??pair?.[2],s.match(/(\d+)排/)?.[1]];
  ['width','depth','rows'].forEach((k,i)=>{if(values[i])layout[k]=Number(values[i]);});
  if(!validLayout(layout))throw Error('宽度 12–60 米，进深 14–80 米，排数 2–10，请使用整数');
  return layout;
}

// Same units and aisle spacing as the Blender bridge. Keep the centre clear for blocking.
export function buildLayout(v){
  if(!validLayout(v))throw Error('场景参数无效');
  const {kind,width:w,depth:d,rows}=v,office=kind==='office',royal=kind==='palace';
  const group=new T.Group(),h=office?4:7,back=-d/2;
  const batches=new Map();
  const timber=0xab7958,ink=0x344654,glass=0x97b4c0,stone=0x8c939b,gold=0xc89549,red=0x96372e;
  function block(color,x,y,z,a,b,c){
    if(!batches.has(color))batches.set(color,[]);
    batches.get(color).push(new T.Matrix4().makeScale(a,b,c).setPosition(x,y,z));
  }
  block(stone,0,-.085,0,w,.16,d);
  block(royal?timber:glass,0,h/2,back,w,h,.16);
  for(let i=0;i<=12;i++)block(royal?gold:ink,(i/12-.5)*w,h/2,back+.12,.12,h,.12);
  for(const y of [.25,h*.74,h-.18])block(royal?gold:ink,0,y,back+.15,w,.1,.12);
  if(royal){
    block(red,0,.005,0,4,.01,d);
    for(let i=0;i<3;i++)block(timber,0,.085+i*.17,back+1.6,5-i*.4,.17,3-i*.5);
    block(gold,0,.85,back+1.4,1.7,.68,1);block(gold,0,1.52,back+1,1.7,1.64,.2);
  }
  for(const sign of [-1,1]){
    const x=sign*w*.325;
    block(royal?timber:glass,sign*w/2,h/2,0,.12,h,d);
    block(gold,sign*2.25,.003,0,.05,.01,d);
    for(let i=0;i<rows;i++){
      const z=d/2-(i+.5)*d/rows;
      block(ink,sign*(w/2-.1),h/2,z,.17,h,.14);
      if(office){
        block(timber,x,.75,z,2,.08,.85);
        for(const dx of [-.85,.85])block(ink,x+dx,.35,z,.09,.7,.7);
        block(ink,x,1.15,z-.2,.85,.54,.075);
        block(ink,x,.85,z-.2,.09,.18,.09);
        block(ink,x,.47,z+.77,.53,.09,.5);
        block(ink,x,.23,z+.77,.1,.46,.1);
        block(ink,x,.77,z+1,.53,.6,.08);
      }else{
        block(royal?red:ink,x,h/2,z,.42,h,.42);
        block(stone,x,.29,z,.75,.58,.75);block(gold,x,h-.42,z,.72,.26,.72);
        if(!royal){
          block(timber,x,.4,z+.55,2.5,.16,.52);block(timber,x,.72,z+.32,2.5,.56,.1);
          for(const dx of [-1,1])block(ink,x+dx,.17,z+.55,.1,.34,.4);
        }
      }
      block(royal?timber:ink,x/2,h,z,Math.abs(x)+.35,.22,.24);
    }
  }
  for(const [color,matrices] of batches){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color}),matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}
