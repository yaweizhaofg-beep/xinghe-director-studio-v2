import assert from 'node:assert/strict';
import {briefSpec,compileStoryboard} from '../director-studio/director-plan.js';
import {compilePlan,parseCameraTags} from '../director-studio/cinematography.js';
import {editStoryboard,tagChoices,revisePromptTag,scanTags} from '../director-studio/storyboard-tags.js';
import {performance as stage} from '../director-studio/timeline/performance.js';
import {placementText} from '../director-studio/timeline/placement.js';

const cameras=['机位1','机位2'].map((name,i)=>({id:'c'+i,name,type:'camera',pos:[0,2,6],target:[0,1,0],focal:35}));
const actors=['角色A','角色B','角色AA'].map((name,i)=>({id:'a'+i,type:'actor',name,pos:[i*1.18,0,0],path:[]}));
const choices=tagChoices(actors,cameras);
const raw='4秒 @角色A 对打 @角色AA，@角色A 反击 @月夜冷光';
const labels=scanTags(raw,choices);
assert.deepEqual(labels.map(t=>t.name),['角色A','角色AA','角色A','月夜冷光']);
assert.equal(revisePromptTag(raw,choices,labels[0],{kind:'actor',name:'角色AA'}),'4秒 @角色AA 对打 @角色A，@角色AA 反击 @月夜冷光');
assert.ok(revisePromptTag(raw,choices,null,{kind:'duration',name:'8s'}).startsWith('@8s '));
assert.ok(!revisePromptTag(raw,choices,labels.at(-1),{kind:'lighting',name:''}).includes('月夜冷光'));

const spec=briefSpec('4秒双人武打',{items:[...actors,...cameras]});
spec.light='月夜冷光';
const rows=[
  {camera:'机位1',shot:'全景',move:'俯拍',mm:35,light:'顶光',beats:[[1,'角色A','左直拳'],[1,'角色B','右直拳']]},
  {camera:'机位2',shot:'中景',mm:45,beats:[[2,'角色B','左勾拳']]}
];
const {plan:original}=compileStoryboard(spec,rows,cameras,actors);
const before=structuredClone(original);
let plan=original,snapshot;
function change(kind,name,old='',all=false,index=0){
  ({plan,snapshot}=editStoryboard(plan,index,{kind,name,old,all},cameras,actors));
  assert.deepEqual(compilePlan(snapshot,plan.camera,id=>cameras.find(c=>c.id===id)).shots,plan.shots);
}
assert.deepEqual(plan.shots.map(s=>s.lighting),['moon','moon']);
change('lighting','霓虹夜景');
assert.deepEqual(plan.shots.map(s=>s.lighting),['neon','moon']);
change('lighting','',null,true);
assert.ok(plan.shots.every(s=>!s.lighting));
change('lighting','黄金时刻',null,true);
change('camera','机位2');
change('frame','中全景');
change('move','弧形环绕');
change('transition','平滑过渡','硬切',false,1);
change('actor','角色B','角色A');
change('duration','3s');
assert.deepEqual(original,before);
assert.equal(plan.cameras.length,1);
assert.equal(plan.shots[0].cameraId,'c1');
assert.match(plan.text,/@机位2@中全景@3s 0–1.5秒 @角色B 原速左直拳，@角色A 右臂格挡/);
assert.match(plan.text,/@弧形环绕 @黄金时刻 @硬切/);
assert.match(plan.display,/3–5 秒/);
assert.equal(placementText(plan,{end:12}).total,17);
const restored=compilePlan(parseCameraTags(plan.text,cameras),cameras[1]);
assert.equal(restored.shots[1].joinStyle,'glide');
assert.equal(restored.shots[1].lighting,'golden');
const changes=stage(actors,restored.shots);
assert.equal(changes.get(actors[1]).clips[0].strike,'左直拳');
assert.equal(changes.get(actors[0]).clips[1].start,1.5);
assert.throws(()=>change('duration','0.25s'),/短于/);
assert.throws(()=>change('camera','机位3'),/不可用/);
assert.equal(plan.shots.at(-1).end,5);
plan=restored;
change('lighting','窗边柔光');
change('move','低机位');
change('transition','甩镜转场');
assert.doesNotMatch(plan.text.split('\n')[0],/黄金时刻|弧形环绕|硬切/);
assert.match(plan.text.split('\n')[0],/@低机位 @窗边柔光 @甩镜转场/);
console.log('Review, storyboard tag replacement, timing and playback round trip OK');
