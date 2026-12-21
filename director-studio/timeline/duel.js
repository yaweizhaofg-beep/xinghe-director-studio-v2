// Split a single camera cut into synchronized beats without splitting the camera.
const ranges=/(\d+(?:\.\d+)?)(?:秒|s)?[-–—~～至到]+(\d+(?:\.\d+)?)(?:秒|s)/gi;
const attacks=/腾空回旋踢|俯身回旋踢|回旋踢|高位侧踢|侧踢|扫堂腿|转身肘击|肘击|左直拳|右直拳|左勾拳|右勾拳|右拳横扫|冲刺反击|落地后迅速反击|交错而过|背对背/g;
const pairs={
  左直拳:['左直拳','右臂格挡',1],右直拳:['右直拳','左臂格挡',1],
  左勾拳:['左勾拳','侧身闪避',1.2],右勾拳:['右勾拳','侧身闪避',1.2],
  右拳横扫:['右勾拳','侧身闪避',1.1],高位侧踢:['高位侧踢','弯腰下潜',2],
  俯身回旋踢:['俯身回旋踢','后仰闪避',3],冲刺反击:['冲刺直拳','抬臂格挡',1],
  转身肘击:['转身肘击','后撤闪避',1],扫堂腿:['扫堂腿','腾空躲避',1.9],
  落地后迅速反击:['右直拳','侧身闪避',.85],腾空回旋踢:['腾空回旋踢','低身闪避',2.5],
  交错而过:['交错回望','交错回望',2.1]
};
const aliases={侧踢:'高位侧踢',回旋踢:'俯身回旋踢',肘击:'转身肘击',背对背:'交错而过'};
export function duelBeats(text,actors,shot){
  const marks=[...text.matchAll(ranges)];
  if(actors.length!==2||marks.length<2)return null;
  const result=[];
  for(const [i,m] of marks.entries()){
    const line=text.slice(m.index+m[0].length,marks[i+1]?.index).split(/运镜要求|镜头要求/)[0];
    const hits=[];
    for(const token of line.matchAll(attacks)){
      const key=aliases[token[0]]||token[0];
      if(key==='交错而过'&&hits.some(h=>h.key===key))continue;
      const before=line.slice(0,token.index);
      const who=actors.map(a=>before.lastIndexOf(a.name.replace(/\s/g,'')));
      if(Math.max(...who)<0)continue;
      const [attack,reply,weight]=pairs[key];
      hits.push({key,names:who[0]>who[1]?[attack,reply]:[reply,attack],weight});
    }
    if(!hits.length)return null;
    const start=Number(m[1]),end=Number(m[2]);
    if(end<=start||i&&start<Number(marks[i-1][2]))throw Error('请按顺序填写不重叠的打斗时间段。');
    const total=hits.reduce((n,c)=>n+c.weight,0);
    let cursor=start;
    for(const hit of hits){
      const length=(end-start)*hit.weight/total;
      result.push({names:hit.names,start:cursor,length});
      cursor+=length;
    }
  }
  const scale=(shot.end-shot.start)/Number(marks.at(-1)[2]);
  return result.map(c=>({...c,start:shot.start+c.start*scale,length:c.length*scale}));
}
