import {inlinePrompt} from './ui/inline-prompt.js?v=20261219b';
import {mentions} from './ui/mentions.js?v=20261219b';
import {skillGallery} from './ui/skill-gallery.js?v=20261219b';
import {categoryOf,frames} from './framing-presets.js';
import {joins,joinPrompt,readJoin} from './transitions.js';
import {compileStoryboard} from './director-plan.js';
import {editStoryboard,retimeShot} from './storyboard-tags.js';
import {renderShotTags,editFieldTag,joinChip} from './ui/plan-tags.js';
import {placementText} from './timeline/placement.js';
import {lightIndex} from './timeline/shot-lighting.js';
import {banks,labels,compilePlan,cameraTag,parseCameraTags,seconds} from './cinematography.js?v=20261219b';
const $=id=>document.getElementById(id);
const tagBanks={...banks,transition:joins};
function button(text,click,kind){
  const b=document.createElement('button');
  b.type='button';b.textContent=text;b.onclick=click;
  if(kind)b.dataset.bank=kind;
  return b;
}
export function highlight(line,text,actors=[]){
  function tag(value,kind){
    const node=document.createElement('span');node.dataset.bank=kind;node.className='shot-tag';node.textContent=value;line.append(node);
  }
  const pattern=/@([^@\n]+?)@([^@\n]+?)@(\d+(?:\.\d+)?)s|@[^@\s，。；、：]+/g;
  let offset=0;
  for(const match of text.matchAll(pattern)){
    line.append(text.slice(offset,match.index));
    if(match[1]){
      tag('@'+match[1],'camera');tag('@'+match[2],'movement');tag('@'+match[3]+'s','duration');
    }else{
      const kind=Object.keys(tagBanks).find(k=>Object.values(tagBanks[k]).some(([label])=>match[0]==='@'+label));
      const actor=actors.find(a=>match[0].startsWith('@'+a.name));
      if(kind)tag(match[0],kind);
      else if(actor){tag('@'+actor.name,'actor');line.append(match[0].slice(actor.name.length+1));}
      else line.append(match[0]);
    }
    offset=match.index+match[0].length;
  }
  line.append(text.slice(offset));
}
export function shotEditor({showPanel,camera,cameras,actors,addCamera,moveCamera,applyPlan,updateShots,updateLighting,matchWritten,previewWritten,timelineJoin,timeline,backdrop,notify}){
  const input=$('prompt'),menu=$('skill-menu'),editor=$('shot-editor'),rows=$('shot-rows'),search=$('skill-search');
  const gallery=skillGallery($('skill-options'));
  const blank=()=>({rows:[]});
  let draft=blank(),target=draft,bank,replaceMove=false;
  function nextMove(){
    return bank==='movement'&&!replaceMove&&(target===draft||target.movement);
  }
  function hideMenu(){
    menu.hidden=true;$('skill-add').ariaExpanded='false';
  }
  function open(kind,row){
    target=row;hideMenu();showPanel(kind);replaceMove=kind==='movement'&&row!==draft;scope();
  }
  function scope(){
    if(bank==='movement'&&category==='镜头衔接'){
      $('skill-scope').textContent=joinTarget.value==='timeline'?'点击应用到时间轴的全部切点，可撤销':'点击应用到整段，空白草稿会填入两段示例';
      return;
    }
    if(target===draft&&!draft.rows.length){
      $('skill-scope').textContent='点击插入到输入框光标处';return;
    }
    if(nextMove()){
      const start=draft.rows.at(-1)?.end||0;
      $('skill-scope').textContent='悬停预览 · 从 '+start+' 秒接入下一段';
      return;
    }
    const n=draft.rows.indexOf(target);
    $('skill-scope').textContent=n<0?(bank==='lighting'?'同一人物对比 · 点击 @ 到整段':'悬停预览 · 点击 @ 到整段'):'引用到第 '+(n+1)+' 段 · '+target.start+'–'+target.end+' 秒';
  }
  const categories=$('move-categories'),mix=$('frame-motion'),joinTarget=$('join-target');
  joinTarget.onchange=drawOptions;
  function applyJoin(id){
    if(category==='镜头衔接'&&joinTarget.value==='timeline'){
      timelineJoin(id);drawOptions();return;
    }
    let text=input.value;
    const selected=readJoin(text.match(/^\s*@[^@\s]+/)?.[0]);
    if(!draft.rows.length&&!text.trim()){
      const name=camera().name,actor=actors()[0];
      text=actor?'@'+name+'@全景@4s @弧形环绕\n@'+name+'@近景@3s @'+actor.name:
        '@'+name+'@弧形环绕@4s\n@'+name+'@俯拍@3s';
    }
    input.value=joinPrompt(text,selected===id?null:id);
    for(const row of draft.rows)delete row.joinStyle;
    before=0;paint();
    input.setSelectionRange(input.value.length,input.value.length);
    if(matchMedia('(max-width:1120px)').matches)showPanel(null);
    input.focus();
    if(banks[bank])drawOptions();
  }
  const overlays=['push','pull','orbit','reverse','overhead'].map(id=>'@'+banks.movement[id][0]);
  for(const tag of overlays)mix.append(new Option(tag.slice(1),tag));
  mix.onchange=drawOptions;
  let category='全部';
  for(const name of ['全部','景别','运镜','对话构图','镜头衔接']){
    const b=button(name,()=>{
      category=name;search.value='';joinTarget.value='draft';drawOptions();
    });
    categories.append(b);
  }
  function drawOptions(){
    const box=$('skill-options');
    gallery.stop();box.replaceChildren();scope();
    $('frame-mix').hidden=bank!=='movement'||category!=='景别';
    $('join-scope').hidden=bank!=='movement'||category!=='镜头衔接';
    for(const b of categories.children)b.ariaPressed=String(b.textContent===category);
    const query=search.value.trim().toLowerCase().replace('伦伯朗','伦勃朗').replace(/\s*mm/,' mm');
    let last;
    const galleryItems=bank==='movement'?{...banks.movement,...joins}:banks[bank];
    const join=bank==='movement'&&(joinTarget.value==='timeline'?timelineJoin():readJoin(input.value));
    for(const [id,[name,description]] of Object.entries(galleryItems)){
      const transition=bank==='movement'&&Object.hasOwn(joins,id);
      const section=transition?'镜头衔接':bank==='movement'?categoryOf(id):'';
      if(section&&category!=='全部'&&category!==section)continue;
      if(!(section+name+description+id).toLowerCase().includes(query))continue;
      if(section&&section!==last){
        const heading=document.createElement('h3');
        heading.textContent=section;box.append(heading);last=section;
      }
      const overlay=section==='景别'&&category==='景别'?mix.value:'';
      const b=button(name,()=>{
        if(transition)return applyJoin(id);
        if(target===draft&&!draft.rows.length){
          insertInline(bank,name,null,overlay);
          if(matchMedia('(max-width:1120px)').matches)showPanel(null);
          input.focus();return;
        }
        if(bank==='movement'){
          if(nextMove())target=appendRow();
          if(target.movement!==id){delete target.from;delete target.to;}
          if(categoryOf(target.movement)==='景别'||section==='景别'){
            let detail=target.detail||'';
            for(const tag of overlays)detail=detail.replaceAll(tag,'');
            target.detail=[overlay,detail.trim()].filter(Boolean).join(' ');
          }
          replaceMove=false;
        }
        target[bank]=id;render();drawOptions();
        if(matchMedia('(max-width:1120px)').matches)showPanel(null);
        if(target===draft)input.focus();
        else rows.children[draft.rows.indexOf(target)]?.scrollIntoView({block:'nearest'});
      },bank);
      b.ariaPressed=String(transition?join===id:target[bank]===id);
      gallery.decorate(b,bank,id,name,description,overlay);
      if(transition){
        const note=document.createElement('small');note.className='join-description';
        note.textContent=description;b.append(note);
      }
      if(section&&frames[id]){
        const lens=document.createElement('small');lens.textContent=frames[id][1]+' mm';
        b.querySelector('.skill-art').append(lens);
      }
      box.append(b);
    }
    if(!box.childElementCount)box.textContent='没有匹配的预设';
  }
  function panel(kind){
    gallery.stop();bank=kind;replaceMove=false;
    categories.hidden=kind!=='movement';category='全部';mix.value='';
    $('frame-mix').hidden=$('join-scope').hidden=true;joinTarget.value='draft';
    $('skill-panel').hidden=!banks[kind];
    if(!banks[kind])return;
    if($('stage').classList.contains('filming'))$('director').click();
    search.value='';search.placeholder=kind==='movement'?'搜索景别、运镜、构图或衔接':'搜索'+labels[kind];drawOptions();
  }
  search.oninput=drawOptions;
  function tags(box,row,kind='lighting'){
    const items=banks[kind];
    const preset=items[row[kind]];
    const group=document.createElement('span');group.className='shot-tag';group.dataset.bank=kind;
    const pick=button(preset?'@'+preset[0]:'＋'+labels[kind],()=>open(kind,row));
    pick.title=preset?preset[1]+' · 点击替换':'为'+(row===draft?'整段':'本段')+'添加'+labels[kind];
    group.append(pick);
    if(preset&&kind==='lighting'){
      const remove=button('×',()=>{delete row[kind];render();if(banks[bank])drawOptions();});
      remove.setAttribute('aria-label','移除'+preset[0]);group.append(remove);
    }else if(!preset)group.classList.add('empty');
    box.append(group);
  }
  function cameraChip(row,index){
    const group=document.createElement('label');group.className='shot-tag camera-chip';group.dataset.bank='camera';
    const select=document.createElement('select');select.setAttribute('aria-label','第'+(index+1)+'段机位');
    const options=cameras(),current=options.find(c=>c.id===row.cameraId);
    const label=document.createElement('span');label.textContent='@'+(current?.name||'选择机位');group.append(label);
    for(const c of options)select.add(new Option(c.name,c.id));
    select.add(new Option('＋ 取当前视角新建机位',''));
    select.value=row.cameraId;
    select.onchange=()=>{
      row.cameraId=select.value||addCamera();target=row;
      render();rows.children[index]?.scrollIntoView({block:'nearest'});
      if(banks[bank])scope();
    };
    group.title='仅切换这一段的机位';group.append(select);return group;
  }
  function durationChip(row,index){
    const group=document.createElement('span');group.className='shot-tag';group.dataset.bank='duration';
    const edit=document.createElement('input');edit.type='number';edit.min='.2';edit.step='any';edit.hidden=true;
    edit.setAttribute('aria-label','第'+(index+1)+'段时长（秒）');
    const label=button('@'+seconds(row.end-row.start)+'s',()=>{
      edit.value=seconds(row.end-row.start);label.hidden=true;edit.hidden=false;edit.focus();edit.select();
    });
    label.title='修改时长，后续片段自动顺延';
    edit.onkeydown=e=>{
      if(e.key==='Enter'||e.key==='Escape'){
        e.preventDefault();e.stopPropagation();
        if(e.key==='Escape')edit.value=seconds(row.end-row.start);
        edit.blur();
      }
    };
    edit.onblur=()=>{
      edit.hidden=true;label.hidden=false;
      try{retimeShot(draft.rows,index,edit.valueAsNumber);}catch(error){notify(error.message);}
      syncTimes();
    };
    group.append(label,edit);return group;
  }
  function syncTimes(){
    draft.rows.forEach((row,i)=>{
      const line=rows.children[i];
      line.querySelector('[aria-label="开始秒数"]').value=row.start;
      line.querySelector('[aria-label="结束秒数"]').value=row.end;
      line.querySelector('[aria-label="分段画面"]').value=row.frame||'';
      line.querySelector('[data-bank=duration] button').textContent='@'+seconds(row.end-row.start)+'s';
    });
    if(banks[bank])scope();
  }
  function insertInline(kind,name,step,overlay=''){
    const defaults='@固定镜头@5s';
    const prefix=kind==='movement'&&!step?'@'+camera().name:'';
    const suffix=kind==='camera'?defaults:kind==='movement'?'@5s':' ';
    const start=input.selectionStart-(step?.suffix?.length||0);
    input.setRangeText(prefix+'@'+name+suffix+(overlay?' '+overlay+' ':''),start,input.selectionEnd,'end');
    paint();
    if(kind==='camera'||kind==='movement'){
      return {input,kind:kind==='camera'?'movement':'duration',title:name,suffix};
    }
  }
  const fields=new WeakMap();
  const {bind,edit}=mentions({actors,cameras,banks:tagBanks,pick(el,{kind,id,name},step){
    hideMenu();
    if(kind==='transition'){
      el.setRangeText('@'+name+' ',el.selectionStart,el.selectionEnd,'end');
      el.dispatchEvent(new Event('input',{bubbles:true}));return;
    }
    if(el===input&&!draft.rows.length)return insertInline(kind,name,step);
    const local=fields.get(el),pos=el.selectionStart;
    let row=step?.row||local?.row||draft;
    if(kind==='camera'){
      if(row===draft)row=appendRow();
      row.cameraId=id;
      row.movement||='fixed';
    }else if(kind==='duration'){
      retimeShot(draft.rows,draft.rows.indexOf(row),id);
    }else{
      if(kind==='movement'){
        if(row===draft)row=appendRow();
        if(row.movement!==id){delete row.from;delete row.to;}
      }
      row[kind]=id;
    }
    render();
    const line=rows.children[draft.rows.indexOf(row)];
    const dest=local?line.children[local.key==='frame'?1:2]:input;
    dest.focus();dest.setSelectionRange(pos,pos);
    line?.scrollIntoView({block:'nearest'});
    if(kind==='camera'||kind==='movement'){
      return {input:dest,row,kind:kind==='camera'?'movement':'duration',
        title:kind==='camera'?cameras().find(c=>c.id===id).name:banks.movement[id][0]};
    }
  }});
  // Anchor each dragged clip to its first @, independently of its editable label.
  const send=$('command').querySelector('[type=submit]');
  function syncSend(){
    const linked=links.length||draft.rows.some(row=>row.source);
    send.title=linked?'发送并更新原片段（Enter）':'发送（Enter）';
    send.textContent=linked?'同步':'↑';
    send.toggleAttribute('data-linked',!!linked);
  }
  const repaint=inlinePrompt(input,{actors,cameras,banks:tagBanks,edit:(el,kind,start,end)=>edit(el,kind,start,end,paint)});
  let previous=input.value,links=[],before;
  input.addEventListener('beforeinput',()=>{before=input.selectionStart;});
  function paint(){
    const text=input.value;
    if(text!==previous&&links.length){
      let left=0,right=0;
      while(left<(before??Infinity)&&left<text.length&&previous[left]===text[left])left++;
      while(right<Math.min(previous.length,text.length)-left&&previous.at(-1-right)===text.at(-1-right))right++;
      links=links.filter(link=>{
        if(link.at<left)return true;
        if(link.at<previous.length-right)return false;
        link.at+=text.length-previous.length;
        return true;
      });
    }
    before=undefined;previous=text;repaint();syncSend();
  }
  input.addEventListener('input',paint,true);
  bind(input);
  function field(row,key,label,placeholder){
    const el=document.createElement('input');
    el.setAttribute('aria-label',label);el.placeholder=placeholder;
    if(key==='start'||key==='end'){el.type='number';el.min='0';el.step='any';}
    el.value=row[key]??'';
    el.onfocus=()=>{target=row;replaceMove=false;if(banks[bank])drawOptions();};
    el.oninput=()=>{row[key]=el.value;if(banks[bank])scope();};
    if(el.type==='number')el.onchange=syncTimes;
    else{
      fields.set(el,{row,key});bind(el);
      el.onclick=()=>editFieldTag(el,actors(),cameras(),row);
    }
    return el;
  }
  function render(){
    syncSend();
    editor.hidden=!(draft.lighting||draft.movement||draft.rows.length);
    const global=$('global-tags');
    global.replaceChildren('整段');tags(global,draft);
    if(!draft.rows.length)tags(global,draft,'movement');
    rows.replaceChildren();
    draft.rows.forEach((row,i)=>{
      const line=document.createElement('div');line.className='shot-row';
      const top=document.createElement('div');top.className='shot-time';
      top.append(field(row,'start','开始秒数','0'),'–',field(row,'end','结束秒数','3'),'秒');
      const chain=document.createElement('span');chain.className='camera-chain';
      chain.append(cameraChip(row,i));tags(chain,row,'movement');chain.append(durationChip(row,i));
      top.prepend(chain);tags(top,row);
      top.append(joinChip(row,render));
      const remove=button('×',()=>{
        const gap=row.end-row.start;
        draft.rows.splice(i,1);
        if(gap>0)for(const next of draft.rows.slice(i)){
          next.start=seconds(next.start-gap);next.end=seconds(next.end-gap);
        }
        target=draft;replaceMove=false;render();if(banks[bank])drawOptions();
      });
      remove.setAttribute('aria-label','删除第'+(i+1)+'段');top.append(remove);
      line.append(top,field(row,'frame','分段画面','画面 · 人物回头看向窗外'),field(row,'detail','分段运镜','运镜 · 缓慢推进，最后停半秒'));
      rows.append(line);
    });
  }
  function restore(snapshot){
    if((input.value||!editor.hidden)&&!confirm('用这份分镜替换当前草稿？'))return false;
    links=[];draft=structuredClone(snapshot);target=draft;input.value=draft.intro;paint();
    render();input.focus();
    return true;
  }
  function appendRow(){
    const start=Number(draft.rows.at(-1)?.end)||0;
    const row={cameraId:draft.rows.at(-1)?.cameraId??camera().id,start,end:seconds(start+5)};
    draft.rows.push(row);return row;
  }
  function insertShot({cameraId,mode,length,id}){
    const source={cameraId,id};
    const same=entry=>entry.source?.id===id&&entry.source.cameraId===cameraId;
    if(links.some(same)||draft.rows.some(same))return notify('该片段已在草稿中，请直接点标签修改。');
    const owner=cameras().find(c=>c.id===cameraId);
    if(!owner)return notify('机位已移除，请重新选择。');
    hideMenu();$('suggestions').hidden=true;
    if(draft.rows.length){
      target=appendRow();
      Object.assign(target,{source,cameraId,movement:mode,end:seconds(target.start+length)});
      render();rows.lastChild.children[1].focus();
      return;
    }
    const gap=input.value&&!/\s$/.test(input.value)?' ':'';
    const end=input.value.length;
    input.setRangeText(gap+cameraTag(owner.name,mode,length)+' ',end,end,'end');
    paint();links.push({at:end+gap.length,source});syncSend();
    input.focus();input.scrollTop=input.scrollHeight;
  }
  function addRow(){
    hideMenu();
    if(!draft.rows.length){
      try{
        const typed=parseLinkedTags();
        if(typed){links=[];Object.assign(draft,typed);input.value=typed.intro;paint();}
      }catch(error){return notify(error.message);}
    }
    target=appendRow();render();rows.lastChild.children[1].focus();
  }
  $('new-range').onclick=$('shot-add').onclick=addRow;
  $('move-camera').onclick=$('shot-camera').onclick=()=>{hideMenu();moveCamera(target.cameraId??draft.rows[0]?.cameraId);};
  $('skill-add').onclick=()=>{
    $('suggestions').hidden=true;menu.hidden=!menu.hidden;$('skill-add').ariaExpanded=String(!menu.hidden);
  };
  for(const b of menu.querySelectorAll('[data-bank]'))b.onclick=()=>open(b.dataset.bank,b.dataset.bank==='movement'&&target.movement?draft:target);
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#skill-menu,#skill-add'))hideMenu();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hideMenu();});
  input.onfocus=()=>{target=draft;replaceMove=false;if(banks[bank])drawOptions();};
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();$('command').requestSubmit();}
  };
  new ResizeObserver(()=>{
    $('stage').style.setProperty('--composer',$('command').offsetHeight+'px');
  }).observe($('command'));
  function output(log,plan,snapshot,written=null){
    const bar=document.createElement('div');bar.className='shot-result';bar.shot={plan,snapshot,written};
    const turn=log.lastElementChild,line=turn?.querySelector('p');
    bar.editLight=request=>changeTag(lightIndex(request,plan.shots.length),{kind:'lighting',...request});
    function drawTags(){
      if(!line||!plan.shots?.length)return;
      turn.sourceText=plan.display||plan.text;
      renderShotTags(line,plan,actors,cameras,changeTag,!!bar.shot.written);
    }
    function changeTag(index,change){
      const offset=line.querySelectorAll('.story-shot')[index].getBoundingClientRect().top;
      const result=editStoryboard(plan,index,change,cameras().map(c=>camera(c.id)),actors());
      const sync=change.kind==='lighting'&&bar.shot.written;
      const note=sync?updateLighting({...change,number:index+1},sync):
        (change.all?'全部分镜':'第 '+(index+1)+' 镜')+'草稿已更新'+
        (change.kind==='lighting'?'为'+(change.name||'场景原光'):'')+'，写入时间轴后生效。';
      plan=result.plan;snapshot=result.snapshot;bar.shot={...result,written:sync||null};
      copy.textContent='复制提示词';status.textContent=note;status.style.color='#a3e0be';
      if(!sync){
        bar.querySelector('.replay-plan')?.replaceWith(commit);
        choose();
      }
      drawTags();notify(note);
      log.scrollTop+=line.querySelectorAll('.story-shot')[index].getBoundingClientRect().top-offset;
      return note;
    }
    const copy=button('复制提示词',async()=>{
      try{await navigator.clipboard.writeText(plan.text);copy.textContent='已复制';}
      catch{window.prompt('复制分镜提示词',plan.text);}
    });
    const edit=button('重新编辑',()=>restore(snapshot));
    const commit=button('写入时间轴',()=>write());
    const choices=document.createElement('section');choices.className='placement';
    const status=document.createElement('div');status.className='placement-error';status.role='alert';
    function choose(){
      const info=timeline();
      choices.replaceChildren();
      choices.hidden=!!plan.replaceIds?.length||!info.count;
      commit.hidden=!choices.hidden;
      if(choices.hidden)return;
      const {length,end,total}=placementText(plan,info);
      const heading=document.createElement('strong');
      heading.textContent='已有 '+end+' 秒，如何写入这 '+length+' 秒？';
      const append=button('衔接时间轴',()=>write({...info,mode:'append'}));
      const replace=button('覆盖时间轴',()=>{
        const confirm=button('确认覆盖',()=>write({...info,mode:'replace'}));
        const cancel=button('返回',choose);
        heading.textContent='将替换所有原镜头、动作、路径和机位关键帧。保留场景、人物与机位，可撤销。';
        choices.replaceChildren(heading,cancel,confirm);log.scrollTop=log.scrollHeight;
      });
      const note=document.createElement('small');
      note.textContent='衔接会保留原内容，从 '+end+' 秒开始，共 '+total+' 秒。覆盖从 0 秒重排。';
      choices.append(heading,note,replace,append);
    }
    function showReplay(){
      choices.hidden=true;
      const play=button('播放预演',()=>{
        try{previewWritten(bar.shot.written);}catch(error){status.style.color='';status.textContent=error.message;}
      });
      play.className='replay-plan';commit.replaceWith(play);
    }
    bar.refreshLighting=items=>{
      if(!bar.shot.written)return;
      const refs=bar.shot.written;
      for(const [index,ref] of refs.entries()){
        const clip=items.find(item=>item.id===ref.cameraId)?.clips?.find(c=>c.id===ref.ids[0]);
        if(!clip){
          bar.shot.written=null;
          bar.querySelector('.replay-plan')?.replaceWith(commit);
          choose();break;
        }
        if(plan.shots[index].lighting===clip.lighting)continue;
        const result=editStoryboard(plan,index,{kind:'lighting',name:banks.lighting[clip.lighting]?.[0]||''},plan.cameras,actors());
        plan=result.plan;snapshot=result.snapshot;bar.shot={...result,written:refs};
      }
      status.textContent='';copy.textContent='复制提示词';drawTags();
    };
    function write(placement){
      status.textContent='';
      if(!placement&&!plan.replaceIds?.length&&timeline().count){choose();log.scrollTop=log.scrollHeight;return;}
      try{
        const binding=applyPlan(plan,placement);
        if(!binding)return;
        bar.shot.written=binding;
        showReplay();drawTags();
        status.style.color='#a3e0be';
        status.textContent='已写入时间轴，当前暂停。';
        log.scrollTop=log.scrollHeight;
      }catch(e){choose();status.textContent=e.message;log.scrollTop=log.scrollHeight;}
    }
    drawTags();bar.append(copy,edit,commit,choices,status);
    if(written)showReplay();else choose();
    log.append(bar);log.scrollTop=log.scrollHeight;
  }
  function parseLinkedTags(){
    const typed=parseCameraTags(input.value,cameras(),links);
    if(links.length&&(typed?.rows.filter(row=>row.source).length||0)!==links.length)
      throw Error('引用的分镜不完整，请补全机位、运镜和时长，或删除整组后重新拖入。');
    return typed;
  }
  return {panel,output,restore,actors,cameras,paint,insertShot,updateShots,updateLighting,matchWritten,
    lightDraft(request){
      if(editor.hidden)return;
      const id=Object.keys(banks.lighting).find(k=>banks.lighting[k][0]===request.name);
      const index=lightIndex(request,draft.rows.length||1);
      if(!draft.rows.length)draft.lighting=id;
      else for(const [i,row] of draft.rows.entries())if(request.all||index===i)row.lighting=id;
      render();
      return '已将当前草稿'+(request.all?'全部镜头':'第 '+(index+1)+' 镜')+'改为'+request.name+'，写入后生效。';
    },
    preferredCamera:()=>camera().name,
    optimize:(spec,rows)=>compileStoryboard(spec,rows,cameras().map(c=>camera(c.id)),actors(),backdrop()),
    snapshot:()=>({draft:{...draft,intro:input.value},links}),
    resume(saved){
      draft=saved.draft;target=draft;previous=input.value=draft.intro;links=saved.links||[];
      paint();render();
    },
    addAction(text,example){
      if(draft.rows.length){
        const row=target!==draft&&draft.rows.includes(target)?target:draft.rows.at(-1);
        row.frame=[row.frame,text].filter(Boolean).join('，');
        render();rows.children[draft.rows.indexOf(row)].children[1].focus();
      }else{
        input.value=input.value.trim()?[input.value,text].join(' '):example;
        paint();input.focus();
      }
    },
    fillExample(text){
      // An example replaces the whole prompt, even if it starts with the same camera.
      links=[];input.value=text;paint();input.focus();
    },
    refreshCameras(){
      paint();
      rows.querySelectorAll('.camera-chip').forEach((chip,i)=>chip.replaceWith(cameraChip(draft.rows[i],i)));
    },
    read(){
      hideMenu();draft.intro=input.value;
      const typed=parseLinkedTags();
      if(typed&&draft.rows.length)throw Error('已有运镜分段，请直接编辑标签，或删除分段后输入整组指令。');
      const data=typed?{...draft,...typed}:draft;
      return {plan:compilePlan(data,camera(data.rows[0]?.cameraId),camera),snapshot:structuredClone(draft)};
    },
    reset(){links=[];draft=blank();target=draft;render();if(banks[bank])drawOptions();},
  };
}
