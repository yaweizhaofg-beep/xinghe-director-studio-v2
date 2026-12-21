import {compileSteps,planApproach} from '../commands.js?v=cast2';

const approach=/走向|走到|跑向|跑到|跑去找|靠近|走近|来到|去找|移向|向.+走来|迈向/;
const embrace=/拥抱|相拥|抱住|抱在一起|抱抱|搂住/;
const gestures={挥手:'raise',招手:'raise',鞠躬:'bow',蹲下:'squat',伸手:'reach',抱臂:'cross',叉腰:'hips',跪下:'knees',站起:'stand'};

// Only the user's blocking directions drive actors. Camera metadata and AI prose
// may mention the cast without directing them.
export function performance(actors,shots,intro=''){
  const changes=new Map();
  function track(actor){
    if(actor.locked||actor.hidden||actor.attached)throw Error('请先显示、解锁并让'+actor.name+'离开道具。');
    if(!changes.has(actor))changes.set(actor,{clips:[]});
    return changes.get(actor);
  }
  for(const [i,shot] of shots.entries()){
    const text=[i===0?intro:'',shot.frame,shot.detail].join(' ').replace(/[@＠\s]/g,'');
    const cast=actors.map(actor=>({actor,index:text.indexOf(actor.name)})).filter(v=>v.index>=0)
      .sort((a,b)=>a.index-b.index||b.actor.name.length-a.actor.name.length)
      .filter((v,j,list)=>!j||v.index>=list[j-1].index+list[j-1].actor.name.length);
    if(!cast.length||/不要|禁止|取消|不许|不再|没有|别让/.test(text))continue;
    const [actor,target]=cast.map(c=>c.actor);
    const duration=shot.end-shot.start;
    const hug=embrace.test(text);
    const walk=approach.test(text)||/走过去|跑过去|走了过去/.test(text);
    const gesture=Object.keys(gestures).find(label=>text.includes(label));
    if(!hug&&!walk&&!gesture)continue;
    if(!walk&&!hug){
      track(actor).clips.push(...compileSteps({steps:[{pose:gestures[gesture],seconds:duration,label:gesture}]},shot.start,actor.yaw||0));
      continue;
    }
    if(cast.length!==2)throw Error('第 '+(i+1)+' 段请写明走位双方，例如「@小蓝 走向 @小红 并拥抱」。');
    const mover=track(actor);
    if(mover.path||changes.get(target)?.path)throw Error('同一角色暂支持一条走位路线，请合并走位后再预演。');
    const yaw=Math.atan2(actor.pos[0]-target.pos[0],actor.pos[2]-target.pos[2]);
    const action=hug?'hug':gestures[gesture];
    const travel=action?Math.round(duration*70)/100:duration;
    const run=/跑|奔向/.test(text);
    const steps=action?[{pose:action,label:hug?'拥抱'+target.name:gesture,seconds:duration-travel}]:[];
    const request={actor,target,steps,move:{seconds:travel,run,paired:hug}};
    const route=planApproach(request,{point:target.pos,yaw});
    Object.assign(mover,{path:route.path,begin:shot.start,seconds:travel,pose:run?'run':'stand',
      routeClips:[{id:crypto.randomUUID(),kind:'route',start:shot.start,length:travel,from:0,to:1,
        label:(run?'跑向':'走向')+target.name,color:'#896345'}]});
    mover.clips.push(...compileSteps(request,shot.start+travel,route.yaw));
    if(hug){
      const reach=mover.clips.at(-1);
      reach.transition.blendAxes=true;
      reach.pose.jointAxes={leftArm:[50,0,30],rightArm:[50,0,-30]};
      const partner=track(target);
      const reply=compileSteps({target:actor,steps:[
        {pose:'stand',label:'转向'+actor.name,seconds:travel},
        {pose:'hug',label:'回应拥抱',seconds:duration-travel}
      ]},shot.start,yaw);
      // The receiving actor reaches below the other actor’s arms.
      reply[1].transition.blendAxes=true;
      reply[1].pose.jointAxes={leftArm:[40,0,0],rightArm:[40,0,0],leftElbow:[55,0,0],rightElbow:[55,0,0]};
      partner.clips.push(...reply);
    }
  }
  return changes;
}
