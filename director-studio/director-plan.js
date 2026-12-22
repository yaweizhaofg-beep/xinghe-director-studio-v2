import {cameraTag,compilePlan,moves,lights,seconds} from './cinematography.js?v=20261219b';
import {joins,joinId} from './transitions.js';
import {frames,isShoulder} from './framing-presets.js';
import {performance as stagePerformance} from './timeline/performance.js';
import {pairs} from './timeline/duel.js';

export const sampleBrief='拍一段 30 秒的车站武打戏。角色A和角色B在站台上碰面，先互相试探，突然打起来。A连续出拳，B躲开后反击，A弯腰躲过去，接一个漂亮的回旋踢。最后两个人拉开距离，对视，留点悬念。想要电影感，前面紧张，中间打得快，踢腿那一下要看清楚，别让人物跑出画面。';
const duration=/(\d+(?:\.\d+)?)\s*(秒钟?|[sS]|分钟)/;
const combat=/武打|打斗|打戏|打架|打起来|交手|对打|格斗|拳击|出拳|回旋踢|威亚转体踢|直拳|勾拳|肘击|扫堂腿|侧踢/;
export function directingBrief(text){
  const s=text.trim();
  if(!s||/建模|搭建|生成白模|导入|删除|撤销|[?？]|怎么用|如何使用|只分析|仅咨询/.test(s))return false;
  return /^(?:请|帮我|请帮我)?(?:优化分镜|优化提示词|生成分镜|编排分镜|润色分镜|拍一段|拍一场|拍个|拍段)/.test(s)||
    combat.test(s)&&/两个人|两人|双人|电影感|武打戏/.test(s)||
    duration.test(s)&&(/拍摄|拍一|拍个|拍段|拍成|电影感|预告片|短片|分镜|镜头|运镜|剧情|戏|追逐|对话/.test(s)||combat.test(s));
}
export function briefSpec(text,scene,preferred,review=false){
  const match=text.match(duration);
  const tags=[...text.matchAll(/@[^@\n]+@[^@\n]+@([\d.]+)\s*(?:s|秒)/gi)];
  const total=tags.length&&tags[0].index<=(match?.index??Infinity)?seconds(tags.reduce((n,m)=>n+Number(m[1]),0)):
    match?Number(match[1])*(match[2]==='分钟'?60:1):30;
  if(!Number.isFinite(total)||total<1||total>600)throw Error('请给这段分镜设置 1 到 600 秒的片长。');
  const cameras=scene.items.filter(a=>a.type==='camera'&&!a.locked);
  const camera=cameras.find(c=>text.includes(c.name))||cameras.find(c=>c.name===preferred)||cameras[0];
  if(!review&&!camera)throw Error('请先显示并解锁一个机位。');
  const actors=scene.items.filter(a=>a.type==='actor');
  const mentioned=actors.filter(a=>text.includes(a.name)).sort((a,b)=>text.indexOf(a.name)-text.indexOf(b.name));
  const names=[...mentioned,...actors.filter(a=>!mentioned.includes(a))].map(a=>a.name);
  const fight=combat.test(text)&&!/(?:不要|没有|禁止|不拍|别拍).{0,3}(?:打斗|打戏|打架|武打|交手)/.test(text);
  if(!review&&fight&&names.length<2)throw Error('双人武打需要两名可见角色。请先在「人物」里添加搭档，或打开车站示例。原文已保留。');
  return {total,camera:camera?.name,cameras:cameras.map(c=>c.name),names,fight,text,
    continuous:/一镜到底|全程不切镜|全片不切镜|^不切镜/.test(text.replace(/(?:不要|避免|无需)一镜到底/g,''))};
}

// Only model responses and authored shots reach the timeline compiler.

const lookup=(bank,label)=>Object.keys(bank).find(k=>bank[k][0]===label);
const defenses=['侧身闪避','后撤闪避','弯腰下潜','左臂格挡','右臂格挡','抬臂格挡'];
// Generate the human-readable tags from the same pair definitions as playback.
// The model picks the order and durations. Never infer an unrequested attack.
function fightRow(spec,row,index,count){
  const fail=reason=>{throw Error('第 '+(index+1)+' 镜'+reason+'。');};
  if(!row?.beats){
    // Older endpoints may still return frame strings.
    const text=row?.frame||'';
    if(/跑向|走向|向前走|向前跑|对冲/.test(text))fail('把独立走位和交手混在一起，请拆开走位和出招');
    if(/(?:回旋踢|扫堂腿|高位侧踢)[^；。]*格挡/.test(text))fail('腿法与防守动作不匹配');
    return row;
  }
  if(!Array.isArray(row.beats)||!row.beats.length||row.beats.length>12||row.frame)fail('的动作表无效');
  if(!Number.isInteger(row.mm)||row.mm<18||row.mm>135)fail('需要 18 至 135mm 焦段');
  const names=spec.names.slice(0,2);
  let cursor=0;
  const parts=row.beats.map((beat,j)=>{
    if(!Array.isArray(beat)||beat.length<3||beat.length>5)fail('第 '+(j+1)+' 拍格式不正确');
    const [length,who,act,tempo='原速',reply]=beat;
    if(!Number.isFinite(length)||length<.2||!Object.hasOwn(pairs,act)||!['原速','快速','慢放'].includes(tempo))fail('第 '+(j+1)+' 拍时长、招式或速度无效');
    const [attack,response]=pairs[act],both=attack===response;
    if(both?who!=='双方':!names.includes(who))fail('第 '+(j+1)+' 拍的发力者不明确');
    const wire=(act==='扫堂腿'&&reply==='后空翻')||(act==='高位侧踢'&&reply==='下腰闪避');
    if(reply!=null&&reply!==response&&!wire&&(!/^(?:[左右](直拳|勾拳)|转身肘击)$/.test(act)||!defenses.includes(reply)))fail('的'+act+'不能搭配'+reply);
    if(/收势后撤|同时出拳定格/.test(act)&&(index!==count-1||j!==row.beats.length-1))fail('提前使用了结尾动作，中途拉开距离请用撤步再进');
    if(/踢|扫堂腿/.test(act)&&!['全景','远景'].includes(row.shot))fail('腿法需要能看清手脚的全景或远景');
    const start=cursor;cursor=seconds(cursor+length);
    const lead=both?'@'+names.join('、@'):'@'+who;
    const follow=both?'':'，@'+names[1-names.indexOf(who)]+' '+(reply||response);
    return start+'–'+cursor+'秒 '+lead+' '+tempo+act+follow;
  });
  if(row.seconds!=null&&(!Number.isFinite(row.seconds)||Math.abs(cursor-row.seconds)>.001))fail('标注时长与动作合计不符');
  return {...row,seconds:cursor,frame:parts.join('；')+' '+row.mm+'mm'};
}
export function compileStoryboard(spec,rows,cameras,actors,asset){
  if(!Array.isArray(rows)||!rows.length||rows.length>24)throw Error('分镜数量不正确。');
  if(spec.fight)rows=rows.map((row,i)=>fightRow(spec,row,i,rows.length));
  const weights=rows.map(r=>r?.seconds);
  if(weights.some(n=>!Number.isFinite(n)||n<=0))throw Error('分镜时长无效。');
  const sum=weights.reduce((a,b)=>a+b,0);
  // Allow rounding to a frame, but never stretch an incomplete sequence to fill the film.
  if(Math.abs(sum-spec.total)>Math.max(1/24,spec.total*.01))
    throw Error('模型只编排了 '+seconds(sum)+' 秒，与要求的 '+spec.total+' 秒不符。为保留动作节奏，未自动变速。');
  let cursor=0;
  const segments=rows.map((r,i)=>{
    const camera=cameras.find(c=>c.name===(r.camera||spec.camera)&&spec.cameras.includes(c.name));
    const movement=lookup(moves,r.shot),overlay=r.move||'';
    const joinStyle=spec.continuous?'continuous':joinId(r.join||'硬切');
    const lighting=r.light?lookup(lights,r.light):undefined;
    if(!camera||!movement||!joinStyle||r.light&&!lighting||overlay&&!['缓慢推进','渐远拉镜','弧形环绕','反向环绕','俯拍','低机位'].includes(overlay))
      throw Error('镜头、机位或衔接无法匹配。');
    let frame=r.frame||'';
    if(typeof frame!=='string'||frame.length>(r.beats?800:300)||/[\r\n]|@[^@]+@[^@]+@\d+s/.test(frame))throw Error('分镜画面格式不正确。');
    const cast=actors.filter(a=>frame.includes(a.name));
    if(isShoulder(movement)&&cast.length<2)throw Error('过肩镜头需要两名角色。');
    if([...frame.matchAll(/@([^@\s，。；、]+)/g)].some(m=>!actors.some(a=>m[1].startsWith(a.name))))
      throw Error('请使用场景中的人物名称。');
    const start=cursor;
    cursor=i===rows.length-1?spec.total:seconds(start+spec.total*r.seconds/sum);
    if(cursor-start<.199999)throw Error('分镜过短，请增加时长。');
    const scale=(cursor-start)/r.seconds;
    if(Math.abs(scale-1)>1e-6)frame=frame.replace(/(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)秒/g,(_,a,b)=>seconds(a*scale)+'–'+seconds(b*scale)+'秒');
    return {cameraId:camera.id,movement,start,end:cursor,lighting,joinStyle,frame,detail:overlay?'@'+overlay:''};
  });
  const snapshot={intro:'',rows:segments};
  const plan=compilePlan(snapshot,cameras.find(c=>c.id===segments[0].cameraId),id=>cameras.find(c=>c.id===id));
  const cast=stagePerformance(actors,plan.shots,'',asset);
  const intent=spec.text.replace(/(?:不要|取消|禁止|去掉|避免|删掉)[^，。；\n]*/g,'');
  if(spec.fight){
    const clips=[...cast.values()].flatMap(p=>p.clips);
    const required=[['转身肘击',/转身肘击/],['扫堂腿',/扫堂腿/],['下腰闪避',/下腰/],['后空翻',/后空翻/],['威亚转体踢',/威亚转体踢|威亚回旋踢/],['同时出拳定格',/同时出拳.{0,25}(?:定格|结束|戛然而止)/]];
    for(const [act,pattern] of required)if(pattern.test(intent)&&!clips.some(c=>c.strike===act))throw Error('分镜漏掉了「'+act+'」。');
    if(spec.continuous&&plan.cameras.length>1)throw Error('一镜到底不能中途更换机位。');
    for(const name of spec.cameras)if(!spec.continuous&&intent.includes(name)&&!plan.cameras.some(c=>c.name===name))
      throw Error('分镜漏掉了指定的'+name+'。');
    if(rows.some(r=>r.beats)&&clips.filter(c=>c.duel).length!==rows.reduce((n,r)=>n+(r.beats?.length||0)*2,0))
      throw Error('动作表和实际可播放的双人动作数量不一致。');
  }
  if(spec.fight&&(cast.size<2||![...cast.values()].some(p=>p.clips.some(c=>c.strike))))throw Error('没有编排双人动作。');
  if(spec.fight&&/回旋踢/.test(intent)&&![...cast.values()].some(p=>p.clips.some(c=>c.spin==='kick'||c.strike==='腾空回旋踢'||c.strike==='威亚转体踢')))throw Error('缺少回旋踢。');
  const lines=segments.map(s=>{
    const camera=cameras.find(c=>c.id===s.cameraId);
    return [cameraTag(camera.name,s.movement,s.end-s.start),s.frame,s.detail,s.lighting&&'@'+lights[s.lighting][0],'@'+joins[s.joinStyle][0]].filter(Boolean).join(' ');
  });
  plan.text=lines.join('\n');
  plan.display=segments.map((s,i)=>{
    const action=s.frame.replace(/\s*\d+mm/g,'').replace(/(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)秒/g,
      (_,a,b)=>seconds(s.start+Number(a))+'–'+seconds(s.start+Number(b))+' 秒');
    const mode=s.movement,move=s.detail.slice(1);
    const lens=Number(s.frame.match(/(\d{2,3})\s*(?:mm|毫米)/i)?.[1]);
    const focal=frames[mode]&&(lens>=18&&lens<=135?lens:frames[mode][1]);
    const shot=[cameras.find(c=>c.id===s.cameraId).name,moves[mode][0],focal&&focal+'mm',move,s.start?joins[s.joinStyle][0]:'开场'].filter(Boolean).join(' · ');
    const note=typeof rows[i].purpose==='string'?rows[i].purpose.trim().slice(0,160):'';
    return [s.start+'–'+s.end+' 秒　'+shot,note,action].filter(Boolean).join('\n');
  }).join('\n\n');
  return {plan,snapshot};
}
