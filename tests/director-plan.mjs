import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {combatDirection,fightInstructions} from '../director-studio/fight-skill.js';
import {categories,wording} from '../director-studio/ui/actions.js';
import {briefSpec,sampleBrief,compileStoryboard,directingBrief} from '../director-studio/director-plan.js';
import {chat} from '../director-studio/xinghe-text.js';
import {parseCameraTags,compilePlan} from '../director-studio/cinematography.js';
import {performance as stage} from '../director-studio/timeline/performance.js';
import {timelineInfo,withoutTiming,placedShots,appendPerformance,routeAt} from '../director-studio/timeline/placement.js';
const actors=['角色A','角色B'].map((name,i)=>({id:name,name,type:'actor',pose:'stand',pos:[i*1.8,0,0],path:[]}));
const camera={name:'机位1',id:'cam',type:'camera',pos:[0,2,7],target:[0,1,0],focal:35,path:[],keys:[]};
const scene={items:[camera,...actors]};
const skillFile=file=>readFileSync(new URL('../.agents/skills/xinghe-fight-director/references/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n').trim();
assert.equal(combatDirection,skillFile('directing.md'),'Run node scripts/sync-fight-skill.mjs');
assert.equal(fightInstructions,skillFile('beats.md'),'Run node scripts/sync-fight-skill.mjs');
const example=skillFile('wire-8s.txt');
const demo=compilePlan(parseCameraTags(example,[camera]),camera);
const tracks=stage(actors,demo.shots);
const [,template]=categories.flatMap(([,items])=>items).find(([label])=>label.startsWith('威亚快打'));
assert.ok(example.endsWith(wording(template,...actors.map(a=>a.name))));
assert.equal(demo.shots.at(-1).end,8);
for(const actor of actors){
  const clips=tracks.get(actor).clips;
  assert.equal(clips.length,14);
  let t=0;
  for(const c of clips){
    assert.ok(c.duel&&Math.abs(c.start-t)<1e-6);
    t+=c.length;
  }
  assert.ok(Math.abs(t-8)<1e-6);
}
assert.ok(directingBrief(sampleBrief));
assert.ok(directingBrief('30S车站打戏'));
assert.ok(!directingBrief('让 A 用4秒去找B'));
assert.ok(!directingBrief('搭建30秒的车站场景'));
assert.ok(!directingBrief('怎么用运镜表现紧张？'));
assert.throws(()=>briefSpec(sampleBrief,{items:[camera]}),/两名/);
const spec=briefSpec(sampleBrief.replace('30 秒','4 秒'),scene);
const prompt='4 秒车站武打，角色A和角色B交手。35mm 双人全景，近身后反打，回旋踢从起腿到落地保持全景。';
assert.ok(directingBrief('两个人在站台打架'));
// Synthetic API response for the compiler and placement checks.
const rows=[
  {seconds:1,shot:'全景',frame:'0–1秒 @角色A 对峙试探 @角色B 防守 28mm',purpose:'先看清两人间距。'},
  {seconds:1,shot:'反打过肩',frame:'0–1秒 @角色A 右直拳 @角色B 格挡 46mm'},
  {seconds:2,shot:'全景',frame:'0–2秒 @角色A 俯身回旋踢 @角色B 后仰闪避',move:'弧形环绕'}
];
const {plan}=compileStoryboard(spec,rows,[camera],actors);
assert.match(plan.display,/反打过肩 · 46mm/);
assert.match(plan.display,/先看清两人间距/);
assert.equal(plan.shots.at(-1).end,4);
assert.match(plan.display,/2–4 秒 @角色A/);
assert.throws(()=>compileStoryboard(briefSpec(sampleBrief,scene),rows,[camera],actors),/未自动变速/);
const revised=briefSpec(prompt,scene);
const wire=briefSpec('4秒双人武打，高位侧踢下腰躲过，扫堂腿后空翻，威亚转体踢',scene);
const wireRow={shot:'全景',mm:35,beats:[[1,'角色A','高位侧踢','快速','下腰闪避'],
  [1.25,'角色B','扫堂腿','原速','后空翻'],[1.25,'角色A','威亚转体踢'],[.5,'角色B','左直拳','快速']]};
const wirePlan=compileStoryboard(wire,[wireRow],[camera],actors).plan;
assert.match(wirePlan.text,/下腰闪避/);
assert.match(wirePlan.text,/后空翻/);
assert.throws(()=>compileStoryboard(wire,[{...wireRow,shot:'中景'}],[camera],actors),/全景/);
const reviewed=compileStoryboard(revised,rows,[camera],actors).plan;
assert.match(reviewed.shots[0].frame,/28mm/);
assert.match(reviewed.shots[1].frame,/46mm/);
assert.equal(reviewed.shots.at(-1).end,4);
const parsed=compilePlan(parseCameraTags(plan.text,[camera]),camera);
const cast=stage(actors,parsed.shots);
assert.equal(cast.size,2);
assert.ok(cast.get(actors[0]).clips.some(c=>c.spin==='kick'));
assert.ok(cast.get(actors[1]).clips.some(c=>c.spin==='evade'));
const timed={...actors[0],path:[[0,0,0],[1,0,0]],begin:1,seconds:7,clips:[{start:8,length:4}]};
const keyed={...camera,keys:[{time:14}]};
assert.deepEqual(timelineInfo([keyed,timed]),{count:3,end:14});
const appended=placedShots(plan,14);
assert.equal(appended[0].start,14);assert.equal(appended.at(-1).end,18);
assert.equal(plan.shots[0].start,0);
assert.equal(stage(actors,appended).get(actors[0]).clips[0].start,14);
const patch={path:[[1,0,0],[2,0,0]],routeClips:[{start:14,length:2,from:0,to:1}],clips:[]};
const joined={...timed,...appendPerformance(timed,patch)};
assert.deepEqual(routeAt(joined,5).path,timed.path);
assert.deepEqual(routeAt(joined,15).path,[[1,0,0],[2,0,0]]);
assert.equal(timelineInfo([withoutTiming(keyed),withoutTiming(joined)]).count,0);
assert.throws(()=>withoutTiming({...keyed,locked:true}),/锁定/);
assert.throws(()=>compileStoryboard(spec,[{shot:'伪造镜头',seconds:7}],[camera],actors));
assert.throws(()=>compileStoryboard(spec,[{shot:'全景',frame:'@陌生人',seconds:7}],[camera],actors));
const original=globalThis.fetch;
const cam2={...camera,id:'two',name:'机位2'};
const both=[camera,cam2];
const paired=briefSpec('4秒双人打斗，机位1俯拍，机位2低机位，转身肘击，扫堂腿，最后同时出拳定格。',{items:[...actors,...both]});
const timedRows=[
  {camera:'机位1',shot:'全景',mm:28,move:'俯拍',beats:[[.55,'角色A','左直拳','快速'],[.85,'角色B','转身肘击','原速','弯腰下潜']]},
  {camera:'机位2',shot:'全景',mm:35,move:'低机位',beats:[[1.5,'角色B','扫堂腿'],[1.1,'双方','同时出拳定格']]}
];
const typed=compileStoryboard(paired,timedRows,both,actors).plan;
assert.equal(briefSpec('优化分镜 '+typed.text,scene).total,4);
assert.equal(briefSpec('30秒打斗，回旋踢时不切镜。',scene).continuous,false);
assert.match(typed.text,/@低机位/);
const reread=compilePlan(parseCameraTags(typed.text,both),camera,id=>both.find(c=>c.id===id));
const pairedCast=stage(actors,reread.shots);
assert.deepEqual(pairedCast.get(actors[0]).clips.map(c=>c.strike),['左直拳','弯腰下潜','腾空躲避','同时出拳定格']);
assert.equal(pairedCast.get(actors[1]).clips.at(-1).strike,'同时出拳定格');
const bad=structuredClone(timedRows);
bad[1].beats[0].push('原速','格挡');
assert.throws(()=>compileStoryboard(paired,bad,both,actors),/不能搭配/);
assert.throws(()=>compileStoryboard(paired,[{frame:'0–4秒 @角色A 跑向 @角色B 并右直拳'}],both,actors),/走位/);
try{
  globalThis.fetch=async(url,init)=>{
    const {messages}=JSON.parse(init.body);
    assert.ok(messages[0].content.endsWith(combatDirection));
    if(JSON.parse(messages[1].content).storyboard.promptOnly){
      assert.ok(!messages[0].content.includes(fightInstructions));
      assert.match(messages[0].content,/镜头语言/);
      assert.match(messages[0].content,/攻防转换/);
      return Response.json({choices:[{message:{content:JSON.stringify({prompt})}}]});
    }
    assert.ok(messages[0].content.startsWith(fightInstructions));
    assert.match(messages[0].content,/beats/);
    assert.match(messages[0].content,/同时出拳定格/);
    assert.equal(JSON.parse(messages[1].content).storyboard.total,4);
    return Response.json({choices:[{message:{content:JSON.stringify({shots:rows})}}]});
  };
  const draft=await chat({key:'test',route:'domestic',model:'test'},{storyboard:{...spec,promptOnly:true},text:spec.text});
  assert.equal(draft.prompt,prompt);
  assert.equal(draft.shots,undefined);
  const result=await chat({key:'test',route:'domestic',model:'test'},{storyboard:spec,text:spec.text});
  assert.deepEqual(compileStoryboard(spec,result.shots,[camera],actors).plan,plan);
}finally{globalThis.fetch=original;}
console.log('Director brief, model response, duration guard and timeline placement OK');
