import assert from 'node:assert/strict';
import {sceneIntent,validateBlueprint} from '../director-studio/scene/chat-layout.js';
import {chat} from '../director-studio/xinghe-text.js';

assert.ok(sceneIntent('帮我生成一间白模咖啡馆'));
assert.ok(sceneIntent('用 Blender 搭建废弃的船坞'));
assert.ok(sceneIntent('把门移到左边',true));
for(const t of ['开启白模','让角色A移到左边','怎么搭建白模？','不要生成白模','切换机位1']){
  assert.equal(sceneIntent(t,true),false);
}
const plan={name:'山谷剧场',width:30,depth:40,parts:[
  ['arch','舞台拱门',0,10,0,6,1,7,0],['stairs','阶梯',0,6,0,5,3,1.6],['chair','座椅',-8,-5,0,.6,.6,1,180,16,1,0,0]
]};
assert.deepEqual(validateBlueprint({...plan,extra:'ignored'}),plan);
for(const parts of [[],[['invalid','未知',0,0,0,4,3,2]],[['box','墙',0,0,0,1,-2,3]],
  [['chair','排',0,0,0,1,1,1,0,150,1,0,0]],Array(30).fill(plan.parts[2])]){
  assert.throws(()=>validateBlueprint({...plan,parts}));
}
const fetchOriginal=globalThis.fetch;
try{
  globalThis.fetch=async(url,init)=>{
    const req=JSON.parse(init.body);
    assert.match(req.messages[0].content,/Blender/);
    assert.ok(req.max_tokens>2000);
    return Response.json({choices:[{message:{content:JSON.stringify({blueprint:plan})}}]});
  };
  const result=await chat({key:'demo',model:'demo',route:'domestic'},{blender:true,text:'山谷剧场',scene:{items:[]},history:[]});
  assert.deepEqual(result.blueprint,plan);
}finally{globalThis.fetch=fetchOriginal;}

import {readFileSync} from 'node:fs';
import {editBlueprint} from '../director-studio/scene/chat-layout.js';
const river=JSON.parse(readFileSync(new URL('../director-studio/examples/jiangnan.json',import.meta.url)));
assert.deepEqual(validateBlueprint(river),river);
const wider=editBlueprint(river,[{index:0,set:{width:5}}]);
assert.equal(wider.ops[0].width,5);
assert.equal(river.ops[0].width,4);
assert.deepEqual(wider.ops.slice(1),river.ops.slice(1));
for(const set of [{width:-1},{span:100},{op:'script'},{code:'bad'}]){
  assert.throws(()=>editBlueprint(river,[{index:0,set}]));
}
assert.throws(()=>validateBlueprint({...river,ops:[{op:'sweep',name:'坏路径',path:[[0,0,0]],radius:1}]}));

import {modelBlueprint} from '../director-studio/scene/chat-layout.js';
const shop={op:'array',name:'沿街商铺',shape:'house',count:6,size:[8,6,9],path:[[0,0,0],[50,0,0]]};
const street={name:'长安街',width:80,depth:120,parts:[],ops:[
  ...Array.from({length:16},(_,i)=>({op:'house',name:'商铺'+i,at:[i,0,0],size:[8,6,9]})),shop
]};
assert.deepEqual(modelBlueprint(street),{blueprint:street});
const fix=structuredClone(street);
Object.assign(fix.ops[16],{count:'6',width:'8',depth:6,height:9,path:[[0,0,0],[0,0,0],[50,0,0]]});
delete fix.ops[16].size;
assert.deepEqual(modelBlueprint(fix),{blueprint:street});
const bad=structuredClone(street);
bad.ops[16].count=13;
assert.throws(()=>validateBlueprint(bad),/第 17 组「沿街商铺」.*count/);
bad.ops.push({...shop,shape:'unknown'});
const partial=modelBlueprint(bad);
assert.equal(partial.blueprint.ops.length,16);
assert.match(partial.warnings[0],/第 17 组.*count/);
assert.match(partial.warnings[1],/第 18 组.*shape/);
assert.throws(()=>modelBlueprint({...street,ops:[bad.ops[16]]}),/count/);

// Basic parts must recover even for model responses that have no ops array.
const shops=Array.from({length:26},(_,i)=>['box','铺面'+i,i,0,0,1,2,3]);
const sign=['box','街边招牌',2,3,0,1,0,1];
const market={name:'汴京',width:80,depth:80,parts:[...shops,sign,['lamp','路灯',0,0,0,1,1,3]]};
const fixed=modelBlueprint(market);
assert.match(fixed.warnings[0],/基础部件第 27 组「街边招牌」.*进深/);
assert.equal(fixed.blueprint.parts.length,27);
assert.equal(fixed.blueprint.parts.at(-1)[1],'路灯');
assert.deepEqual(validateBlueprint(fixed.blueprint),fixed.blueprint);
assert.throws(()=>validateBlueprint(market),/进深/);
const mixed=modelBlueprint({...market,ops:bad.ops});
assert.equal(mixed.warnings.length,3);
assert.match(mixed.warnings[1],/参数操作第 17 组/);
assert.match(mixed.warnings[2],/参数操作第 18 组/);
assert.equal(mixed.blueprint.ops.length,16);
assert.throws(()=>modelBlueprint({...market,parts:[sign]}),/进深/);
const row=[' BOX ','牌匾',[0,0,1],['1',2,3],90,'40',[1,2,0]];
const batches=modelBlueprint({...market,parts:[row,{type:'lamp',name:'街灯',at:[0,0,0],size:[1,1,2]}]});
assert.deepEqual(batches.blueprint.parts,[
  ['box','牌匾',0,0,1,1,2,3,90,32,1,2,0],
  ['box','牌匾',32,64,1,1,2,3,90,8,1,2,0],
  ['lamp','街灯',0,0,0,1,1,2,0]
]);
assert.throws(()=>validateBlueprint({...market,parts:[row]}));
const oversized=modelBlueprint({...market,parts:[...shops,['box','过量',0,0,0,1,1,1,0,300,0,.1,0],shops[0]]});
assert.match(oversized.warnings[0],/320/);
assert.equal(oversized.blueprint.parts.length,27);
