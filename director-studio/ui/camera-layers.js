import {icon} from './icons.js?v=cinema1';
import {categoryOf,frames} from '../framing-presets.js';
import {lights,moves,seconds} from '../cinematography.js?v=20261219b';
import {clipsFor} from '../timeline/sequence.js?v=20261219a';

function node(tag,style,text){
  const el=document.createElement(tag);
  el.className=style;
  if(text!=null)el.textContent=text;
  return el;
}

export function cameraLayers(list,{selectCamera,locate,lookup,insertShot,changeMove,transferShot}){
  const picker=node('div','cam-picker');
  picker.popover='auto';document.body.append(picker);
  function durationField(length){
    const row=node('label','cam-seconds','时长');
    const input=node('input','');
    input.type='number';input.required=true;input.min='0.2';input.step='any';
    input.value=seconds(length);input.setAttribute('aria-label','运镜时长（秒）');
    row.append(input,'秒');picker.append(row);
    return input;
  }
  function editDuration(anchor,item,clip){
    picker.replaceChildren(node('strong','',item.name+' · '+(clip.duelCamera?clip.label:moves[clip.mode][0])));
    const input=durationField(clip.length);
    const apply=node('button','cam-apply','确定');
    apply.type='button';
    apply.onclick=()=>{
      if(!input.reportValidity())return;
      picker.hidePopover();
      changeMove(item,clip,clip.mode,input.valueAsNumber);
    };
    input.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();e.stopPropagation();apply.click();}
    };
    picker.append(apply);showPicker(anchor);input.focus();input.select();
  }
  picker.onkeydown=e=>{
    if(e.key==='Escape'){e.stopPropagation();e.preventDefault();picker.hidePopover();}
  };
  function moveTo(item,clip,id){
    if(!transferShot(item,clip,id))return;
    // Transferring rebuilds the tree. Reveal the new card, even in a folded layer.
    const dest=entries.find(entry=>entry.id===id);
    folded.delete(id);dest.sync();
    dest.clips.get(clip.id)?.scrollIntoView({block:'nearest'});
  }
  function chooseCamera(anchor,item,clip){
    picker.replaceChildren(node('strong','','切换机位 · '+seconds(clip.start)+'–'+seconds(clip.start+clip.length)+' 秒'));
    for(const {id} of entries){
      const camera=lookup(id);
      const status=id===item.id?'当前':camera.locked?'已锁定':camera.hidden?'已隐藏':'';
      const option=node('button','',camera.name+(status?' · '+status:''));
      option.type='button';option.disabled=!!status;
      option.ariaPressed=String(id===item.id);
      option.onclick=()=>{
        picker.hidePopover();
        moveTo(item,clip,id);
      };
      picker.append(option);
    }
    showPicker(anchor);
  }
  function chooseMove(anchor,item,clip){
    picker.replaceChildren(node('strong','',item.name+(clip?' · 替换运镜':' · 添加运镜')));
    const length=clip?null:durationField(2);
    let last;
    for(const [mode,[name]] of Object.entries(moves)){
      const group=categoryOf(mode);
      if(group!==last)picker.append(node('strong','',group));
      last=group;
      const option=node('button','',name);
      if(frames[mode])option.title=frames[mode][1]+' mm · '+frames[mode][4];
      option.type='button';option.ariaPressed=String(mode===clip?.mode);
      option.onclick=()=>{
        if(length&&!length.reportValidity())return;
        picker.hidePopover();changeMove(item,clip,mode,length?.valueAsNumber);
      };
      picker.append(option);
    }
    showPicker(anchor);
  }
  function showPicker(anchor){
    picker.showPopover();
    const rect=anchor.getBoundingClientRect();
    picker.style.left=Math.max(6,Math.min(rect.left,innerWidth-picker.offsetWidth-6))+'px';
    picker.style.top=Math.max(6,Math.min(rect.bottom+5,innerHeight-picker.offsetHeight-6))+'px';
  }
  const folded=new Set();
  const form=document.getElementById('command');
  const dialogue=document.getElementById('dialogue');
  let dragging,hovered;
  function highlightDrop(group){
    if(hovered===group)return;
    hovered?.classList.remove('cam-drop');
    hovered=group;
    hovered?.classList.add('cam-drop');
  }
  function finishDrag(){
    dragging=null;highlightDrop(null);
    form.classList.remove('shot-drop');
    dialogue.classList.remove('shot-drop');
  }
  function dropZone(event){
    if(!dragging)return;
    const zone=dialogue.hidden?form:dialogue;
    const inside=zone.contains(event.target);
    zone.classList.toggle('shot-drop',inside);
    const group=event.target.closest('.cam-layer');
    const dest=group&&entries.find(entry=>entry.group===group);
    const camera=dest&&lookup(dest.id);
    const source=lookup(dragging.cameraId);
    const canMove=camera&&source&&camera!==source&&!source.locked&&!camera.locked&&!camera.hidden;
    highlightDrop(canMove?group:null);
    if(!inside&&!canMove)return;
    event.preventDefault();
    event.dataTransfer.dropEffect=inside?'copy':'move';
    if(event.type!=='drop')return;
    const shot=dragging;
    finishDrag();
    if(inside)return insertShot(shot);
    const clip=source.clips?.find(c=>c.kind==='camera'&&c.id===shot.id);
    if(clip)moveTo(source,clip,camera.id);
  }
  document.addEventListener('dragover',dropZone);
  document.addEventListener('drop',dropZone);
  document.addEventListener('dragend',finishDrag);
  function shotCard(item,c){
    const card=node('div','cam-clip');
    card.draggable=true;
    const shot={id:c.id,cameraId:item.id,mode:c.mode,length:c.length};
    const chain=node('span','cam-caption');
    for(const [kind,value] of [['camera',item.name],['movement',c.duelCamera?c.label:moves[c.mode][0]],['duration',seconds(c.length)+'s']]){
      const tag=node('button','shot-tag','@'+value);
      tag.type='button';tag.disabled=!!item.locked;
      tag.title={camera:'点击切换机位',movement:'点击替换运镜',duration:'点击修改时长'}[kind];
      const action={camera:chooseCamera,movement:chooseMove,duration:editDuration}[kind];
      tag.onclick=()=>action(tag,item,c);
      tag.dataset.bank=kind;chain.append(tag);
    }
    card.append(chain);
    card.title=chain.textContent+' · 拖到其他机位移动，或拖入聊天窗编辑';
    card.ondragstart=e=>{
      dragging=shot;
      e.dataTransfer.effectAllowed='copyMove';
      e.dataTransfer.setData('application/x-director-shot',chain.textContent);
    };
    return card;
  }
  let entries=[],lastCamera,lastClip;
  function update(camera,clip){
    if(lastCamera===camera?.id&&lastClip===clip?.id)return;
    lastCamera=camera?.id;lastClip=clip?.id;
    for(const entry of entries){
      const live=entry.id===lastCamera;
      entry.group.toggleAttribute('data-live',live);
      for(const [id,button] of entry.clips)button.toggleAttribute('data-live',live&&id===lastClip);
    }
  }
  function mark(id){
    for(const entry of entries)entry.select.ariaPressed=String(entry.id===id);
  }
  function settings(item){
    const parts=[Math.round(item.focal)+' mm',lookup(item.aim)?.name||'固定方向'];
    if(item.stabilization)parts.push(item.stabilization===2?'强防抖':'标准防抖');
    if(item.path.length>1)parts.push('移动路径');
    if(item.locked)parts.push('已锁定');
    if(item.hidden)parts.push('已隐藏');
    return parts.join(' · ');
  }
  function render(items,selected,selection){
    entries=[];lastCamera=lastClip=null;
    const tree=document.createDocumentFragment();
    for(const item of items.filter(i=>i.type==='camera')){
      const group=node('section','cam-layer');
      group.dataset.cameraId=item.id;
      const head=node('div','cam-head');
      const fold=node('button','cam-fold','›');
      const select=node('button','cam-select');
      const name=node('span','cam-name',item.name);
      name.title=item.name+' · 右键编辑路径或设置防抖';
      select.append(icon('camera'),name,node('small','cam-live','出画'));
      select.title='选择'+item.name+'并打开机位设置 · 右键编辑路径';
      select.onclick=()=>selectCamera(item.id);
      const content=node('div','cam-content');
      const meta=node('div','cam-meta',settings(item));
      content.append(meta);
      const sync=()=>{
        content.hidden=folded.has(item.id);
        fold.ariaExpanded=String(!content.hidden);
        fold.setAttribute('aria-label',(content.hidden?'展开':'收起')+item.name);
      };
      fold.onclick=()=>{if(content.hidden)folded.delete(item.id);else folded.add(item.id);sync();};
      sync();
      const add=node('button','cam-add','＋');
      add.type='button';add.disabled=!!item.locked;
      add.title='为'+item.name+'添加运镜';add.setAttribute('aria-label',add.title);
      add.onclick=()=>{folded.delete(item.id);sync();chooseMove(add,item);};
      head.append(fold,select,add);
      const clips=new Map();
      for(const c of clipsFor(item).sort((a,b)=>a.start-b.start)){
        const canCopy=c.kind==='camera'&&Object.hasOwn(moves,c.mode);
        const button=canCopy?shotCard(item,c):node('div','cam-clip',c.label||'移动路线');
        const range=seconds(c.start)+'–'+seconds(c.start+c.length)+' 秒';
        const footer=node('span','cam-caption');
        footer.append(node('small','cam-range',range));
        if(lights[c.lighting])footer.append(node('small','cam-lighting',lights[c.lighting][0]));
        if(canCopy)footer.append(node('small','cam-grip','⠿ 拖动'));
        button.append(footer);
        if(c.frame||c.detail)button.append(node('small','cam-frame',[c.frame,c.detail].filter(Boolean).join(' · ')));
        button.toggleAttribute('data-selected',selection?.owner===item.id&&selection.id===c.id);
        clips.set(c.id,button);content.append(button);
      }
      if(!clips.size)content.append(node('small','cam-frame','暂无运镜'));
      if(item.keys.length){
        const keys=node('div','cam-keys','关键帧');
        for(const key of item.keys){
          const jump=node('button','',seconds(key.time)+'s');
          jump.title=Math.round(key.focal)+' mm · '+key.pos.map(v=>v.toFixed(2)).join(', ');
          jump.onclick=()=>locate(item.id,key.time);
          keys.append(jump);
        }
        content.append(keys);
      }
      group.append(head,content);tree.append(group);
      entries.push({id:item.id,group,select,meta,clips,sync});
    }
    list.replaceChildren(tree);
    mark(selected);
  }
  return {render,mark,update,refresh(item){
    const entry=entries.find(e=>e.id===item.id);
    if(entry)entry.meta.textContent=settings(item);
  }};
}
