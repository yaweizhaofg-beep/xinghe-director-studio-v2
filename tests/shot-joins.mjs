import assert from 'node:assert/strict';
import {Vector3} from '../vendor/three/three.module.js';
import {joinWindow,joinPrompt,joins} from '../director-studio/transitions.js';
import {joinPose} from '../director-studio/scene/join-pose.js';
import {compilePlan,parseCameraTags} from '../director-studio/cinematography.js';
import {duelCuts} from '../director-studio/scene/duel-camera.js';

const cam=id=>({id,type:'camera',name:'机位'+id,pos:[0,2,6],target:[0,1,0],focal:35,clips:[]});
const cameras=[cam(1),cam(2)];
const compile=text=>compilePlan(parseCameraTags(text,cameras),cameras[0],id=>cameras[id-1]);
const prompt='@机位1@全景@4s @弧形环绕\n@机位2@近景@3s @角色A';
const text=joinPrompt(prompt,'continuous');
assert.equal(joinPrompt(text,'glide'),joinPrompt(prompt,'glide'));
assert.equal(joinPrompt(text,null),prompt);
const {shots}=compile(text);
assert.deepEqual(shots.map(s=>[s.movement,s.start,s.end,s.joinStyle]),[
  ['fullFrame',0,4,'continuous'],['bustFrame',4,7,'continuous']]);
assert.equal(compile('@机位1@一镜到底@8s').shots[0].joinStyle,'continuous');
assert.equal(compile(prompt+' @硬切').shots[1].joinStyle,'cut');
assert.ok(compile(prompt).shots.every(s=>!s.joinStyle));
shots.forEach((s,i)=>cameras[i].clips.push({kind:'camera',cut:true,start:s.start,length:s.end-s.start,joinStyle:s.joinStyle}));
const second=cameras[1].clips[0];
assert.equal(joinWindow(cameras,4).u,.5);
assert.equal(joinWindow(cameras,4,1),null);
assert.equal(joinWindow(cameras,1),null);
assert.equal(joinWindow(cameras.map(c=>({...c,hidden:c.id===1})),4),null);
second.start=4.5;assert.equal(joinWindow(cameras,4.5),null);second.start=4;
const a={position:new Vector3(0,2,6),target:new Vector3(0,1,0),focal:35};
const b={position:new Vector3(0,1,-4),target:new Vector3(0,1,0),focal:65};
for(const style of Object.keys(joins)){
  second.joinStyle=style;
  assert.equal(joinPose(a,b,style,0),a);
  assert.equal(joinPose(a,b,style,1),b);
  if(style==='cut'){
    assert.equal(joinWindow(cameras,4),null);
    assert.equal(joinPose(a,b,style,.5),b);
  }else{
    const mid=joinPose(a,b,style,.5);
    assert.ok(mid.position.distanceTo(mid.target)>3);
    if(style!=='whip'){
      assert.equal(mid.focal,50);
      const positions=[3.999999,4.000001].map(t=>joinPose(a,b,style,joinWindow(cameras,t).u).position);
      assert.ok(positions[0].distanceTo(positions[1])<.001);
    }
  }
}
const take={mode:'orbit',joinStyle:'continuous',followCast:['a','b']};
assert.deepEqual(duelCuts(take,null),[take]);
console.log('Shot joins, multi-camera continuity, gaps and single-take combat OK');
