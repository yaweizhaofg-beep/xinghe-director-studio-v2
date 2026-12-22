import assert from 'node:assert/strict';
import {Vector3} from '../vendor/three/three.module.js';
import {buildRail,cameraRail,controlPoints,cubic,distance,invalidateRail,railPosition,splitSegment,stabilizedPose,tangent} from '../director-studio/scene/camera-path.js';

const points=[[0,2,6],[3,4,2],[8,1,4]];
const handles=points.map((_,i)=>tangent(points,i));
const original=controlPoints(points,handles,0);
splitSegment(points,handles,0,.35);
for(let i=0;i<=100;i++){
  const u=i/100;
  const actual=u<.35?cubic(controlPoints(points,handles,0),u/.35):cubic(controlPoints(points,handles,1),(u-.35)/.65);
  assert.ok(distance(actual,cubic(original,u))<1e-8);
}
const camera={path:points,pathHandles:handles,begin:1,seconds:6,keys:[],clips:[]};
const rail=buildRail(points,handles);
assert.equal(cameraRail(camera),cameraRail(camera));
const draft=structuredClone(camera),cached=cameraRail(draft);
draft.path[1]=[1,8,9];invalidateRail(draft.path);
assert.ok(distance(cameraRail(draft).at(.4),cached.at(.4))>1);
assert.deepEqual(railPosition(camera,0),points[0]);
assert.deepEqual(railPosition(camera,7),points.at(-1));
for(let i=0;i<100;i++){
  assert.ok(Math.abs(distance(rail.at(i/100),rail.at((i+1)/100))*100/rail.length-1)<.035);
}
camera.routeClips=[{start:1,length:2,from:0,to:.5},{start:3,length:5,from:.5,to:1}];
assert.deepEqual(railPosition(camera,3),rail.at(.5));
assert.deepEqual(railPosition(camera,5.5),rail.at(.75));
camera.clips=[{kind:'camera',start:0,length:8},{kind:'camera',start:8,length:2}];
assert.equal(railPosition(camera,.5),null);
assert.equal(railPosition(camera,8),null);
assert.deepEqual(railPosition(JSON.parse(JSON.stringify(camera)),4),railPosition(camera,4));

function shot(t){
  const shake=Math.cos(t*2*Math.PI*5);
  return {position:new Vector3(t,shake,0),target:new Vector3(0,shake,0),roll:shake*.1,focal:40+shake};
}
const pose=(strength,time)=>stabilizedPose({...camera,stabilization:strength},time,shot);
assert.deepEqual(pose(0,2),shot(2));
assert.deepEqual(pose(2,8),shot(8));
assert.deepEqual(pose(2,1),shot(1));
assert.ok(Math.abs(pose(2,2).position.y)<.04);
assert.ok(Math.abs(pose(1,2).target.y)<.4);
assert.ok(Math.abs(pose(2,2).roll)<Math.abs(pose(1,2).roll));
assert.ok(Math.abs(pose(2,2).focal-40)<.04);
assert.ok(Math.abs(pose(2,2).position.x-2)<1e-8);
const times=[];
stabilizedPose({...camera,stabilization:2},7.99,t=>{times.push(t);return shot(t);});
assert.ok(times.every(t=>t<8));
console.log('Camera rail subdivision, distance, timing, project reload and stabilization OK');
