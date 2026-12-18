import assert from 'node:assert/strict';
import {parseCommand,compileSteps,planApproach} from '../director-studio/commands.js';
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
assert.equal(route.begin+route.seconds,5);
assert.equal(route.path.at(-1)[0],1.6-.57);
assert.deepEqual(actors,snapshot);
