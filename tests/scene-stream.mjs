import assert from 'node:assert/strict';
import {chat} from '../director-studio/xinghe-text.js';
const original=globalThis.fetch;
const plan={name:'三孔桥',width:36,depth:60,parts:[['arch','桥洞',0,0,0,12,5,5]]};
const request=progress=>chat({key:'test',route:'domestic',model:'test'},{blender:true,text:'三孔桥'},progress);
const event=(text)=>'data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\r\n\r\n';
const payload=JSON.stringify({blueprint:plan});
const bytes=new TextEncoder().encode(': heartbeat\r\n\r\n'+event(payload.slice(0,24))+event(payload.slice(24))+'data: [DONE]\n\n');
const headers={'Content-Type':'text/event-stream; charset=utf-8','X-Text-Task-Id':'task-123'};
let calls=0;
try{
  globalThis.fetch=async(_,init)=>{
    calls++;assert.equal(JSON.parse(init.body).stream,true);
    assert.equal(init.headers['X-API-KEY'],'test');
    assert.ok(init.headers['Idempotency-Key']);
    return new Response(new ReadableStream({async start(controller){
      controller.enqueue(bytes.slice(0,61));
      if(process.env.SLOW_STREAM_TEST)await new Promise(resolve=>setTimeout(resolve,93000));
      init.signal.throwIfAborted();
      for(let i=61;i<bytes.length;i+=7)controller.enqueue(bytes.slice(i,i+7));
      controller.close();
    }}),{headers});
  };
  const notes=[];
  assert.deepEqual(await request(info=>notes.push(info)),{blueprint:plan,task:'task-123'});
  assert.equal(notes.at(-1).chars,payload.length);
  assert.equal(notes[0].task,'task-123');
  assert.equal(calls,1);
  globalThis.fetch=async()=>new Response(event(payload),{headers});
  await assert.rejects(request(),/中断.*task-123/);
  globalThis.fetch=async()=>new Response('',{status:504,headers});
  await assert.rejects(request(),/网关.*task-123/);
  globalThis.fetch=async()=>{throw new DOMException('expired','TimeoutError');};
  await assert.rejects(request(),/300 秒.*未自动重发/);
  console.log('stream OK');
}finally{globalThis.fetch=original;}
