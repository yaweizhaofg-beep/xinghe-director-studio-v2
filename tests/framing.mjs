import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {frameCast,frames,categoryOf} from '../director-studio/framing-presets.js';
import {composeFrame} from '../director-studio/scene/framing.js';
import {parseCameraTags,compilePlan,identify,moves} from '../director-studio/cinematography.js';
import {editShots} from '../director-studio/timeline/shot-edits.js';

function actor(id,x,z=0){
  const root=new T.Group();
  root.position.set(x,0,z);
  return {id,name:'角色'+id,type:'actor',pos:root.position.toArray(),visual:{root,height:1.75}};
}
const a=actor('A',-1),b=actor('B',1),c=actor('A2',0,-1);
const pair=[a,b];
const scales=Object.keys(frames).filter(id=>categoryOf(id)==='景别');
assert.equal(scales.length,6);
assert.deepEqual(frameCast('fullFrame',[a,b,{...c,hidden:true}]),['A','B']);
assert.deepEqual(frameCast('faceFrame',pair,'','B'),['B']);
assert.deepEqual(frameCast('shoulderFrame',[a,b,c],'@角色A2 @角色B @角色A'),['A2','B']);
assert.throws(()=>frameCast('shoulderFrame',[a,{...b,hidden:true}]),/两名/);
assert.throws(()=>frameCast('wideFrame',[]),/人物/);
assert.equal(identify(moves,'@全景 @弧形环绕'),'fullFrame');
assert.equal(identify(moves,'窗外远景，向右横移'),'slide');
const camera={name:'机位1',id:'cam',pos:[0,2,6],target:[0,1,0],focal:35,type:'camera'};
const spec=parseCameraTags('@机位1@全景@4s @弧形环绕 @角色A @角色B\n@机位1@特写@2s @角色B 90mm',[camera]);
const plan=compilePlan(spec,camera);
assert.deepEqual(plan.shots.map(s=>[s.movement,s.start,s.end]),[['fullFrame',0,4],['faceFrame',4,6]]);
assert.match(plan.shots[0].frame,/@弧形环绕/);
function sample(mode,actors,aspect,time=0,extra={}){
  const cut={mode,from:0,to:1,start:0,length:4,...extra};
  const result=composeFrame(cut,time,actors,aspect,new T.Vector3(...camera.pos),new T.Vector3(...camera.target));
  const cam=new T.PerspectiveCamera(40,aspect,.01,200);
  cam.position.copy(result.position);cam.setFocalLength(result.focal);cam.lookAt(result.target);cam.updateMatrixWorld(true);
  return {...result,project:(actor,y)=>actor.visual.root.position.clone().add(new T.Vector3(0,y,0)).project(cam)};
}
for(const aspect of [16/9,1,9/16]){
  let previous=0;
  for(const mode of scales){
    const {project,focal}=sample(mode,[a],aspect);
    const height=project(a,1.75).y-project(a,0).y;
    assert.ok(height>previous,mode);
    assert.ok(Math.abs(project(a,1.75).y)<1,mode);
    assert.equal(focal,frames[mode][1]);previous=height;
  }
  for(const actors of [pair,[a,b,c]])for(const frame of ['@弧形环绕','@反向环绕','@俯拍','@缓慢推进','@渐远拉镜']){
    for(const t of [0,1,2,3,4]){
      const {project}=sample('fullFrame',actors,aspect,t,{frame});
      for(const person of actors)for(const y of [0,1.75]){
        const p=project(person,y);
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1,frame);
      }
    }
  }
  const over=sample('shoulderFrame',pair,aspect),reverse=sample('counterFrame',pair,aspect);
  assert.ok(over.position.z*reverse.position.z>0);
  assert.ok(over.project(b,1.62).x>0&&reverse.project(a,1.62).x<0);
  assert.ok(Math.abs(over.project(b,1.62).x)<.4);
}
const frame='@弧形环绕';
const at=(t,extra)=>sample('fullFrame',pair,16/9,t,{frame,...extra}).position;
assert.ok(at(0).distanceTo(at(4))>1);
assert.ok(at(3).distanceTo(at(3,{from:.5,start:2,length:2}))<1e-8);
assert.equal(sample('faceFrame',[b],16/9,0,plan.shots[1]).focal,90);
const clip={id:'clip',kind:'camera',start:0,length:4,mode:'fullFrame',followCast:['A','B']};
const edited=editShots([{...camera,clips:[clip]}],[{source:{cameraId:camera.id,id:clip.id},cameraId:camera.id,movement:'orbit',start:0,end:4}]);
assert.equal(edited[0].clip.followCast,undefined);
console.log('Framing, shot scales, group fitting, reverse angles and timeline edits passed');
