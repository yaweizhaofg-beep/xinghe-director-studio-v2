import {routeClips,routePhase} from '../timeline/sequence.js?v=20261219a';

// Handles are local offsets, so moving a knot or duplicating a camera preserves the curve.
export const offset=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
export const difference=(a,b)=>offset(a,b,-1);
export const distance=(a,b)=>Math.hypot(...difference(a,b));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export function tangent(points,i,smooth=true){
  const p=points[i],before=points[i-1]||p,after=points[i+1]||p;
  const d=difference(after,before),length=Math.hypot(...d)||1;
  return [before,after].map((other,j)=>smooth?
    d.map(v=>v/length*distance(other,p)*(j?1:-1)/3):difference(other,p).map(v=>v/3));
}
export function controlPoints(points,handles,i){
  return [points[i],offset(points[i],handles[i][1]),offset(points[i+1],handles[i+1][0]),points[i+1]];
}
export function cubic([a,b,c,d],t){
  const s=1-t;
  return a.map((v,i)=>s*s*s*v+3*t*s*s*b[i]+3*t*t*s*c[i]+t*t*t*d[i]);
}
// de Casteljau subdivision inserts an anchor without reshaping either half.
export function splitSegment(points,handles,i,t){
  const [a,b,c,d]=controlPoints(points,handles,i);
  const e=mix(a,b,t),f=mix(b,c,t),g=mix(c,d,t);
  const h=mix(e,f,t),j=mix(f,g,t),p=mix(h,j,t);
  handles[i][1]=difference(e,a);handles[i+1][0]=difference(g,d);
  points.splice(i+1,0,p);handles.splice(i+1,0,[difference(h,p),difference(j,p)]);
}

export function buildRail(points,handles){
  const samples=[points[0]],lengths=[0],segments=[];
  const steps=40;
  for(let i=0;i<points.length-1;i++){
    const controls=controlPoints(points,handles,i);
    segments.push(controls);
    for(let j=1;j<=steps;j++){
      const p=cubic(controls,j/steps);
      lengths.push(lengths.at(-1)+distance(samples.at(-1),p));samples.push(p);
    }
  }
  const length=lengths.at(-1);
  function at(u){
    if(u<=0||!length)return points[0];
    if(u>=1)return points.at(-1);
    const d=u*length;
    let l=0,r=samples.length-1;
    while(l+1<r){const m=(l+r)>>1;if(lengths[m]<d)l=m;else r=m;}
    const t=(d-lengths[l])/(lengths[r]-lengths[l]||1);
    return cubic(segments[Math.floor(l/steps)],(l%steps+t)/steps);
  }
  return {at,length,samples};
}
const rails=new WeakMap();
// The editor drags anchors in place. Playback replaces the path on commit.
export function invalidateRail(points){rails.delete(points);}
export function cameraRail(item){
  const {path,pathHandles}=item;
  if(!pathHandles||pathHandles.length!==path.length||path.length<2)return null;
  let cached=rails.get(path);
  if(cached?.handles!==pathHandles){
    cached={handles:pathHandles,rail:buildRail(path,pathHandles)};
    rails.set(path,cached);
  }
  return cached.rail;
}
export function railPosition(item,time){
  const rail=cameraRail(item);
  if(!rail)return null;
  const clips=routeClips(item);
  if(!clips.length)return null;
  // Only override procedural shots and keyed positions inside the manual interval.
  if(item.keys?.length||item.clips?.some(c=>c.kind==='camera')){
    const start=Math.min(...clips.map(c=>c.start)),end=Math.max(...clips.map(c=>c.start+c.length));
    if(time<start)return null;
    if(time>=end&&item.clips?.some(c=>c.start>=end&&c.start<=time))return null;
    if(time>end&&(item.keys?.length||item.clips?.some(c=>c.start<=time&&c.start+c.length>time)))return null;
  }
  return rail.at(routePhase(item,time));
}

// Symmetric, absolute-time sampling keeps preview, scrubbing and export in sync.
// Never average across a cut, or shift the ends of a path.
export function stabilizedPose(item,time,sample){
  const pose=sample(time),strength=item.stabilization;
  if(!strength)return pose;
  let radius=Math.min(time,strength===2 ? .164 : .094);
  for(const c of [...(item.clips||[]),...routeClips(item)]){
    radius=Math.min(radius,Math.abs(c.start-time),Math.abs(c.start+c.length-time));
  }
  if(item.keys?.length)radius=Math.min(radius,Math.abs(item.keys[0].time-time),Math.abs(item.keys.at(-1).time-time));
  if(radius<1e-5)return pose;
  const position=pose.position.clone().multiplyScalar(6),target=pose.target.clone().multiplyScalar(6);
  let focal=pose.focal*6,roll=(pose.roll||0)*6;
  for(const i of [-2,-1,1,2]){
    const p=sample(time+radius*i*.49999),w=Math.abs(i)===1?4:1;
    position.addScaledVector(p.position,w);target.addScaledVector(p.target,w);
    focal+=p.focal*w;roll+=(p.roll||0)*w;
  }
  return {...pose,position:position.multiplyScalar(1/16),target:target.multiplyScalar(1/16),focal:focal/16,roll:roll/16};
}
