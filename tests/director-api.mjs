import assert from 'node:assert/strict';
import api from '../server/worker.mjs';
import {catalog,chat} from '../director-studio/xinghe-text.js';
const origin='https://example.org',route='supplier-11',model='example';
const env={SITE_ORIGIN:origin,LIMIT:{limit:async()=>({success:true})},MODEL_KEY:'test-key',ALLOWED_MODELS:[route+'/'+model]};
const payload={text:'帮我看看小林',scene:{items:[]},history:[],route,model};
const request=(overrides={},body=payload)=>new Request('https://worker.example/api/director',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...overrides},body:JSON.stringify(body)
});
assert.equal((await api.fetch(request({Origin:'https://evil.example'}),env)).status,403);
assert.equal((await api.fetch(request(),{...env,MODEL_KEY:''})).status,503);
assert.equal((await api.fetch(request(),{...env,LIMIT:null})).status,429);
assert.equal((await api.fetch(request({},{}),env)).status,400);
assert.equal((await api.fetch(request({},{...payload,model:'other'}),env)).status,403);
const original=globalThis.fetch;
try{
  globalThis.fetch=async(url,init)=>{
    assert.equal(init.headers['X-API-KEY'],'test-key');
    const base='https://ai-tools.xingyao-mcn.cn/openapi/text/';
    if(url===base+'routes')return Response.json({data:[{id:route,base_path:'/openapi/text/'+route+'/v1'},{id:'foreign',base_path:'https://evil.example/v1'}]});
    if(url===base+route+'/v1/models')return Response.json({data:[{id:model}]});
    assert.equal(url,base+route+'/v1/chat/completions');
    assert.ok(init.headers['Idempotency-Key']);
    const body=JSON.parse(init.body);
    assert.equal(body.stream,false);
    assert.equal(body.model,model);
    assert.equal(JSON.parse(body.messages[1].content).text,payload.text);
    return Response.json({choices:[{message:{content:'{"command":"聚焦小林"}'}}]});
  };
  assert.equal((await catalog(env.MODEL_KEY)).models.length,1);
  assert.deepEqual(await (await api.fetch(request(),env)).json(),{command:'聚焦小林',task:null});
  await assert.rejects(chat({key:env.MODEL_KEY,route:'../video',model},payload));
}finally{globalThis.fetch=original;}
