const compact = value => value.replace(/\s/g,'').toUpperCase();
const verbs = ['跑过去找','跑去找','跑向','跑到','去找一下','去找','走向','走到','来到','靠近','找到','找'];
const embraces = ['拥抱一下','拥抱','抱住','抱一抱','抱抱'];
const routePrefix = /^(?:沿着?|顺着|跟着|依照|依据|根据|按照?|沿用)(?:我)?(?:刚才|已经|之前)?(?:画好|画出|绘制|标注|画|指定|规划|现有)?的?(?:这条|该)?(?:(?:粉红|粉|红|蓝|绿|黄|橙|紫|青|白|黑)色?)?的?(?:路径|路线|轨迹|线路|线)(?:1)?[，,]?/;
const connectors = /^(?:[，,。；;！!、]|紧接着|接下来|然后|接着|随后|之后|并且|并|再|先)+/;

export function parseCommand(text,actors,selected,poses){
  let rest=compact(text).replace(/^(?:请)?(?:让|叫)?(?:先)?/,'');
  const aliases=actors.flatMap(actor=>{
    const name=compact(actor.name);
    const list=[name];
    if(/^角色[A-Z]$/.test(name))list.push(name.slice(2),'人物'+name.slice(2));
    return list.filter(Boolean).map(alias=>({alias,actor}));
  }).sort((a,b)=>b.alias.length-a.alias.length);

  function takeActor(fallback){
    const match=aliases.find(entry=>rest.startsWith(entry.alias));
    if(match){
      if(aliases.some(entry=>entry.alias===match.alias&&entry.actor!==match.actor))
        throw Error('「'+match.alias+'」对应多名角色，请在图层中改名');
      rest=rest.slice(match.alias.length);
      return match.actor;
    }
    if(/^[他她]/.test(rest))rest=rest.slice(1);
    return fallback;
  }
  function duration(){
    const match=rest.match(/^(?:用时|用|耗时|持续|保持)?(\d+(?:\.\d+)?)秒/);
    if(!match)return;
    rest=rest.slice(match[0].length);
    const value=Number(match[1]);
    if(value<.2||value>300)throw Error('每段时长请输入 0.2 到 300 秒');
    return value;
  }
  // An explicit subject after a connector can disambiguate an omitted first subject.
  const first=takeActor(null);
  const repeated=rest.match(/^(?:找|去找|走向|走到|靠近).+?(?:[，,。；;、]|然后|接着|随后|再)+(.*)$/);
  const inferred=repeated&&aliases.find(e=>repeated[1].startsWith(e.alias));
  const actor=first||inferred?.actor||selected;
  if(!actor)throw Error('请先选中人物或在开头写明角色名');
  const labels=[...Object.entries(poses),['sit','坐下'],['squat','蹲下来'],['squat','蹲下去'],
    ['stand','站起来'],['stand','起身'],['raise','挥手'],['kick','踢腿'],['hold','停顿'],['hold','等待'],['hold','保持']]
    .sort((a,b)=>b[1].length-a[1].length);
  const steps=[];
  let target,move;
  while(rest){
    const clause=rest.replace(connectors,'');
    if(clause!==rest){
      rest=clause.replace(/^让/,'');
      const subject=takeActor(actor);
      if(subject!==actor)throw Error('请将不同角色的操作分开发送');
    }
    if(!rest)break;
    if(steps.length>30)throw Error('动作过多，请分段安排');
    let before=duration();
    const along=rest.match(routePrefix);
    if(along){
      rest=rest.slice(along[0].length);
      before??=duration();
    }
    const verb=verbs.find(v=>rest.startsWith(v));
    const hug=embraces.find(v=>rest.startsWith(v));
    if(along&&!verb&&!hug)throw Error('请在路线后写明目标，例如「根据路线去找小包」');
    if(verb||hug){
      rest=rest.slice((verb||hug).length);
      const next=takeActor(target);
      if(!next)throw Error('没找到「'+rest.slice(0,12)+'」对应的目标，请使用图层里的角色名');
      if(next===actor)throw Error(actor.name+' 不能把自己当作目标');
      if(target&&target!==next)throw Error('请先完成与'+target.name+'的互动，再安排另一个目标');
      target=next;
      const location=rest.match(/^的?(面前|身前|旁边|身边)/);
      if(location)rest=rest.slice(location[0].length);
      const seconds=before??duration();
      if(verb){
        if(steps.length)throw Error('当前支持先走位再表演，请把走位放在开头');
        move={along:!!along||!!move?.along,run:verb.startsWith('跑')||!!move?.run,
          front:['面前','身前'].includes(location?.[1])||!!move?.front,seconds:seconds??move?.seconds};
      }else{
        if(along)move={...move,along:true};
        steps.push({pose:'hug',seconds,label:'拥抱'+target.name});
      }
      continue;
    }
    const action=labels.find(([,label])=>rest.startsWith(label));
    if(!action)throw Error('暂时无法处理「'+rest.slice(0,16)+'」，请检查人物名称或动作');
    const [pose,label]=action;
    rest=rest.slice(label.length);
    steps.push({pose,label,seconds:before??duration()});
  }
  if(!move&&!steps.length)throw Error('请写明走位或姿势');
  return {actor,target,move,steps};
}

export function planApproach({actor,target,move={},steps},goal={point:target.pos,yaw:target.yaw||0}){
  const {along,run,front,seconds}=move;
  if(along&&actor.path.length<2)throw Error('请先为'+actor.name+'画一条路线');
  const path=along?(actor.drawnPath||actor.path).map(point=>[...point]):[[...actor.pos]];
  const [x,,z]=goal.point;
  const hugging=steps.some(s=>s.pose==='hug');
  const gap=(hugging ? (move.paired ? .43 : .57) : 1.05)*Math.max(actor.scale?.[0]||1,target.scale?.[0]||1);
  const distance=p=>Math.hypot(p[0]-x,p[2]-z);
  for(let i=1;i<path.length;i++){
    if(distance(path[i])<=gap){path.length=i;break;}
  }
  const last=path.at(-1);
  const bearing=Math.atan2(last[0]-x,last[2]-z);
  const angle=front||hugging?goal.yaw:bearing;
  const offset=(a,r)=>[x+Math.sin(a)*r,last[1],z+Math.cos(a)*r];
  const delta=Math.atan2(Math.sin(angle-bearing),Math.cos(angle-bearing));
  // Approach around the target rather than crossing through it from behind.
  if(Math.abs(delta)>.65){
    const count=Math.ceil(Math.abs(delta)/.45);
    for(let i=0;i<=count;i++)path.push(offset(bearing+delta*i/count,Math.max(.9,gap)));
  }
  const stop=offset(angle,gap);
  if(Math.hypot(path.at(-1)[0]-stop[0],path.at(-1)[2]-stop[2])>.001)path.push(stop);
  if(path.length===1)path.push([...path[0]]);
  const metres=path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-path[i][0],p[2]-path[i][2]),0);
  const length=seconds??Math.max(1,Math.round(metres/(run?3:1.3)*10)/10);
  return {path,seconds:length,begin:0,yaw:angle+Math.PI};
}

export function compileSteps(request,start,yaw){
  let previous='stand',crouched=false;
  return request.steps.map(({pose,label,seconds})=>{
    if(pose==='hold')pose=previous;
    if(pose==='squat'||pose==='lowHug')crouched=true;
    else if(pose!=='hug')crouched=false;
    if(pose==='hug')pose=crouched?'lowHug':'hug';
    const length=seconds??(pose==='squat'?1:1.5);
    const clip={id:crypto.randomUUID(),kind:'pose',start,length,from:0,to:1,label,color:'#466880',
      routeAction:!!request.target,pose:{pose},transition:{previous,yaw}};
    start+=length;
    previous=pose;
    return clip;
  });
}

// Older projects only identify a route sequence by its contiguous arrival actions.
export function keepIndependentClips(actor){
  let arrival=actor.begin+actor.seconds;
  return [...(actor.clips||[])].sort((a,b)=>a.start-b.start).filter(c=>{
    const linked=c.routeAction??(actor.path.length>1&&c.transition&&Math.abs(c.start-arrival)<.001);
    if(linked)arrival=c.start+c.length;
    return !linked;
  });
}

// Trust an explicit subject and target over a model paraphrase, including corrections.
export function verifyDirection(text,request,actors){
  const source=compact(text).replace(/^不是.+?(?:而是|，是|,是)/,'').split(/(?:而?不是|不要让|别让)/)[0];
  const names=actors.map(a=>({name:compact(a.name),actor:a})).filter(i=>i.name).sort((a,b)=>b.name.length-a.name.length);
  const subject=names.find(n=>source.replace(/^(?:请)?(?:让|叫)?/,'').startsWith(n.name));
  if(!subject)return;
  const verb=source.slice(source.indexOf(subject.name)+subject.name.length).match(/(?:去找|走向|走到|跑到|跑向|靠近|来到|找)(.+)/);
  if(!verb)return;
  const target=names.find(n=>verb[1].startsWith(n.name));
  if(target&&(subject.actor!==request.actor||target.actor!==request.target))
    throw Error('模型理解的走位与原句不一致，未执行。请指定'+subject.actor.name+'走向'+target.actor.name);
}
