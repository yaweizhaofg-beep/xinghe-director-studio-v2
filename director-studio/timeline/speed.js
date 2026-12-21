import {routeClips} from './sequence.js?v=20261219a';

const epsilon=1e-7;
export const normalLength=c=>Number.isFinite(c.normalLength)&&c.normalLength>0?c.normalLength:c.length;
export const speedOf=c=>Number((normalLength(c)/c.length).toFixed(3));
export function partnerFor(items,owner,c){
  if(!c.strike)return null;
  const matches=items.filter(a=>a.type==='actor'&&a!==owner).flatMap(a=>
    (a.clips||[]).filter(o=>o.strike&&Math.abs(o.start-c.start)<epsilon&&Math.abs(o.length-c.length)<epsilon)
      .map(clip=>({item:a,clip})));
  return matches.length===1?matches[0]:null;
}

// Validate every affected lane before writing, so a locked cut cannot leave a partial edit.
export function changeSpeed(items,owner,clip,speed,paired=false){
  if(!Number.isFinite(speed)||speed<.1||speed>8)throw Error('请输入 0.1 到 8 之间的倍速。');
  const targets=[{item:owner,clip}];
  if(paired){
    const partner=partnerFor(items,owner,clip);
    if(!partner)throw Error('对应的对手片段已改变，请重新选择。');
    targets.push(partner);
  }
  const pending=[];
  for(const {item,clip:c} of targets){
    const base=normalLength(c),length=base/speed,delta=length-c.length;
    if(length<.2-epsilon)throw Error('变速后至少保留 0.2 秒，请降低倍速。');
    const linked=c.kind==='camera'&&c.cut;
    const owners=linked?items.filter(a=>a.type==='camera'): [item];
    for(const actor of owners){
      const source=c.kind==='route'?routeClips(actor):actor.clips||[];
      const changes=[];
      for(const other of source){
        if(other.kind!==c.kind||linked&&!other.cut)continue;
        if(actor===item&&other.id===c.id){
          changes.push({other,length,normalLength:base,start:c.start});
        }else if(other.start>=c.start+c.length-epsilon){
          changes.push({other,length:other.length,start:other.start+delta});
        }
      }
      if(!changes.length)continue;
      if(actor.locked)throw Error(actor.name+' 已锁定，请先解锁。');
      if(c.kind==='camera'){
        const fixed=source.filter(o=>o.kind==='camera'&&!changes.some(x=>x.other===o));
        if(changes.some(x=>fixed.some(o=>x.start<o.start+o.length-epsilon&&o.start<x.start+x.length-epsilon)))
          throw Error('调整后会与已有运镜重叠。');
      }
      pending.push({actor,source,changes,route:c.kind==='route'});
    }
  }
  for(const {actor,source,changes,route} of pending){
    if(route)actor.routeClips=source;
    for(const {other,...values} of changes)Object.assign(other,values);
  }
  return normalLength(clip)/speed;
}

export function splitSpeed(left,right){
  if(!left.normalLength)return;
  const ratio=left.normalLength/left.length;
  right.normalLength=right.length*ratio;
  left.normalLength=(left.length-right.length)*ratio;
}
