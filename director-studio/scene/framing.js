import * as T from '../../vendor/three/three.module.js';
import {frames,isFraming,isShoulder} from '../framing-presets.js';
import {phase} from '../timeline/sequence.js?v=20261219a';

const up=new T.Vector3(0,1,0);
const vector=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=T.MathUtils.clamp;

// The shot is evaluated at absolute time, so a seek, a split and an export
// produce the same frame. Read joints without changing the actor or camera.
function subject(actor){
  const {root,joints,loaded,height=1.75,supportY}=actor.visual;
  const h=height*Math.abs(root.scale.y);
  const foot=root.getWorldPosition(vector());
  // Ignore small vertical fluctuations from foot planting and ground correction.
  if(Number.isFinite(supportY)&&(actor.visual.airborne||Math.abs(foot.y-supportY)<h*.09))foot.y=supportY;
  const head=loaded&&joints?.head?joints.head.getWorldPosition(vector()):foot.clone().addScaledVector(up,h*.84);
  const eye=head.clone().addScaledVector(up,h*.085);
  return {actor,h,foot,eye};
}

function shoulder(pair,reverse,focal,aspect){
  const [a,b]=pair;
  const [near,far]=reverse?[b,a]:[a,b];
  const line=far.eye.clone().sub(near.eye);line.y=0;
  const gap=line.length();
  if(gap<.18)return null;
  line.normalize();
  // The reverse angle remains on the same side of the line of action.
  const side=line.clone().cross(up).multiplyScalar(reverse?-1:1);
  const half=17.5*Math.min(1,aspect)/focal;
  const back=Math.min(.7*near.h,.58*gap);
  const spread=Math.tan(Math.atan(.94*half)+Math.atan(.27*half));
  const lateral=2*spread*back*(gap+back)/(gap+Math.sqrt(Math.max(0,gap*gap-4*spread*spread*back*(gap+back))));
  const offset=clamp(lateral,near.h*.23,near.h*.78);
  const position=near.eye.clone().addScaledVector(line,-back).addScaledVector(side,offset);
  position.y=T.MathUtils.lerp(near.eye.y,far.eye.y,.32);
  const target=far.eye.clone();
  target.y-=far.h*.09;
  const view=target.clone().sub(position);
  view.applyAxisAngle(up,(reverse?-1:1)*Math.atan(.27*half));
  return {position,target:position.clone().add(view),focal};
}

export function composeFrame(cut,time,actors,aspect,cameraPosition,cameraTarget){
  if(!isFraming(cut?.mode)||!actors.length)return null;
  const subjects=actors.map(subject);
  const text=[cut.frame,cut.detail].join(' ');
  const lens=Number(text.match(/(?:^|[^\d.])(\d{2,3})\s*(?:mm|毫米)/i)?.[1]);
  const focal=lens>=18&&lens<=135?lens:frames[cut.mode][1];
  if(isShoulder(cut.mode)&&subjects.length>=2){
    const over=shoulder(subjects,cut.mode==='counterFrame',focal,aspect);
    if(over)return over;
  }
  const mode=isShoulder(cut.mode)?'mediumFrame':cut.mode;
  const [,,bottom,defaultTop]=frames[mode];
  const full=bottom<0;
  const top=full&&/后空翻|威亚转体踢|威亚回旋踢|腾空回旋踢/.test(text)?Math.max(1.59,defaultTop):defaultTop;
  const u=T.MathUtils.smoothstep(phase(cut,time),0,1);
  const view=cameraPosition.clone().sub(cameraTarget);
  let yaw=Math.atan2(view.x,view.z);
  if(subjects.length===2){
    // Choose a stable broadside once from the blocking marks, even as the
    // performers cross. Respect the authored camera's side of the axis.
    const [a,b]=subjects.map(s=>s.actor.pos||s.foot.toArray());
    if(Math.hypot(b[0]-a[0],b[2]-a[2])>.05){
      const axis=Math.atan2(a[2]-b[2],b[0]-a[0]);
      yaw=axis+(Math.cos(yaw-axis)<0?Math.PI:0);
    }
  }
  if(/@弧形环绕|@反向环绕/.test(text))yaw+=(u-.5)*Math.PI/3*(text.includes('@反向环绕')?-1:1);
  const tilt=text.includes('@俯拍')?1.20:text.includes('@低机位')?-.105:full? .085:0;
  const back=vector(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt));
  const right=up.clone().cross(back).normalize(),vertical=back.clone().cross(right);
  const target=vector(),bounds=[];
  for(const {actor,h,foot,eye} of subjects){
    // Follow the blocking mark rather than the rotating rig origin.
    if(full&&actor.visual.duelMark)foot.fromArray(actor.visual.duelMark);
    const center=foot.clone().lerp(eye,full?0:clamp(bottom*1.5,0,1));
    const y=full?foot.y:eye.y-.925*h;
    const lo=center.clone(),hi=center.clone();
    lo.y=y+bottom*h;hi.y=y+top*h;
    target.add(lo).add(hi);
    const radius=h*(full? .23:mode==='faceFrame'? .085:.16);
    for(const edge of [lo,hi])for(const sign of [-1,1])bounds.push([edge.clone().addScaledVector(right,sign*radius),0]);
    // A high-angle view also sees the depth of the head and torso.
    if(tilt>1){
      const depth=vector(Math.sin(yaw),0,Math.cos(yaw));
      for(const edge of [lo,hi])for(const sign of [-1,1])bounds.push([edge.clone().addScaledVector(depth,sign*radius),0]);
    }
    if(full&&actor.visual.loaded&&actor.visual.joints){
      for(const [name,bone] of Object.entries(actor.visual.joints)){
        if(!bone)continue;
        const padding=name==='head'? .17:/Wrist/.test(name)? .112:/Ankle/.test(name)? .10:.06;
        bounds.push([bone.getWorldPosition(vector()),h*padding]);
      }
    }
  }
  target.multiplyScalar(.5/subjects.length);
  // Fit in both sensor dimensions with the same 35 mm film gate as Three.js.
  const halfY=17.5/(focal*Math.max(1,aspect)),halfX=halfY*aspect;
  let radius=.15;
  for(const [point,pad] of bounds){
    const p=point.sub(target);
    radius=Math.max(radius,p.dot(back)+Math.max(
      (Math.abs(p.dot(right))+pad)/(.94*halfX),
      (Math.abs(p.dot(vertical))+pad)/(.97*halfY)));
  }
  const move=text.includes('@缓慢推进')?1-u:text.includes('@渐远拉镜')?u:0;
  return {position:target.clone().addScaledVector(back,radius*(1+.35*move)),target,focal};
}
