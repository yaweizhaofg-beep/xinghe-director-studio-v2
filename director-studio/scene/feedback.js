// Apply deterministic edits before asking a model. All coordinates below are in
// the blueprint's own Blender frame, independent of the director's orbit.
const limit=(x,min,max)=>Math.round(1000*Math.min(max,Math.max(min,x)))/1000;
const building=/房屋|房子|建筑|展馆|楼房|茶楼|民居|房舍|楼阁|亭子|屋子|屋檐|商铺|公寓|厂房|仓库/;
const shoreline=/水里|湖面|池塘|水面|水中|入水|水下|水上|河里|河道|河中|岸边|驳岸|河岸|江里|湖里|临水|沿河/;
const problem=/穿|悬空|落入|掉进|泡|淹|沉|压到|侵入|伸进|靠太近|越界|漂浮|沉入|退回|往岸|向岸|移回|后退|陷|浮在|在水里/;
const query=/怎么|如何|为什么|原因|是否|能否|怎么办|只.*建议|先别|不要改|别改|不修改|不用改|不执行|不要执行|仅分析|只分析|先分析|只看|有没有|吗[？?]?$/;

export function feedbackOnly(text){
  return query.test(text)||/不要|不需要|不用|无需|别动|别调|并不|没有问题|不亮|不暗|不再|取消/.test(text);
}

function lighting(text,prior){
  const change={},notes=[];
  const rates={exposure:'曝光',fill:'环境光',key:'主光'};
  for(const clause of text.split(/[，,、；;。\n]|并且|同时/)){
    if(feedbackOnly(clause)||/不想|别|不调|不要/.test(clause))continue;
    const target=/环境光|补光|阴影|层次|明暗|对比度/.test(clause)?'fill':/主光|主灯/.test(clause)?'key':'exposure';
    const reset=/恢复默认|重置|恢复原来/.test(clause);
    if(reset&&/曝光|灯光|光照|亮度|主光|环境光/.test(clause)){
      for(const k of (/灯光|光照/.test(clause)?Object.keys(rates):[target]))change[k]=1;
      continue;
    }
    const down=/过曝|太曝|过亮|太亮|偏亮|亮了点|刺眼|太白|发白|泛白|暗一点|调暗|压暗|降低|调低|调小|减弱|减少|压低|增强阴影|加深阴影|阴影太浅|阴影不足|没.*阴影|缺少.*层次|没有.*层次|增加.*层次|缺乏.*层次|太平|提高对比度/.test(clause);
    const up=/欠曝|过暗|太暗|偏暗|太黑|看不清|亮一点|调亮|提亮|增加|调高|提高|加强|增强|阴影太重|阴影太黑|阴影太深/.test(clause);
    if(!/曝|亮|光|太暗|过暗|偏暗|太黑|太白|发白|泛白|调暗|暗一点|阴影|明暗|层次|刺眼|对比度/.test(clause))continue;
    const percent=clause.match(/(\d+(?:\.\d+)?)\s*[%％]/);
    const absolute=percent&&/设为|调到|降到|调至|降至|改为/.test(clause);
    if(!down&&!up&&!absolute)continue;
    const ratio=percent?Number(percent[1])/100:.22;
    change[target]=limit(absolute?ratio:(prior?.[target]??1)*(down?1-ratio:1+ratio),.1,3);
  }
  for(const [k,v] of Object.entries(change))notes.push(rates[k]+'调至默认值的 '+Number((v*100).toFixed(1))+'%');
  return {change,notes};
}

function rect(x,y,w,d,angle=0){
  const a=angle*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
  return [x,y,(w*c+d*s)/2,(w*s+d*c)/2];
}
function intersects(a,b){
  return [0,1].every(i=>Math.abs(a[i]-b[i])<a[i+2]+b[i+2]-.0001);
}
function footprint(o){
  const [x,y]=o.at||[0,0,0], [w,d,h]=o.size;
  const upper=o.op==='house'&&h>=5.8;
  return rect(x,y,w*(upper?1.04:1)*1.06+.2,d*(upper?1.14:1)*1.08+.2,o.yaw);
}

// Use measured support rectangles, never infer a shoreline from the prompt.
// Restrict moves to the nearest continuous bank and reject new overlaps.
export function alignBanks(original,text){
  const plan=structuredClone(original);
  const banks=[];
  for(const [kind,name,x,y,z,w,d,h,angle=0,count=1,dx=0,dy=0,dz=0] of plan.parts||[]){
    if(kind!=='box'||!/岸|陆地|地基|地块|地台|堤坝/.test(name)||/柱|栏|灯|压顶|围墙|台阶/.test(name)||angle%90!==0)continue;
    if(Math.min(w,d)<2)continue;
    for(let j=0;j<count;j++)banks.push({bounds:rect(x+j*dx,y+j*dy,w,d,angle),top:z+h+j*dz});
  }
  const houses=(plan.ops||[]).filter(o=>['house','pavilion','pagoda'].includes(o.op));
  const named=houses.filter(o=>text.includes(o.name));
  const moved=[];
  for(const o of named.length?named:houses){
    const box=footprint(o),z=o.at?.[2]??0;
    let best;
    for(const {bounds:b,top} of banks){
      if(!intersects(box,b)||Math.abs(z-top)>Math.max(2,o.size[2])||b[2]<box[2]+.1||b[3]<box[3]+.1)continue;
      const next=box.slice();
      for(const i of [0,1]){
        const room=b[i+2]-box[i+2]-.1;
        next[i]=limit(box[i],b[i]-room,b[i]+room);
      }
      const distance=Math.hypot(next[0]-box[0],next[1]-box[1],top-z);
      if(distance<.005){best=null;break;}
      if(best&&distance>=best.distance)continue;
      if(houses.some(other=>other!==o&&intersects(next,footprint(other))&&!intersects(box,footprint(other))))continue;
      best={distance,at:[next[0],next[1],+top.toFixed(4)]};
    }
    if(best){
      o.at=best.at;
      moved.push(o.name+' 移动 '+best.distance.toFixed(2)+' 米');
    }
  }
  return {plan,moved};
}

export function sceneFeedback(text,scene){
  if(query.test(text)||/新建|创建|生成|搭建|分镜|运镜|提示词|删除|添加|新增|移除|换成|切换/.test(text))return null;
  if(/不要|不需要|不用|无需|别动|别调/.test(text)&&!/但|只调整/.test(text))return null;
  const {change,notes}=lighting(text,scene.lighting);
  const water=building.test(text)&&shoreline.test(text)&&problem.test(text)&&!feedbackOnly(text);
  let blueprint;
  if(water&&scene.backdrop?.parts){
    const result=alignBanks(scene.backdrop,text);
    if(result.moved.length){
      blueprint=result.plan;
      notes.push('已调整 '+result.moved.length+' 栋建筑（'+result.moved.slice(0,5).join('、')+(result.moved.length>5?'等':'')+'）');
    }
  }
  if(!notes.length)return null;
  if(water&&!blueprint)notes.push('未找到能安全移回岸上的独立建筑，保留了原位置');
  return {lighting:{...scene.lighting,...change},blueprint,summary:notes.join('。')};
}
