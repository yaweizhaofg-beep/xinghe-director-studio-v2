import assert from 'node:assert/strict';
import {performance as stage} from '../director-studio/timeline/performance.js';
import {parseCameraTags} from '../director-studio/cinematography.js';
const blue={name:'小蓝',pos:[1,0,0]},red={name:'小红',pos:[-1,0,0]};
const actors=[blue,red];
for(const text of ['@机位1@缓慢推进@5s @小蓝 从右侧缓步走向左侧的 @小红 身边，两人面对面相聚并温柔相拥',
  '@小蓝 走向 @小红 并拥抱 @机位1@缓慢推进@5s']){
  const {rows,intro}=parseCameraTags(text,[{name:'机位1',id:'a'}]);
  const changes=stage(actors,rows,intro);
  assert.equal(changes.get(blue).seconds,3.5);
  assert.equal(changes.get(blue).clips[0].start,3.5);
  assert.equal(changes.get(red).clips[1].pose.pose,'hug');
  assert.equal(changes.get(red).clips[1].length,1.5);
  assert.equal(red.clips,undefined);
}
const shots=[{start:2,end:5,frame:'@小蓝 走向 @小红'}];
assert.equal(stage(actors,shots).get(blue).begin,2);
assert.throws(()=>stage([{...blue,locked:true},red],shots));
assert.equal(stage(actors,[{frame:'@小蓝 不要走向 @小红'}]).size,0);
assert.equal(stage(actors,[{frame:'镜头推进至 @小蓝 和 @小红'}]).size,0);
