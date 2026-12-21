import assert from 'node:assert/strict';
import api from '../server/worker.mjs';
import {chat} from '../director-studio/xinghe-text.js';
const image='data:image/jpeg;base64,/9j/AAAA';
const env={MODEL_KEY:'test',LIMIT:{limit:async()=>({success:true})},ALLOWED_MODELS:['domestic/vision']};
const payload={route:'domestic',model:'vision',blender:true,scene:{items:[]},history:[],text:'参考图片搭建',images:[image,image]};
const original=globalThis.fetch;
let calls=0;
try{
  globalThis.fetch=async(url,{body})=>{
    calls++;
    const {messages}=JSON.parse(body);
    const parts=messages[1].content;
    assert.deepEqual(parts.map(p=>p.type),['text','image_url','image_url']);
    assert.equal(parts[1].image_url.url,image);
    assert.equal(JSON.parse(parts[0].text).images,undefined);
    return Response.json({choices:[{message:{content:'{"reply":"测试"}'}}]});
  };
  const request=new Request('https://example.org/api/director',{method:'POST',headers:{Origin:'https://example.org','Content-Type':'application/json'},body:JSON.stringify(payload)});
  const response=await api.fetch(request,env);
  assert.equal(response.status,200);
  assert.equal((await response.json()).reply,'测试');
  for(const images of [['https://example.org/a.jpg'],[image,image,image,image],['bad']])
    await assert.rejects(chat({...payload,key:'test'},{...payload,images}),/建模参考图/);
  assert.equal(calls,1);
}finally{globalThis.fetch=original;}
