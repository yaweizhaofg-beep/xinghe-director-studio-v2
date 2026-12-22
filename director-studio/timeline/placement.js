import {clipsFor,routeClips} from './sequence.js?v=20261219a';
import {seconds} from '../cinematography.js?v=20261219b';

// Count authored material, not the empty six-second ruler of a new project.
export function timelineInfo(items){
  let count=0,end=0;
  for(const item of items){
    for(const c of clipsFor(item)){count++;end=Math.max(end,c.start+c.length);}
    for(const k of item.keys||[]){count++;end=Math.max(end,k.time);}
  }
  return {count,end};
}
export function placedShots(plan,offset){
  return plan.shots.map(s=>({...s,source:undefined,start:offset+s.start,end:offset+s.end}));
}
export function withoutTiming(item){
  if(!timelineInfo([item]).count)return item;
  if(item.locked)throw Error(item.name+' 的时间轴已锁定，请解锁后再覆盖，或选择衔接。');
  const clean={...item,path:[],clips:[]};
  if(item.keys)clean.keys=[];
  for(const key of ['drawnPath','pathHandles','routeClips','shotIntro','shotPlan','holdAt','headingOffset'])delete clean[key];
  if(item.type==='actor'&&item.path.length>1&&['walk','run'].includes(item.pose))clean.pose='stand';
  return clean;
}

// Keep each original route's arc-length parameterization, speed and split points.
// All routes share the editable point array, with independent index ranges.
export function appendPerformance(actor,patch){
  if(actor.holdAt!=null)throw Error(actor.name+' 正在暂停，请先恢复原轨迹再衔接。');
  if(patch.pos&&(!patch.path?.length||patch.pos.some((n,i)=>Math.abs(n-patch.path[0][i])>.001)))
    throw Error('衔接不能重置角色站位，请取消固定起点或选择覆盖。');
  if(patch.path?.length>1&&actor.path.length>1){
    const n=actor.path.length;
    const before=routeClips(actor).map(c=>({...c,pathFrom:c.pathFrom??0,pathTo:c.pathTo??n}));
    const after=patch.routeClips.map(c=>({...c,pathFrom:n,pathTo:n+patch.path.length}));
    patch.path=[...actor.path,...patch.path];
    patch.routeClips=[...before,...after];
    patch.begin=actor.begin;patch.seconds=actor.seconds;
    patch.pose=actor.pose;
  }else if(patch.path?.length>1){
    patch.routeClips=patch.routeClips.map(c=>({...c,pathFrom:0,pathTo:patch.path.length,beforePose:actor.pose}));
  }
  delete patch.pos;delete patch.yaw;
  patch.clips=[...(actor.clips||[]),...patch.clips].sort((a,b)=>a.start-b.start);
  return patch;
}
export function routeAt(item,at){
  if(!item.routeClips?.some(c=>c.pathFrom!=null))return item;
  const clips=item.routeClips.slice().sort((a,b)=>a.start-b.start);
  if(at<clips[0].start&&clips[0].beforePose)return {...item,path:[],pose:clips[0].beforePose,routeClips:[]};
  const c=clips.filter(c=>c.start<=at).at(-1)||clips[0];
  const path=item.path.slice(c.pathFrom,c.pathTo);
  return {...item,path,pose:c.motion==='run'?'run':'stand',routeClips:[c]};
}

export function placementText(plan,info){
  const length=seconds(Math.max(...plan.shots.map(s=>s.end)));
  return {length,end:seconds(info.end),total:seconds(info.end+length)};
}
