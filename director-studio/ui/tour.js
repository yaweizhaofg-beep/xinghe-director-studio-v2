import {icon} from './icons.js';

const seenKey='xinghe.spatial.v2.tourSeen';
const steps=[
  ['.view-switch','eye','欢迎来到空间导演台','用「导演视角」摆放人物和道具。点「机位视角」看拍摄画面，右键点它可以换机位。'],
  ['[data-panel=backdrop]','window','先选一个片场','打开「场景」导入模型，或点「试用车站示例」。用示例试拍无需连接 Blender。'],
  ['[data-panel=actors]','actor','让演员入场','从「人物」添加角色，选中后拖动箭头调整站位。在「图层」里可以隐藏或删除角色。'],
  ['#pencil','pencil','画出人物走位','选中角色，点「画笔」，按住鼠标在地面画路线。点「完成」保存，再播放看看走位。'],
  ['[data-panel=cameras], [data-panel=movement]','camera','设计镜头和光线','在「机位」里添加摄像机，右键机位可编辑路径。用「光效」打光，在「镜头」里选景别、运镜和转场。'],
  ['#command','lighting','告诉 AI 导演怎么拍','输入 @ 选择角色、机位或光效。连接模型后，让 AI 优化提示词，确认分镜再写入时间轴。'],
  ['.transport','play','播放你的第一场戏','点「播放」看效果，在「时间轴」调整节奏。满意后就能截图或录制参考视频。点左下角「帮助」可重看引导。']
];

export function setupTour(){
  const $=id=>document.getElementById(id);
  const dialog=$('studio-tour'),card=dialog.querySelector('.tour-card'),spot=dialog.querySelector('.tour-spot');
  const rail=document.querySelector('.rail'),next=$('tour-next'),back=$('tour-back');
  const progress=steps.map(()=>$('tour-progress').appendChild(document.createElement('i')));
  let index=0,railTop=0;
  const resize=new ResizeObserver(position);

  function position(){
    if(!dialog.open)return;
    const targets=[...document.querySelectorAll(steps[index][0])];
    // The command bar is hidden in the camera view.
    if(!targets[0].getClientRects().length){
      targets[0]=$('chat-toggle');
      $('tour-description').textContent='点「AI 对话」打开输入框。'+steps[index][3];
    }
    const side=rail.contains(targets[0]);
    if(side)targets.forEach(el=>el.scrollIntoView({block:'nearest',inline:'nearest'}));
    const first=targets[0].getBoundingClientRect(),last=targets.at(-1).getBoundingClientRect();
    const w=dialog.clientWidth,h=dialog.clientHeight;
    const l=Math.max(3,first.left-4),t=Math.max(3,first.top-4);
    const r=Math.min(w-3,last.right+4),b=Math.min(h-3,last.bottom+4);
    Object.assign(spot.style,{left:l+'px',top:t+'px',width:r-l+'px',height:b-t+'px'});

    const below=t<h-b;
    card.dataset.edge=side?'left':below?'top':'bottom';
    card.style.maxWidth=(side?w-r-28:w-24)+'px';
    const cw=card.offsetWidth,ch=card.offsetHeight;
    const clamp=(value,max)=>Math.max(12,Math.min(value,max-12));
    const x=side?r+16:clamp((l+r-cw)/2,w-cw);
    const y=clamp(side?(t+b-ch)/2:below?b+16:t-16-ch,h-ch);
    card.style.left=x+'px';
    card.style.top=y+'px';
    card.style.setProperty('--tip',(side?(t+b)/2-y:(l+r)/2-x)+'px');
  }

  function show(i){
    index=i;
    const [,glyph,title,description]=steps[i];
    $('tour-heading').replaceChildren(icon(glyph),title);
    $('tour-description').textContent=description;
    $('tour-count').textContent=(i+1)+' / '+steps.length;
    progress.forEach((bar,n)=>bar.classList.toggle('lit',n<=i));
    back.hidden=i===0;
    next.textContent=i===steps.length-1?'开始创作':'下一步';
    if(i===0)next.focus({preventScroll:true});
    position();
  }

  function start(){
    if(dialog.open)return;
    railTop=rail.scrollTop;
    dialog.showModal();
    show(0);
    for(const el of [dialog,card,rail,$('stage'),$('command')])resize.observe(el);
  }
  function finish(){
    resize.disconnect();
    dialog.close();
    rail.scrollTop=railTop;
    try{localStorage.setItem(seenKey,'1');}catch{}
  }

  $('help').title='重新观看新手引导';
  $('help').onclick=start;
  $('tour-skip').onclick=finish;
  back.onclick=()=>{if(index>0)show(index-1);};
  next.onclick=()=>index===steps.length-1?finish():show(index+1);
  dialog.oncancel=e=>{e.preventDefault();finish();};
  dialog.onkeydown=e=>{
    // Keep playback, undo and scene shortcuts out of the modal.
    e.stopPropagation();
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      if(!e.repeat)(e.key==='ArrowRight'?next:back).click();
    }
  };
  try{if(localStorage.getItem(seenKey))return;}catch{}
  start();
}
