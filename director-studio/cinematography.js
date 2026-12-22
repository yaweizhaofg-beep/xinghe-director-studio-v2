import {frameMoves,isFraming} from './framing-presets.js';
import {joins,joinId,readJoin} from './transitions.js';
// Vocabulary reference: https://github.com/byteplus-sa/ark-director/tree/main/.agents/skills
// seedance-lighting-presets and seedance-camera-presets. Local Chinese recipes and Three.js approximations.
export const lights = {
  rembrandt:['伦勃朗光','左前上方约45°柔光，鼻影接入颊影，暗侧眼下留小三角亮区',[-5,5,5],0xffdfbb,3.4,.65,.45],
  window:['窗边柔光','宽窗从左侧漫射，脸部向暗侧柔和过渡，保留眼神光',[-7,3,2],0xfff2df,2.6,1.7,.55],
  rim:['逆光轮廓','后上方窄光勾亮发梢与肩线，面部只留微弱反射',[3,4,-6],0xffe1af,4,.85,.3],
  golden:['黄金时刻','低角度暖阳从左后方照入，地面拉出长影，边缘泛琥珀色',[-6,2,-4],0xffb364,4,1.35,.6],
  moon:['月夜冷光','冷蓝侧逆光掠过面部轮廓，阴影保留少许环境反射',[4,6,-4],0x91bfff,2.4,.55,.4],
  neon:['霓虹夜景','左侧青蓝招牌光与右后方玫红边光分离，肤色保留中间调',[-5,2,3],0x49caff,3,.7,3,0xff4f97],
  low:['低调光','一束硬侧光只照亮半张脸，背景压暗，暗部留细节',[-7,3,1],0xffe6cd,3.3,.28,.2],
  high:['高调光','大面积明亮柔光抬起阴影，降低明暗反差，白色保留纹理',[1,4,7],0xfff9ee,2.1,3.3,1],
  top:['顶光','头顶直射，颧骨受光，眼窝与下颌形成浓重阴影',[0,9,.5],0xffeac9,4,.55,.35],
  silhouette:['剪影','正后方强逆光，前景人物压暗，只保留轮廓与动作辨识度',[0,2,-8],0xffdaaf,5,.12,.1],
  three:['三点布光','侧前主光塑形，弱补光保留暗部，后方轮廓光分离背景',[-4,6,5],0xfff1dd,3,1.6,1.8],
  beauty:['正面美人光','正前略高的柔光均匀照亮双眼，鼻下留短影',[0,4,7],0xffeee5,2.6,2,1]
};
export const moves = {
  ...frameMoves,
  push:['缓慢推进','沿视轴由远及近，主体逐渐占满画面，落幅缓停',/推进|推近|推镜/],
  pull:['渐远拉镜','从主体向后退，逐步交代周围空间与人物关系',/拉远|后退|拉镜/],
  orbit:['弧形环绕','以主体为中心绕行60°，前后景产生视差，保持主体居中',/环绕|绕拍/],
  reverse:['反向环绕','反向绕主体60°，匀顺过渡到另一侧视角',/反向环绕/],
  slide:['向右横移','机位水平向右滑行，借前景遮挡揭示主体',/向右横移|右移|横移/],
  left:['向左横移','向左滑行，保持机位高度，让背景向右掠过',/向左横移|左移/],
  rise:['升降臂上升','机位平稳升起，逐渐俯看主体，揭示纵深',/上升|升起|升镜/],
  overhead:['俯拍','从上方俯拍，保持地面走位和身体轮廓可见',/俯拍|鸟瞰/],
  drop:['降臂落幅','从高处缓缓降下，视线落回主体',/下降|降臂|降镜/],
  zoom:['希区柯克变焦','机位后退并同步增加焦距，保持主体大小，压缩背景空间',/希区柯克|滑动变焦/],
  tele:['光学推近','机位不动，连续增加焦距，视野收窄，透视关系不变',/光学推近/],
  pan:['水平摇镜','机位原地向右摇约25°，沿视线揭示画外空间',/右摇|水平摇/],
  tilt:['仰摇镜头','机位不动，视线缓缓上扬约18°，从细节带出高度',/仰摇|向上摇/],
  fixed:['固定镜头','锁定机位和焦距，让画面内的动作带动节奏',/固定|静止|不动/]
};
export const banks={lighting:lights,movement:moves};
export const labels={lighting:'光效',movement:'镜头'};
export function identify(bank,text){
  if(bank===moves){
    const framing=Object.keys(frameMoves).find(id=>text.includes('@'+bank[id][0])||text.trim()===bank[id][0]);
    if(framing)return framing;
  }
  const exact=Object.keys(bank).filter(id=>!isFraming(id)&&text.includes(bank[id][0])).sort((a,b)=>bank[b][0].length-bank[a][0].length);
  if(exact.length)return exact[0];
  if(bank===moves)return ['reverse','left','zoom','tele','fixed',...Object.keys(moves)].find(id=>moves[id][2].test(text));
  if(/伦[伯勃]朗/.test(text))return 'rembrandt';
}
export function parseRanges(text){
  const matches=[...text.matchAll(/(-?\d+(?:\.\d+)?)\s*(?:秒|s)?\s*(?:[-—–~～至到]+)\s*(\d+(?:\.\d+)?)\s*(?:秒|s)/gi)];
  if(!matches.length)return {intro:text,rows:[]};
  const rows=matches.map((m,i)=>{
    const body=text.slice(m.index+m[0].length,matches[i+1]?.index).replace(/^[\s：:，,、]+|[\s；;，,]+$/g,'');
    const [frame,...rest]=body.split(/(?:运镜|镜头运动)\s*[：:]?/);
    return {start:+m[1],end:+m[2],frame:frame.replace(/^画面\s*[：:]?/,'').replace(/[，,；;\s]+$/,''),detail:rest.join(' ').trim()};
  });
  return {intro:text.slice(0,matches[0].index).trim(),rows};
}
export function compilePlan(draft,camera,resolveCamera){
  const {intro,rows:typed}=parseRanges(draft.intro.trim());
  if(typed.length&&draft.rows.length)throw Error('已有分段，请把时间写在分段栏，避免重复。');
  const rows=typed.length?typed:draft.rows;
  const globalLight=draft.lighting||identify(lights,intro);
  const globalJoin=readJoin(intro);
  const globalMove=draft.movement||identify(moves,intro)||(globalJoin==='continuous'?'orbit':undefined);
  if(!rows.length&&!draft.lighting&&!draft.movement&&!/@/.test(intro))return null;
  if(!rows.length&&!globalLight&&!globalMove)return null;
  const used=new Map();
  let last=0;
  const shots=(rows.length?rows:[{start:0,end:camera.duration}]).map((row,i)=>{
    const start=Number(row.start),end=Number(row.end);
    if(row.start===''||row.end===''||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start)throw Error('第 '+(i+1)+' 段需要有效的起止秒数，结束应晚于开始。');
    if(seconds(end-start)<.2)throw Error('第 '+(i+1)+' 段运镜时长至少 0.2 秒。');
    if(start<last-1e-8)throw Error('第 '+(i+1)+' 段与前段重叠或顺序有误。');
    last=end;
    const frame=row.frame?.trim()||'',detail=row.detail?.trim()||'';
    const lighting=row.lighting||identify(lights,frame)||globalLight;
    const movement=row.movement||identify(moves,detail||frame)||globalMove;
    if(!frame&&!detail&&!lighting&&!movement&&!intro)throw Error('请填写第 '+(i+1)+' 段的画面或选择预设。');
    const cameraId=row.cameraId??camera.id;
    if(!used.has(cameraId)){
      const snapshot=cameraId===camera.id?camera:resolveCamera?.(cameraId);
      if(!snapshot)throw Error('第 '+(i+1)+' 段的机位已移除，请重新选择。');
      used.set(cameraId,snapshot);
    }
    const joinStyle=readJoin(frame+' '+detail)||globalJoin||row.joinStyle;
    return {cameraId,start,end,frame,detail,lighting,movement,source:row.source,from:row.from,to:row.to,...(joinStyle?{joinStyle}:{})};
  });
  const cameras=[...used.values()];
  const lines=['分镜方案 · '+cameras.map(c=>{
    const pos=c.pos.map(n=>+n.toFixed(2)).join(', ');
    const direction=c.aimName||'('+c.target.map(n=>+n.toFixed(2)).join(', ')+')';
    return c.name+' 起始位置 ('+pos+')，'+Math.round(c.focal)+'mm，朝向'+direction;
  }).join('\n'),intro];
  for(const s of shots){
    const l=lights[s.lighting],m=moves[s.movement];
    const detail=m?s.detail.replace(new RegExp('^@?'+m[0]+'[，,、 ]*'),''):s.detail;
    const frame=l&&s.frame.replace(/^@/,'')===l[0]?'':s.frame;
    const join=s.joinStyle&&s.joinStyle!==globalJoin?' @'+joins[s.joinStyle][0]:'';
    const tag=cameraTag(used.get(s.cameraId).name,s.movement||'fixed',s.end-s.start)+join;
    lines.push([tag,s.start+'–'+s.end+' 秒',frame&&'画面 · '+frame,l&&'光效 @'+l[0]+' '+l[1],(m||detail)&&'运镜 '+[m?.[1],detail].filter(Boolean).join('，')].filter(Boolean).join('  '));
  }
  return {shots,replaceIds:draft.replaceIds,camera:cameras[0],cameras,intro,text:lines.filter(Boolean).join('\n')};
}

export const seconds=n=>Number(n.toFixed(6));
export const cameraTag=(name,mode,length)=>'@'+name+'@'+moves[mode][0]+'@'+seconds(length)+'s';

// Preserve intentional gaps when retiming a sequence.
export function retime(rows,index,length){
  const row=rows[index],end=seconds(+row.start+length);
  if(!Number.isFinite(end)||length<.2)throw Error('运镜时长至少 0.2 秒');
  const shift=end-Number(row.end);
  row.end=end;
  for(const next of rows.slice(index+1)){
    next.start=seconds(+next.start+shift);
    next.end=seconds(+next.end+shift);
  }
}

export function parseCameraTags(text,cameras,links=[]){
  const incomplete=value=>Array.from(value.matchAll(/@([^@\n]+)@([^@\n]+)@/g)).some(([,name,mode])=>
    cameras.some(c=>c.name===name.trim())&&Object.values(moves).some(([label])=>label===mode.trim()));
  const matches=[...text.matchAll(/@([^@\n]+?)\s*@([^@\n]+?)\s*@([+-]?\d+(?:\.\d+)?)\s*(?:s|秒)/gi)];
  if(!matches.length){
    if(incomplete(text))throw Error('请按 @机位1@弧形环绕@5s 填写，时长需要带单位。');
    return null;
  }
  let cursor=0;
  const rows=matches.map((m,i)=>{
    const name=m[1].trim(),mode=m[2].trim(),length=+m[3];
    const canonical=value=>value.replace(/^机位\s+(\d+)$/,'机位$1');
    let matched=cameras.filter(c=>c.name===name);
    if(!matched.length)matched=cameras.filter(c=>canonical(c.name)===canonical(name));
    if(matched.length!==1)throw Error('请在左侧「机位」添加或确认「'+name+'」，名称需唯一。');
    const cameraId=matched[0].id;
    const joinStyle=joinId(mode);
    const movement=joinStyle?(joinStyle==='continuous'?'orbit':'fixed'):Object.keys(moves).find(id=>moves[id][0]===mode);
    if(!movement)throw Error('未找到镜头「'+mode+'」，请从镜头库选择。');
    if(!Number.isFinite(length)||length<.2)throw Error('第 '+(i+1)+' 段运镜时长至少 0.2 秒。');
    const frame=text.slice(m.index+m[0].length,matches[i+1]?.index).replace(/^[，,；;：:\s→]+|[，,；;\s→]+$/g,'');
    if(incomplete(frame))throw Error('请检查下一段运镜时长。');
    const start=cursor;cursor=seconds(cursor+length);
    const source=links.find(link=>link.at===m.index)?.source;
    return {source,cameraId,start,end:cursor,movement,...(joinStyle?{joinStyle}:{}),frame:i<matches.length-1?frame.replace(/[，,；;\s]*(?:接着|然后|再切到|切到)$/,''):frame};
  });
  return {cameraId:rows[0].cameraId,rows,intro:text.slice(0,matches[0].index).trim()};
}
