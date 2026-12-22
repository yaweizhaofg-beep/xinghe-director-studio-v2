// Split a single camera cut into synchronized beats without splitting the camera.
const ranges=/(\d+(?:\.\d+)?)(?:秒|s)?[-–—~～至到]+(\d+(?:\.\d+)?)(?:秒|s)/gi;
const attacks=/威亚转体踢|威亚回旋踢|同时出拳定格|撤步再进|对峙试探|收势后撤|腾空回旋踢|俯身回旋踢|回旋踢|高位侧踢|侧踢|扫堂腿|转身肘击|肘击|连续直拳|连续出拳|连环拳|左直拳|右直拳|左勾拳|右勾拳|右拳横扫|冲刺反击|落地后迅速反击|突然反击|交错而过|背对背/g;
export const pairs={
  威亚转体踢:['威亚转体踢','下腰闪避',2.3],
  同时出拳定格:['同时出拳定格','同时出拳定格',1],撤步再进:['撤步再进','撤步再进',1],
  对峙试探:['对峙试探','对峙试探',1],收势后撤:['收势后撤','收势后撤',1],
  左直拳:['左直拳','右臂格挡',1],右直拳:['右直拳','左臂格挡',1],
  左勾拳:['左勾拳','侧身闪避',1.2],右勾拳:['右勾拳','侧身闪避',1.2],
  右拳横扫:['右勾拳','侧身闪避',1.1],高位侧踢:['高位侧踢','弯腰下潜',2],
  俯身回旋踢:['俯身回旋踢','后仰闪避',3],冲刺反击:['冲刺直拳','抬臂格挡',1],
  转身肘击:['转身肘击','后撤闪避',1],扫堂腿:['扫堂腿','腾空躲避',1.9],
  落地后迅速反击:['右直拳','侧身闪避',.85],腾空回旋踢:['腾空回旋踢','低身闪避',2.5],
  交错而过:['交错回望','交错回望',2.1]
};
const aliases={威亚回旋踢:'威亚转体踢',侧踢:'高位侧踢',回旋踢:'俯身回旋踢',肘击:'转身肘击',背对背:'交错而过',突然反击:'冲刺反击'};
export function duelBeats(text,actors,shot){
  const marks=[...text.matchAll(ranges)];
  if(actors.length!==2&&!(actors.length===1&&/后空翻|下腰|威亚转体踢/.test(text)))return null;
  if(!marks.length){
    if(!/后空翻|下腰|威亚转体踢|威亚回旋踢|腾空回旋踢|同时出拳定格|撤步再进|连续直拳|连续出拳|连环拳|左直拳|右直拳|左勾拳|右勾拳|转身肘击|扫堂腿|高位侧踢/.test(text))return null;
    marks.push(Object.assign(['','0',String(shot.end-shot.start)],{index:0}));
  }
  const result=[];
  for(const [i,m] of marks.entries()){
    const line=text.slice(m.index+m[0].length,marks[i+1]?.index).split(/运镜要求|镜头要求/)[0];
    if(actors.length===1){
      const act=line.match(/后空翻|下腰(?:闪避)?|威亚转体踢/)?.[0];
      if(!act||Number(m[2])<=Number(m[1]))return null;
      result.push({names:[act==='下腰'?'下腰闪避':act],start:+m[1],length:m[2]-m[1],tempo:/慢放|慢动作/.test(line)?'slow':'normal'});
      continue;
    }
    const hits=[];
    for(const token of line.matchAll(attacks)){
      const key=aliases[token[0]]||token[0];
      if(key==='交错而过'&&hits.some(h=>h.key===key))continue;
      const before=line.slice(0,token.index);
      const who=actors.map(a=>before.lastIndexOf(a.name.replace(/\s/g,'')));
      if(Math.max(...who)<0)continue;
      const attacker=who[0]>who[1]?0:1;
      const combo=key==='连续直拳'?['左直拳','右直拳','左直拳']:
        /连续出拳|连环拳/.test(key)?['左直拳','右直拳','左勾拳']:[key];
      for(const move of combo){
        const [attack,reply,weight]=pairs[move];
        hits.push({key:move,attacker,names:attacker?[reply,attack]:[attack,reply],weight});
      }
    }
    if(!hits.length)return null;
    // Keep an explicitly directed reaction to the final punch in the group.
    // High kicks, sweeps and spins keep their synchronized evasions.
    const last=hits.at(-1),defender=1-last.attacker;
    const replyAt=line.lastIndexOf(actors[defender].name.replace(/\s/g,''));
    if(replyAt>line.lastIndexOf(actors[last.attacker].name.replace(/\s/g,''))){
      const reaction=line.slice(replyAt);
      if(last.key==='扫堂腿'&&reaction.includes('后空翻'))last.names[defender]='后空翻';
      if(last.key==='高位侧踢'&&reaction.includes('下腰'))last.names[defender]='下腰闪避';
    }
    if(replyAt>line.lastIndexOf(actors[last.attacker].name.replace(/\s/g,''))&&/直拳|勾拳|转身肘击/.test(last.names[last.attacker])){
      const reply=line.slice(replyAt).match(/侧身闪避|侧闪|后撤闪避|弯腰下潜|左臂格挡|右臂格挡|抬臂格挡/g)?.at(-1);
      if(reply)last.names[defender]=reply==='侧闪'?'侧身闪避':reply;
    }
    const start=Number(m[1]),end=Number(m[2]);
    if(end<=start||i&&start<Number(marks[i-1][2]))throw Error('请按顺序填写不重叠的打斗时间段。');
    const tempo=/正常速度|原速|不慢放|不要慢放/.test(line)?'normal':/慢放|慢动作|升格/.test(line)?'slow':
      /快攻|爆发|快速|高速|迅速|疾速/.test(line)?'fast':undefined;
    const total=hits.reduce((n,c)=>n+c.weight,0);
    let cursor=start;
    for(const hit of hits){
      const length=(end-start)*hit.weight/total;
      result.push({names:hit.names,start:cursor,length,tempo});
      cursor+=length;
    }
  }
  const scale=(shot.end-shot.start)/Number(marks.at(-1)[2]);
  return result.map(c=>({...c,start:shot.start+c.start*scale,length:c.length*scale}));
}
