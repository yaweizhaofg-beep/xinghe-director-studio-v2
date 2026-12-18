import assert from 'node:assert/strict';
import {parseCommand,compileSteps,planApproach,keepIndependentClips,verifyDirection} from '../director-studio/commands.js';
import {poseNames} from '../director-studio/scene/scene.js?v=sequence1';

const actors=['小林','小包','小林子','角色B'].map((name,i)=>({
  name,pos:[i*2,0,0],path:[],pose:'stand',yaw:-Math.PI/2
}));
const parse=text=>parseCommand(text,actors,actors[1],poseNames);
const request=parse('让小林去找小包走到小包面前蹲下来拥抱小包');
assert.equal(request.actor,actors[0]);
assert.equal(request.target,actors[1]);
assert.equal(request.move.front,true);
assert.deepEqual(compileSteps(request,0,0).map(c=>c.pose.pose),['squat','lowHug']);
assert.equal(parse('让他去找B').target,actors[3]);
assert.equal(parse('小林子用4秒跑向小包，然后蹲下，再抱住他').actor,actors[2]);
assert.deepEqual(parse('让小林挥手2秒，鞠躬3秒').steps.map(s=>s.seconds),[2,3]);
for(const input of ['让小林去找小林','让小林去找小包飞走','让小林去找小白','让小林用0秒去找小包']){
  assert.throws(()=>parse(input));
}
actors[1].path=[[2,0,0],[1.6,0,0]];
actors[1].begin=1;
actors[1].seconds=4;
const snapshot=structuredClone(actors);
const route=planApproach(request);
assert.equal(route.begin,0);
assert.equal(route.path.at(-1)[0],2-.57);
assert.deepEqual(actors,snapshot);

const painted=parse('让小林根据路线去找小包并走到小包面前蹲下来拥抱小包');
assert.equal(painted.move.along,true);
assert.equal(painted.move.front,true);
assert.throws(()=>planApproach(painted),/小林画一条路线/);
actors[0].path=[[0,0,0],[.3,0,.7],[.9,0,.8],[1.6,0,0]];
const original=structuredClone(actors[0].path);
const approach=planApproach(painted);
assert.deepEqual(approach.path.slice(0,3),original.slice(0,3));
assert.deepEqual(actors[0].path,original);
assert.deepEqual(compileSteps(painted,approach.seconds,approach.yaw).map(c=>c.pose.pose),['squat','lowHug']);
for(const prefix of ['按照我画的路线','沿着粉色路径','按蓝色路线','顺着轨迹','按这条线','根据路线，']){
  const command=parse('让小林'+prefix+'用4秒去找小包并走到小包面前');
  assert.equal(command.move.along,true);
  assert.equal(command.move.seconds,4);
}

const generated=compileSteps(painted,4,0);
const manual={start:1,length:2};
const prior={begin:0,seconds:4,path:original,clips:[manual,...generated]};
assert.deepEqual(keepIndependentClips(prior),[manual]);
generated[0].routeAction=false;
assert.deepEqual(keepIndependentClips(prior),[manual,generated[0]]);
for(const clip of generated)delete clip.routeAction;
assert.deepEqual(keepIndependentClips(prior),[manual]);
assert.deepEqual(planApproach({...painted,actor:{...actors[0],drawnPath:original,path:approach.path}}),approach);

for(const text of ['找小包，然后小林蹲下抱住小包','小林找小包，然后小林蹲下抱住小包','让小林去找小包，接着让小林蹲下抱住小包']){
  const r=parse(text);
  assert.equal(r.actor,actors[0]);
  assert.equal(r.target,actors[1]);
  assert.deepEqual(compileSteps(r,2,0).map(c=>c.pose.pose),['squat','lowHug']);
}
assert.throws(()=>parse('小林找小包，然后角色B蹲下'));

const currentGoal={point:[3,0,2],yaw:Math.PI/2};
const fixed=planApproach(request,currentGoal);
assert.deepEqual(fixed.path.at(-1),[3.57,0,2]);
const correction='让小林走到小包面前不是小包走到小林面前';
assert.throws(()=>verifyDirection(correction,parse('让小包去找小林'),actors));
verifyDirection(correction,request,actors);
