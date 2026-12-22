import assert from 'node:assert/strict';
import {buildLayout,validLayout} from '../director-studio/scene/layout.js';
const current={kind:'office',width:16,depth:24,rows:4};
assert.ok(validLayout(current));
for(const change of [{width:61},{depth:14.5},{rows:30},{kind:'unknown'}]){
  assert.equal(validLayout({...current,...change}),false);
  assert.throws(()=>buildLayout({...current,...change}),/场景参数无效/);
}
for(const kind of ['office','palace','station']){
 const scene=buildLayout({...current,kind});
 assert.ok(scene.children.length>2);
 assert.ok(scene.children.every(m=>m.isInstancedMesh&&m.instanceMatrix.array.every(Number.isFinite)));
}
