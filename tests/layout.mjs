import assert from 'node:assert/strict';
import {parseLayout,buildLayout,validLayout} from '../director-studio/scene/layout.js';
const current=parseLayout('帮我生成白模办公室，宽16米，进深24米，4排');
assert.deepEqual(current,{kind:'office',width:16,depth:24,rows:4});
assert.deepEqual(parseLayout('把排数改为5排',current),{...current,rows:5});
assert.equal(parseLayout('让小林走到车站门口'),undefined);
assert.throws(()=>parseLayout('生成办公室，宽61米'));
assert.throws(()=>parseLayout('生成办公室，深14.5米'));
assert.equal(validLayout({...current,rows:30}),false);
for(const kind of ['office','palace','station']){
 const scene=buildLayout({...current,kind});
 assert.ok(scene.children.length>2);
 assert.ok(scene.children.every(m=>m.isInstancedMesh&&m.instanceMatrix.array.every(Number.isFinite)));
}
