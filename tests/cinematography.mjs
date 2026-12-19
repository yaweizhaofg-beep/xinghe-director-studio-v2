import assert from 'node:assert/strict';
import {programCamera,cameraSequence} from '../director-studio/timeline/sequence.js';
import {compilePlan,parseRanges,lights,moves,parseCameraTags,retime} from '../director-studio/cinematography.js';
import {T} from '../director-studio/scene/scene.js?v=sequence1';
import {sampleShots,sceneLighting} from '../director-studio/scene/shot-preview.js';

const camera={name:'副机位',pos:[1.251,2,7],target:[0,1,0],focal:35,duration:6};
const compile=(intro,options={})=>compilePlan({intro,rows:[],...options},camera);
assert.equal(compile('让 A 用 4 秒去找 B'),null);
assert.equal(compile('俯视图'),null);
const text='车站 0秒—2.5秒 画面：人物回头，运镜：缓慢推进；2.5–5秒 画面：霓虹夜景，运镜：向左横移';
assert.equal(parseRanges(text).intro,'车站');
const plan=compile(text,{lighting:'rembrandt',movement:'fixed'});
assert.deepEqual(plan.shots.map(s=>[s.start,s.end,s.lighting,s.movement]),[[0,2.5,'rembrandt','push'],[2.5,5,'neon','left']]);
assert.ok(plan.text.includes('1.25, 2, 7')&&plan.text.includes('@伦勃朗光')&&plan.text.includes('人物回头'));
assert.throws(()=>compile('0–4秒 推进 3-5秒 拉远'),/重叠/);
assert.throws(()=>compile('3至2秒 拉远'),/起止/);
assert.throws(()=>compile('',{rows:[{start:'',end:2}]}),/起止/);
assert.equal(compile('',{movement:'zoom'}).shots[0].end,6);
const clip=(mode,start=0,length=2,from=0,to=1)=>({mode,start,length,from,to});
function sample(clips,t){
  const pos=new T.Vector3(0,1,10),target=new T.Vector3(0,1,0);
  const f=sampleShots({clips},t,pos,target,35);
  return [pos,target,f];
}
for(const mode of Object.keys(moves)){
  const [a,b,f]=sample([clip(mode)],2);
  const [c,d,g]=sample([clip(mode,0,1,0,.5),clip(mode,1,1,.5,1)],2);
  assert.ok(a.distanceTo(c)<1e-8&&b.distanceTo(d)<1e-8&&Math.abs(f-g)<1e-8,mode);
}
assert.equal(sample([clip('push'),clip('orbit',2)],2)[0].z,6.5);
assert.equal(sample([clip('zoom')],2)[2],52.5);
const scene=new T.Scene(),key=new T.DirectionalLight();
scene.add(new T.HemisphereLight(),key,new T.DirectionalLight());
const original=key.position.clone(),light=sceneLighting(scene);
for(const id of Object.keys(lights)){light(id);assert.deepEqual(key.position.toArray(),lights[id][2]);}
light(undefined);assert.deepEqual(key.position,original);

const cameras=[{id:'wide',name:'机位1'},{id:'near',name:'近景 2'}];
assert.equal(parseCameraTags('@角色A 和 @角色B 看向 @角色C',cameras),null);
assert.equal(parseCameraTags('@机位1@固定镜头@2s @角色A @角色B @角色C',cameras).rows[0].frame,'@角色A @角色B @角色C');
const chain=parseCameraTags('@机位1@弧形环绕@5s@机位1@缓慢推进@3s',cameras);
assert.equal(chain.cameraId,'wide');
assert.deepEqual(chain.rows.map(r=>[r.movement,r.start,r.end]),[['orbit',0,5],['push',5,8]]);
const prompt=compilePlan(chain,{...camera,...cameras[0]}).text;
assert.ok(prompt.includes('@机位1@弧形环绕@5s  0–5 秒'));
assert.ok(prompt.includes('@机位1@缓慢推进@3s  5–8 秒'));
retime(chain.rows,0,2.5);
assert.deepEqual(chain.rows.map(r=>[r.start,r.end]),[[0,2.5],[2.5,5.5]]);
assert.equal(parseCameraTags('@近景 2@固定镜头@1.5秒 人物抬头',cameras).rows[0].frame,'人物抬头');
assert.throws(()=>parseCameraTags('@机位1@弧形环绕@0s',cameras));
const multi=parseCameraTags('@机位1@弧形环绕@5s，接着@近景 2@缓慢推进@3s @机位1@固定镜头@2s',cameras);
assert.deepEqual(multi.rows.map(r=>[r.cameraId,r.frame,r.start,r.end]),[['wide','',0,5],['near','',5,8],['wide','',8,10]]);
const generated=compilePlan(multi,{...camera,...cameras[0]},id=>({...camera,...cameras.find(c=>c.id===id)}));
assert.ok(generated.text.includes('@近景 2@缓慢推进@3s  5–8 秒'));
assert.equal(generated.cameras.length,2);
const tracks=cameras.map(c=>({...c,type:'camera',clips:generated.shots.filter(s=>s.cameraId===c.id).map(s=>({kind:'camera',cut:true,start:s.start,length:s.end-s.start}))}));
for(const [t,id] of [[0,'wide'],[4.99,'wide'],[5,'near'],[7.99,'near'],[8,'wide'],[10,'wide'],[6,'near'],[2,'wide']]){
  assert.equal(programCamera(tracks,t).id,id);
}
assert.deepEqual(cameraSequence(tracks,tracks[1]).map(v=>v.clip.start),[0,5,8]);
tracks[1].hidden=true;
assert.equal(programCamera(tracks,6).id,'wide');
assert.equal(parseCameraTags('@机位2@缓慢推进@3s',[{id:'old',name:'机位 2'}]).rows[0].cameraId,'old');
assert.throws(()=>parseCameraTags('@不存在@固定镜头@5s',cameras));
assert.throws(()=>parseCameraTags('@机位1@错误运镜@5s',cameras));
assert.throws(()=>parseCameraTags('@机位1@固定镜头@5',cameras));
