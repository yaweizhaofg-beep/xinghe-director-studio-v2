import * as T from '../../vendor/three/three.module.js';
import {phase} from '../timeline/sequence.js?v=20261219a';
import {actionTiming} from './duel.js';

// Phase, bearing about the line of action, elevation, distance at 26 mm,
// lens in mm, roll, aim height, lateral lead. Keep screen directions intact.
const shots={
  rush:['快速推进','push','#366498',[
    [0,-44,23,5.1,23,-2,1,-.22],[.37,-23,4,3.27,28,1,.91,-.06],
    [.76,4,-6,2.98,31,0,.87,.08],[1,17,-9,3.22,28,-2,.86,.12]]],
  track:['低位横移','left','#236f7c',[
    [0,42,6,3.64,26,2,.94,.15],[.42,17,-9,3.25,24,0,.89,.06],
    [.73,-8,-13,3.1,23,-3,.84,-.08],[1,-32,-5,3.5,25,-1,.9,-.16]]],
  round:['俯冲环绕','orbit','#635193',[
    [0,-50,36,4.32,26,-3,.9,-.12],[.29,-37,12,3.82,25,-2,.88,-.08],
    [.49,-13,-9,3.1,23,1,.81,0],[.65,21,-14,3.09,25,3,.85,.05],
    [.87,46,1,3.48,28,1,.91,.1],[1,51,12,3.8,30,0,.95,.11]]],
  counter:['斜向推近','push','#8b593b',[
    [0,-40,17,4.05,32,3,.98,.19],[.46,-23,6,3.15,31,0,.94,0],
    [1,3,-4,2.87,30,-3,.88,-.09]]],
  ground:['贴地扫拍','slide','#23766e',[
    [0,-39,-7,3.6,24,-4,.93,-.19],[.47,-10,-13,3.4,22,-2,.97,-.04],
    [.78,20,-11,3.43,23,2,.93,.1],[1,35,-6,3.26,26,2,.86,.16]]],
  crane:['腾空升镜','rise','#4c5798',[
    [0,38,-10,3.58,24,2,.87,.1],[.35,22,-13,3.33,23,1,.9,.05],
    [.61,1,9,3.45,24,-2,1.01,0],[.84,-24,34,3.71,27,-3,.92,-.08],
    [1,-34,42,3.97,30,0,.83,-.1]]],
  exit:['回望拉远','pull','#815479',[
    [0,-25,-6,3.09,32,0,.88,-.04],[.46,-7,0,3.48,29,-1,.9,0],
    [1,24,18,5.55,25,0,.98,.04]]]
};
const byStrike={
  左直拳:'rush',左勾拳:'rush',右勾拳:'track',高位侧踢:'track',俯身回旋踢:'round',
  冲刺直拳:'counter',转身肘击:'counter',扫堂腿:'ground',腾空回旋踢:'crane',交错回望:'exit'
};

// Keep the high angle even on beats that normally call for a ground-level shot.
const highShots={
  rush:['俯拍推进',[[0,-20,76,4.5,32,0,.8,0],[.55,-9,70,3.45,34,0,.85,-.07],[1,4,65,3.12,35,0,.85,0]]],
  track:['俯拍横移',[[0,4,65,3.12,35,0,.85,0],[.58,16,72,3.38,34,0,.85,.13],[1,23,74,3.62,33,0,.84,0]]],
  ground:['俯拍扫腿',[[0,-18,70,3.6,33,0,.83,-.06],[.5,-5,78,3.35,34,0,.8,0],[1,8,75,3.43,34,0,.8,.06]]],
  crane:['俯拍腾空',[[0,8,75,3.43,34,0,.8,.06],[.6,20,67,3.88,33,0,.98,0],[1,8,64,3.37,35,0,.9,0]]],
  exit:['俯拍拉远',[[0,8,64,3.37,35,0,.9,0],[.58,-5,72,3.85,34,0,.8,0],[1,-16,79,5.2,32,0,.75,0]]],
  other:['高位俯拍',[[0,-18,68,3.8,34,0,.85,0],[1,18,74,3.45,34,0,.85,0]]]
};

// Pair simultaneous actions only once and join beats belonging to the same move.
export function duelCuts(cut,cast){
  if(cut.joinStyle==='continuous')return [cut];
  const high=cut.mode==='overhead';
  if((!high&&cut.mode!=='orbit')||cut.duelCamera||cut.followCast?.length!==2)return [cut];
  const pair=cut.followCast.map(id=>[...cast].find(([a])=>a.id===id)?.[1]);
  if(!pair.every(Boolean))return [cut];
  const inside=c=>c.duel&&c.start>=cut.start-1e-6&&c.start+c.length<=cut.start+cut.length+1e-6;
  const beats=pair[0].clips.filter(inside).sort((a,b)=>a.start-b.start);
  if(beats.length<2)return [cut];
  const groups=[];
  for(const a of beats){
    const b=pair[1].clips.find(c=>inside(c)&&Math.abs(c.start-a.start)<1e-6);
    if(!b)return [cut];
    const key=byStrike[a.strike]||byStrike[b.strike]||
      (groups.at(-1)?.key==='ground'?'crane':groups.at(-1)?.key||'rush');
    const last=groups.at(-1);
    if(last?.key===key)last.end=a.start+a.length;
    else groups.push({key,start:a.start,end:a.start+a.length});
  }
  if(groups.length<2||groups.some(g=>g.end-g.start<.2))return [cut];
  return groups.map(({key,start},i)=>{
    const [normalLabel,normalMode,color]=shots[key];
    const label=high?(highShots[key]||highShots.other)[0]:normalLabel;
    const mode=high?'overhead':normalMode;
    const begin=i?start:cut.start,end=groups[i+1]?.start??cut.start+cut.length;
    const accents=beats.filter(c=>c.start>=begin-1e-6&&c.start<end-1e-6).map(c=>{
      const [peak,speed]=actionTiming(c);
      return {at:(c.start+peak*c.length-begin)/(end-begin),strength:speed===1?0:speed<.6?1:.65};
    });
    return {...cut,id:i?crypto.randomUUID():cut.id,duelGroup:cut.id,start:begin,length:end-begin,
      from:0,to:1,duelCamera:key,accents,mode,label,color,frame:i?'':cut.frame,detail:label};
  });
}

// Hermite interpolation preserves velocity through interior camera keys.
function interpolate(keys,u){
  let i=0;
  while(i<keys.length-2&&u>keys[i+1][0])i++;
  const a=keys[i],b=keys[i+1],prev=keys[i-1],next=keys[i+2];
  const dt=b[0]-a[0],t=(u-a[0])/dt;
  return a.map((v,k)=>{
    const m=prev?(b[k]-prev[k])*dt/(b[0]-prev[0]):0;
    const n=next?(next[k]-v)*dt/(next[0]-a[0]):0;
    return v+(b[k]-v)*t*t*(3-2*t)+t*(1-t)*(m*(1-t)-n*t);
  });
}
export function duelCamera(cut,time,subjects,aspect){
  if(!Object.hasOwn(shots,cut?.duelCamera)||subjects.length!==2)return null;
  const [,mode,,normalKeys]=shots[cut.duelCamera];
  const high=cut.mode==='overhead';
  if(!high&&cut.mode!==mode)return null;
  const keys=high?(highShots[cut.duelCamera]||highShots.other)[1]:normalKeys;
  const u=phase(cut,time);
  const [,angle,pitch,radius,lens,bank,aim,lead]=interpolate(keys,u);
  let impact=0,shake=0;
  for(const {at,strength} of cut.accents||[]){
    const t=(u-at)*cut.length/(cut.to-cut.from||1);
    impact+=strength*Math.exp(-((t/(t<0 ? .105 : .2))**2));
    if(t>0)shake+=strength*Math.sin(t*57)*Math.exp(-t*16);
  }
  const [a,b]=subjects;
  const origin=new T.Vector3().fromArray(a.pos).lerp(new T.Vector3().fromArray(b.pos),.5);
  if(subjects.every(s=>s.routeClips?.some(c=>c.autoDuel)))
    origin.y=(a.path.at(-1)[1]+b.path.at(-1)[1])/2;
  const bearing=Math.atan2(b.pos[0]-a.pos[0],b.pos[2]-a.pos[2])-Math.PI/2;
  const scale=Math.max(...subjects.map(s=>(s.visual.height||1.75)*(s.scale?.[1]||1)))/1.75;
  const yaw=bearing+T.MathUtils.degToRad(angle),tilt=T.MathUtils.degToRad(pitch);
  const roll=T.MathUtils.degToRad(bank+shake*(high ? .45 : 1.6));
  const target=origin.clone().addScaledVector(new T.Vector3(Math.cos(bearing),0,-Math.sin(bearing)),scale*lead);
  target.y+=(aim+.025*shake)*scale;
  const back=new T.Vector3(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt));
  const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)).applyAxisAngle(back,roll);
  const up=back.clone().cross(right);
  // Fit both animated rigs to the actual sensor, including raised feet and hands.
  const halfHeight=17.5/(lens*Math.max(1,aspect)),halfWidth=halfHeight*aspect;
  let distance=(radius+.26-.54*impact)*lens/26*scale;
  const v=new T.Vector3();
  for(const s of subjects){
    if(!s.visual.loaded)continue;
    s.visual.root.updateMatrixWorld(true);
    for(const [joint,bone] of Object.entries(s.visual.joints)){
      if(!bone)continue;
      bone.getWorldPosition(v).sub(target);
      const pad=(joint==='head' ? .2 : joint.endsWith('Wrist') ? .18 : joint.endsWith('Ankle') ? .13 : .1)*scale;
      const needed=v.dot(back)+Math.max((Math.abs(v.dot(right))+pad)/(.92*halfWidth),(Math.abs(v.dot(up))+pad)/(.92*halfHeight));
      distance=Math.max(distance,needed);
    }
  }
  const position=target.clone().addScaledVector(back,distance);
  position.y=Math.max(origin.y+.12*scale,position.y);
  return {position,target,focal:lens,roll};
}
