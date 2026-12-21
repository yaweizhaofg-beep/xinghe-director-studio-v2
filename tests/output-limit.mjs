import assert from 'node:assert/strict';
import {chat} from '../director-studio/xinghe-text.js';
import {completePrefix} from '../director-studio/scene/partial-plan.js';
const plan={name:'海边气象站',width:18,depth:20,floorZ:-1,
  ops:[{op:'lathe',name:'仪器塔',profile:[[1,0],[.45,4],[1,4.5]]}],
  parts:[['box','甲板 ] "支架" {',0,0,-1,9,8,1],['column','测风杆',1,1,0,.2,.2,5]]};
const text=JSON.stringify({blueprint:plan});
const fullRow=text.indexOf(',["column"');
const prefix=text.slice(0,-5);
const expected={...plan,parts:plan.parts.slice(0,1)};
assert.deepEqual(completePrefix(prefix),expected);
for(let i=0;i<fullRow;i++){
  const out=completePrefix(text.slice(0,i));
  assert.ok(!out?.parts?.length);
}
const original=globalThis.fetch;
const send=()=>chat({key:'test',route:'domestic',model:'test'},{text:'海边气象站',blender:true});
let calls=0;
try{
  for(const streaming of [true,false]){
    globalThis.fetch=async(url,init)=>{
      calls++;
      assert.equal(JSON.parse(init.body).max_tokens,8192);
      const headers={'X-Text-Task-Id':'demo-task','X-Request-Id':'demo-request'};
      const choice={finish_reason:'length',[streaming?'delta':'message']:{content:prefix}};
      const output={choices:[choice]};
      return streaming?new Response('data: '+JSON.stringify(output)+'\n\ndata: [DONE]\n\n',
        {headers:{...headers,'Content-Type':'text/event-stream'}}):Response.json(output,{headers});
    };
    const result=await send();
    assert.equal(result.truncated,true);
    assert.deepEqual(result.blueprint,expected);
    assert.match(result.ref,/demo-task.*demo-request/);
  }
  assert.equal(calls,2);
  for(const content of ['{"blueprint":{"name":"x"', '{"command":"播放"}','{"edits":[{"index":0', '']){
    globalThis.fetch=async()=>Response.json({choices:[{finish_reason:'length',message:{content}}]});
    await assert.rejects(send(),/上限/);
  }
}finally{globalThis.fetch=original;}
