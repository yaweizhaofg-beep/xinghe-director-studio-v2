import {spinPose} from './spin-kick.js';

// Preserve the contact frame and both ends. Partners share a time curve,
// with a short impact accent only when slow motion is explicitly requested.
export function actionTiming(clip){
  const speed=clip.tempo==='fast'?1.46:clip.tempo==='slow'?.38:clip.tempo==='normal'?1:null;
  if(clip.spin)return [.546,speed??1.18];
  if(['腾空回旋踢','低身闪避'].includes(clip.strike))return [.53,speed??1.15];
  if(['扫堂腿','腾空躲避','高位侧踢','弯腰下潜','后空翻','威亚转体踢','下腰闪避'].includes(clip.strike))return [.52,speed??1.12];
  if(clip.strike==='交错回望')return [.5,1];
  return [.46,speed??1.22];
}
export function duelPhase(clip,u){
  if(!clip.duel)return u;
  const [peak,slow]=actionTiming(clip);
  const width=Math.min(.085,.09/clip.length);
  const reach=u<peak?peak:1-peak;
  const x=Math.max(0,(Math.abs(u-peak)-width)/(reach-width));
  return peak+(u-peak)*slow+Math.sign(u-peak)*reach*(1-slow)*x*x*(2-x);
}

const smooth=(t,a,b)=>{
  const v=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return v*v*(3-2*v);
};
function arc(t,a,b){
  const p=(t-a)/(b-a);
  return Math.max(0,4*p*(1-p));
}
// Local forward and sideways travel are evaluated from clip phase. They do
// not modify the saved staging positions when scrubbing back and forth.
export function duelPoint(point,yaw,name,u,scale=1){
  const step=(a,b,c,d)=>smooth(u,a,b)*(1-smooth(u,c,d));
  let front=0,side=0;
  if(name==='收势后撤'){
    front=-.38*smooth(u,.04,.39);
  }else if(name==='撤步再进'){
    front=-.37*step(.02,.32,.58,.98);
  }else if(name==='同时出拳定格'){
    front=.085*smooth(u,.17,.79);
  }else if(name==='交错回望'){
    front=1.16*smooth(u,.14,.78);
    side=.49*step(0,.27,.54,.8);
  }else if(name==='弯腰下潜'||name==='低身闪避'){
    front=-(name==='弯腰下潜'?.22:.1)*step(0,.31,.66,1);
    side=.18*step(0,.31,.66,1);
  }else if(name==='下腰闪避'){
    front=-.13*step(.03,.31,.71,.98);
  }else if(name==='后仰闪避'){
    front=-.135*step(.28,.445,.56,.83);
  }else if(name==='后空翻'){
    front=-.29*step(.08,.53,.60,1);
  }else if(name==='威亚转体踢'||name==='腾空回旋踢'){
    front=(name==='威亚转体踢'?.42:.31)*step(.08,.48,.57,.99);
  }else if(name.includes('格挡')){
    front=-(name==='抬臂格挡'?.13:.06)*step(.28,.54,.62,.97);
  }else if(name==='后撤闪避'||name==='侧身闪避'){
    front=-.15*step(.04,.4,.7,1);
    side=(name==='侧身闪避'?.24:0)*step(0,.44,.63,1);
  }else if(name==='冲刺直拳'||name==='转身肘击'||name.endsWith('勾拳')){
    front=(name==='冲刺直拳'?.25:name==='转身肘击'?.32:.18)*step(0,.42,.58,1);
  }else if(name.endsWith('直拳'))front=.145*step(0,.44,.52,1);
  return [point[0]+scale*(front*Math.sin(yaw)+side*Math.cos(yaw)),point[1],
    point[2]+scale*(front*Math.cos(yaw)-side*Math.sin(yaw))];
}

// Sample recovery and anticipation on the same clock. A split inside a strike,
// a new opponent, or a gap must not start a new combination.
export function combatBeat(clip,clips,time,u){
  const beat={name:clip.strike,spin:clip.spin,duel:clip.duel,u};
  if(!clip.duel||time<clip.start||time>clip.start+clip.length)return beat;
  const atStart=time-clip.start<clip.length*.5;
  const delta=time-(atStart?clip.start:clip.start+clip.length);
  if(Math.abs(delta)>.32)return beat;
  const neighbor=clips.find(c=>c!==clip&&c.duel&&c.opponentId===clip.opponentId&&
    Math.abs((atStart?c.start+c.length-clip.start:clip.start+clip.length-c.start))<1e-6);
  if(!neighbor)return beat;
  const [prev,next]=atStart?[neighbor,clip]:[clip,neighbor];
  if(prev.to!==1||next.from!==0||prev.from>=1||next.to<=0||
     [prev,next].some(c=>/交错回望|收势后撤/.test(c.strike)))return beat;
  const width=Math.min(.32,prev.length*.36,next.length*.36);
  if(Math.abs(delta)>=width)return beat;
  const t=(delta/width+1)/2;
  const sample=(c,f)=>({name:c.strike,spin:c.spin,u:duelPhase(c,f)});
  const before=1-width*(1-prev.from)/prev.length;
  const after=width*next.to/next.length;
  // Roll off the outgoing recovery while the incoming shoulder loads up.
  // Slope 2 at the outer edges matches the original clock over this two-sided window.
  const roll=x=>(1-Math.exp(-8*x))*.25;
  beat.blend={a:sample(prev,before+(1-before)*roll(t)),
    b:sample(next,after*(1-roll(1-t))),t:smooth(t,0,1),envelope:Math.sin(Math.PI*t)**2};
  return beat;
}

export function duelPose(beat){
  const seam=beat.blend;
  if(!seam)return strikePose(beat);
  const a=strikePose(seam.a),b=strikePose(seam.b);
  const mix=(x,y)=>x+(y-x)*seam.t;
  for(const key in a.angles)a.angles[key]=a.angles[key].map((x,i)=>mix(x,b.angles[key][i]));
  a.turn+=((b.turn-a.turn+540)%360-180)*seam.t;
  for(const k of ['bank','plant','lift','stance','depth','arch'])a[k]=mix(a[k],b[k]);
  a.flip+=((b.flip-a.flip+540)%360-180)*seam.t;
  a.depth-=.038*seam.envelope;
  a.angles.body[0]+=5*seam.envelope;
  a.angles.head[0]-=4*seam.envelope;
  return a;
}

function strikePose({name,u,spin}){
  // Both fighters reach the same pre-contact pose and hold it through the cut.
  if(name==='同时出拳定格'){
    const drive=smooth(u,0,.82);
    const pose=strikePose({name:'右直拳',u:.448*drive});
    // Outside lines keep the two extended arms clear of one another.
    pose.turn-=14*drive;
    pose.angles.head[1]+=14*drive;
    return pose;
  }
  const rise=(a,b)=>smooth(u,a,b);
  const pulse=(a,b,c,d)=>rise(a,b)*(1-rise(c,d));
  const beat=pulse(.09,.43,.54,.96);
  const a=spinPose(0,false).angles;
  let turn=0,bank=0,lift=0,plant=0,flip=0,arch=0;
  const crouch=(amount,lean)=>{
    for(const [s,sign] of [['left',1],['right',-1]]){
      a[s+'Leg']=[-15-amount,0,sign*(6+amount*.27)];
      a[s+'Knee']=[30+amount*2,0,0];
      a[s+'Ankle']=[-15-amount,0,0];
    }
    a.body[0]+=lean;
    a.head[0]-=lean*.63;
  };
  if(name==='撤步再进'){
    const load=pulse(.04,.25,.33,.55)+pulse(.52,.65,.73,.98);
    crouch(13*load,6*load);
    for(const [s,sign] of [['left',1],['right',-1]]){
      const lift=sign===1?arc(u,.15,.4)+arc(u,.57,.79):arc(u,0,.23)+arc(u,.74,1);
      a[s+'Leg'][0]-=lift*18;
      a[s+'Knee'][0]+=lift*31;
      a[s+'Arm'][0]+=sign*lift*8;
    }
  }else if(name==='进步'){
    for(const [side,offset] of [['left',0],['right',.5]]){
      const stride=arc(u,offset,offset+.5);
      a[side+'Leg'][0]-=stride*18;
      a[side+'Knee'][0]+=stride*28;
      a[side+'Ankle'][0]-=stride*10;
    }
  }else if(name==='对峙试探'||name==='收势后撤'){
    const feint=name==='对峙试探'?pulse(.15,.39,.44,.75):0;
    const retreat=name==='收势后撤'?pulse(0,.16,.2,.42):0;
    const breath=2*Math.sin(Math.PI*4*u);
    a.body[0]+=feint*9+breath-retreat*6;
    a.head[0]-=feint*6+breath;
    a.leftArm[0]-=feint*16+breath;a.leftElbow[0]+=feint*24;
    a.rightLeg[0]-=retreat*19;a.rightKnee[0]+=retreat*31;
    a.leftLeg[0]+=retreat*9;
    turn=feint*7;
  }else if(spin){
    const pose=spinPose(u,spin==='evade');
    const weight=pulse(0,.07,.93,1);
    for(const k in a)a[k]=a[k].map((v,i)=>v+(pose.angles[k][i]-v)*weight);
    turn=pose.turn;bank=pose.bank;plant=spin==='kick'?weight:0;
  }else if(name.endsWith('直拳')||name.endsWith('勾拳')||name==='转身肘击'){
    const hook=name.endsWith('勾拳'),elbow=name==='转身肘击';
    const left=name.startsWith('左'),side=left?'left':'right',sign=left?1:-1;
    // Lead with the hips. Shoulder, forearm and guard recover at different times.
    const wind=pulse(0,.155,.155,.36);
    const drive=pulse(.105,.365,.48,.87),chest=pulse(.16,.405,.51,.92);
    const arm=pulse(.195,.442,.49,.91),hit=pulse(.29,.46,.48,.8);
    const load=pulse(0,.145,.15,.36)+.48*pulse(.52,.65,.68,.94);
    turn=sign*(wind*15-drive*(elbow?68:hook?32:12));
    const recoil=pulse(.49,.64,.68,.995);
    a.body=[9+12*chest-3*wind+4*recoil,sign*(16*wind-23*chest),sign*(6*beat-5*wind-4*recoil)];
    a.head=[-9*beat,sign*(chest*28-wind*18),-sign*5*beat];
    const shoulder=a[side+'Arm'],opposite=a[left?'rightArm':'leftArm'];
    // Aim the palm along the centreline for a straight punch. For hooks,
    // raise the elbow out to the side and carry the bent forearm across.
    const target=hook?[-20,-5,74,-86]:elbow?[-25,25,70,-130]:[-95,-35,18,-8];
    shoulder[0]+=(target[0]-shoulder[0])*arm+14*wind;
    shoulder[1]+=sign*target[1]*arm;
    shoulder[2]+=(sign*target[2]-shoulder[2])*arm+sign*17*wind;
    const forearm=a[side+'Elbow'];
    forearm[0]+=(target[3]-forearm[0])*hit;
    opposite[0]+=12*chest-9*recoil;opposite[2]-=sign*7*chest;
    a[(left?'right':'left')+'Elbow'][0]-=18*chest;
    for(const [leg,direction] of [['left',1],['right',-1]]){
      const shift=direction*sign*(8*drive-4*wind);
      a[leg+'Leg'][0]-=shift+6*load;
      a[leg+'Knee'][0]+=12*load;
      a[leg+'Ankle'][0]+=shift-6*load;
    }
  }else if(name.includes('格挡')){
    const absorb=pulse(.43,.555,.60,.9);
    crouch(9*beat,-6*beat-7*absorb);
    for(const [s,sign] of [['left',1],['right',-1]]){
      const block=(name==='抬臂格挡'||name.startsWith(sign===1?'左':'右'))?beat:0;
      a[s+'Arm']=[-43-25*block,sign*9*block,sign*(10+9*block)];
      a[s+'Elbow']=[-100-16*block,0,0];
    }
    turn=(name==='右臂格挡'?1:-1)*(beat*13+absorb*9);
    a.head[1]-=turn*.8;
  }else if(name==='后撤闪避'||name==='侧身闪避'){
    crouch(14*beat,-28*beat);a.body[2]=17*beat;turn=beat*24;
    a.head[1]=-23*beat;
    a.rightArm[0]+=30*beat;a.leftArm[0]+=24*beat;
  }else if(name==='弯腰下潜'||name==='低身闪避'){
    const duck=pulse(.04,.36,.69,.96);
    crouch(47*duck,34*duck);
    a.leftArm=[-46+48*duck,0,10+41*duck];
    a.rightArm=[-39+37*duck,0,-9-39*duck];
    turn=-27*duck;
  }else if(name==='下腰闪避'){
    const bend=pulse(.045,.435,.56,.94);
    arch=bend;
    crouch(22*bend,-31*bend);
    a.head[0]=-18*bend;
    a.body[2]=8*bend;
    for(const [side,sign] of [['left',1],['right',-1]]){
      const sweep=pulse(sign>0?.08:.15,.48,.59,.96);
      a[side+'Arm']=[-44+62*sweep,0,sign*(10+57*sweep)];
      a[side+'Elbow']=[-100+75*sweep,0,0];
    }
  }else if(name==='后空翻'){
    const air=arc(u,.155,.85),tuck=pulse(.21,.41,.58,.78);
    const dip=pulse(0,.1,.105,.17)+pulse(.81,.87,.89,1);
    const reach=pulse(.05,.205,.235,.415)+.52*pulse(.57,.74,.79,.96);
    flip=-360*rise(.155,.85);
    lift=.94*air;
    a.body=[9+22*dip+21*tuck,0,0];
    a.head=[-20*reach+17*tuck,0,0];
    for(const [side,sign] of [['left',1],['right',-1]]){
      a[side+'Leg']=[-15-36*dip-74*tuck,0,sign*(6+8*tuck)];
      a[side+'Knee']=[30+72*dip+89*tuck,0,0];
      a[side+'Ankle']=[-15-9*dip+34*air,0,0];
      a[side+'Arm']=[-44-94*reach+62*dip+44*tuck,0,sign*(10+47*air)];
      a[side+'Elbow']=[-100+74*reach+51*tuck,0,0];
    }
  }else if(name==='腾空躲避'){
    const jump=arc(u,.21,.84);
    const load=pulse(0,.12,.12,.245)+pulse(.8,.88,.9,1);
    crouch(24*load+18*jump,14*load);
    lift=.46*jump;
    a.leftArm[2]+=61*jump;a.rightArm[2]-=60*jump;
    a.leftElbow[0]+=53*jump;a.rightElbow[0]+=47*jump;
    a.rightKnee[0]+=27*jump;
    turn=-18*jump;
  }else if(name==='高位侧踢'||name==='扫堂腿'||name==='腾空回旋踢'||name==='威亚转体踢'){
    const low=name==='扫堂腿',wire=name==='威亚转体踢',air=name==='腾空回旋踢'||wire;
    const chamber=pulse(.07,.32,.68,.9),extend=pulse(.285,.475,.59,.755);
    const load=pulse(0,.17,.185,.32)+pulse(.73,.84,.86,1);
    const bend=15+(low?46*chamber:18*load-9*chamber);
    plant=air?0:pulse(0,.22,.82,1);
    bank=low?0:-(wire?14:air?26:39)*extend;
    turn=low||air?-232*rise(.1,.45)-72*rise(.405,.635)-56*rise(.59,.9):94*chamber;
    if(wire)turn=-270*rise(.105,.525)-90*rise(.525,.85);
    lift=air?(wire?.44:.38)*arc(u,.185,.84):0;
    a.leftLeg=[-bend-(air?28:0)*chamber,0,6*(1-chamber)-bank];
    a.leftKnee=[2*bend+(air?85:0)*chamber,0,0];
    a.leftAnkle=[-bend,0,0];
    a.rightLeg=[-15-34*chamber+44*extend,0,-6-15*chamber-(low?48:52)*extend];
    a.rightKnee=[30+68*chamber-94*extend,0,0];
    a.rightAnkle=[-15+30*chamber,0,0];
    a.body=[9+(low?28:5)*chamber+10*load,-16*chamber+24*extend,-14*extend];
    a.head=[-15*chamber,-38*chamber+65*extend,-6*extend];
    a.leftArm=[-46+61*chamber,0,10+58*chamber];
    a.leftElbow=[-100+76*chamber,0,0];
    a.rightArm=[-39-12*chamber,0,-9-37*chamber];
    a.rightElbow=[-102+52*chamber,0,0];
  }else if(name==='交错回望'){
    const run=pulse(.13,.26,.55,.78),look=rise(.74,1);
    const stride=Math.sin(4*Math.PI*rise(.13,.78))*run;
    turn=12*run-26*look;
    a.body=[9+15*run-7*look,9*stride-28*look,0];
    a.head=[-9*run,-22*run-58*look,0];
    for(const [s,sign] of [['left',1],['right',-1]]){
      a[s+'Leg'][0]-=sign*30*stride;
      a[s+'Knee'][0]+=Math.max(0,-sign*stride)*31;
      a[s+'Arm'][0]+=sign*33*stride+33*look;
      a[s+'Elbow'][0]+=24*run+79*look;
    }
  }
  if(!spin&&name!=='交错回望'){
    const weight=pulse(0,.085,.915,1);
    if(weight<1){
      const guard=spinPose(0,false).angles;
      for(const k in a)a[k]=a[k].map((v,i)=>guard[k][i]+(v-guard[k][i])*weight);
    }
  }
  const grounded=/直拳|勾拳|格挡|对峙试探|侧身闪避|后撤闪避|转身肘击/.test(name);
  const stance=grounded?1:name==='进步'||name==='交错回望'?0:name==='撤步再进'?1-pulse(0,.16,.84,1):
    name==='收势后撤'?1-rise(0,.2):1-pulse(0,.17,.81,1);
  const depth=.90-.055*pulse(0,.145,.2,.4)-.052*pulse(.46,.63,.68,1)
    -(/格挡|闪避/.test(name)?.055*beat:0);
  return {angles:a,turn,bank,lift,plant,stance,depth,flip,arch};
}

// Solve the thighs and shins against a staggered pair of floor marks.
// Transform the marks back through the hips' yaw so an upper-body twist
// doesn't sweep both feet along with it. Kicks keep their own pivot.
export function fightStance(legs,pose,offset,parts={}){
  if(!pose.stance)return;
  const rad=Math.PI/180,theta=pose.turn*rad,c=Math.cos(theta),s=Math.sin(theta);
  for(const [side,sign] of [['left',1],['right',-1]]){
    const rig=legs[side];
    const upper=rig.upper*(parts[side+'Leg']||1),lower=rig.lower*(parts[side+'Knee']||1);
    const length=upper+lower;
    const x=sign*.235*length-offset[0],z=sign*.235*length-offset[2];
    const lateral=x*c-z*s-rig.hipX,forward=x*s+z*c-rig.hipZ;
    const down=pose.depth*length;
    const reach=Math.hypot(down,lateral);
    const cosine=(forward**2+reach**2-upper**2-lower**2)/(2*upper*lower);
    const knee=Math.acos(Math.max(-1,Math.min(.998,cosine)));
    const thigh=-Math.atan2(forward,reach)-Math.atan2(lower*Math.sin(knee),upper+lower*Math.cos(knee));
    const hip=(thigh-rig.thighBias)/rad,bend=(knee+rig.thighBias-rig.shinBias)/rad;
    const roll=Math.atan2(lateral,down)/rad;
    const set=(part,angles)=>{
      const a=pose.angles[side+part];
      for(let i=0;i<3;i++)a[i]+=(angles[i]-a[i])*pose.stance;
    };
    set('Leg',[hip,0,roll]);
    set('Knee',[bend,0,0]);
    set('Ankle',[-hip-bend,-8*Math.sin(theta),-roll]);
  }
}
