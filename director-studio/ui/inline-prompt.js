// The textarea owns selection, IME and scrolling. Keep the styled copy metric-identical.
export function inlinePrompt(input,{actors,cameras,banks,edit}){
  const mirror=document.createElement('div');
  mirror.className='prompt-ink';
  mirror.setAttribute('aria-hidden','true');
  input.before(mirror);
  function sync(){
    mirror.scrollTop=input.scrollTop;
    mirror.scrollLeft=input.scrollLeft;
  }
  function paint(){
    const text=input.value;
    mirror.replaceChildren();
    if(!text.includes('@')){input.classList.remove('inked');return;}
    const options=[
      ...actors().map(a=>[a.name,'actor']),
      ...cameras().map(c=>[c.name,'camera']),
      ...Object.entries(banks).flatMap(([kind,bank])=>Object.values(bank).map(([name])=>[name,kind]))
    ].filter(([name])=>name).sort((a,b)=>b[0].length-a[0].length);
    let offset=0;
    for(let i=text.indexOf('@');i>=0;i=text.indexOf('@',i+1)){
      if(i<offset)continue;
      const rest=text.slice(i+1);
      const duration=rest.match(/^\d+(?:\.\d+)?(?:s|秒)/i);
      const token=duration?[duration[0],'duration']:options.find(([name])=>rest.startsWith(name));
      if(!token)continue;
      const span=document.createElement('span');
      span.dataset.start=i;span.dataset.bank=token[1];span.textContent='@'+token[0];
      mirror.append(text.slice(offset,i),span);
      offset=i+span.textContent.length;
    }
    input.classList.toggle('inked',offset>0);
    if(offset)mirror.append(text.slice(offset)+'\u200b');
    sync();
  }
  // Hit-test each line fragment so a wrapped tag never captures text beside it.
  function tokenAt(x,y){
    for(const span of mirror.children){
      for(const rect of span.getClientRects()){
        if(x>=rect.left&&x<rect.right&&y>=rect.top-2&&y<=rect.bottom+2)return span;
      }
    }
  }
  function open(span){
    const start=Number(span.dataset.start);
    edit(input,span.dataset.bank,start,start+span.textContent.length);
  }
  input.addEventListener('pointermove',e=>{
    input.style.cursor=!e.buttons&&tokenAt(e.clientX,e.clientY)?'pointer':'text';
  });
  input.addEventListener('click',e=>{
    if(e.shiftKey||input.selectionStart!==input.selectionEnd)return;
    const span=tokenAt(e.clientX,e.clientY);
    if(span)open(span);
  });
  input.addEventListener('keydown',e=>{
    if(!e.altKey||e.key!=='Enter'||e.isComposing)return;
    e.preventDefault();e.stopImmediatePropagation();
    const pos=input.selectionStart;
    const span=Array.from(mirror.children).find(el=>pos>=+el.dataset.start&&pos<+el.dataset.start+el.textContent.length);
    if(span)open(span);
  },true);

  input.addEventListener('scroll',sync);
  new ResizeObserver(()=>{
    mirror.style.width=input.clientWidth+'px';
    sync();
  }).observe(input);
  return paint;
}
