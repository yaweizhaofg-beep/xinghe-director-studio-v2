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
  push:['缓慢推进','沿视轴由远及近，主体逐渐占满画面，落幅缓停',/推进|推近|推镜/],
  pull:['渐远拉镜','从主体向后退，逐步交代周围空间与人物关系',/拉远|后退|拉镜/],
  orbit:['弧形环绕','以主体为中心绕行60°，前后景产生视差，保持主体居中',/环绕|绕拍/],
  reverse:['反向环绕','反向绕主体60°，匀顺过渡到另一侧视角',/反向环绕/],
  slide:['向右横移','机位水平向右滑行，借前景遮挡揭示主体',/向右横移|右移|横移/],
  left:['向左横移','向左滑行，保持机位高度，让背景向右掠过',/向左横移|左移/],
  rise:['升降臂上升','机位平稳升起，逐渐俯看主体，揭示纵深',/上升|升起|升镜/],
  drop:['降臂落幅','从高处缓缓降下，视线落回主体',/下降|降臂|降镜/],
  zoom:['希区柯克变焦','机位后退并同步增加焦距，保持主体大小，压缩背景空间',/希区柯克|滑动变焦/],
  tele:['光学推近','机位不动，连续增加焦距，视野收窄，透视关系不变',/光学推近/],
  pan:['水平摇镜','机位原地向右摇约25°，沿视线揭示画外空间',/右摇|水平摇/],
  tilt:['仰摇镜头','机位不动，视线缓缓上扬约18°，从细节带出高度',/仰摇|向上摇/],
  fixed:['固定镜头','锁定机位和焦距，让画面内的动作带动节奏',/固定|静止|不动/]
};
export const banks={lighting:lights,movement:moves};
export const labels={lighting:'光效',movement:'运镜'};
export function identify(bank,text){
  const exact=Object.keys(bank).filter(id=>text.includes(bank[id][0])).sort((a,b)=>bank[b][0].length-bank[a][0].length);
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
export function compilePlan(draft,camera){
  const {intro,rows:typed}=parseRanges(draft.intro.trim());
  if(typed.length&&draft.rows.length)throw Error('已有分段，请把时间写在分段栏，避免重复。');
  const rows=typed.length?typed:draft.rows;
  const globalLight=draft.lighting||identify(lights,intro);
  const globalMove=draft.movement||identify(moves,intro);
  if(!rows.length&&!draft.lighting&&!draft.movement&&!/@/.test(intro))return null;
  if(!rows.length&&!globalLight&&!globalMove)return null;
  let last=0;
  const shots=(rows.length?rows:[{start:0,end:camera.duration}]).map((row,i)=>{
    const start=Number(row.start),end=Number(row.end);
    if(row.start===''||row.end===''||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start)throw Error('第 '+(i+1)+' 段需要有效的起止秒数，结束应晚于开始。');
    if(start<last-1e-8)throw Error('第 '+(i+1)+' 段与前段重叠或顺序有误。');
    last=end;
    const frame=row.frame?.trim()||'',detail=row.detail?.trim()||'';
    const lighting=row.lighting||identify(lights,frame)||globalLight;
    const movement=row.movement||identify(moves,detail||frame)||(detail?undefined:globalMove);
    if(!frame&&!detail&&!lighting&&!movement&&!intro)throw Error('请填写第 '+(i+1)+' 段的画面或选择预设。');
    return {start,end,frame,detail,lighting,movement};
  });
  const pos=camera.pos.map(n=>+n.toFixed(2)).join(', ');
  const direction=camera.aimName||'('+camera.target.map(n=>+n.toFixed(2)).join(', ')+')';
  const lines=['分镜方案 · '+camera.name+' 起始位置 ('+pos+')，'+Math.round(camera.focal)+'mm，朝向'+direction,intro];
  for(const s of shots){
    const l=lights[s.lighting],m=moves[s.movement];
    lines.push([s.start+'–'+s.end+' 秒',s.frame&&'画面 · '+s.frame,l&&'光效 @'+l[0]+' '+l[1],(m||s.detail)&&'运镜 '+[m&&'@'+m[0]+' '+m[1],s.detail].filter(Boolean).join('，')].filter(Boolean).join('  '));
  }
  return {shots,camera,intro,text:lines.filter(Boolean).join('\n')};
}
