import {normalLength,speedOf} from '../timeline/speed.js';

export function speedMenu(){
  const box=document.createElement('form');
  box.id='clip-speed-menu';
  box.popover='auto';
  box.setAttribute('aria-label','片段调速');
  box.innerHTML=`<strong></strong><output></output><div></div>
    <label class="rate">自定义 <input aria-label="自定义倍速" type="number" min="0.1" max="8" step="any" required> × <button>应用</button></label>
    <label class="pair"><input type="checkbox"><span></span></label>
    <small></small>`;
  document.body.append(box);
  const rate=box.querySelector('.rate input'),pair=box.querySelector('.pair input');
  const info=box.querySelector('small'),options=box.querySelector('div');
  box.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')box.hidePopover();};
  box.oncontextmenu=e=>e.preventDefault();
  return function open(e,item,c,partner,apply){
    box.querySelector('strong').textContent='片段调速 · '+item.name+' / '+c.label;
    pair.checked=!!(partner&&c.duel&&partner.clip.duel);
    pair.parentElement.hidden=!partner;
    pair.nextElementSibling.textContent=partner?'同步 '+partner.item.name+' 的「'+partner.clip.label+'」':'';
    rate.value=speedOf(c);
    function preview(){
      const speed=rate.valueAsNumber;
      const length=normalLength(c)/speed;
      box.querySelector('output').textContent=c.length.toFixed(3)+' 秒 → '+(rate.validity.valid?length.toFixed(3)+' 秒':'—');
      info.textContent=!rate.validity.valid?'请输入 0.1 到 8 之间的倍速。':length<.2-1e-7?'变速后至少保留 0.2 秒。':'后续同轨片段自动前移或顺延。';
    }
    function commit(speed){
      try{apply(speed,pair.checked);box.hidePopover();}
      catch(error){info.textContent=error.message;}
    }
    rate.oninput=preview;
    preview();
    box.onsubmit=event=>{event.preventDefault();commit(rate.valueAsNumber);};
    options.replaceChildren(...[.25,.5,.75,1,1.25,1.5,2,3,4].map(speed=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=speed+'×';
      b.ariaPressed=String(speed===speedOf(c));
      b.disabled=normalLength(c)/speed<.2-1e-7;
      b.title=b.disabled?'片段至少 0.2 秒':speed===1?'恢复原速':(normalLength(c)/speed).toFixed(3)+' 秒';
      b.onclick=()=>commit(speed);
      return b;
    }));
    if(!box.matches(':popover-open'))box.showPopover();
    box.style.left=Math.max(6,Math.min(e.clientX,innerWidth-box.offsetWidth-6))+'px';
    box.style.top=Math.max(6,e.clientY+box.offsetHeight<innerHeight-6?e.clientY:e.clientY-box.offsetHeight-5)+'px';
    (options.querySelector('[aria-pressed=true]')||rate).focus({preventScroll:true});
  };
}
