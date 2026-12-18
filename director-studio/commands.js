// Local commands only. Resolve names against this project, never execute input as code.
export function parseCommand(text, actors, selected, poses) {
  const compact = value => value.replace(/\s/g,'').toUpperCase();
  const input = compact(text).replace(/[。！!]$/,'');
  const resolve = name => {
    if (!name || name === '他' || name === '她') return selected;
    const matches = actors.filter(actor => compact(actor.name) === name ||
      compact(actor.name) === '角色' + name.replace(/^人物/,''));
    return matches.length === 1 ? matches[0] : null;
  };
  const match = input.match(/(?:用|耗时)?(\d+(?:\.\d+)?)秒/);
  const seconds = match ? Number(match[1]) : undefined;
  if (seconds !== undefined && (seconds < .2 || seconds > 300)) throw Error('时长请输入 0.2 到 300 秒');
  const body = input.replace(match?.[0] || '', '').replace(/^让/,'').replace(/[，,]/g,'');
  const route = body.match(/^(.*?)(沿着?(?:粉色)?(?:路径|路线)(?:1)?)?(跑去找|跑向|去找|走向|走到|找到|去找一下)(.+?)(?:面前|旁边)?$/);
  if (route) {
    const actor = resolve(route[1]), target = resolve(route[4]);
    if (!actor || !target || actor===target) throw Error('请指定两个不同、名称唯一的角色');
    return {actor,target,along:!!route[2],run:route[3].startsWith('跑'),seconds};
  }
  for (const [pose,label] of Object.entries({...poses,sit:'坐下',raise:'挥手',kick:'踢腿'}).concat(Object.entries(poses))) {
    if (body.endsWith(label)) {
      const actor = resolve(body.slice(0,-label.length));
      if (actor) return {actor,pose,seconds};
    }
  }
  throw Error('没有识别这条指令，点「指令」查看支持的写法');
}

export function planApproach({actor,target,along,run,seconds}) {
  if (along && actor.path.length < 2) throw Error('请先选中人物，点画笔画一条粉色路线');
  const path = along ? actor.path.map(point=>[...point]) : [[...actor.pos]];
  const [x,,z] = target.visual.root.position.toArray();
  const gap = 1.05 * Math.max(actor.scale?.[0] || 1,target.scale?.[0] || 1);
  const distance = p => Math.hypot(p[0]-x,p[2]-z);
  // Trim at first contact so a brush stroke ending on B cannot run through B.
  for(let i=1;i<path.length;i++){
    if(distance(path[i])<=gap){path.length=i;break;}
  }
  const last=path.at(-1), length=distance(last);
  if(length<=gap)throw Error('起点已经靠近目标，请先拉开距离');
  path.push([x+(last[0]-x)*gap/length,last[1],z+(last[2]-z)*gap/length]);
  const metres=path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-path[i][0],p[2]-path[i][2]),0);
  return {path,seconds:seconds??Math.max(1,Math.round(metres/(run?3:1.3)*10)/10)};
}
