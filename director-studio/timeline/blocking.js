import {compileSteps} from '../commands.js?v=cast2';
import {duelBeats} from './duel.js';

export const gestures={
  挥手:'raise',招手:'raise',鞠躬:'bow',蹲下:'squat',伸手:'reach',抱臂:'cross',叉腰:'hips',
  单膝跪地:'kneel',单膝下跪:'kneel',双膝跪地:'knees',跪下:'knees',站起:'stand',起身:'stand',站立:'stand',
  坐下:'sit',坐姿:'sit',躺下:'lie',倚靠:'lean',思考:'think',看手机:'phone',推开:'push',推人:'push',
  格斗架势:'fight',踢腿:'kick',踢球:'kick',投掷:'throw',扔球:'throw',T型:'tpose'
};
const down=/下楼梯|下楼|下台阶|(?:楼梯|台阶).{0,5}(?:下来|走下|跑下|往下)/;
const up=/上楼梯|上楼|上台阶|(?:楼梯|台阶).{0,5}(?:上去|走上|跑上|往上)/;
const jump=/跳下来|跃下来|跳下|跃下|跳起|起跳|跳跃|跳到|纵身一跃/;
const duel=/打(?:了)?起来|打斗|对打|交手|搏斗|互殴|打架|交战|打作一团|扭打|开打|互相出拳/;
const punch=/右直拳|左直拳|左勾拳|右勾拳|转身肘击|出拳|挥拳|直拳|打拳|格挡|防守|闪避|躲闪/;
const travel=/向前走|往前走|走路|向前跑|往前跑|跑步|奔跑|向后退|后退|向左移动|向右移动|向左走|向右走/;
const turn=/向左转|左转|向右转|右转|转身|回头看/;

const distance=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const heading=(a,b)=>Math.atan2(b[0]-a[0],b[2]-a[2]);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

function staircase(asset,actor){
  const rows=asset?.blueprint?.parts||[];
  const flights=[];
  for(const [type,name,x,y,z,w,d,h,yaw=0,n=1,dx=0,dy=0,dz=0] of rows){
    if(type!=='stairs')continue;
    const angle=(asset.angle||0)*Math.PI/180,scale=asset.scale||1;
    const turn=angle+yaw*Math.PI/180;
    for(let i=0;i<n;i++){
      const cx=x+i*dx,cy=y+i*dy;
      const centre=[asset.x+scale*(cx*Math.cos(angle)-cy*Math.sin(angle)),asset.y+(z+i*dz)*scale,
        asset.z-scale*(cx*Math.sin(angle)+cy*Math.cos(angle))];
      const forward=[Math.sin(turn),0,Math.cos(turn)],side=[Math.cos(turn),0,-Math.sin(turn)];
      const point=(s,lift,lane)=>centre.map((v,j)=>v+forward[j]*s+side[j]*lane+(j===1?lift:0));
      const depth=d*scale,height=h*scale,width=w*scale;
      const steps=clamp(Math.round(h/.17),2,32);
      flights.push({name,point,depth,width,height,steps,forward,centre,
        near:distance(actor.pos,point(0,height/2,0))});
    }
  }
  if(!flights.length)throw Error('没找到可定位的楼梯。请在白模中添加 stairs 楼梯构件，再写入上下楼动作。');
  return flights.sort((a,b)=>a.near-b.near)[0];
}

function route(patch,actor,path,start,length,label,kind,extra={}){
  if(patch.path||actor.attached)throw Error(actor.name+' 已有本次分镜的走位，请分段编排。');
  Object.assign(patch,{path,pos:path[0].slice(),begin:start,seconds:length,pose:kind==='run'?'run':'stand',
    routeClips:[{id:crypto.randomUUID(),kind:'route',start,length,from:0,to:1,label,
      color:'#39847b',motion:kind,...extra}]});
}
function exchange(patch,start,length,yaw,second=false,single=''){
  const count=single?1:clamp(Math.round(length/.76),2,12);
  const steps=Array.from({length:count},(_,i)=>{
    const defend=(i%2===0)===second;
    const label=single||(defend?(i%3?'格挡':'闪避'):(i%4<2?'右直拳':'左直拳'));
    return {pose:'fight',label,seconds:length/count};
  });
  const clips=compileSteps({steps},start,yaw);
  for(const clip of clips){clip.strike=clip.label;clip.routeAction=true;}
  patch.clips.push(...clips);
}

// Compile positions in metres. The stored route clips remain editable and seekable.
export function blocking(text,cast,shot,asset,track){
  const actors=cast.map(c=>c.actor),[a,b]=actors;
  const kick=text.search(/回旋踢|旋风腿|回旋腿|转身横踢|转身扫踢/);
  const beats=duelBeats(text,actors,shot);
  if(kick>=0||beats){
    if(actors.length>2)throw Error('回旋踢请指定一名主角，可搭配一名对手。');
    // Repeated mentions in a long prompt can change the attacker mid-shot.
    const before=text.slice(0,kick);
    const lead=beats?a:actors.map(actor=>({actor,index:before.lastIndexOf(actor.name.replace(/\s/g,''))}))
      .filter(c=>c.index>=0).sort((x,y)=>y.index-x.index||y.actor.name.length-x.actor.name.length)[0]?.actor||a;
    const partner=actors.find(actor=>actor!==lead);
    const floor=asset?.blueprint?.parts?.find(row=>row[0]==='box'&&row[1].includes('广场'));
    const plaza=floor&&text.includes('广场');
    const angle=(asset?.angle||0)*Math.PI/180,scale=asset?.scale||1;
    const yaw=plaza?angle+Math.PI/2:partner?heading(lead.pos,partner.pos):lead.yaw||0;
    const span=1.18*Math.max(...actors.map(i=>i.scale?.[1]||1));
    for(const actor of actors){
      const other=actor!==lead,patch=track(actor);
      const facing=yaw+(other?Math.PI:0);
      for(const beat of beats||[{start:shot.start,length:shot.end-shot.start,names:['俯身回旋踢','后仰闪避']}]){
        const name=beat.names[Number(other)];
        const [clip]=compileSteps({steps:[{pose:'fight',label:name,seconds:beat.length}]},beat.start,facing);
        clip.strike=name;
        if(beats)clip.duel=true;
        if(beat.tempo)clip.tempo=beat.tempo;
        if(name==='俯身回旋踢'||name==='后仰闪避')clip.spin=name==='俯身回旋踢'?'kick':'evade';
        if(partner)clip.opponentId=(other?lead:partner).id;
        patch.clips.push(clip);
      }
      if(plaza){
        const x=floor[2]+(partner?(other?1:-1)*span/(2*scale):0);
        const y=floor[3]-floor[6]*.41;
        const pos=[asset.x+scale*(x*Math.cos(angle)-y*Math.sin(angle)),
          asset.y+(floor[4]+floor[7])*scale,asset.z-scale*(x*Math.sin(angle)+y*Math.cos(angle))];
        Object.assign(patch,{pos,path:[],routeClips:[],pose:'stand',yaw:facing});
      }
    }
    return true;
  }
  const fight=duel.test(text),stairs=down.test(text)||up.test(text),leap=jump.test(text);
  if(!fight&&!stairs&&!leap&&!punch.test(text)){
    if(actors.length!==1||(!travel.test(text)&&!turn.test(text)))return false;
    const patch=track(a),yaw=a.yaw||0;
    const change=text.match(turn)?.[0];
    if(change){
      const offset=change.includes('左')?Math.PI/2:change.includes('右')?-Math.PI/2:Math.PI;
      const clips=compileSteps({steps:[{pose:'stand',label:change,seconds:shot.end-shot.start}]},shot.start,yaw+offset);
      clips[0].turnFrom=yaw;
      patch.clips.push(...clips);
    }else{
      const verb=text.match(travel)[0],run=verb.includes('跑');
      const dir=yaw+(verb.includes('左')?Math.PI/2:verb.includes('右')?-Math.PI/2:verb.includes('后')?Math.PI:0);
      const length=shot.end-shot.start;
      const amount=Number(text.match(/(\d+(?:\.\d+)?)米/)?.[1]??Math.min(6,length*(run?2.4:1.25)));
      if(!(amount>0&&amount<=100))throw Error('移动距离应大于 0 米且不超过 100 米。');
      const dest=[a.pos[0]+amount*Math.sin(dir),a.pos[1],a.pos[2]+amount*Math.cos(dir)];
      route(patch,a,[a.pos.slice(),dest],shot.start,length,verb,run?'run':'walk',
        verb.includes('后')?{reverse:true}:{});
    }
    return true;
  }
  const start=shot.start,duration=shot.end-start;
  if(fight&&actors.length!==2)throw Error('双人对打请明确写出两名角色。');
  const subject=re=>{
    const index=text.search(re);
    return cast.filter(c=>c.index<=index).at(-1)?.actor||a;
  };
  const mover=stairs?subject(down.test(text)?down:up):null;
  const jumper=leap?subject(jump):null;
  if(mover&&jumper===mover)throw Error('同一角色的上下楼和跳跃请拆成两个分镜。');
  if(fight&&duration<1)throw Error('双人交手至少需要 1 秒。');
  const end=shot.end,meet=fight?start+duration*(stairs?.56:leap?.4:.32):end;
  const stops=new Map(actors.map(actor=>[actor,actor.pos]));
  let landing;
  if(mover){
    const f=staircase(asset,mover);
    const {depth:d,height:h,width:w,point,steps}=f;
    const lane=fight||jumper?Math.min(.62,w/2-.34):0;
    if((fight||jumper)&&lane<.43)throw Error('楼梯过窄，无法并排走位，请增宽楼梯或分镜拍摄。');
    const along=jumper?jumper.pos.reduce((s,v,i)=>s+(v-f.centre[i])*f.forward[i],0):0;
    const side=jumper?(jumper.pos[0]-f.centre[0])*f.forward[2]-(jumper.pos[2]-f.centre[2])*f.forward[0]:0;
    const offset=side<0?lane:-lane,ascending=!down.test(text);
    const cross=clamp(d*.09,.28,.6);
    const top=point(-d/2+cross,h,offset),base=point(d/2+.24,0,offset);
    const path=ascending?[base,top]:[top,base];
    const tread={centre:f.centre,forward:f.forward,depth:d,height:h,steps};
    route(track(mover),mover,path,start,meet-start,ascending?'上楼梯':'下楼梯','steps',{tread});
    stops.set(mover,path[1]);landing=ascending?point(-d/2+cross,h,-offset):point(d/2+.24,0,-offset);
    if(jumper&&Math.abs(along)<=d/2&&Math.abs(side)<w/2+.3){
      const s=clamp(along,-d/2+cross,d/2-.38);
      stops.set(jumper,point(s,h*Math.ceil((.5-(s-.32)/d)*steps)/steps,-offset));
    }
  }
  if(jumper){
    const from=stops.get(jumper),other=jumper===a?b:a;
    const floor=(asset?.blueprint?.floorZ||0)*(asset?.scale||1)+(asset?.y||0);
    const to=landing||[from[0],/跳下|跃下/.test(text)?Math.min(floor,from[1]):from[1],from[2]];
    if(!landing&&fight&&other){
      const dest=stops.get(other),yaw=heading(dest,from);
      to[0]=dest[0]+Math.sin(yaw)*1.12;to[2]=dest[2]+Math.cos(yaw)*1.12;to[1]=dest[1];
    }
    const drop=from[1]-to[1],air=Math.min((meet-start)*.72,(2.8+Math.sqrt(7.84+19.62*Math.max(0,drop)))/9.81);
    const launch=meet-air-Math.min(.25,(meet-start)*.12);
    route(track(jumper),jumper,[from,to],launch,air,'跳跃落地','jump',{arc:Math.max(.32,9.81*air*air/8,Math.abs(drop)*.35)});
    const crouch=Math.min(.32,launch-start);
    if(crouch>0)track(jumper).clips.push(...compileSteps({steps:[{pose:'stand',label:'屈膝蓄力',seconds:crouch}]},launch-crouch,heading(from,to)));
    stops.set(jumper,to);
  }
  if(fight){
    if(!mover&&!jumper){
      const mid=a.pos.map((v,i)=>(v+b.pos[i])/2),yaw=heading(a.pos,b.pos);
      for(const [actor,sign] of [[a,-1],[b,1]]){
        const dest=[mid[0]+sign*Math.sin(yaw)*.62,actor.pos[1],mid[2]+sign*Math.cos(yaw)*.62];
        route(track(actor),actor,[actor.pos.slice(),dest],start,meet-start,'接近对手','walk');
        stops.set(actor,dest);
      }
    }else if(mover&&!jumper){
      const partner=mover===a?b:a;
      route(track(partner),partner,[partner.pos.slice(),landing],start,meet-start,'接近对手','walk');
      stops.set(partner,landing);
    }
    const yaw=heading(stops.get(a),stops.get(b));
    exchange(track(a),meet,end-meet,yaw,false);
    exchange(track(b),meet,end-meet,yaw+Math.PI,true);
  }else if(!mover&&!jumper){
    exchange(track(a),start,duration,b?heading(a.pos,b.pos):a.yaw||0,false,text.match(punch)[0]);
  }
  return true;
}
