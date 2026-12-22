import assert from 'node:assert/strict';
import {connectionRequest,inspectBlender} from '../director-studio/scene/blender-link.js';

for(const text of ['连接 Blender','开启这个belander的连接','怎么链接 Blender',
  '请帮我重新链接一下 Blender','打开blender','Blender连接了吗？','BLENDER 连不上','检查 Blender 联动']){
  assert.ok(connectionRequest(text),text);
}
for(const text of ['让 Blender 做个石桥','用 Blender 连接两栋建筑','不要连接 Blender','打开 Blender 并搭建车站','连接角色A']){
  assert.ok(!connectionRequest(text),text);
}
assert.deepEqual(await inspectBlender(),{state:'web'});

globalThis.location={origin:'http://127.0.0.1:8764'};
const {inspectBlender:check,sendBlender}=await import('../director-studio/scene/blender-link.js?local');
const requests=[];
globalThis.fetch=async (url,options)=>{
  requests.push([url,options.method]);
  return Response.json({state:'ready',version:'5.3'});
};
const ready=await check('reconnect');
await sendBlender('build','{}',new AbortController().signal,ready);
await sendBlender('convert',new Blob(),new AbortController().signal);
assert.deepEqual(requests,[
  ['/api/blender/reconnect','POST'],['/api/blender/build','POST'],
  ['/api/blender/status','POST'],['/api/blender/convert','POST']
]);
requests.length=0;
globalThis.fetch=async url=>{requests.push(url);return new Response('',{status:501});};
assert.deepEqual(await check(),{state:'offline'});
assert.deepEqual(requests,['/api/blender/status'],'Only the same-origin service should be contacted');
console.log('Blender chat and local connection OK');
