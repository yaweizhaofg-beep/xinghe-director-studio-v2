import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GLTFLoader} from '../vendor/three/GLTFLoader.js';
import {T,buildActor,renderPose} from '../director-studio/scene/scene.js';
import {sceneCollision,spaceCombatants,segmentDistance,contactBands} from '../director-studio/scene/collision.js';
import {duelPoint,duelPhase,combatBeat} from '../director-studio/scene/duel.js';
import {categories,wording} from '../director-studio/ui/actions.js';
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
assert.deepEqual(plan.get(actors[0]).clips.map(c=>c.strike),['左直拳','右直拳','左直拳','抬臂格挡','俯身回旋踢']);
const clips=actors.map(a=>plan.get(a).clips.find(c=>c.spin));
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
const [,template,end]=categories.flatMap(([,items])=>items).find(([label])=>label.startsWith('威亚快打'));
const frame8=wording(template,...actors.map(a=>a.name));
const combo=stage(actors,[{frame:frame8,start:0,end}]);
const tracks=actors.map(a=>combo.get(a).clips);
assert.equal(tracks[0].length,14);
assert.ok(tracks[0].some(c=>c.strike==='后空翻'));
assert.ok(tracks[1].some(c=>c.strike==='威亚转体踢'));
for(const [fps,reverse] of [[24,false],[30,true],[60,false]]){
  let previous=null,firstPunch=Infinity,upsideDown=false;
  for(let tick=0;tick<=end*fps;tick++){
    const time=tick/fps;
    const fighters=actors.map((item,i)=>{
      const track=tracks[reverse?1-i:i],clip=track.findLast(c=>c.start<=time);
      const u=duelPhase(clip,(time-clip.start)/clip.length);
      const beat=combatBeat(clip,track,time,u);
      const yaw=i?-Math.PI/2:Math.PI/2;
      const point=duelPoint([i?.59:-.59,0,0],yaw,clip.strike,u);
      beat.offset=duelPoint([0,0,0],0,clip.strike,u);
      const root=item.visual.root;
      root.position.fromArray(point);
      root.rotation.set(0,yaw,0,'YXZ');
      renderPose({...item,pose:'fight',beat,collisionOnly:true},0,0);
      return {item,point,clip:{...clip,opponentId:actors[1-i].id},u};
    });
    spaceCombatants(fighters);
    const {hit,groups}=sceneCollision(actors,previous,floor);
    assert.equal(hit,null,JSON.stringify({fps,time,hit}));
    previous=groups;
    const lead=Number(reverse);
    const part=name=>groups[lead].find(c=>c.name===name);
    if(time<tracks[0][0].length){
      const h=part('Lhand');
      for(const p of groups[1-lead])firstPunch=Math.min(firstPunch,segmentDistance(h.a,h.b,p.a,p.b)-h.r-p.r);
    }
    if(fighters[lead].clip.strike==='后空翻'&&part('head').a.y<part('pelvis').a.y-.3)upsideDown=true;
  }
  assert.ok(upsideDown);
  assert.ok(firstPunch>=contactBands.hand[0]-.001&&firstPunch<=contactBands.hand[1]+.01,firstPunch);
}
console.log('Paired combat collision checks OK');
