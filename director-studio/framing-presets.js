// The lower edge is a fraction of standing height, the upper edge includes headroom.
export const frames={
  wideFrame:['远景',24,-.43,1.56,'交代人物与环境，保留大面积场景'],
  fullFrame:['全景',35,-.09,1.10,'从头到脚完整入画，多人自动调整距离'],
  kneeFrame:['中全景',40,.25,1.07,'膝盖以上，兼顾走位和手势'],
  mediumFrame:['中景',50,.47,1.06,'腰部以上，适合人物交流'],
  bustFrame:['近景',65,.66,1.045,'胸部以上，突出肩颈和表情'],
  faceFrame:['特写',85,.80,1.035,'聚焦头部，跟随面部位置'],
  shoulderFrame:['过肩镜头',50,null,null,'越过第一位角色的肩膀拍第二位，按 @ 顺序选人'],
  counterFrame:['反打过肩',50,null,null,'保持对话轴线，越过第二位角色拍第一位']
};
export const isFraming=id=>Object.hasOwn(frames,id);
export const isShoulder=id=>id==='shoulderFrame'||id==='counterFrame';
export const categoryOf=id=>isShoulder(id)?'对话构图':isFraming(id)?'景别':'运镜';
export const frameMoves=Object.fromEntries(Object.entries(frames).map(([id,[name,lens,,,help]])=>
  [id,[name,lens+' mm · '+help,new RegExp('@'+name)]]));

export function frameCast(mode,actors,text='',aim){
  const visible=actors.filter(a=>a.type==='actor'&&!a.hidden);
  const names=visible.slice().sort((a,b)=>b.name.length-a.name.length);
  const ordered=[];
  for(let i=0;i<text.length;i++){
    const actor=names.find(a=>a.name&&text.startsWith(a.name,i));
    if(actor){
      if(!ordered.includes(actor))ordered.push(actor);
      i+=actor.name.length-1;
    }
  }
  const fallback=visible.find(a=>a.id===aim);
  if(!ordered.length&&fallback)ordered.push(fallback);
  if(isShoulder(mode)){
    for(const actor of visible)if(!ordered.includes(actor))ordered.push(actor);
    if(ordered.length<2)throw Error('过肩镜头需要两名可见角色，请先添加或显示搭档。');
    return ordered.slice(0,2).map(a=>a.id);
  }
  if(!visible.length)throw Error('请先添加或显示人物，再选择人物景别。');
  if(ordered.length)return ordered.map(a=>a.id);
  return (['wideFrame','fullFrame'].includes(mode)?visible:visible.slice(0,1)).map(a=>a.id);
}
