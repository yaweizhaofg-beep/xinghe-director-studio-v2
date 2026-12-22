import {backdropCheck,supportHeight} from './backdrop-collision.js?v=bridge1';
import * as T from '../../vendor/three/three.module.js';
const V=()=>new T.Vector3();
const parts={torso:'上身',pelvis:'髋部',head:'头部',upperarm:'上臂',forearm:'前臂',hand:'手',thigh:'大腿',calf:'小腿',foot:'脚'};
function limb(name){
 const side=name[0]==='L'?'左':name[0]==='R'?'右':'';
 return side+parts[name.slice(side?1:0)];
}
export function segmentDistance(a,b,c,d){
 const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c),A=u.dot(u),B=u.dot(v),C=v.dot(v),D=u.dot(w),E=v.dot(w);let s=0,t=0;
 if(A<1e-10&&C<1e-10)return a.distanceTo(c);
 if(A<1e-10)t=T.MathUtils.clamp(E/C,0,1);
 else if(C<1e-10)s=T.MathUtils.clamp(-D/A,0,1);
 else{const den=A*C-B*B;s=den>1e-10?T.MathUtils.clamp((B*E-C*D)/den,0,1):0;t=(B*s+E)/C;if(t<0){t=0;s=T.MathUtils.clamp(-D/A,0,1);}else if(t>1){t=1;s=T.MathUtils.clamp((B-D)/A,0,1);}}
 return a.clone().addScaledVector(u,s).distanceTo(c.clone().addScaledVector(v,t));
}
function segmentBoxDistance(a,b,box){
 const delta=b.clone().sub(a),cuts=[0,1];for(const k of ['x','y','z'])if(Math.abs(delta[k])>1e-10)for(const bound of [box.min[k],box.max[k]]){const t=(bound-a[k])/delta[k];if(t>0&&t<1)cuts.push(t);}cuts.sort((x,y)=>x-y);let best=Infinity;
 const at=t=>{const p=a.clone().addScaledVector(delta,t);return p.distanceToSquared(box.clampPoint(p,V()));};
 for(let i=0;i<cuts.length-1;i++){const lo=cuts[i],hi=cuts[i+1],mid=(lo+hi)/2;let numerator=0,denominator=0;for(const k of ['x','y','z']){const p=a[k]+delta[k]*mid;if(p<box.min[k]||p>box.max[k]){const bound=p<box.min[k]?box.min[k]:box.max[k];numerator+=delta[k]*(a[k]-bound);denominator+=delta[k]*delta[k];}}const t=denominator?T.MathUtils.clamp(-numerator/denominator,lo,hi):lo;best=Math.min(best,at(lo),at(hi),at(t));}return Math.sqrt(best);
}
const skeletons=new WeakMap();
export function actorCapsules(item){
 const v=item.visual;if(!v?.loaded||item.hidden)return [];
 v.root.updateWorldMatrix(true,true);
 let bones=skeletons.get(v.model);
 if(!bones){bones=new Map();v.model.traverse(n=>{if(!bones.has(n.name))bones.set(n.name,n);});skeletons.set(v.model,bones);}
 const p=name=>V().setFromMatrixPosition(bones.get(name).matrixWorld);
 const factor=v.height/1.75*Math.max(...(item.scale||[1,1,1]));const bulk=({muscular:1.16,broad:1.18,slim:.88})[item.bodyType]||1;
 const frame={origin:v.root.getWorldPosition(V()),rotation:v.root.getWorldQuaternion(new T.Quaternion()),supportY:v.supportY};
 const defs=[['torso','Waist','Spine02',.145],['pelvis','L_Thigh','R_Thigh',.105],['head','Head','Head',.115*(item.bodyType==='chibi'?1.8:item.bodyType==='child'?1.3:1)]];
 for(const side of ['L','R'])defs.push([side+'upperarm',side+'_Upperarm',side+'_Forearm',.058],[side+'forearm',side+'_Forearm',side+'_Hand',.048],[side+'hand',side+'_Hand',side+'_Hand',.06],[side+'thigh',side+'_Thigh',side+'_Calf',.078],[side+'calf',side+'_Calf',side+'_Foot',.058],[side+'foot',side+'_Foot',side+'_ToeBase',.04]);
 return defs.map(([name,start,end,r])=>{const a=p(start),b=p(end);if(name.endsWith('hand')&&v.palms){const side=name[0],hand=bones.get(side+'_Hand');b.copy(v.palms[side]).applyMatrix4(hand.matrixWorld);r=.038*(item.partScale?.[side==='L'?'leftWrist':'rightWrist']||1);}
 if(name==='torso')a.lerp(b,.25);if(name.endsWith('calf'))b.lerp(a,.12);return {frame,name,start,end,a,b,r:r*factor*bulk*(name==='torso'&&item.bodyType==='teen'?.78:1),actor:item.id,label:item.name};});
}
// Bound the necessary retreat along the line between the two stances. Use the
// animated bones (including palm tips), so changing rigs or speed still works.
// The result is evaluated from scratch on every pose, including seeks/exports.
export function combatRetreat(left,right,axis,limit=.6,clearance=.018){
 // Compare both depth and lateral clearance. Checking just the instantaneous
 // distance misses a foot which has already crossed behind a raised guard.
 const offsetA=V(),offsetB=V();
 const pad=clearance+.007,fade=clearance+.057;
 let move=0;
 for(const a of left)for(const b of right){
   const radius=a.r+b.r;
   const overlap=Math.max(a.a.dot(axis),a.b.dot(axis))-Math.min(b.a.dot(axis),b.b.dot(axis));
   if(overlap+radius+pad<=move)continue;
   const distanceAt=d=>segmentDistance(a.a,a.b,offsetA.copy(b.a).addScaledVector(axis,d),offsetB.copy(b.b).addScaledVector(axis,d));
   // Distance between two convex segments is convex along this line. Find
   // the closest approach first, then the exit on its far side.
   let low=0,high=Math.max(0,overlap);
   if(distanceAt(0)>high+radius+fade)continue;
   for(let n=0;n<12&&high-low>.001;n++){
     const third=(high-low)/3;
     if(distanceAt(low+third)<distanceAt(high-third))high-=third;
     else low+=third;
   }
   const gap=distanceAt(low)-radius;
   if(gap>=fade)continue;
   high=overlap+radius+pad;
   for(let n=0;n<10&&high-low>.001;n++){
     const mid=(low+high)/2;
     if(distanceAt(mid)<radius+clearance)low=mid;else high=mid;
   }
   move=Math.max(move,high*(1-T.MathUtils.smoothstep(gap,clearance,fade)));
 }
 return Math.min(limit,move);
}

// Surface clearance in metres at reference height. These are targets for the
// contact window, never a reason to undo a dodge or override a collision.
export const contactBands={hand:[.025,.07],foot:[.045,.12]};
function closeStrike(attack,defence,own,other,u,scale){
 if(/后空翻|下腰闪避|后仰闪避|交错回望/.test(defence))return 0;
 const part=/直拳|勾拳/.test(attack)?(attack.startsWith('左')?'Lhand':'Rhand'):
   attack==='转身肘击'?'Rforearm':/踢|扫堂腿/.test(attack)?'Rfoot':null;
 if(!part)return 0;
 const weight=T.MathUtils.smoothstep(u,.12,.39)*(1-T.MathUtils.smoothstep(u,.63,.88));
 if(!weight)return 0;
 const [low,high]=contactBands[part==='Rfoot'?'foot':'hand'].map(x=>x*scale);
 let nearest=Infinity,gap=Infinity;
 for(const a of own)for(const b of other){
   const clearance=segmentDistance(a.a,a.b,b.a,b.b)-a.r-b.r;
   if(clearance<=low)return 0;
   nearest=Math.min(nearest,clearance);
   if(a.name===part)gap=Math.min(gap,clearance);
 }
 const target=(low+high)/2;
 if(!Number.isFinite(gap)||gap<=target)return 0;
 // A translation cannot decrease any pair's distance by more than its length.
 const limit=(part==='Rforearm'?.19:part==='Rfoot'?.14:.12)*scale;
 return weight*Math.min(nearest-low,gap-target,limit);
}
export function spaceCombatants(fighters){
 for(let i=0;i<fighters.length;i++)for(let j=i+1;j<fighters.length;j++){
   const {item:a,clip:first,point:p,u:firstPhase}=fighters[i],{item:b,clip:second,point:q,u:secondPhase}=fighters[j];
   if((first.opponentId&&first.opponentId!==b.id)||(second.opponentId&&second.opponentId!==a.id))continue;
   if(a.locked&&b.locked)continue;
   const axis=V().fromArray(q).sub(V().fromArray(p));axis.y=0;
   if(axis.lengthSq()<1e-8)continue;
   const span=axis.length();axis.normalize();
   const left=actorCapsules(a),right=actorCapsules(b);
   const reach=(a.visual.height*(a.scale?.[1]||1)+b.visual.height*(b.scale?.[1]||1))/3.5;
   const moves=first.strike+' '+second.strike;
   const band=/踢|扫堂腿/.test(moves)?contactBands.foot:/直拳|勾拳|肘击/.test(moves)?contactBands.hand:null;
   const clearance=first.duel&&second.duel&&band?Math.max(.018,band[0]*reach):.018;
   let move=combatRetreat(left,right,axis,.6,clearance);
   if(first.spin&&second.spin&&first.spin!==second.spin){
     // When only one clip is retimed, the guard can return before the leg
     // folds. Give the defender room throughout the sweep, not just on impact.
     const kick=first.spin==='kick'?firstPhase:secondPhase;
     const mismatch=Math.abs(firstPhase-secondPhase);
     const sweep=T.MathUtils.smoothstep(kick,.22,.46)*(1-T.MathUtils.smoothstep(kick,.7,.9));
     const retreat=.34*sweep*T.MathUtils.smoothstep(mismatch,.035,.21);
     move=Math.max(move,Math.min(.6,(1.18+retreat)*reach-span));
   }
   if(!move&&first.duel&&second.duel&&span<1.65*reach&&Math.abs(firstPhase-secondPhase)<.05){
     move=-Math.max(closeStrike(first.strike,second.strike,left,right,firstPhase,reach),
       closeStrike(second.strike,first.strike,right,left,secondPhase,reach));
   }
   if(!move)continue;
   // Preserve the kick's planted foot. A locked partner never changes position.
   const share=a.locked?0:b.locked?1:first.spin==='kick'?0:second.spin==='kick'?1:.5;
   a.visual.root.position.addScaledVector(axis,-move*share);
   b.visual.root.position.addScaledVector(axis,move*(1-share));
   a.visual.root.updateMatrixWorld(true);b.visual.root.updateMatrixWorld(true);
 }
}

function selfPair(a,b){
 if(a.start===b.start||a.start===b.end||a.end===b.start||a.end===b.end)return false;
 const pair=[a.name,b.name].sort().join(':');if(['head:torso','pelvis:torso'].includes(pair))return false;
 return true;
}
function trimmed(a,b){
 const result={...a,a:a.a.clone(),b:a.b.clone()};
 if((b.name==='torso'&&a.name.endsWith('upperarm'))||(['pelvis','torso'].includes(b.name)&&a.name.endsWith('thigh')))result.a.lerp(result.b,.55);
 return result;
}
function propBoxes(items){const boxes=[];for(const item of items.filter(i=>i.type==='prop'&&!i.hidden)){item.visual.root.updateMatrixWorld(true);item.visual.root.traverse(n=>{if(!n.isMesh)return;if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();const s=n.getWorldScale(V());boxes.push({name:item.name,id:item.id,box:n.geometry.boundingBox,inverse:n.matrixWorld.clone().invert(),scale:Math.min(Math.abs(s.x),Math.abs(s.y),Math.abs(s.z))});});}return boxes;}
// A separating axis rules out contact before the exact segment test.
function separated(a,b,r){
 for(const k of ['x','z','y']){
   if(Math.min(a.a[k],a.b[k])-Math.max(b.a[k],b.b[k])>=r||
      Math.min(b.a[k],b.b[k])-Math.max(a.a[k],a.b[k])>=r)return true;
 }
 return false;
}
function checkFrame(groups,boxes,stage,surface){
 const tolerance=.008;
 for(const group of groups){
  const {origin,supportY}=group[0].frame;
  const y=supportY??origin.y;
  // Only a verified mesh under the feet can replace the default ground.
  const floor=surface&&y<0?Math.min(0,surface(origin.x,y,origin.z)??0):0;
  for(const a of group){
   if(Math.min(a.a.y,a.b.y)-a.r<floor-.035)return {kind:'ground',message:a.label+'的'+limb(a.name)+'低于地面',part:a.name};
   const obstacle=stage?.(a);
   if(obstacle)return {kind:'backdrop',message:a.label+'碰到「'+obstacle+'」，请调整路线或站位',part:a.name};
   for(const box of boxes){const distance=segmentBoxDistance(a.a.clone().applyMatrix4(box.inverse),a.b.clone().applyMatrix4(box.inverse),box.box)*box.scale;if(distance<a.r-tolerance)return {kind:'prop',message:a.label+'与'+box.name+'发生碰撞',part:a.name};}
  }
  for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){const a=group[i],b=group[j];if(separated(a,b,a.r+b.r-tolerance)||!selfPair(a,b))continue;const x=trimmed(a,b),y=trimmed(b,a);if(segmentDistance(x.a,x.b,y.a,y.b)<x.r+y.r-tolerance)return {kind:'self',message:a.label+'的肢体触碰身体',part:a.name+':'+b.name};}
 }
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++)for(const a of groups[i])for(const b of groups[j]){
   if(!separated(a,b,a.r+b.r-tolerance)&&segmentDistance(a.a,a.b,b.a,b.b)<a.r+b.r-tolerance){
     return {kind:'actor',message:a.label+'的'+limb(a.name)+'碰到'+b.label+'的'+limb(b.name)+'，请拉开站距或错开动作',part:a.name+':'+b.name};
   }
 }
 return null;
}
// Interpolate articulation locally. World-space chords shrink a rotating body.
function sweepGroup(group,old,t){
 const current=group[0].frame,prior=old.get(group[0].actor+':'+group[0].name)?.frame;
 if(!prior)return group;
 const origin=prior.origin.clone().lerp(current.origin,t);
 const rotation=prior.rotation.clone().slerp(current.rotation,t);
 const from=prior.rotation.clone().invert(),to=current.rotation.clone().invert();
 function sample(a,b){
   const local=a.clone().sub(prior.origin).applyQuaternion(from);
   const next=b.clone().sub(current.origin).applyQuaternion(to);
   return local.lerp(next,t).applyQuaternion(rotation).add(origin);
 }
 const supportY=T.MathUtils.lerp(prior.supportY??prior.origin.y,current.supportY??current.origin.y,t);
 return group.map(c=>{
   const p=old.get(c.actor+':'+c.name);
   return p?{...c,frame:{origin,rotation,supportY},a:sample(p.a,c.a),b:sample(p.b,c.b),r:T.MathUtils.lerp(p.r,c.r,t)}:c;
 });
}
export function sceneCollision(items,previous=null,backdrop=null){
 const groups=items.filter(i=>i.type==='actor'&&!i.hidden).map(actorCapsules).filter(g=>g.length),boxes=propBoxes(items);
 const stage=backdropCheck(backdrop,groups,previous,segmentDistance);
 const surface=backdrop?supportHeight(backdrop):null;
 const final=checkFrame(groups,boxes,stage,surface);if(final)return {hit:final,groups};
 if(previous){let travel=0;const old=new Map(previous.flat().map(c=>[c.actor+':'+c.name,c]));for(const c of groups.flat()){const p=old.get(c.actor+':'+c.name);if(p)travel=Math.max(travel,c.a.distanceTo(p.a),c.b.distanceTo(p.b));}
  if(travel>10)return {hit:{kind:'sweep',message:'单次移动距离过大，请分段移动'},groups};
  const steps=Math.ceil(travel/.025);
  for(let step=1;step<steps;step++){
    const sample=groups.map(g=>sweepGroup(g,old,step/steps));
    const hit=checkFrame(sample,boxes,stage,surface);
    if(hit)return {hit,groups};
  }
 }
 return {hit:null,groups};
}
