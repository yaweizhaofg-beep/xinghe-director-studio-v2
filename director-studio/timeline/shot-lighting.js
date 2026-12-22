import {lights,moves,seconds} from '../cinematography.js?v=20261219b';

// Only short, explicit edits bypass the model. Never interpret a longer brief
// or a question mentioning a light as permission to change the timeline.
export function lightingRequest(text){
  const clean=text.replace(/[\s，,。！!]/g,'').replace(/伦[伯勃]朗光?/, '伦勃朗光');
  const m=clean.match(/^(?:请|帮我|请帮我)?(?:把|将)?(最后|结尾|末尾|全片|全部|整段|所有|第\d+)(?:一|一个|个)?(?:分镜|镜头|镜|段)?(?:的)?(?:光效|灯光|光线|布光)?(?:换成|改成|换为|改为|设为|切换到|用|加上|添加|换个|换|改用)@?([^@]+)$/);
  if(!m)return;
  const id=Object.keys(lights).find(k=>lights[k][0]===m[2]);
  if(!id)return;
  return {name:lights[id][0],all:/全|整段|所有/.test(m[1]),number:m[1].startsWith('第')?Number(m[1].slice(1)):null};
}
export function lightIndex(request,count){
  if(!count)throw Error('还没有分镜，请先生成分镜或写入机位片段。');
  const n=request.number??count;
  if(n<1||n>count)throw Error('当前共 '+count+' 镜，找不到第 '+n+' 镜。');
  return n-1;
}

// A single authored shot can expand into multiple automatically cut cameras.
export function writtenShots(items){
  const cuts=items.filter(a=>a.type==='camera').flatMap(a=>(a.clips||[])
    .filter(c=>c.kind==='camera'&&c.cut).map(clip=>({owner:a,clip}))).sort((a,b)=>a.clip.start-b.clip.start);
  const groups=[];
  for(const {owner,clip} of cuts){
    const last=groups.at(-1);
    if(clip.duelGroup&&last?.group===clip.duelGroup&&last.cameraId===owner.id)last.ids.push(clip.id);
    else groups.push({cameraId:owner.id,group:clip.duelGroup,ids:[clip.id]});
  }
  return groups;
}

// Projects saved before chat stored clip IDs can be linked only if a unique
// contiguous run matches every shot, including its action and relative time.
export function matchWrittenShots(items,plan){
  const groups=writtenShots(items),matches=[];
  const clips=new Map(items.filter(i=>i.type==='camera').flatMap(item=>(item.clips||[]).map(c=>[c.id,c])));
  if(!plan.shots.length)return;
  for(let i=0;i+plan.shots.length<=groups.length;i++){
    const offset=clips.get(groups[i].ids[0]).start-plan.shots[0].start;
    const fits=plan.shots.every((s,j)=>{
      const {ids,cameraId,group}=groups[i+j];
      const first=clips.get(ids[0]),last=clips.get(ids.at(-1));
      return cameraId===s.cameraId&&Math.abs(first.start-offset-s.start)<1e-6&&
        Math.abs(last.start+last.length-offset-s.end)<1e-6&&
        (s.movement||'fixed')===(group?(first.mode==='overhead'?'overhead':'orbit'):first.mode)&&
        (s.frame||'')===(first.frame||'')&&(group||(s.detail||'')===(first.detail||''))&&
        (s.joinStyle||'cut')===(first.joinStyle||'cut');
    });
    if(fits)matches.push(groups.slice(i,i+plan.shots.length));
  }
  return matches.length===1?matches[0]:undefined;
}

export function setShotLighting(items,binding,index,name,all=false){
  const lighting=Object.keys(lights).find(k=>lights[k][0]===name);
  if(name&&!lighting)throw Error('找不到这个光效。');
  const list=all?binding:[binding[index]];
  const targets=list.flatMap(ref=>{
    const owner=items.find(c=>c.type==='camera'&&c.id===ref?.cameraId);
    if(!owner||!ref.ids.length)throw Error('原机位已移除，未修改时间轴。');
    if(owner.hidden||owner.locked)throw Error('请先显示并解锁'+owner.name+'。');
    return ref.ids.map(id=>{
      const clip=owner.clips?.find(c=>c.id===id&&c.kind==='camera'&&c.cut);
      if(!clip)throw Error('原片段已移动或移除，未修改时间轴。请从当前时间轴重新载入分镜。');
      return clip;
    });
  });
  // Validate the entire selection before mutating a single track.
  for(const clip of targets){
    if(lighting)clip.lighting=lighting;
    else delete clip.lighting;
    if(!clip.duelCamera)clip.label=[moves[clip.mode]?.[0]||'固定',name].filter(Boolean).join(' · ');
  }
  const start=targets[0].start,end=seconds(targets.at(-1).start+targets.at(-1).length);
  const range=all?'全部 '+list.length+' 镜':seconds(start)+'–'+end+' 秒';
  return {start,end,message:range+'已更新为'+(name||'场景原光')+'，可撤销。'};
}
