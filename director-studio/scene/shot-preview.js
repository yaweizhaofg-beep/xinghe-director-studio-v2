import {T} from './scene.js?v=sequence1';
import {phase} from '../timeline/sequence.js?v=20261219a';
import {lights} from '../cinematography.js?v=20261219b';

export function overheadOffset(offset){
  const angle=Math.atan2(offset.x,offset.z),pitch=T.MathUtils.degToRad(70);
  const distance=Math.max(3,offset.length());
  return offset.set(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch)).multiplyScalar(distance);
}
// Carry the end pose over cuts and gaps. Split clips contribute only their source interval.
export function sampleShots(item,time,position,target,focal){
  const offset=position.clone().sub(target);
  let pan=0,tilt=0;
  const smooth=x=>T.MathUtils.smoothstep(x,0,1);
  for(const c of item.clips.filter(c=>c.start<=time).sort((a,b)=>a.start-b.start)){
    if(c.duelCamera)continue;
    const a=smooth(c.from),b=smooth(phase(c,time)),u=b-a;
    const scale=k=>(1+k*b)/(1+k*a);
    switch(c.mode){
      case 'overhead':overheadOffset(offset);pan=tilt=0;break;
      case 'pan':pan-=u*25;break;
      case 'tilt':tilt+=u*18;break;
      case 'orbit':case 'reverse':
        offset.applyAxisAngle(new T.Vector3(0,1,0),(c.mode==='orbit'?1:-1)*u*Math.PI/3);break;
      case 'push':offset.multiplyScalar(scale(-.35));break;
      case 'pull':offset.multiplyScalar(scale(.5));break;
      case 'zoom':offset.multiplyScalar(scale(.5));focal*=scale(.5);break;
      case 'tele':focal*=scale(.6);break;
      case 'slide':case 'left':{
        const delta=new T.Vector3(offset.z,0,-offset.x).normalize().multiplyScalar((c.mode==='slide'?1:-1)*1.5*u);
        target.add(delta);break;
      }
      case 'rise':offset.y+=1.6*u;break;
      case 'drop':offset.y=Math.max(.3-target.y,offset.y-1.6*u);break;
    }
  }
  position.copy(target).add(offset);
  if(pan||tilt){
    const axis=new T.Vector3(offset.z,0,-offset.x).normalize();
    offset.applyAxisAngle(axis,T.MathUtils.degToRad(tilt)).applyAxisAngle(new T.Vector3(0,1,0),T.MathUtils.degToRad(pan));
    target.copy(position).sub(offset);
  }
  return focal;
}
export function sceneLighting(scene){
  const fill=scene.children.find(o=>o.isHemisphereLight);
  const [key,rim]=scene.children.filter(o=>o.isDirectionalLight);
  const original=[fill,key,rim].map(o=>o.clone());
  const bounce=new T.DirectionalLight(0xc4e9ff,0);
  bounce.position.set(-2,2,5);
  scene.add(key.target,bounce);
  let previous,previousFill,previousKey,previousDuel;
  const direction=new T.Vector3(),bounds=new T.Box3(),centre=new T.Vector3(),extent=new T.Vector3();
  return (id,{fill:ambientScale=1,key:keyScale=1}={},items=[],duel=false)=>{
    const night=duel&&id==='neon';
    scene.userData.nightFight=night;
    if(id!==previous||ambientScale!==previousFill||keyScale!==previousKey||duel!==previousDuel||!direction.lengthSq()){
      previous=id;previousFill=ambientScale;previousKey=keyScale;previousDuel=duel;
      bounce.intensity=night?1.15*ambientScale:0;
      if(!Object.hasOwn(lights,id)){
        [fill,key,rim].forEach((o,i)=>{
          o.position.copy(original[i].position);o.color.copy(original[i].color);o.intensity=original[i].intensity;
        });
        key.intensity*=keyScale;fill.intensity*=ambientScale;
      }else{
        const [,,pos,color,power,ambient,edge,edgeColor=0xc8ddff]=lights[id];
        key.position.fromArray(pos);key.color.set(color);key.intensity=power*keyScale;
        fill.intensity=ambient*ambientScale;rim.intensity=edge;rim.color.set(edgeColor);
      }
      if(night){
        key.position.set(-2.8,7.6,-3.2);key.color.set(0x74cfff);key.intensity=4.35*keyScale;
        rim.position.set(4,.95,-5);rim.intensity=4.2;fill.intensity=.6*ambientScale;
      }else rim.position.copy(original[2].position);
      direction.copy(key.position);
    }
    // Keep the shadow camera around the cast, even far from the world origin.
    // Lock the centre to the blocking marks in a duel to avoid shadow shimmer.
    bounds.makeEmpty();
    for(const a of items){
      if(a.type!=='actor'||a.hidden||!a.visual?.loaded)continue;
      const p=duel?centre.fromArray(a.pos):centre.copy(a.visual.root.position);
      bounds.expandByPoint(p);
      p.y+=a.visual.height*(a.scale?.[1]||1);bounds.expandByPoint(p);
    }
    bounds.getCenter(centre);bounds.getSize(extent);
    const radius=bounds.isEmpty()?7:Math.ceil((2.25+extent.length()*.5)*4)/4;
    const cam=key.shadow.camera;
    const depth=Math.max(12,radius*2);
    const near=night?Math.max(.5,depth-radius-1):.5;
    if(cam.right!==radius||cam.near!==near){
      Object.assign(cam,{left:-radius,right:radius,bottom:-radius,top:radius,near,far:Math.max(40,radius*4)});
      cam.updateProjectionMatrix();
    }
    key.shadow.normalBias=.013;
    key.target.position.copy(centre);
    if(bounds.isEmpty())key.position.copy(direction);
    else key.position.copy(centre).addScaledVector(direction,depth/direction.length());
  };
}
