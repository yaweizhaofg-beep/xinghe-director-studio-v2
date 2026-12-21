import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {backdropCheck} from '../director-studio/scene/backdrop-collision.js';
import {segmentDistance} from '../director-studio/scene/collision.js';

const stage=new T.Group();
const wall=new T.InstancedMesh(new T.BoxGeometry(2,3,.025),new T.MeshBasicMaterial(),3);
wall.setMatrixAt(0,new T.Matrix4().makeTranslation(-1.6,1.5,0));
wall.setMatrixAt(1,new T.Matrix4().makeTranslation(1.6,1.5,0));
wall.setMatrixAt(2,new T.Matrix4().makeTranslation(0,3.6,0));
stage.add(wall);
const desk=new T.Mesh(new T.BoxGeometry(1.6,.05,.8));
desk.name='桌面';
desk.position.set(0,.77,2);desk.rotation.y=.45;stage.add(desk);
const floor=new T.Mesh(new T.BoxGeometry(20,.1,20));
floor.position.y=-.05;stage.add(floor);
const body=(x,z)=>({a:new T.Vector3(x,.35,z),b:new T.Vector3(x,1.72,z),r:.16,name:'torso'});
function hit(c){
  return !!backdropCheck(stage,[[c]],null,segmentDistance)?.(c);
}
assert.ok(hit(body(1.3,.1)),'thin instanced wall');
assert.ok(!hit(body(0,0)),'doorway stays open');
assert.ok(hit(body(0,2)),'rotated desktop cuts through the capsule');
assert.equal(backdropCheck(stage,[[body(0,2)]],null,segmentDistance)(body(0,2)),'桌面');
assert.ok(!hit(body(0,3)),'space behind desk');
assert.ok(!hit({...body(0,0),a:new T.Vector3(0,.02,0),name:'Lfoot',frame:{origin:new T.Vector3()}}));
stage.position.x=7;
assert.ok(!hit(body(1.3,0)),'old placement cleared');
assert.ok(hit(body(8.3,0)),'moved wall');
stage.rotation.y=Math.PI/2;
assert.ok(hit(body(7,-1.3)),'rotated wall');
