import {lights,moves,seconds} from '../cinematography.js?v=20261219b';
import {joins} from '../transitions.js';
import {frames,isFraming,isShoulder} from '../framing-presets.js';
import {portrait} from './skill-gallery.js?v=20261219b';
import {actionText,scanTags,tagChoices,tagLabels,overlays,revisePromptTag} from '../storyboard-tags.js';

const el=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
function chip(kind,label,click){
  const b=el('button',label);
  b.type='button';b.className='shot-tag';b.dataset.bank=kind;b.onclick=click;
  return b;
}
function picker(choices,kind,old,apply,{optional=false,multi=false,add=false,shot}={}){
  const box=el('dialog'),heading=el('strong'),options=el('div'),error=el('small'),tools=el('footer');
  box.className='tag-picker';box.setAttribute('aria-label','编辑分镜标签');
  options.className='tag-options';error.role='alert';
  const scope=el('label'),all=el('input');
  all.type='checkbox';scope.append(all,kind==='actor'?' 同时替换其他镜头中的该角色':' 应用到全部镜头');
  if(!multi||kind==='duration')scope.hidden=true;
  const done=name=>{
    try{apply({kind,name,old,all:all.checked});box.close();}
    catch(e){error.textContent=e.message;}
  };
  const cancel=chip('cancel','取消',()=>box.close());
  const remove=chip('remove','移除标签',()=>done(''));
  remove.hidden=!optional||!old;
  tools.append(remove,cancel);
  const tabs=el('nav');
  if(add)for(const [id,title] of Object.entries(tagLabels)){
    tabs.append(chip(id,title,()=>{kind=id;draw();}));
  }
  function draw(){
    options.replaceChildren();error.textContent='';
    heading.textContent=(old?'更换':'添加')+tagLabels[kind]+(old?' · @'+old:'');
    for(const tab of tabs.children)tab.ariaPressed=String(tab.dataset.bank===kind);
    const duration=kind==='duration';
    options.classList.toggle('tag-seconds',duration);
    if(duration){
      const input=el('input');input.type='number';input.required=true;input.min='.2';input.max='600';input.step='any';
      input.setAttribute('aria-label','时长（秒）');input.value=parseFloat(old)||5;
      const save=chip(kind,'确定',()=>{if(input.reportValidity())done(input.valueAsNumber+'s');});
      input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save.click();}};
      options.append(input,' 秒 ',save);queueMicrotask(()=>{input.focus();input.select();});return;
    }
    let list=choices[kind];
    if(kind==='move'&&shot)list=isFraming(shot.movement)?overlays:list.filter(n=>n!=='低机位');
    for(const name of list){
      const b=chip(kind,'@'+name,()=>done(name));
      b.ariaPressed=String(old===name);
      if(kind==='lighting'){
        const id=Object.keys(lights).find(k=>lights[k][0]===name);
        b.prepend(portrait(id));b.title=lights[id][1];
      }
      options.append(b);
    }
    if(!list.length)options.textContent='请先添加'+tagLabels[kind];
  }
  const hint=el('small',kind==='actor'&&old?'选择已有的另一角色会互换双方动作。':'');
  box.append(heading,tabs,options,hint,scope,error,tools);
  box.onkeydown=e=>e.stopPropagation();
  box.onclose=()=>box.remove();
  document.body.append(box);draw();box.showModal();
}

export function editFieldTag(field,actors,cameras,shot){
  if(field.selectionStart!==field.selectionEnd)return;
  const choices=tagChoices(actors,cameras);
  const tag=scanTags(field.value,choices).find(t=>field.selectionStart>=t.at&&field.selectionStart<t.end);
  if(!tag)return;
  picker(choices,tag.kind,tag.name,change=>{
    field.value=revisePromptTag(field.value,choices,tag,change);
    field.dispatchEvent(new Event('input',{bubbles:true}));
  },{optional:true,shot});
}
export function joinChip(row,render){
  const label=joins[row.joinStyle]?.[0];
  const b=chip('transition',label?'@'+label:'＋衔接',()=>picker(tagChoices([],[]),'transition',label,
    ({name})=>{row.joinStyle=Object.keys(joins).find(id=>joins[id][0]===name);render();},{optional:true}));
  return b;
}
// The review textarea remains the source of truth, including project reloads.
export function reviewTags(field,actors,cameras){
  const strip=el('div');strip.className='review-tags';
  const choices=()=>tagChoices(actors(),cameras());
  let editAt;
  field.addEventListener('click',()=>{
    if(field.selectionStart===field.selectionEnd)editAt?.(field.selectionStart);
  });
  function draw(){
    strip.replaceChildren();
    const text=field.value;
    const tags=scanTags(text,choices());
    function open(tag){
      if(field.readOnly)return;
      picker(choices(),tag?.kind||'lighting',tag?.name,({kind,name})=>{
        if(text!==field.value||field.readOnly)throw Error('提示词已变化，请重新选择。');
        field.value=revisePromptTag(text,choices(),tag,{kind,name});
        field.dispatchEvent(new Event('input',{bubbles:true}));
      },{add:!tag,optional:!!tag});
    }
    editAt=pos=>{
      const tag=tags.find(t=>pos>=t.at&&pos<t.end);
      if(tag)open(tag);
    };
    const seen=new Set();
    for(const tag of tags){
      if(tag.kind==='actor'&&seen.has(tag.name))continue;
      if(tag.kind==='actor')seen.add(tag.name);
      strip.append(chip(tag.kind,'@'+tag.name,()=>open(tag)));
    }
    const add=chip('add','＋ 添加标签',()=>open());
    strip.append(add);
    if(!tags.some(t=>t.kind==='lighting'))strip.append(chip('lighting','＋ 光效',()=>open({kind:'lighting'})));
  }
  return {strip,draw,light(){
    const names=new Set(scanTags(field.value,choices()).filter(t=>t.kind==='lighting').map(t=>t.name));
    return names.size===1?[...names][0]:undefined;
  }};
}

export function renderShotTags(container,plan,actors,cameras,update,written=false){
  const current=()=>tagChoices(actors(),cameras());
  const choices=current();
  container.replaceChildren();container.classList.add('tag-storyboard');
  const total=plan.shots.at(-1).end;
  container.append(el('strong','分镜 · '+total+' 秒 · '+plan.shots.length+' 镜'),
    el('small',(plan.modelName?plan.modelName+' · ':'')+(written?'已写入 · 点光效直接更新时间轴':'分镜草稿 · 点标签直接修改，写入后生效')));
  if(plan.intro)container.append(el('span',plan.intro));
  for(const [i,s] of plan.shots.entries()){
    const block=el('span'),tags=el('span');
    block.className='story-shot';tags.className='story-tags';
    block.append(el('b',s.start+'–'+s.end+' 秒'),tags);
    const pick=(kind,old,optional=false)=>{
      const b=chip(kind,old?'@'+old:'＋'+tagLabels[kind],()=>picker(current(),kind,old,
        change=>update(i,change),{multi:plan.shots.length>1,optional,shot:s}));
      b.title=(old?'更换':'添加')+tagLabels[kind];
      if(!old)b.classList.add('empty');
      return b;
    };
    const mode=s.movement||'fixed',framed=isFraming(mode);
    const camera=plan.cameras.find(c=>c.id===s.cameraId);
    const extras=scanTags(s.detail+' '+s.frame,choices);
    const overlay=extras.find(t=>t.kind==='move')?.name;
    tags.append(pick('camera',camera?.name),pick('frame',framed?moves[mode][0]:''),
      pick('duration',seconds(s.end-s.start)+'s'));
    if(!isShoulder(mode))tags.append(pick('move',framed?overlay:moves[mode][0],framed));
    tags.append(pick('lighting',lights[s.lighting]?.[0],true),pick('transition',joins[s.joinStyle]?.[0],true));
    const lens=s.frame.match(/(\d{2,3})\s*(?:mm|毫米)/i)?.[1]||frames[mode]?.[1];
    if(lens)tags.append(el('small',lens+'mm'));
    if(plan.purposes?.[i])block.append(el('small',plan.purposes[i]));
    const description=s.detail.replace(/@[^@\s，。；、]+/g,'').trim();
    const action=el('span'),text=[actionText(s),description].filter(Boolean).join(' · ');
    let offset=0;
    for(const t of scanTags(text,choices)){
      action.append(text.slice(offset,t.at));
      if(t.kind==='actor')action.append(pick(t.kind,t.name));
      else if(!['lighting','transition','move'].includes(t.kind))action.append(text.slice(t.at,t.end));
      offset=t.end;
    }
    action.append(text.slice(offset));
    if(new Set(extras.filter(t=>t.kind==='actor').map(t=>t.name)).size<2)tags.append(pick('actor',''));
    block.append(action);container.append(block);
  }
}
