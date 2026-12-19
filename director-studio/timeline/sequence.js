// Source intervals preserve motion continuity when a clip is split or retimed.
export function routeClips(item) {
  if (item.path.length < 2) return [];
  return item.routeClips || [{id:'route',kind:'route',label:'路线',start:item.begin,length:item.seconds,from:0,to:1,color:item.routeColor||'#896345'}];
}
export function clipsFor(item) { return [...routeClips(item), ...(item.clips || [])]; }
export function phase(clip,time) {
  const fraction=Math.min(1,Math.max(0,(time-clip.start)/clip.length));
  return clip.from+(clip.to-clip.from)*fraction;
}
export function routePhase(item,time) {
  const clips=routeClips(item).sort((a,b)=>a.start-b.start);
  const clip=clips.filter(c=>c.start<=time).at(-1)||clips[0];
  return clip ? phase(clip,time) : 0;
}
export function liveClip(item,time) {
  return item.clips?.find(c=>time>=c.start && time<c.start+c.length);
}

// Resolve the cut from absolute time. Seeking backwards and rendering the final
// frame must give the same camera as uninterrupted playback.
export function programCamera(items,time){
  let best,latest=-Infinity;
  for(const item of items){
    if(item.type!=='camera'||item.hidden)continue;
    for(const clip of item.clips||[]){
      if(clip.kind!=='camera'||!clip.cut||clip.start>time+1e-8||clip.start<=latest)continue;
      best=item;latest=clip.start;
    }
  }
  return best;
}

export function cameraSequence(items,owner){
  const linked=owner.clips?.some(c=>c.cut);
  return items.flatMap(item=>item.type==='camera'?(item.clips||[])
    .filter(c=>c.kind==='camera'&&(linked?c.cut:item===owner))
    .map(clip=>({item,clip})):[]).sort((a,b)=>a.clip.start-b.clip.start);
}
