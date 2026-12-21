import {T} from './scene.js?v=sequence1';
import {phase} from '../timeline/sequence.js?v=20261219a';
import {lights} from '../cinematography.js?v=20261219b';

// Carry the end pose over cuts and gaps. Split clips contribute only their source interval.
export function sampleShots(item,time,position,target,focal){
  const offset=position.clone().sub(target);
  let pan=0,tilt=0;
  const smooth=x=>T.MathUtils.smoothstep(x,0,1);
  for(const c of item.clips.filter(c=>c.start<=time).sort((a,b)=>a.start-b.start)){
    const a=smooth(c.from),b=smooth(phase(c,time)),u=b-a;
    const scale=k=>(1+k*b)/(1+k*a);
    switch(c.mode){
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
  let previous,previousFill,previousKey;
  return (id,{fill:ambientScale=1,key:keyScale=1}={})=>{
    if(id===previous&&ambientScale===previousFill&&keyScale===previousKey)return;
    previous=id;previousFill=ambientScale;previousKey=keyScale;
    if(!Object.hasOwn(lights,id)){
      [fill,key,rim].forEach((o,i)=>{
        o.position.copy(original[i].position);o.color.copy(original[i].color);o.intensity=original[i].intensity;
      });
      key.intensity*=keyScale;fill.intensity*=ambientScale;
      return;
    }
    const [,,pos,color,power,ambient,edge,edgeColor=0xc8ddff]=lights[id];
    key.position.fromArray(pos);key.color.set(color);key.intensity=power*keyScale;
    fill.intensity=ambient*ambientScale;rim.intensity=edge;rim.color.set(edgeColor);
  };
}
