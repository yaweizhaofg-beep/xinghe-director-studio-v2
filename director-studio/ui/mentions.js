import {portrait} from './skill-gallery.js?v=20261219b';
import {categoryOf,frames} from '../framing-presets.js';

const labels={actor:'角色',camera:'机位',lighting:'光效',movement:'镜头',transition:'衔接',duration:'时长'};
const normalize=s=>s.toLowerCase().replace(/\s/g,'').replace('伦伯朗','伦勃朗');

export function mentions({actors,cameras,banks,pick}){
  const popup=document.createElement('div'),tabs=document.createElement('div'),list=document.createElement('div');
  popup.id='mentions';popup.hidden=true;list.id='mention-list';list.role='listbox';
  popup.append(tabs,list);document.body.append(popup);
  let field,start,end,query,category,step,choices,index;
  function close(){
    field?.removeAttribute('aria-activedescendant');
    popup.hidden=true;field=null;
  }
  function position(){
    if(!field)return;
    const rect=field.getBoundingClientRect(),style=getComputedStyle(field);
    const mirror=document.createElement('div'),mark=document.createElement('span');
    Object.assign(mirror.style,{position:'fixed',visibility:'hidden',top:'0',left:'0',font:style.font,
      padding:style.padding,width:field.clientWidth+'px',whiteSpace:field.tagName==='INPUT'?'pre':'pre-wrap',overflowWrap:'anywhere'});
    mirror.append(field.value.slice(0,end),mark);mark.textContent='\u200b';document.body.append(mirror);
    const x=rect.left+mark.offsetLeft-field.scrollLeft;
    // A multiline shot list can put the caret level with the Send button.
    const above=(step?.edit||field.id==='prompt')&&rect.top>popup.offsetHeight+18;
    const y=above?rect.top:rect.top+mark.offsetTop-field.scrollTop;
    mirror.remove();
    popup.style.left=Math.max(8,Math.min(x-18,innerWidth-popup.offsetWidth-8))+'px';
    popup.style.top=Math.max(8,y-popup.offsetHeight-10<8&&y+34+popup.offsetHeight<innerHeight?y+34:y-popup.offsetHeight-10)+'px';
  }
  function focus(i){
    if(!choices.length)return;
    index=(i+choices.length)%choices.length;
    Array.from(list.children).forEach((el,j)=>el.ariaSelected=String(j===index));
    field.setAttribute('aria-activedescendant',list.children[index].id);
    list.children[index].scrollIntoView({block:'nearest'});
  }
  function choose(option){
    const input=field,context=step;
    close();
    if(context?.edit){
      if(input.value.slice(start,end)!==context.original)return;
      input.setRangeText('@'+option.name,start,end,'end');
      context.paint();
      input.focus({preventScroll:true});
      return;
    }
    if(!context||context.filtered){
      input.setRangeText(option.kind==='actor'?'@'+option.name+' ':'',start,end,'end');
      input.dispatchEvent(new Event('input',{bubbles:true}));
      close();
    }
    if(option.kind==='actor')return;
    const next=pick(input,option,context);
    if(!next)return;
    step=next;field=next.input;category=next.kind;query='';end=field.selectionStart;
    draw();
  }
  function edit(input,kind,from,to,paint){
    close();
    field=input;start=from;end=to;query='';category=kind;
    step={edit:true,kind,original:input.value.slice(start,end),paint};
    document.getElementById('suggestions').hidden=true;
    draw();
  }
  function durationEditor(){
    const number=document.createElement('input'),apply=document.createElement('button');
    number.type='number';number.min='0.2';number.step='any';number.required=true;
    number.setAttribute('aria-label','修改时长（秒）');
    number.value=step.original.slice(1,-1);
    apply.type='button';apply.textContent='确定';
    apply.onclick=()=>{
      if(number.reportValidity())choose({kind:'duration',name:number.valueAsNumber+'s'});
    };
    number.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Enter'||e.key==='Escape'){
        e.preventDefault();e.stopPropagation();
        if(e.key==='Enter')apply.click();
        else{const input=field;close();input.focus({preventScroll:true});}
      }
    };
    tabs.append('时长',number,'秒',apply);
    return number;
  }
  function draw(){
    tabs.replaceChildren();list.replaceChildren();
    let number;
    if(step?.edit&&category==='duration')number=durationEditor();
    else if(step?.edit)tabs.textContent='更换'+labels[category]+' · '+step.original;
    else if(step)tabs.textContent=step.title+' · 选择'+labels[category];
    else for(const kind of ['','actor','camera','lighting','movement']){
      const tab=document.createElement('button');tab.type='button';tab.textContent=labels[kind]||'全部';
      tab.ariaPressed=String(kind===category);tab.onclick=()=>{category=kind;draw();};tabs.append(tab);
    }
    const groups={actor:actors(),camera:cameras(),...Object.fromEntries(Object.entries(banks).map(([kind,bank])=>
      [kind,Object.entries(bank).map(([id,[name]])=>({id,name}))]))};
    if(step?.kind==='duration')groups.duration=[1,2,3,4,5,6,8,10].map(id=>({id,name:id+'s'}));
    if(groups.duration&&query){
      const id=Number(query.replace(/s$/,''));
      if(Number.isFinite(id)&&id>=.2)groups.duration=[{id,name:id+'s'}];
    }
    const sets=Object.entries(groups).filter(([k])=>!category||category===k||(!step&&category==='movement'&&k==='transition')).map(([kind,items])=>
      items.filter(o=>normalize(o.name).includes(normalize(query))||normalize(labels[kind]+o.name).startsWith(normalize(query))||
        (kind==='movement'&&frames[o.id]&&[categoryOf(o.id)+o.name,frames[o.id][1]+'mm'].some(s=>s.startsWith(normalize(query)))))
        .map(({name,id})=>({kind,name,id})));
    choices=sets.flatMap(a=>a.slice(0,1)).concat(sets.flatMap(a=>a.slice(1)));
    if(query)choices.sort((a,b)=>Number(normalize(b.name)===normalize(query))-Number(normalize(a.name)===normalize(query)));
    index=0;
    choices.forEach((o,i)=>{
      const b=document.createElement('button'),hint=document.createElement('small');
      b.type='button';b.role='option';b.id='mention-'+i;b.dataset.bank=o.kind;
      if(o.kind==='lighting')b.append(portrait(o.id));
      const label=o.kind==='movement'&&frames[o.id]?categoryOf(o.id)+' · '+frames[o.id][1]+' mm':labels[o.kind];
      hint.textContent=step?.original==='@'+o.name?'当前':label;b.append('@'+o.name,hint);
      b.onclick=()=>choose(o);list.append(b);
    });
    if(!choices.length)list.textContent='无匹配项，换个关键词试试';
    popup.hidden=false;list.scrollTop=0;position();
    focus(Math.max(0,choices.findIndex(o=>'@'+o.name===step?.original)));
    if(number){number.focus({preventScroll:true});number.select();}
  }
  function search(input){
    const prior=field===input?step:null;
    close();
    const pos=input.selectionStart;
    if(pos!==input.selectionEnd)return;
    const match=input.value.slice(0,pos).match(/([@＠]([^@＠\s，。！？、；,!?]*))$/u);
    if(!match)return;
    const before=input.value.slice(0,pos-match[1].length);
    if(prior?.suffix&&!before.endsWith(prior.suffix))return;
    if(prior?.kind!=='duration'&&/^[+-]?\d+(?:\.\d+)?(?:s|秒)/i.test(match[2]))return;
    field=input;start=pos-match[1].length;end=pos;query=match[2];step=null;category='';
    if(prior&&(!query||prior.kind==='movement'&&Object.values(banks.movement).some(([name])=>name.includes(query))
        ||prior.kind==='duration'&&/^\d+(?:\.\d*)?s?$/.test(query))){
      step={...prior,filtered:true};category=step.kind;
    }
    document.getElementById('suggestions').hidden=true;
    draw();
  }
  popup.onmousedown=e=>{if(e.target.tagName!=='INPUT')e.preventDefault();};
  popup.addEventListener('focusout',e=>{if(!popup.contains(e.relatedTarget))close();});
  document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))close();});
  window.addEventListener('resize',close);
  function bind(input){
    input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);
    input.addEventListener('input',e=>{
      if(e.inputType==='insertFromPaste'&&input.value.includes('@')&&input.value.includes('\n'))return close();
      if(!e.isComposing)search(input);
    });
    input.addEventListener('compositionend',()=>search(input));
    input.addEventListener('blur',e=>{if(field===input&&!popup.contains(e.relatedTarget))close();});
    input.addEventListener('keydown',e=>{
      if(field!==input||e.isComposing||e.keyCode===229)return;
      if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||(e.shiftKey&&e.key==='Enter')){close();return;}
      if(!['ArrowDown','ArrowUp','Enter','Escape','Tab'].includes(e.key))return;
      e.stopImmediatePropagation();e.preventDefault();
      if(e.key==='Escape'||!choices.length)close();
      else if(e.key.startsWith('Arrow'))focus(index+(e.key==='ArrowUp'?-1:1));
      else choose(choices[index]);
    },true);
  }
  return {bind,edit};
}
