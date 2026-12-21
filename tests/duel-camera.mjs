import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCameraTags,compilePlan} from '../director-studio/cinematography.js';
import {duelCuts,duelCamera} from '../director-studio/scene/duel-camera.js';
import {duelPhase,actionTiming} from '../director-studio/scene/duel.js';
import {performance as stage} from '../director-studio/timeline/performance.js';
import {categories,wording} from '../director-studio/ui/actions.js';
import {buildSet,T} from '../director-studio/scene/scene.js';
import {sceneLighting} from '../director-studio/scene/shot-preview.js';

const actors=['A','B'].map((id,i)=>({
  id,type:'actor',name:'角色'+id,pos:[i? .59:-.59,0,8.2],path:[],visual:{height:1.75,loaded:false}
}));
const text=categories[0][1].find(([name])=>name==='十二秒双人连招')[1];
const frame=wording(text,...actors.map(a=>a.name));
const cast=stage(actors,[{start:0,end:12,frame}]);
const shot={id:'shot',start:0,length:12,from:0,to:1,mode:'orbit',followCast:['A','B'],frame};
const cuts=duelCuts(shot,cast);
assert.deepEqual(cuts.map(c=>c.duelCamera),['rush','track','round','counter','ground','crane','exit']);
assert.equal(new Set(cuts.map(c=>c.id)).size,7);
assert.equal(duelCuts({...shot,mode:'fixed'},cast).length,1);
let end=0;
for(const c of cuts){
  assert.equal(end,c.start);
  end=c.start+c.length;
  const start=duelCamera(c,c.start,actors,16/9);
  const finish=duelCamera(c,end,actors,16/9);
  assert.ok(start.position.distanceTo(finish.position)>1,c.label);
  for(let i=0;i<=40;i++){
    const view=duelCamera(c,c.start+c.length*i/40,actors,16/9);
    assert.ok(view.position.y>=.12);
    assert.ok(view.focal>10&&view.focal<55);
  }
}
assert.equal(end,12);
const prompt=readFileSync(new URL('../director-studio/examples/双机位俯拍提示词.txt',import.meta.url),'utf8');
const cameras=['机位1','机位2'].map(name=>({id:name,name,pos:[0,2,7],target:[0,1,0],focal:35}));
const plan=compilePlan(parseCameraTags(prompt,cameras),cameras[0],id=>cameras.find(c=>c.id===id));
assert.deepEqual(plan.shots.map(s=>[s.cameraId,s.movement,s.start,s.end]),[
  ['机位1','overhead',0,4],['机位2','orbit',4,8],['机位1','overhead',8,12]
]);
const pair=stage(actors,plan.shots);
const sequence=plan.shots.flatMap(s=>duelCuts({...shot,start:s.start,length:s.end-s.start,mode:s.movement,frame:s.frame},pair));
assert.deepEqual(sequence.map(c=>c.label),['俯拍推进','俯拍横移','俯冲环绕','斜向推近','俯拍扫腿','俯拍腾空','俯拍拉远']);
for(const c of sequence){
  if(c.start>=4&&c.start<8)continue;
  assert.equal(c.mode,'overhead');
  for(let i=0;i<=40;i++){
    const view=duelCamera(c,c.start+c.length*i/40,actors,16/9);
    assert.ok(view.position.clone().sub(view.target).normalize().y>Math.sin(Math.PI/3),c.label);
  }
}
for(const [i,c] of cast.get(actors[0]).clips.entries()){
  let last=-1;
  for(let j=0;j<=100;j++){
    const u=duelPhase(c,j/100);
    assert.ok(u>last&&u<=1.000001&&u>=-.000001);
    assert.equal(u,duelPhase(cast.get(actors[1]).clips[i],j/100));
    last=u;
  }
  const [peak,speed]=actionTiming(c);
  assert.ok(Math.abs((duelPhase(c,peak+.001)-duelPhase(c,peak))/.001-speed)<1e-6);
}
const {scene}=buildSet(),light=sceneLighting(scene),key=scene.children.find(o=>o.isDirectionalLight);
for(const a of actors)a.visual.loaded=true;
light('neon',{},actors,true);
scene.updateMatrixWorld(true);
key.shadow.updateMatrices(key);
for(const actor of actors)for(const h of [0,1.75,2.2]){
  const v=new T.Vector3().fromArray(actor.pos);v.y=h;v.project(key.shadow.camera);
  assert.ok(v.toArray().every(x=>Math.abs(x)<1),'both actors must fit the shadow camera');
}
console.log('Seven camera cuts, synchronized timing and shadow coverage OK');
