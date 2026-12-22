import {lights,moves,compilePlan,cameraTag,retime,seconds} from './cinematography.js?v=20261219b';
import {frames,isFraming,isShoulder} from './framing-presets.js';
import {joins} from './transitions.js';

export const tagLabels={lighting:'光效',camera:'机位',actor:'角色',frame:'景别',move:'运镜',transition:'衔接',duration:'时长'};
const names=bank=>Object.values(bank).map(([name])=>name);
export const overlays=['缓慢推进','渐远拉镜','弧形环绕','反向环绕','俯拍','低机位'];
export function tagChoices(actors,cameras){
  return {actor:actors.map(a=>a.name),camera:cameras.map(c=>c.name),lighting:names(lights),
    frame:names(frames),move:[...names(moves).filter(n=>!names(frames).includes(n)),'低机位'],transition:names(joins)};
}
export function scanTags(text,choices){
  const options=Object.entries(choices).flatMap(([kind,list])=>list.map(name=>({kind,name})))
    .filter(t=>t.name).sort((a,b)=>b.name.length-a.name.length);
  const found=[];
  for(let at=text.indexOf('@');at>=0;at=text.indexOf('@',at+1)){
    const tail=text.slice(at+1);
    const duration=tail.match(/^\d+(?:\.\d+)?(?:s|秒)/i);
    const tag=duration?{kind:'duration',name:duration[0]}:options.find(t=>tail.startsWith(t.name));
    if(tag)found.push({...tag,at,end:at+1+tag.name.length});
  }
  return found;
}
const key=(bank,name)=>Object.keys(bank).find(id=>bank[id][0]===name);
// In a review, edit the text itself so copy, reset and resume always agree.
export function revisePromptTag(text,choices,tag,{kind,name}){
  const token=name?'@'+name:'';
  if(kind==='actor'&&tag?.name&&name&&name!==tag.name){
    return transform(text,choices,t=>t.kind!=='actor'?undefined:
      t.name===tag.name?name:t.name===name?tag.name:undefined);
  }
  if(tag?.name)return text.slice(0,tag.at)+token+text.slice(tag.end);
  if(kind==='duration'){
    const total=text.match(/@?\d+(?:\.\d+)?\s*(?:秒钟?|分钟|s)/i);
    if(total&&!/[-—–~～至到]\s*$/.test(text.slice(0,total.index)))
      return text.slice(0,total.index)+token+' '+text.slice(total.index+total[0].length).trimStart();
    return token+' '+text;
  }
  return text.trimEnd()+' '+token;
}
const ranges=/(\d+(?:\.\d+)?)\s*(?:秒|s)?\s*[-–—~～至到]\s*(\d+(?:\.\d+)?)\s*(?:秒|s)/gi;
export function actionText(s){
  return s.frame.replace(/\s*\d+mm/g,'').replace(ranges,
    (_,a,b)=>seconds(s.start+Number(a))+'–'+seconds(s.start+Number(b))+' 秒');
}
export function retimeShot(rows,index,length){
  const s=rows[index],ratio=length/(s.end-s.start);
  if(!Number.isFinite(length)||length<.2||length>600)throw Error('镜头时长应在 0.2 到 600 秒之间。');
  const frame=(s.frame||'').replace(ranges,(_,a,b)=>{
    const start=seconds(+a*ratio),end=seconds(+b*ratio);
    if(!Number.isFinite(end)||end-start<.2-1e-6)throw Error('调整后有动作短于 0.2 秒，请增加时长。');
    return start+'–'+end+'秒';
  });
  retime(rows,index,length);
  s.frame=frame;
}
export function formatStoryboard(plan){
  const camera=s=>plan.cameras.find(c=>c.id===s.cameraId).name;
  plan.text=plan.shots.map(s=>[
    cameraTag(camera(s),s.movement||'fixed',seconds(s.end-s.start)),s.frame,s.detail,
    s.lighting&&'@'+lights[s.lighting][0],s.joinStyle&&'@'+joins[s.joinStyle][0]
  ].filter(Boolean).join(' ')).join('\n');
  if(plan.intro)plan.text=plan.intro+'\n'+plan.text;
  plan.display=plan.shots.map((s,i)=>{
    const lens=Number(s.frame.match(/(\d{2,3})\s*(?:mm|毫米)/i)?.[1]);
    const focal=frames[s.movement]&&(lens>=18&&lens<=135?lens:frames[s.movement][1]);
    const shot=[camera(s),moves[s.movement||'fixed'][0],focal&&focal+'mm',s.detail.replace(/^@/,''),
      lights[s.lighting]?.[0],s.start?joins[s.joinStyle]?.[0]:'开场'].filter(Boolean).join(' · ');
    return [s.start+'–'+s.end+' 秒　'+shot,plan.purposes?.[i],actionText(s)].filter(Boolean).join('\n');
  }).join('\n\n');
  return plan;
}
function transform(text,choices,map){
  for(const tag of scanTags(text,choices).reverse()){
    const value=map(tag);
    if(value!==undefined)text=text.slice(0,tag.at)+(value?'@'+value:'')+text.slice(tag.end);
  }
  return text.trim();
}
// Derive a new snapshot before replacing anything the user can copy or write.
export function editStoryboard(plan,index,{kind,name,old,all=false},cameras,actors){
  const choices=tagChoices(actors,cameras);
  if(!plan.shots[index]||!Object.hasOwn(tagLabels,kind))throw Error('找不到这条分镜标签。');
  if(name&&kind!=='duration'&&!choices[kind].includes(name))throw Error('所选标签已不可用。');
  if(kind==='actor'&&old&&!choices.actor.includes(old))choices.actor.push(old);
  // Global tags have already been resolved onto each shot. Eliminate duplicate
  // text tags so a removed choice cannot return on the next parse.
  const clear=t=>['lighting','transition'].includes(t.kind)?'':undefined;
  const snapshot={intro:transform(plan.intro||'',choices,clear),rows:structuredClone(plan.shots),replaceIds:plan.replaceIds};
  const {rows}=snapshot;
  for(const [i,s] of rows.entries()){
    s.frame=transform(s.frame||'',choices,clear);
    s.detail=transform(s.detail||'',choices,clear);
    if(i!==index&&!all)continue;
    const strip=k=>{
      const remove=t=>t.kind===k?'':undefined;
      s.frame=transform(s.frame,choices,remove);
      s.detail=transform(s.detail,choices,remove);
    };
    if(kind==='duration'){
      retimeShot(rows,i,Number(name.replace(/(?:s|秒)$/i,'')));
    }else if(kind==='camera'){
      const selected=cameras.filter(c=>c.name===name);
      if(selected.length!==1)throw Error('请选择名称唯一的机位。');
      s.cameraId=selected[0].id;
    }else if(kind==='actor'){
      const replace=t=>t.kind==='actor'?(t.name===old?name:t.name===name&&old?old:undefined):undefined;
      if(old){
        const present=scanTags(s.frame+' '+s.detail,choices).some(t=>t.kind==='actor'&&t.name===old);
        if(!present)continue;
        s.frame=transform(s.frame,choices,replace);
        s.detail=transform(s.detail,choices,replace);
      }else if(!scanTags(s.frame,choices).some(t=>t.kind==='actor'&&t.name===name)){
        if(/直拳|勾拳|踢|扫堂腿|肘击/.test(s.frame)&&scanTags(s.frame,choices).filter(t=>t.kind==='actor').length>=2)
          throw Error('双人交手请点击已有角色进行替换。');
        s.frame=('@'+name+' '+s.frame).trim();
      }
    }else if(kind==='lighting'){
      s.lighting=key(lights,name);
    }else if(kind==='transition'){
      s.joinStyle=key(joins,name);
    }else if(kind==='frame'){
      const prior=moves[s.movement]?.[0];
      if(!isFraming(s.movement)&&overlays.includes(prior))s.detail=('@'+prior+' '+s.detail).trim();
      s.movement=key(frames,name);
    }else if(kind==='move'){
      strip('move');
      if(isFraming(s.movement)){
        if(name&&!overlays.includes(name))throw Error('该运镜不能叠加在景别上。');
        if(name)s.detail=('@'+name+' '+s.detail).trim();
      }else{
        if(name&&!key(moves,name))throw Error('第 '+(i+1)+' 镜需要先选景别才能使用该运镜。');
        s.movement=key(moves,name)||'fixed';
      }
    }
    if(isShoulder(s.movement)){
      if(new Set(scanTags(s.frame,choices).filter(t=>t.kind==='actor').map(t=>t.name)).size<2)
        throw Error('过肩构图需要两名角色。');
      if(kind==='frame')strip('move');
      if(kind==='move'&&name)throw Error('过肩镜头不支持叠加运镜。');
    }
  }
  const camera=id=>cameras.find(c=>c.id===id);
  const first=camera(rows[0].cameraId);
  if(!first)throw Error('原机位已移除，请先更换机位。');
  const next=compilePlan(snapshot,first,camera);
  next.modelName=plan.modelName;
  next.purposes=plan.purposes?.map((purpose,i)=>{
    if(i!==index&&!all)return purpose;
    // A generated explanation may name the previous role, camera or shot.
    return old&&purpose.includes(old)?'':purpose;
  });
  return {plan:formatStoryboard(next),snapshot};
}
