// Reserve the opening of the first combat shot for movement. Later cuts keep
// their absolute times. Existing authored paths and fixed plaza marks win.
export function approachDuel(cast,shots,height){
  if(cast.size!==2)return;
  const [[a,p],[b,q]]=cast;
  if([p,q].some(v=>v.path)||[a,b].some(v=>v.path?.length>1&&!v.routeClips?.every(c=>c.autoDuel)))return;
  const first=p.clips[0],other=q.clips[0];
  if(!first?.strike||!other?.strike||first.opponentId!==b.id||other.opponentId!==a.id||first.start!==other.start)return;
  const shot=shots.find(s=>Math.abs(s.start-first.start)<1e-6);
  if(!shot)return;
  const gap=Math.hypot(a.pos[0]-b.pos[0],a.pos[2]-b.pos[2]);
  const span=1.18*Math.max(...[a,b].map(v=>v.scale?.[1]||1));
  if(gap<span+.32)return;
  const travel=(gap-span)/2,duration=shot.end-shot.start;
  const length=Math.min(duration*.45,Math.max(.36,travel/3.5));
  if(travel>length*5)throw Error('两人距离太远，请将第一镜延长至至少 '+Math.ceil(travel/2.25)+' 秒，或先画接近路线。');
  const n=Math.ceil(travel/.22);
  for(const [actor,target,patch] of [[a,b,p],[b,a,q]]){
    const path=[actor.pos.slice()];
    let y=actor.pos[1];
    const start=height?.(...actor.pos,.45);
    const grounded=start!=null;
    if(grounded&&start<y)path[0][1]=y=start;
    for(let i=1;i<=n;i++){
      const t=i/n*travel/gap;
      const [x,,z]=actor.pos.map((v,k)=>v+(target.pos[k]-v)*t);
      if(grounded){
        const next=height(x,y,z);
        if(next==null||Math.abs(next-y)>.16)throw Error(actor.name+' 前方有落差，请先画一条安全的接近路线。');
        y=next;
      }
      path.push([x,y,z]);
    }
    const factor=1-length/duration;
    for(const c of patch.clips){
      if(c.start>=shot.end-1e-7)continue;
      c.start=shot.start+length+(c.start-shot.start)*factor;
      c.length*=factor;
    }
    Object.assign(patch,{path,begin:shot.start,seconds:length,pose:travel/length>2?'run':'walk',
      routeClips:[{id:crypto.randomUUID(),kind:'route',label:'接近对手',autoDuel:true,
        start:shot.start,length,from:0,to:1,color:'#39847b'}]});
  }
  if(Math.abs(p.path.at(-1)[1]-q.path.at(-1)[1])>.3)throw Error('交手位置高差过大，请把两人移到同一层。');
}
