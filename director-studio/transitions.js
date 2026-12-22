// A join belongs to the incoming segment. It never consumes an extra time slot.
export const joins={
  continuous:['一镜到底','连贯移动到下一构图，保留动作，不自动拆分武打镜头'],
  cut:['硬切','上一段结束时直接切到下一构图，适合快速对打'],
  glide:['平滑过渡','在切点前后短距离移动机位，平滑改变焦段'],
  whip:['甩镜转场','快速横甩衔接两个画面，短暂倾斜后回稳']
};
export const joinId=name=>Object.keys(joins).find(id=>joins[id][0]===name);
export function readJoin(text=''){
  const tag=text.match(/@(?:一镜到底|硬切|平滑过渡|甩镜转场)/);
  if(tag)return joinId(tag[0].slice(1));
  if(/^一镜到底(?:$|[\s，。,:：])/.test(text.trim()))return 'continuous';
}
export function joinPrompt(text,id){
  const body=text.replace(/^\s*@(?:一镜到底|硬切|平滑过渡|甩镜转场)[ \t]*\n?/,'');
  return id?'@'+joins[id][0]+'\n'+body:body;
}

// Overlap only contiguous segments. Short clips leave room for the join on each side.
export function joinWindow(items,time,previewId){
  const clips=[];
  for(const item of items){
    if(item.type!=='camera'||item.hidden)continue;
    for(const clip of item.clips||[]){
      if(clip.kind==='camera'&&clip.cut)clips.push({item,clip});
    }
  }
  if(!clips.some(c=>c.clip.joinStyle&&c.clip.joinStyle!=='cut'))return null;
  clips.sort((a,b)=>a.clip.start-b.clip.start);
  for(let i=1;i<clips.length;i++){
    const left=clips[i-1],right=clips[i];
    const style=right.clip.joinStyle;
    if(!Object.hasOwn(joins,style)||style==='cut')continue;
    if(previewId&&(left.item.id!==previewId||right.item.id!==previewId))continue;
    const at=right.clip.start;
    if(Math.abs(left.clip.start+left.clip.length-at)>1e-6)continue;
    const limit=style==='continuous'?1.6:style==='glide'? .38:.16;
    const span=Math.min(limit,.46*left.clip.length,.46*right.clip.length);
    if(span>0&&Math.abs(time-at)<span)return {left,right,style,at,u:(time-at+span)/(2*span)};
  }
  return null;
}
