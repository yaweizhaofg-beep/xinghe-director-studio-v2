import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {approachDuel} from '../director-studio/timeline/approach.js';
import {performance as stage} from '../director-studio/timeline/performance.js';
import {supportHeight,seatDuelFeet} from '../director-studio/scene/backdrop-collision.js';
import {T,samplePath} from '../director-studio/scene/scene.js';
import {parseCameraTags,compilePlan} from '../director-studio/cinematography.js';
import {duelCuts} from '../director-studio/scene/duel-camera.js';
const cam={id:'1',name:'机位1',pos:[0,2,7],target:[0,1,0],focal:35};
const prompt=readFileSync(new URL('../director-studio/examples/石桥单机位对打.txt',import.meta.url),'utf8');
const {shots}=compilePlan(parseCameraTags(prompt,[cam]),cam,()=>cam);
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const ground=process.argv[2]?(await new GLTFLoader().parseAsync(new Uint8Array(readFileSync(process.argv[2])).buffer,'')).scene:new T.Group();
if(!process.argv[2]){
  for(const [x,w,y] of [[0,7,0],[3.75,.493,-.08],[4.25,.493,-.155]]){
    const slab=new T.Mesh(new T.BoxGeometry(w,.2,4));
    slab.position.set(x,y-.1,0);ground.add(slab);
  }
}
const h=supportHeight(ground);
const actors=['小红','小蓝'].map((name,i)=>({id:name,name,pos:[i?Number(process.argv[3]||4.46):Number(process.argv[4]||-2.72),0,0],path:[]}));

const cast=stage(actors,shots);
approachDuel(cast,shots,h);
const cuts=shots.flatMap(s=>duelCuts({start:s.start,length:s.end-s.start,mode:s.movement,
  frame:s.frame,followCast:actors.map(a=>a.id)},cast));
assert.equal(cuts.length,7);
assert.ok(cuts.every(c=>c.mode!=='overhead'));
assert.equal(cuts.at(-1).start+cuts.at(-1).length,15);
// Replay the original saved route, which kept the initial mark above the stairs.
if(process.env.SAVED)for(const actor of actors)cast.get(actor).path[0]=actor.pos.slice();

import {GLTFLoader} from '../vendor/three/GLTFLoader.js';
import {buildActor,renderPose} from '../director-studio/scene/scene.js';
import {spaceCombatants,sceneCollision} from '../director-studio/scene/collision.js';
import {duelPoint,duelPhase,combatBeat} from '../director-studio/scene/duel.js';
import {liveClip,phase,routePhase} from '../director-studio/timeline/sequence.js';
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
for(let i=0;i<(process.env.SHORT?90:900);i++){
  const t=i/60,fighters=[];
  for(const item of actors){
    const c=liveClip(item,t),root=item.visual.root,u=routePhase(item,t);
    const v=samplePath(item.path,u);
    root.position.fromArray(v.point);root.rotation.set(0,v.yaw,0,'YXZ');
    if(!c){renderPose(item,u,v.distance);continue;}
    const f=duelPhase(c,phase(c,t));
    const point=duelPoint(v.point,c.transition.yaw,c.strike,f);
    root.position.fromArray(point);root.rotation.y=c.transition.yaw;
    const beat=combatBeat(c,item.clips,t,f);
    beat.offset=duelPoint([0,0,0],0,c.strike,f);
    renderPose({...item,...c.pose,collisionOnly:i%6!==0,beat},0,0);
    if(i%31===1){
      const y=root.position.y;
      root.position.fromArray(point);root.rotation.set(0,c.transition.yaw,0,'YXZ');
      renderPose({...item,...c.pose,beat},0,0);
      assert.ok(Math.abs(y-root.position.y)<1e-6);
    }
    fighters.push({item,clip:c,point,u:f});
  }
  spaceCombatants(fighters);
  seatDuelFeet(actors,ground);
  const {hit,groups}=sceneCollision(actors,previous,ground);
  assert.equal(hit,null,JSON.stringify({t,hit,action:fighters[0]?.clip.label}));
  previous=groups;
}
console.log('Bridge duel passed',process.argv.slice(2));
