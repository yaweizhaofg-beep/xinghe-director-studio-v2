import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GLTFLoader} from '../vendor/three/GLTFLoader.js';
import {T,buildActor,renderPose} from '../director-studio/scene/scene.js';
import {sceneCollision,spaceCombatants} from '../director-studio/scene/collision.js';
import {performance as stage} from '../director-studio/timeline/performance.js';

// Load the real skeletons and skin weights without a browser or GPU.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
GLTFLoader.prototype.loadAsync=function(url){
  return this.parseAsync(new Uint8Array(fs.readFileSync(new URL(url))).buffer,'');
};
const actors=['male','female'].map((bodyType,i)=>({
  name:i?'角色B':'角色A',id:String(i),bodyType,type:'actor',pos:[0,0,0],path:[],
  visual:buildActor('#ffffff',bodyType)
}));
for(const a of actors){
  await a.visual.ready;
  assert.ok(a.visual.loaded,a.visual.error);
}
const frame='站前广场。0—2秒 @角色A 连续直拳，@角色B 格挡。2—4秒 @角色B 突然反击。4—7秒 @角色A 俯身回旋踢，@角色B 后仰闪避。';
const plan=stage(actors,[{frame,start:0,end:12}],'',{x:0,y:0,z:0,blueprint:{parts:[['box','站前广场',0,0,-.15,22,20,.15]]}});
const clips=actors.map(a=>plan.get(a).clips[0]);
assert.deepEqual(clips.map(c=>c.spin),['kick','evade']);
const floor=new T.Mesh(new T.BoxGeometry(6,.2,6));
floor.name='地面';floor.position.y=-.1;
function pose(fighters,u,ratio){
  for(const fighter of fighters){
    const {item,point,clip}=fighter;
    const root=item.visual.root;
    root.position.fromArray(point);
    root.rotation.set(0,clip.transition.yaw,0,'YXZ');
    const phase=fighter.u=Math.min(1,clip.spin==='kick'?u:u*ratio);
    renderPose({...item,...clip.pose,beat:{name:clip.strike,spin:clip.spin,u:phase}},0,0);
  }
  spaceCombatants(fighters);
}
for(const reverse of [true,false]){
  const fighters=actors.map((item,i)=>({item,clip:{...clips[reverse?1-i:i],opponentId:actors[1-i].id},point:[0,0,0]}));
  for(const [span,ratio] of [[1.18,1],[1,1.5]]){
    for(const f of fighters)f.point[0]=span*(f.clip.spin==='kick'?-.5:.5);
    let previous=null;
    const samples=120*Math.max(1,ratio);
    for(let i=0;i<=samples;i++){
      pose(fighters,i/samples,ratio);
      const {hit,groups}=sceneCollision(actors,previous,floor);
      assert.equal(hit,null,JSON.stringify({reverse,span,ratio,i,hit}));
      previous=groups;
    }
    const end=actors.map(a=>a.visual.root.position.clone());
    pose(fighters,.12,ratio);
    pose(fighters,1,ratio);
    assert.deepEqual(actors.map(a=>a.visual.root.position),end,'seeking must not accumulate movement');
  }
  // Real barriers and deeply overlapping locked characters must still stop playback.
  const wall=new T.Mesh(new T.BoxGeometry(.05,3,3));
  wall.name='墙';wall.position.set(.5,1,0);
  assert.equal(sceneCollision(actors,null,wall).hit?.kind,'backdrop');
  for(const f of fighters){f.point[0]=0;f.item.locked=true;}
  pose(fighters,0,1);
  assert.equal(sceneCollision(actors).hit?.kind,'actor');
  for(const a of actors)delete a.locked;
}
console.log('Paired combat collision checks OK');
