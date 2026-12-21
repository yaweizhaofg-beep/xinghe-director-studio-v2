import assert from 'node:assert/strict';
import {sceneFeedback,alignBanks} from '../director-studio/scene/feedback.js';
import {editBlueprint,sceneIntent} from '../director-studio/scene/chat-layout.js';
import {sceneLighting} from '../director-studio/scene/shot-preview.js';
import * as T from '../vendor/three/three.module.js';
const backdrop={name:'湖畔会展中心',width:40,depth:40,floorZ:-1,
 parts:[['box','岸边地块',0,9,-1,28,12,1],['box','前台',-8,12,0,3,1,1]],
 ops:[{op:'pavilion',name:'展馆',size:[4,6,5],at:[0,4,-.3],yaw:90},
      {op:'house',name:'配套用房',size:[3,4,4],at:[9,8,0]}]};
const scene={backdrop};
const fix=sceneFeedback('展馆伸进湖面了，主光降低20%',scene);
assert.equal(fix.lighting.key,.8);
assert.ok(fix.blueprint.ops[0].at[1]>5);
assert.equal(fix.blueprint.ops[0].at[2],0);
assert.deepEqual(fix.blueprint.ops[1],backdrop.ops[1]);
assert.equal(backdrop.ops[0].at[1],4);
assert.equal(alignBanks(fix.blueprint,'展馆').moved.length,0);
const blocked=structuredClone(backdrop);
blocked.ops[1].at=[0,9,0];
assert.equal(alignBanks(blocked,'展馆').moved.length,0);
for(const s of ['为什么灯光偏暗','先别改，光过亮','不要降低曝光','新建一个采光太暗的车库','调整角色的走位']){
  assert.equal(sceneFeedback(s,scene),null);
}
assert.equal(sceneFeedback('有点过亮',scene).lighting.exposure,.78);
assert.equal(sceneFeedback('曝光调到80%',scene).lighting.exposure,.8);
assert.equal(sceneFeedback('画面偏暗',{lighting:{exposure:.5}}).lighting.exposure,.61);
assert.ok(sceneIntent('前台挡住了入口',true));
assert.equal(sceneIntent('前台为什么挡住了入口',true),false);
const edit=editBlueprint(backdrop,[{part:1,set:{x:-10}}]);
assert.equal(edit.parts[1][2],-10);
assert.equal(backdrop.parts[1][2],-8);
assert.throws(()=>editBlueprint(backdrop,[{part:0,set:{depth:-5}}]));
const world=new T.Scene(),fill=new T.HemisphereLight(),key=new T.DirectionalLight();
world.add(fill,key,new T.DirectionalLight());
const light=sceneLighting(world);
light(undefined,{key:.6,fill:.4});assert.equal(key.intensity,.6);assert.equal(fill.intensity,.4);
light(undefined,{key:.6,fill:.4});assert.equal(key.intensity,.6);
light(undefined);assert.equal(key.intensity,1);
