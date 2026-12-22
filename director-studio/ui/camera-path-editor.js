import {buildRail,controlPoints,cubic,difference,distance,invalidateRail,offset,splitSegment,tangent} from '../scene/camera-path.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const ns='http://www.w3.org/2000/svg';
export function editCameraPath(options){
  const {points,handles,begin,seconds,stabilization}=options;
  let state={points,handles:handles||points.map((_,i)=>tangent(points,i)),begin,seconds,stabilization,index:0};
  const dialog=document.createElement('dialog');
  dialog.id='camera-path-editor';dialog.setAttribute('aria-label','编辑机位路径');
  dialog.innerHTML=`
    <div class="cp-top"><strong>编辑路径</strong><span data-name></span>
      <button data-do="undo" title="撤销 Ctrl+Z">撤销</button><button data-do="redo" title="重做 Ctrl+Shift+Z">重做</button>
      <button data-do="cancel">取消</button><button data-do="save">保存路径</button></div>
    <div class="cp-main">
      <div class="cp-left">
        <div class="cp-bar"><div><button data-axis="0">俯视</button><button data-axis="1">正视</button><button data-axis="2">侧视</button></div>
          <div><button data-do="out" aria-label="缩小视图">−</button><output data-zoom></output><button data-do="in" aria-label="放大视图">＋</button><button data-do="fit">适配</button></div>
        </div>
        <div class="cp-plane"><canvas></canvas><svg aria-label="贝塞尔路径"></svg><span data-scale></span></div>
        <div class="cp-foot">滚轮缩放 · 拖空白平移 · 双击曲线加点 · 拖动圆形手柄调弧度 · Alt 单独调手柄</div>
      </div>
      <div class="cp-side">
        <div class="cp-screen"><canvas aria-label="机位预览"></canvas></div>
        <div class="cp-scrub"><button data-do="play" aria-label="播放路径">▶</button><input aria-label="路径预演" type="range" min="0" max="1" step=".001" value="0"><output></output></div>
        <label>运镜防抖<select data-stable><option value="0">关闭</option><option value="1">标准</option><option value="2">强</option></select></label>
        <div class="cp-pair"><label>开始（秒）<input data-key="begin" type="number" min="0" step="any"></label><label>时长（秒）<input data-key="seconds" type="number" min=".2" step="any"></label></div>
        <div class="cp-info"><strong data-index></strong><span data-length></span></div>
        <div class="cp-xyz">${['X','Y 高度','Z'].map((v,i)=>'<label>'+v+'<input type="number" data-dim="'+i+'" step=".1"></label>').join('')}</div>
        <div class="cp-actions"><button data-do="smooth">平滑点</button><button data-do="corner">转角点</button>
          <button data-do="split">插入节点</button><button data-do="append">延长路径</button>
          <button data-do="remove">删除节点</button><button data-do="reverse">反向</button></div>
        <div class="cp-grow"><span>缩放路径</span><button data-do="smaller">−10%</button><button data-do="larger">＋10%</button></div>
        <p data-note></p><button data-do="delete">删除整条路径</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const $=s=>dialog.querySelector(s),btn=k=>$('[data-do="'+k+'"]');
  $('[data-name]').textContent=options.name;
  $('[data-note]').textContent=options.note||'切换视图或调整 Y 坐标，可改变拍摄高度。';
  btn('delete').hidden=!options.canRemove;
  const svg=$('svg'),bg=$('.cp-plane canvas'),screen=$('.cp-screen canvas'),slider=$('[type=range]');
  screen.width=options.aspect<1?160:320;screen.height=Math.round(screen.width/options.aspect);
  let axis=0,center=[0,0,0],scale=70,baseScale=70,drag,playing=false,last=0,frame=0,dirty=false,mapDirty=false;
  let rail,marker;
  const past=[],future=[];
  const dims=()=>[[0,2,1],[0,1,-1],[2,1,-1]][axis];
  const project=p=>{
    const [x,y,sign]=dims();
    return [svg.clientWidth/2+(p[x]-center[x])*scale,svg.clientHeight/2+sign*(p[y]-center[y])*scale];
  };
  function vector(dx,dy){
    const [x,y,sign]=dims(),v=[0,0,0];v[x]=dx/scale;v[y]=sign*dy/scale;return v;
  }
  function node(tag,attrs,text){
    const n=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(text!=null)n.textContent=text;
    svg.append(n);return n;
  }
  function push(){
    past.push(structuredClone(state));if(past.length>50)past.shift();
    future.length=0;
  }
  function undo(from,to){
    if(!from.length)return;
    to.push(state);state=from.pop();refresh();
  }
  function paint(){
    frame=0;if(!dialog.open)return;
    if(mapDirty){
      bg.width=svg.clientWidth;bg.height=svg.clientHeight;
      options.map(bg,center,axis,scale);mapDirty=false;
    }
    if(playing){
      const now=performance.now();
      elapsed+=(now-last)/1000;
      slider.value=Math.min(1,elapsed/state.seconds);
      last=now;if(+slider.value>=1)play(false);
    }
    if(dirty||playing){
      dirty=false;
      const pos=options.preview(screen,state,+slider.value);
      const [x,y]=project(pos);
      marker.setAttribute('cx',x);marker.setAttribute('cy',y);
      $('.cp-scrub output').textContent=(state.seconds*slider.value).toFixed(1)+' s';
    }
    if(playing)schedule();
  }
  function schedule(map=false){
    dirty=true;mapDirty||=map;frame||=requestAnimationFrame(paint);
  }
  let elapsed=0;
  function play(on){
    playing=on;last=performance.now();
    if(on&&+slider.value===1)slider.value=0;
    elapsed=+slider.value*state.seconds;
    btn('play').textContent=on?'Ⅱ':'▶';schedule();
  }
  function draw(redrawMap=false){
    svg.replaceChildren();
    const {points:p,handles:h,index:i}=state;
    const [sx,sy]=project([0,0,0]),w=svg.clientWidth,height=svg.clientHeight;
    const unit=2**Math.round(Math.log2(56/scale)),step=unit*scale;
    for(let x=sx%step;x<w;x+=step)node('line',{x1:x,x2:x,y1:0,y2:height,class:'grid'});
    for(let y=sy%step;y<height;y+=step)node('line',{x1:0,x2:w,y1:y,y2:y,class:'grid'});
    for(const a of options.landmarks){
      const [x,y]=project(a.p);
      node('circle',{cx:x,cy:y,r:5,fill:a.color||'#bbc4d5'});
      node('text',{x:x+10,y:y+4},a.name);
    }
    for(let k=0;k<p.length-1;k++){
      const [a,b,c,d]=controlPoints(p,h,k).map(project);
      const path='M'+a+' C'+b+' '+c+' '+d;
      node('path',{d:path,class:'curve'});node('path',{d:path,class:'hit','data-segment':k});
    }
    for(const j of [0,1]){
      if(j===0&&!i||j===1&&i===p.length-1)continue;
      const [x,y]=project(p[i]),[cx,cy]=project(offset(p[i],h[i][j]));
      node('line',{x1:x,x2:cx,y1:y,y2:cy,class:'arm'});
      node('circle',{cx,cy,r:6,'data-handle':j,class:'grip'});
    }
    marker=node('circle',{cx:-100,cy:-100,r:10,class:'marker'});
    p.forEach((a,k)=>{
      const [x,y]=project(a);
      if(!k||k===p.length-1)node('text',{x,y:y-16,'text-anchor':'middle'},k?'终点':'起点');
      node('rect',{x:x-6,y:y-6,width:12,height:12,rx:2,'data-knot':k,class:k===i?'knot current':'knot'});
    });
    $('[data-zoom]').textContent=Math.round(scale/baseScale*100)+'%';
    $('[data-scale]').textContent=['X / Z','X / Y','Z / Y'][axis]+'　每格 '+Number(unit.toFixed(4))+' m';
    schedule(redrawMap);
  }
  function refresh(follow=false){
    const {points:p,handles:h,index:i}=state;
    invalidateRail(p);
    rail=buildRail(p,h);
    if(follow&&rail.length){
      const prefix=buildRail(p.slice(0,i+1),h.slice(0,i+1));
      slider.value=prefix.length/rail.length;
    }
    $('[data-index]').textContent='节点 '+(i+1)+' / '+p.length;
    $('[data-length]').textContent=rail.length.toFixed(2)+' m';
    for(const field of dialog.querySelectorAll('[data-dim]'))field.value=+p[i][field.dataset.dim].toFixed(3);
    for(const field of dialog.querySelectorAll('[data-key]'))field.value=+state[field.dataset.key].toFixed(6);
    $('[data-stable]').value=state.stabilization;
    btn('remove').disabled=p.length<=2;
    btn('save').disabled=!(rail.length>.001);
    btn('undo').disabled=!past.length;btn('redo').disabled=!future.length;
    draw();
  }
  function fit(){
    const {points:p,handles:h}=state;
    const all=p.flatMap((v,i)=>[v,...h[i].map(a=>offset(v,a))]);
    const spans=[0,1,2].map(d=>{
      const values=all.map(v=>v[d]),lo=Math.min(...values),hi=Math.max(...values);
      center[d]=(lo+hi)/2;return Math.max(3,hi-lo);
    });
    const [x,y]=dims();
    baseScale=scale=clamp(Math.min((svg.clientWidth-140)/spans[x],(svg.clientHeight-104)/spans[y]),.1,180);
    for(const b of dialog.querySelectorAll('[data-axis]'))b.ariaPressed=String(+b.dataset.axis===axis);
    draw(true);
  }
  function zoom(factor,x=0,y=0){
    const was=vector(x,y);scale=clamp(scale*factor,baseScale*.1,baseScale*16);
    center=offset(center,difference(was,vector(x,y)));draw(true);
  }
  svg.onwheel=e=>{
    e.preventDefault();
    const r=svg.getBoundingClientRect();
    zoom(Math.exp(clamp(-e.deltaY*.0015,-.6,.6)),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  };
  svg.onpointerdown=e=>{
    if(e.button!==0||drag)return;
    const {knot,handle,segment}=e.target.dataset;
    if(segment!=null)return;
    e.preventDefault();svg.setPointerCapture(e.pointerId);
    if(knot!=null)state.index=+knot;
    const i=state.index;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,knot,handle,center,start:state.points[i],arms:structuredClone(state.handles[i])};
    if(knot!=null){play(false);refresh(true);}
  };
  svg.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const delta=vector(e.clientX-drag.x,e.clientY-drag.y);
    if(drag.knot==null&&drag.handle==null){center=difference(drag.center,delta);draw(true);return;}
    if(!drag.moved){push();drag.moved=true;}
    const i=state.index;
    if(drag.knot!=null)state.points[i]=offset(drag.start,delta);
    else{
      const j=+drag.handle,v=offset(drag.arms[j],delta);
      state.handles[i][j]=v;
      const length=Math.hypot(...v);
      if(!e.altKey&&length>.0001)state.handles[i][1-j]=v.map(x=>-x/length*Math.hypot(...drag.arms[1-j]));
    }
    refresh(drag.knot!=null);
  };
  svg.onlostpointercapture=svg.onpointercancel=svg.onpointerup=e=>{if(drag?.id===e.pointerId)drag=null;};
  function split(i,t){
    push();splitSegment(state.points,state.handles,i,t);state.index=i+1;play(false);refresh(true);
  }
  svg.ondblclick=e=>{
    if(e.target.dataset.segment==null)return;
    const i=+e.target.dataset.segment,r=svg.getBoundingClientRect();
    const curve=controlPoints(state.points,state.handles,i);
    let best=Infinity,at=.5;
    for(let j=1;j<200;j++){
      const d=distance(project(cubic(curve,j/200)),[e.clientX-r.left,e.clientY-r.top]);
      if(d<best){best=d;at=j/200;}
    }
    split(i,at);
  };
  function finish(result){
    observer.disconnect();cancelAnimationFrame(frame);dialog.close();dialog.remove();options.finish(result);
  }
  dialog.oncancel=e=>{e.preventDefault();finish();};
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.target.matches('input,select'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();btn(e.shiftKey?'redo':'undo').click();}
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();btn('remove').click();}
    if(e.code==='Space'){e.preventDefault();play(!playing);}
  };
  dialog.onkeyup=e=>e.stopPropagation();
  slider.oninput=()=>play(false);
  dialog.onchange=e=>{
    const input=e.target,{key,dim,stable}=input.dataset;
    if(input===slider)return;
    if(stable!=null){push();state.stabilization=+input.value;}
    if(key||dim!=null){
      const v=input.valueAsNumber;
      if(Number.isFinite(v)&&Math.abs(v)<=100000){
        push();
        if(key)state[key]=Math.max(+input.min,v);else state.points[state.index][dim]=v;
      }
    }
    refresh(dim!=null);
  };
  dialog.onclick=e=>{
    const {axis:projection,do:cmd}=e.target.dataset;
    if(projection!=null){axis=+projection;fit();return;}
    if(!cmd)return;
    const {points:p,handles:h,index:i}=state;
    switch(cmd){
      case 'save':return finish(state);
      case 'cancel':return finish();
      case 'delete':return finish({remove:true});
      case 'play':return play(!playing);
      case 'undo':return undo(past,future);
      case 'redo':return undo(future,past);
      case 'out':return zoom(1/1.25);
      case 'in':return zoom(1.25);
      case 'fit':return fit();
      case 'split':return split(Math.min(i,p.length-2),.5);
    }
    push();
    if(cmd==='smooth'||cmd==='corner')h[i]=tangent(p,i,cmd==='smooth');
    if(cmd==='remove'){p.splice(i,1);h.splice(i,1);state.index=Math.min(i,p.length-1);}
    if(cmd==='reverse'){p.reverse();h.reverse().forEach(pair=>pair.reverse());state.index=p.length-i-1;}
    if(cmd==='append'){
      const d=difference(p.at(-1),p.at(-2));
      p.push(offset(p.at(-1),Math.hypot(...d)>.001?d:[1,0,0]));
      h.at(-1)[1]=tangent(p,p.length-2)[1];h.push(tangent(p,p.length-1));state.index=p.length-1;fit();
    }
    if(cmd==='smaller'||cmd==='larger'){
      const amount=cmd==='smaller' ? .9 : 1.1;
      state.points=p.map(v=>offset(p[0],difference(v,p[0]),amount));
      state.handles=h.map(pair=>pair.map(v=>v.map(x=>x*amount)));
    }
    refresh(true);
  };
  dialog.showModal();refresh();fit();
  const observer=new ResizeObserver(fit);observer.observe(svg);
}
