import {blocking,gestures} from './blocking.js';
import {compileSteps,planApproach,keepIndependentClips} from '../commands.js?v=cast2';
import {routeClips} from './sequence.js?v=20261219a';

// A replacement route (including an explicit empty path) invalidates its old
// arrival actions even if retiming has moved them past the end of the new shot.
export function mergePerformance(actor,patch){
  const overlaps=(a,b)=>a.start<b.start+b.length-1e-8&&b.start<a.start+a.length-1e-8;
  const existing=actor.clips||[];
  const replacesRoute=patch.path!==undefined&&actor.path.length>1;
  const prior=replacesRoute?keepIndependentClips(actor):existing;
  const additions=[...patch.clips,...(patch.routeClips||[])];
  if(!replacesRoute&&actor.path.length>1){
    const conflict=routeClips(actor).find(r=>['steps','jump'].includes(r.motion)&&patch.clips.some(c=>c.strike&&overlaps(r,c)));
    if(conflict)throw Error(actor.name+' 的「'+conflict.label+'」和新打斗动作同时发生。请错开时间，或在回旋踢分镜中指定站前广场。');
  }
  const retained=prior.filter(c=>!additions.some(next=>overlaps(c,next)));
  return {clips:[...retained,...patch.clips].sort((a,b)=>a.start-b.start),removed:existing.length-retained.length,replacesRoute};
}

const approach=/走向|走到|跑向|跑到|跑去找|靠近|走近|来到|去找|移向|向.+走来|迈向/;
const embrace=/拥抱|相拥|抱住|抱在一起|抱抱|搂住/;

// Only the user's blocking directions drive actors. Camera metadata and AI prose
// may mention the cast without directing them.
export function performance(actors,shots,intro='',asset){
  const changes=new Map();
  function track(actor){
    if(actor.locked||actor.hidden||actor.attached)throw Error('请先显示、解锁并让'+actor.name+'离开道具。');
    if(!changes.has(actor))changes.set(actor,{clips:[]});
    return changes.get(actor);
  }
  for(const [i,shot] of shots.entries()){
    const text=[i===0?intro:'',shot.frame,shot.detail].join(' ').replace(/[@＠\s]/g,'');
    const cast=actors.map(actor=>({actor,index:text.indexOf(actor.name.replace(/\s/g,''))})).filter(v=>v.index>=0)
      .sort((a,b)=>a.index-b.index||b.actor.name.length-a.actor.name.length)
      .filter((v,j,list)=>!j||v.index>=list[j-1].index+list[j-1].actor.name.length);
    if(!cast.length||/不要|禁止|取消|不许|不再|没有|别让/.test(text))continue;
    if(blocking(text,cast,shot,asset,track))continue;
    const [actor,target]=cast.map(c=>c.actor);
    const duration=shot.end-shot.start;
    const hug=embrace.test(text);
    const walk=approach.test(text)||/走过去|跑过去|走了过去/.test(text);
    const gesture=Object.keys(gestures).find(label=>text.includes(label));
    if(!hug&&!walk&&!gesture){
      if(/跳|打斗|走路|翻滚|奔跑|追逐|爬楼|攀爬|游泳|摔倒|倒地|追赶|跑步/.test(text))throw Error('第 '+(i+1)+' 段的动作暂未识别，请从「动作词」选取示例。');
      continue;
    }
    if(!walk&&!hug){
      const names=Object.keys(gestures).sort((a,b)=>b.length-a.length);
      const pattern=new RegExp(names.join('|'),'g');
      const mentions=cast.flatMap(({actor})=>[...text.matchAll(new RegExp(actor.name.replace(/\s/g,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'))].map(m=>({actor,index:m.index})))
        .sort((a,b)=>a.index-b.index);
      for(const {actor:performer} of cast){
        const actions=[...text.matchAll(pattern)].filter(m=>(mentions.filter(x=>x.index<=m.index).at(-1)?.actor||actor)===performer);
        if(!actions.length)continue;
        const steps=actions.map(([label])=>({pose:gestures[label],label,seconds:duration/actions.length}));
        track(performer).clips.push(...compileSteps({steps},shot.start,performer.yaw||0));
      }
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
