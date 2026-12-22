import {createDemo} from '../scene/move-demo.js?v=20261219a';

// Explicit atlas positions keep search, reordering and filtering independent of the art.
const portraits=['rembrandt','window','rim','golden','moon','neon','low','high','top','silhouette','three','beauty'];
export function portrait(id){
  const i=portraits.indexOf(id),image=document.createElement('span');
  image.className='light-sample';
  image.style.backgroundPosition=(i%4*100/3)+'% '+(Math.floor(i/4)*50)+'%';
  return image;
}

export function skillGallery(box){
  const pop=document.createElement('div');
  pop.id='skill-preview';pop.hidden=true;pop.setAttribute('aria-hidden','true');
  document.body.append(pop);
  const posters=new Map();
  let draw,active,frame;
  function stop(){
    cancelAnimationFrame(frame);
    active?.classList.remove('playing');
    active=null;pop.hidden=true;pop.replaceChildren();
  }
  function show(b,kind,id,name,description,overlay){
    if(active===b)return;
    stop();active=b;pop.dataset.bank=kind;
    const title=document.createElement('strong'),caption=document.createElement('div');
    title.textContent=name;caption.textContent=description;
    pop.append(title,caption);
    if(kind==='lighting')pop.prepend(portrait(id));
    else{
      const bar=document.createElement('i');
      const screen=document.createElement('div');screen.className='move-screen';screen.append(bar);
      pop.prepend(screen);
      b.classList.add('playing');
      const start=performance.now();
      let last=-100;
      function play(now){
        if(active!==b||!b.isConnected)return stop();
        if(now-last>=32){
          const t=Math.min(1,((now-start)%3000)/2550);
          const canvas=draw(id,t,overlay);
          if(canvas.parentNode!==screen)screen.prepend(canvas);
          b.querySelector('canvas:last-of-type').getContext('2d').drawImage(canvas,0,0,288,162);
          bar.style.transform='scaleX('+t+')';
          last=now;
        }
        frame=requestAnimationFrame(play);
      }
      play(start);
    }
    const rect=b.getBoundingClientRect(),x=box.closest('aside').getBoundingClientRect().right+10;
    pop.hidden=innerWidth-x<330;
    pop.style.left=x+'px';
    pop.style.top=Math.max(8,Math.min(innerHeight-pop.offsetHeight-8,rect.top+rect.height/2-pop.offsetHeight/2))+'px';
  }
  function decorate(b,kind,id,name,description,overlay=''){
    if(overlay)description+=' · '+overlay.slice(1);
    const media=document.createElement('span');media.className='skill-art';
    if(kind==='lighting')media.append(portrait(id));
    else{
      draw??=createDemo();
      const key=id+overlay;
      if(!posters.has(key)){
        const poster=document.createElement('canvas');poster.width=288;poster.height=162;
        const pose={continuous:.28,cut:.7,glide:.53,whip:.443,push:.08,pull:.91,orbit:.65,reverse:.65,slide:0,left:0,rise:.91,drop:.96,zoom:.97,tele:.88,pan:.9,tilt:.82};
        poster.getContext('2d').drawImage(draw(id,pose[id]??0,overlay),0,0,288,162);
        posters.set(key,poster);
      }
      const live=document.createElement('canvas');live.width=288;live.height=162;
      media.append(posters.get(key),live);
    }
    const label=document.createElement('span');label.className='skill-title';label.textContent=name;
    b.replaceChildren(media,label);
    b.setAttribute('aria-description',description+'，点击引用');
    b.onpointerenter=e=>{if(e.pointerType!=='touch')show(b,kind,id,name,description,overlay);};
    b.onfocus=()=>{if(b.matches(':focus-visible'))show(b,kind,id,name,description,overlay);};
    b.onpointerleave=b.onblur=()=>{if(active===b)stop();};
  }
  box.closest('aside').addEventListener('scroll',stop);
  window.addEventListener('resize',stop);
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
  return {decorate,stop};
}
