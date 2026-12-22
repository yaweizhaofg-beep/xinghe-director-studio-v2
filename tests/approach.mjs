import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {approachDuel} from '../director-studio/timeline/approach.js';
import {performance as stage} from '../director-studio/timeline/performance.js';
import {supportHeight} from '../director-studio/scene/backdrop-collision.js';
import {T,samplePath} from '../director-studio/scene/scene.js';
import {parseCameraTags,compilePlan} from '../director-studio/cinematography.js';
import {duelCuts} from '../director-studio/scene/duel-camera.js';
const cam={id:'1',name:'机位1',pos:[0,2,7],target:[0,1,0],focal:35};
const prompt=readFileSync(new URL('../director-studio/examples/双机位俯拍提示词.txt',import.meta.url),'utf8')
.replaceAll('机位2','机位1').replaceAll('角色A','小红').replaceAll('角色B','小蓝').replaceAll('站前广场','石桥').replaceAll('@4s','@5s');
const {shots}=compilePlan(parseCameraTags(prompt,[cam]),cam,()=>cam);
const actors=['小红','小蓝'].map((name,i)=>({id:name,name,pos:[i?6:-6,0,0],path:[]}));
const ground=new T.Mesh(new T.BoxGeometry(15,.2,4));ground.position.y=-.1;
const cast=stage(actors,shots);
approachDuel(cast,shots,supportHeight(ground));
const [a,b]=cast.values();
assert.deepEqual(actors[0].pos,[-6,0,0]);
for(const patch of [a,b]){
  assert.equal(patch.routeClips[0].length,patch.clips[0].start);
  assert.equal(patch.clips.length,12);
  assert.equal(patch.clips.at(-1).start+patch.clips.at(-1).length,15);
}
for(let i=0;i<=100;i++){
  const dx=samplePath(b.path,i/100).point[0]-samplePath(a.path,i/100).point[0];
  assert.ok(Math.abs(dx-(12-10.82*i/100))<1e-5);
}
assert.equal(shots.flatMap(s=>duelCuts({start:s.start,length:s.end-s.start,mode:s.movement,frame:s.frame,followCast:actors.map(a=>a.id)},cast)).length,7);
const rising=stage(actors,shots);
approachDuel(rising,shots,x=>.2*(6-Math.abs(x)));
assert.ok(rising.get(actors[0]).path.at(-1)[1]>1);
assert.throws(()=>approachDuel(stage(actors,shots),shots,x=>Math.abs(x)<3?null:0),/落差/);
console.log('12m approach, 15s, 7 cuts OK');

import {GLTFLoader} from '../vendor/three/GLTFLoader.js';
import {buildActor,renderPose} from '../director-studio/scene/scene.js';
import {spaceCombatants,sceneCollision} from '../director-studio/scene/collision.js';
import {duelPoint,duelPhase} from '../director-studio/scene/duel.js';
import {liveClip,phase,routePhase} from '../director-studio/timeline/sequence.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
GLTFLoader.prototype.loadAsync=function(url){
  return this.parseAsync(new Uint8Array(readFileSync(new URL(url))).buffer,'');
};
for(const actor of actors){
  const bodyType=actor===actors[0]?'female':'male';
  Object.assign(actor,cast.get(actor),{type:'actor',bodyType,visual:buildActor('#ffffff',bodyType)});
  await actor.visual.ready;
  assert.ok(actor.visual.loaded);
}
let previous;
for(let i=0;i<900;i++){
  const t=i/60,fighters=[];
  for(const item of actors){
    const c=liveClip(item,t),root=item.visual.root,u=routePhase(item,t);
    const v=samplePath(item.path,u);
    root.position.fromArray(v.point);root.rotation.set(0,v.yaw,0,'YXZ');
    if(!c){renderPose(item,u,v.distance);continue;}
    const f=duelPhase(c,phase(c,t));
    const point=duelPoint(v.point,c.transition.yaw,c.strike,f);
    root.position.fromArray(point);root.rotation.y=c.transition.yaw;
    renderPose({...item,...c.pose,collisionOnly:i%6!==0,beat:{name:c.strike,u:f,spin:c.spin,duel:c.duel}},0,0);
    if(i%31===1){
      const y=root.position.y;
      root.position.fromArray(point);root.rotation.set(0,c.transition.yaw,0,'YXZ');
      renderPose({...item,...c.pose,beat:{name:c.strike,u:f,spin:c.spin,duel:c.duel}},0,0);
      assert.ok(Math.abs(y-root.position.y)<1e-6);
    }
    fighters.push({item,clip:c,point,u:f});
  }
  spaceCombatants(fighters);
  const {hit,groups}=sceneCollision(actors,previous,ground);
  assert.equal(hit,null,JSON.stringify({t,hit,action:fighters[0]?.clip.label}));
  previous=groups;
}
console.log('900 full-body collision samples OK');
// Same rig at 0.03s on a lowered bridge deck, then below it and in empty space.
const blue=actors[1],v=blue.visual;
const deck=new T.Mesh(new T.BoxGeometry(15,.2,4));
deck.position.y=-.35;
function place(y){
  const u=routePhase(blue,.03),value=samplePath(blue.path,u);
  v.root.position.fromArray(value.point);v.root.position.y=y;
  v.root.rotation.set(0,value.yaw,0,'YXZ');
  renderPose(blue,u,value.distance);
}
place(-.25);
assert.equal(sceneCollision([blue],null,deck).hit,null);
assert.equal(sceneCollision([blue]).hit?.kind,'ground');
place(-.36);
assert.ok(sceneCollision([blue],null,deck).hit);
console.log('0.03s bridge support and penetration checks OK');
