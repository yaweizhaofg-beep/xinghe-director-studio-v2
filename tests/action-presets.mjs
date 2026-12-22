import assert from 'node:assert/strict';
import {categories,wording} from '../director-studio/ui/actions.js';
import {performance,mergePerformance} from '../director-studio/timeline/performance.js';
import {parseCameraTags} from '../director-studio/cinematography.js';
import {duelPhase} from '../director-studio/scene/duel.js';

const a={id:'a',name:'角色A',pos:[-.36,4.21,.93],path:[]};
const b={id:'b',name:'角色B',pos:[-2.73,3.29,4.24],path:[]};
const asset={x:0,y:0,z:0,angle:0,scale:1,blueprint:{parts:[['stairs','站前大台阶',-1.5,-5,0,2.6,5.8,4.2,90]]}};
const actors=[a,b];
const run=(frame,scene=asset)=>performance(actors,[{start:0,end:8,frame}],'',scene);
const fast=run('0–8秒 @角色A 快速左直拳，@角色B 侧闪');
const slow=run('0–8秒 @角色A 慢放左直拳，@角色B 右臂格挡');
assert.equal(fast.get(b).clips[0].strike,'侧身闪避');
assert.equal(slow.get(b).clips[0].strike,'右臂格挡');
assert.equal(duelPhase(fast.get(a).clips[0],.41),duelPhase(fast.get(b).clips[0],.41));
assert.ok(duelPhase(fast.get(a).clips[0],.41)<duelPhase(slow.get(a).clips[0],.41));
for(const [,entries] of categories)for(const [label,template,duration] of entries){
  const frame=wording(template,a.name,b.name);
  const {rows}=parseCameraTags('@机位2@弧形环绕@'+duration+'s '+frame,[{id:'wide',name:'机位2'}]);
  const changes=performance(actors,rows,'',asset);
  assert.ok(changes.has(a),label);
  if(label==='十二秒双人连招'){
    const first=changes.get(a).clips,second=changes.get(b).clips;
    assert.deepEqual(first.map(c=>c.label),['左直拳','右直拳','左勾拳','侧身闪避','弯腰下潜','俯身回旋踢','抬臂格挡','转身肘击','扫堂腿','侧身闪避','腾空回旋踢','交错回望']);
    assert.equal(second[4].label,'高位侧踢');
    assert.equal(second[8].label,'腾空躲避');
    assert.equal(first[5].start,4);
    assert.equal(first[5].length,3);
    assert.equal(first[6].start,7);
    assert.equal(first[9].start,9);
    assert.equal(first.length,second.length);
    for(const [i,c] of first.entries()){
      assert.ok(c.duel&&second[i].duel);
      assert.equal(c.start,second[i].start);
      assert.equal(c.length,second[i].length);
    }
  }
  for(const patch of changes.values()){
    const clips=[...patch.clips,...(patch.routeClips||[])];
    assert.ok(clips.length,label);
    assert.ok(clips.every(c=>c.start>=0&&c.length>0&&c.start+c.length<=duration+1e-7),label);
  }
}
const spin=run('@角色A 俯身躲过迎面直拳，借势转体，一记俯身回旋踢横扫而出。@角色B 猛然后仰闪避。');
assert.equal(spin.get(a).clips[0].spin,'kick');
assert.equal(spin.get(b).clips[0].spin,'evade');
assert.equal(run('@角色B 俯身回旋踢，@角色A 后仰闪避').get(b).clips[0].spin,'kick');
const example='@角色A 从楼梯下来，@角色B 跳下来和@角色A 打了起来';
const plan=run(example);
assert.equal(plan.size,2);
const left=plan.get(a),right=plan.get(b);
const plaza={...asset,blueprint:{parts:[...asset.blueprint.parts,['box','站前广场台基',0,0,-.15,22,20,.15,0]]}};
const oldCast=actors.map(actor=>({...actor,...plan.get(actor)}));
const later={start:9,length:1,label:'挥手',routeAction:false};
oldCast[0].clips.push(later);
const replacement=performance(oldCast,[{start:0,end:4,frame:'站前广场。@角色A 突然弯腰躲过迎面直拳，借势高速转体，一记俯身回旋踢横扫而出。@角色B 猛然后仰闪避。'}],'',plaza);
for(const [i,actor] of oldCast.entries()){
  const patch=replacement.get(actor),merged=mergePerformance(actor,patch);
  assert.deepEqual(patch.path,[]);
  assert.deepEqual(patch.routeClips,[]);
  assert.equal(patch.pos[1],0);
  assert.equal(merged.replacesRoute,true);
  assert.deepEqual(merged.clips.map(c=>c.label),i?['后仰闪避']:['俯身回旋踢','挥手']);
  assert.ok(actor.path.length>1,'planning must preserve original paths until confirmed');
}
assert.throws(()=>mergePerformance(oldCast[0],spin.get(a)),/下楼梯/);
assert.equal(left.routeClips[0].motion,'steps');
assert.equal(right.routeClips[0].motion,'jump');
assert.ok(left.path[0][1]>left.path[1][1]&&left.path[0][0]<left.path[1][0]);
assert.ok(right.path[0][1]>right.path[1][1]);
assert.ok(left.clips[0].strike&&right.clips[1].strike);
assert.equal(left.clips[0].start,right.clips[1].start);
assert.notEqual(left.clips[0].strike,right.clips[1].strike);
assert.equal(run('@角色A 挥手，然后鞠躬，@角色B 蹲下').get(a).clips.length,2);
assert.equal(run('@角色A 挥手，@角色B 蹲下').get(b).clips[0].pose.pose,'squat');
assert.equal(run('@角色A 不要和 @角色B 打起来').size,0);
assert.throws(()=>run(example,{}),/楼梯/);
assert.throws(()=>run('@角色A 打起来'),/两名角色/);
assert.throws(()=>run('@角色A 翻滚'),/暂未识别/);
assert.deepEqual(a.path,[]);
console.log(categories.flatMap(([,v])=>v).length+' action presets OK');
