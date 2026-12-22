import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from '../vendor/three/GLTFLoader.js';
import {T,buildActor,bodyTypes,renderPose,samplePath} from '../director-studio/scene/scene.js';
import {gaitPose} from '../director-studio/scene/gait.js';
import {sceneCollision} from '../director-studio/scene/collision.js';
import {duelPose,duelPhase,duelPoint,combatBeat} from '../director-studio/scene/duel.js';
import {parseCameraTags} from '../director-studio/cinematography.js';
import {performance as stage} from '../director-studio/timeline/performance.js';

globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
GLTFLoader.prototype.loadAsync=function(url){
  return this.parseAsync(new Uint8Array(readFileSync(new URL(url))).buffer,'');
};
const pos=bone=>bone.getWorldPosition(new T.Vector3());
const curve=Array.from({length:41},(_,i)=>[2*(1-Math.cos(i*.065)),0,2*Math.sin(i*.065)]);
for(const bodyType of Object.keys(bodyTypes)){
  const visual=buildActor('#fff',bodyType);
  await visual.ready;
  assert.ok(visual.loaded,visual.error);
  const {root,legs,joints}=visual;
  // A combination should carry momentum through a shared cut without
  // rotating the supporting foot with the striking shoulder.
  const combo=['左直拳','右直拳'].map((strike,i)=>({strike,duel:true,from:0,to:1,start:i*.5,length:.5}));
  const sample=t=>{
    const clip=combo[+(t>=.5)],u=duelPhase(clip,(t-clip.start)/clip.length);
    const beat=combatBeat(clip,combo,t,u);
    beat.offset=duelPoint([0,0,0],0,clip.strike,u);
    root.position.fromArray(beat.offset);root.rotation.set(0,0,0,'YXZ');
    renderPose({visual,bodyType,pose:'fight',beat,collisionOnly:true},0,0);
    return {wrist:pos(joints.leftWrist),foot:pos(joints.leftAnkle),head:pos(joints.head)};
  };
  const start=sample(0),join=sample(.5);
  assert.ok(join.head.distanceTo(start.head)>.01,bodyType+' should load the next punch');
  assert.ok(sample(.5-1e-6).wrist.distanceTo(join.wrist)<.0001,bodyType+' wrist jump');
  if(bodyType==='male')for(let n=0;n<=48;n++){
    const {foot}=sample(n/48);
    assert.ok(Math.hypot(foot.x-start.foot.x,foot.z-start.foot.z)<.05,'planted foot slipped');
  }
  assert.ok(sample(.5).wrist.distanceTo(join.wrist)<1e-6);
  root.position.set(0,0,0);root.rotation.set(0,0,0,'YXZ');
  for(const running of [false,true]){
    const actor={visual,bodyType,type:'actor',id:'a',name:'A',pose:running?'run':'stand',collisionOnly:true};
    for(const curved of [false,true]){
      const d=running?18:8;
      actor.path=curved?curve:[[0,0,0],[0,0,d]];
      actor.seconds=curved?(running?1.6:4):6;
      function frame(t){
        const {point,distance}=samplePath(actor.path,t),r=.25/distance;
        const a=samplePath(actor.path,t-r).point,b=samplePath(actor.path,t+r).point;
        root.position.fromArray(point);
        root.rotation.set(0,Math.atan2(b[0]-a[0],b[2]-a[2]),0,'YXZ');
        renderPose(actor,t,distance);
        return pos(joints.leftAnkle);
      }
      let last;
      for(let i=0;i<=120;i++){
        assert.ok(frame(i/120).toArray().every(Number.isFinite));
        const {hit,groups}=sceneCollision([actor],last);
        assert.equal(hit,null,JSON.stringify({bodyType,running,curved,i,hit}));
        last=groups;
      }
      const first=frame(.41);frame(.87);frame(0);
      assert.ok(first.distanceTo(frame(.41))<1e-7,'seek changed the pose');
      if(curved||bodyType!=='male')continue;

      const cycles=gaitPose(legs,0,d,running,6).steps/2;
      const start=frame((3-.08)/cycles);
      let drift=0;
      for(let i=-8;i<=8;i++){
        const foot=frame((3+i/100)/cycles);
        drift=Math.max(drift,Math.hypot(foot.x-start.x,foot.z-start.z));
      }
      assert.ok(drift<.01,'mid-stance drift '+drift);
      frame(3.25/cycles);
      root.updateMatrixWorld(true);
      const low=Math.min(...visual.soles.map(({mesh,i})=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld).y));
      assert.ok(running?low>.02:Math.abs(low)<.002,'floor clearance '+low);
      console.log(running?'run':'walk','mid-stance drift',Math.round(drift*10000)/10,'mm, clearance',Math.round(low*1000),'mm');
    }
  }
  for(const name of ['左直拳','右直拳','左勾拳','右勾拳','转身肘击']){
    const actor={visual,bodyType,type:'actor',name:'A',id:'a',pose:'fight',collisionOnly:true};
    let previous;
    for(const u of [0,.15,.25,.35,.41,.46,.51,.6,.7,.8,.9,1]){
      root.position.set(0,0,0);root.rotation.set(0,0,0,'YXZ');
      renderPose({...actor,beat:{name,u}},0,0);
      const {hit,groups}=sceneCollision([actor],previous);
      assert.equal(hit,null,JSON.stringify({bodyType,name,u,hit}));
      previous=groups;
      if(bodyType!=='male'||u!==.46||name==='转身肘击')continue;
      const sign=name.startsWith('左')?1:-1,side=sign>0?'left':'right';
      const hand=joints[side+'Wrist'].localToWorld(visual.palms[sign>0?'L':'R'].clone());
      const elbow=pos(joints[side+'Elbow']);
      if(name.endsWith('直拳')){
        assert.ok(Math.abs(hand.x)<.06&&hand.z>.8&&hand.y>1.3,name);
      }else{
        assert.ok((elbow.x-hand.x)*sign>.22&&Math.abs(hand.y-elbow.y)<.1,name);
      }
    }
  }
}

const guard=duelPose({name:'左直拳',u:0}).angles;
for(const name of ['左直拳','右勾拳','转身肘击','高位侧踢','弯腰下潜','扫堂腿']){
  for(const u of [0,1])assert.deepEqual(duelPose({name,u}).angles,guard);
}
const actors=['角色A','角色B'].map((name,i)=>({id:name,name,path:[],pos:[i*1.18,0,0]}));
const doc=readFileSync(new URL('../docs/人物动作提示词.md',import.meta.url),'utf8');
const example=doc.match(/```text\s+([^\x60]+)```/)[1];
const {rows}=parseCameraTags(example,[{name:'机位1',id:'1'}]);
const cast=stage(actors,rows);
assert.deepEqual(cast.get(actors[0]).clips.map(c=>c.strike),['左直拳','右直拳','左勾拳','弯腰下潜','俯身回旋踢']);
console.log('Eight rigs, straight and curved routes, synchronized fight prompt OK');
