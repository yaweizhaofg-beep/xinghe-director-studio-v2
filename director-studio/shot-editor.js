import {banks,labels,compilePlan} from './cinematography.js';
const $=id=>document.getElementById(id);
function button(text,click,kind){
  const b=document.createElement('button');
  b.type='button';b.textContent=text;b.onclick=click;
  if(kind)b.dataset.bank=kind;
  return b;
}
export function highlight(line,text){
  const parts=text.split(/(@[^\s，。；、：]+)/g);
  for(const part of parts){
    const kind=part.startsWith('@')&&Object.keys(banks).find(k=>Object.values(banks[k]).some(([label])=>part==='@'+label));
    if(!kind){line.append(part);continue;}
    const tag=document.createElement('span');tag.dataset.bank=kind;tag.className='shot-tag';tag.textContent=part;line.append(tag);
  }
}
export function shotEditor({showPanel,camera,moveCamera,applyPlan,notify}){
  const input=$('prompt'),menu=$('skill-menu'),editor=$('shot-editor'),rows=$('shot-rows'),search=$('skill-search');
  const blank=()=>({rows:[]});
  let draft=blank(),target=draft,bank;
  function hideMenu(){
    menu.hidden=true;$('skill-add').ariaExpanded='false';
  }
  function open(kind,row){
    target=row;hideMenu();showPanel(kind);
  }
  function drawOptions(){
    const box=$('skill-options');
    box.replaceChildren();
    const n=draft.rows.indexOf(target);
    $('skill-scope').textContent=n<0?'点击引用到整段 · 分段可单独替换':'引用到第 '+(n+1)+' 段 · '+target.start+'–'+target.end+' 秒';
    for(const [id,[name,description]] of Object.entries(banks[bank])){
      if(!(name+description+id).toLowerCase().includes(search.value.trim().toLowerCase().replace('伦伯朗','伦勃朗')))continue;
      const b=button(name,()=>{
        target[bank]=id;render();drawOptions();
        if(matchMedia('(max-width:1120px)').matches)showPanel(null);
        if(target===draft)input.focus();
        else rows.children[draft.rows.indexOf(target)]?.scrollIntoView({block:'nearest'});
      },bank);
      b.ariaPressed=String(target[bank]===id);
      const desc=document.createElement('small');desc.textContent=description;b.append(desc);box.append(b);
    }
    if(!box.childElementCount)box.textContent='没有匹配的预设';
  }
  function panel(kind){
    bank=kind;
    $('skill-panel').hidden=!banks[kind];
    if(!banks[kind])return;
    search.value='';search.placeholder='搜索'+labels[kind];drawOptions();
  }
  search.oninput=drawOptions;
  function tags(box,row){
    for(const [kind,items] of Object.entries(banks)){
      const preset=items[row[kind]];
      const group=document.createElement('span');group.className='shot-tag';group.dataset.bank=kind;
      const pick=button(preset?'@'+preset[0]:'＋'+labels[kind],()=>open(kind,row));
      pick.title=preset?preset[1]+' · 点击替换':'为'+(row===draft?'整段':'本段')+'添加'+labels[kind];
      group.append(pick);
      if(preset){
        const remove=button('×',()=>{delete row[kind];render();if(banks[bank])drawOptions();});
        remove.setAttribute('aria-label','移除'+preset[0]);group.append(remove);
      }else group.classList.add('empty');
      box.append(group);
    }
  }
  function field(row,key,label,placeholder){
    const el=document.createElement('input');
    el.setAttribute('aria-label',label);el.placeholder=placeholder;
    if(key==='start'||key==='end'){el.type='number';el.min='0';el.step='any';}
    el.value=row[key]??'';
    el.onfocus=()=>{target=row;if(banks[bank])drawOptions();};
    el.oninput=()=>{row[key]=el.value;if(banks[bank])drawOptions();};
    return el;
  }
  function render(){
    editor.hidden=!(draft.lighting||draft.movement||draft.rows.length);
    const global=$('global-tags');
    global.replaceChildren('整段');tags(global,draft);
    rows.replaceChildren();
    draft.rows.forEach((row,i)=>{
      const line=document.createElement('div');line.className='shot-row';
      const top=document.createElement('div');top.className='shot-time';
      top.append(field(row,'start','开始秒数','0'),'–',field(row,'end','结束秒数','3'),'秒');
      tags(top,row);
      const remove=button('×',()=>{draft.rows.splice(i,1);target=draft;render();if(banks[bank])drawOptions();});
      remove.setAttribute('aria-label','删除第'+(i+1)+'段');top.append(remove);
      line.append(top,field(row,'frame','分段画面','画面 · 人物回头看向窗外'),field(row,'detail','分段运镜','运镜 · 缓慢推进，最后停半秒'));
      rows.append(line);
    });
  }
  function restore(snapshot){
    if((input.value||!editor.hidden)&&!confirm('用这份分镜替换当前草稿？'))return false;
    draft=structuredClone(snapshot);target=draft;input.value=draft.intro;
    render();input.focus();$('dialogue').hidden=true;
    return true;
  }
  function addRow(){
    hideMenu();
    const start=Number(draft.rows.at(-1)?.end)||0;
    target={start,end:+(start+3).toFixed(3)};
    draft.rows.push(target);render();rows.lastChild.children[1].focus();
  }
  $('new-range').onclick=$('shot-add').onclick=addRow;
  $('move-camera').onclick=$('shot-camera').onclick=()=>{hideMenu();moveCamera();};
  $('skill-add').onclick=()=>{
    $('suggestions').hidden=true;menu.hidden=!menu.hidden;$('skill-add').ariaExpanded=String(!menu.hidden);
  };
  for(const b of menu.querySelectorAll('[data-bank]'))b.onclick=()=>open(b.dataset.bank,target);
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#skill-menu,#skill-add'))hideMenu();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hideMenu();});
  input.onfocus=()=>{target=draft;if(banks[bank])drawOptions();};
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();$('command').requestSubmit();}
  };
  new ResizeObserver(()=>{
    $('stage').style.setProperty('--composer',$('command').offsetHeight+'px');
  }).observe($('command'));
  function output(log,plan,snapshot){
    const bar=document.createElement('div');bar.className='shot-result';
    const copy=button('复制提示词',async()=>{
      try{await navigator.clipboard.writeText(plan.text);copy.textContent='已复制';}
      catch{window.prompt('复制分镜提示词',plan.text);}
    });
    const edit=button('重新编辑',()=>restore(snapshot));
    const preview=button('新建机位预演',()=>{
      try{applyPlan(plan);}catch(e){notify(e.message);}
    });
    bar.append(copy,edit,preview);log.append(bar);log.scrollTop=log.scrollHeight;
  }
  return {panel,output,restore,
    read(){
      hideMenu();draft.intro=input.value;
      return {plan:compilePlan(draft,camera()),snapshot:structuredClone(draft)};
    },
    reset(){draft=blank();target=draft;render();if(banks[bank])drawOptions();},
  };
}
