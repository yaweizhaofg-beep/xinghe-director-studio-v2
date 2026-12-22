import {moves,lights,seconds} from '../cinematography.js?v=20261219b';
import {isFraming} from '../framing-presets.js';

// Build the replacement tracks first. A stale reference, lock or collision must
// leave every camera unchanged, including cuts after the edited shot.
export function editShots(items,shots){
  const cameras=items.filter(i=>i.type==='camera');
  const tracks=new Map(cameras.map(item=>[item,(item.clips||[]).slice()]));
  const edits=new Map(),added=[],result=[],changed=new Set();
  for(const shot of shots){
    const target=cameras.find(i=>i.id===shot.cameraId);
    if(!target||target.locked||target.hidden)throw Error('请先显示并解锁目标机位。');
    const source=shot.source;
    const owner=source?cameras.find(i=>i.id===source.cameraId):target;
    const original=source&&owner?.clips?.find(c=>c.kind==='camera'&&c.id===source.id);
    if(source&&!original)throw Error('原片段已移除或移动，请重新拖入。');
    if(owner.locked)throw Error(owner.name+' 已锁定。');
    if(original&&edits.has(original))throw Error('同一个片段只能更新一次。');
    if(shot.transferOnly){
      if(!original)throw Error('未找到原片段。');
      const edit={target,clip:{...original}};
      edits.set(original,edit);result.push(edit);
      continue;
    }
    const length=seconds(shot.end-shot.start);
    if(!Number.isFinite(length)||length<.2)throw Error('运镜时长至少 0.2 秒。');
    const mode=shot.movement||'fixed',lighting=shot.lighting||original?.lighting;
    const clip={...(original||{id:crypto.randomUUID(),kind:'camera',cut:true,color:'#655987'}),
      mode,length,lighting,label:[moves[mode][0],lights[lighting]?.[0]].filter(Boolean).join(' · ')};
    if(length!==original?.length)delete clip.normalLength;
    if(mode!==original?.mode){
      if(isFraming(original?.mode))delete clip.followCast;
      Object.assign(clip,{from:0,to:1});
      if(clip.duelCamera){delete clip.duelCamera;delete clip.duelGroup;delete clip.accents;delete clip.followCast;}
    }else if(clip.duelCamera)clip.label=original.label;
    if(shot.joinStyle)clip.joinStyle=shot.joinStyle;
    if(shot.frame)clip.frame=shot.frame;
    if(shot.detail)clip.detail=shot.detail;
    if(original)edits.set(original,{target,clip});
    else added.push({target,clip});
    result.push({target,clip});
  }
  const timeline=cameras.flatMap(item=>(item.clips||[]).filter(c=>c.kind==='camera').map(c=>({item,c})))
    .sort((a,b)=>a.c.start-b.c.start);
  const shifts=new Map();
  let tail=0;
  for(const {item,c} of timeline){
    const group=c.cut?'cuts':item;
    const shift=shifts.get(group)||0;
    const edit=edits.get(c);
    const start=shift?seconds(c.start+shift):c.start;
    if(edit||shift){
      if(item.locked)throw Error(item.name+' 已锁定，无法顺延。');
      const {target,clip}=edit||{target:item,clip:{...c}};
      clip.start=start;
      changed.add(item);changed.add(target);
      const track=tracks.get(item);
      track.splice(track.indexOf(c),1);
      tracks.get(target).push(clip);
      shifts.set(group,seconds(shift+clip.length-c.length));
    }
    tail=Math.max(tail,start+(edit?.clip.length??c.length));
  }
  for(const {target,clip} of added){
    changed.add(target);clip.start=seconds(tail);tail=clip.start+clip.length;tracks.get(target).push(clip);
  }
  for(const item of changed){
    const track=tracks.get(item);
    track.sort((a,b)=>a.start-b.start);
    const shots=track.filter(c=>c.kind==='camera');
    if(shots.some((c,i)=>i&&c.start<shots[i-1].start+shots[i-1].length-1e-8))
      throw Error(item.name+' 的运镜会重叠，请调整时长。');
  }
  for(const item of changed){
    const track=tracks.get(item);
    item.clips=track;
    if(!track.length){delete item.shotPlan;delete item.shotIntro;}
    else if(track.some(c=>c.cut))item.shotPlan='时间轴运镜';
  }
  return result;
}
