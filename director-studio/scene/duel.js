import {spinPose} from './spin-kick.js';

// Preserve the contact frame and both ends. Partners share a time curve,
// including during the short quarter-speed hold across a spinning kick.
export function actionTiming(clip){
  if(clip.spin)return [.546,.25];
  if(['腾空回旋踢','低身闪避'].includes(clip.strike))return [.53,.25];
  if(['扫堂腿','腾空躲避','高位侧踢','弯腰下潜'].includes(clip.strike))return [.52,.48];
  if(clip.strike==='交错回望')return [.5,1];
  return [.46,.68];
}
export function duelPhase(clip,u){
  if(!clip.duel)return u;
  const [peak,slow]=actionTiming(clip);
  const width=Math.min(.1,.22/clip.length);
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
  if(name==='交错回望'){
    front=1.16*smooth(u,.14,.78);
    side=.49*step(0,.27,.54,.8);
  }else if(name==='弯腰下潜'||name==='低身闪避'){
    front=-(name==='弯腰下潜'?.42:.19)*step(0,.22,.76,1);
    side=.32*step(0,.27,.73,1);
  }else if(name.includes('格挡')){
    front=-(name==='抬臂格挡'?.16:.08)*step(.04,.35,.59,.97);
  }else if(name==='后撤闪避'||name==='侧身闪避'){
    front=-.15*step(.04,.4,.7,1);
    side=(name==='侧身闪避'?.24:0)*step(0,.44,.63,1);
  }else if(name==='冲刺直拳'||name==='转身肘击'||name.endsWith('勾拳')){
    front=(name==='冲刺直拳'?.2:.18)*step(0,.42,.58,1);
  }else if(name.endsWith('直拳'))front=.105*step(0,.44,.52,1);
  return [point[0]+scale*(front*Math.sin(yaw)+side*Math.cos(yaw)),point[1],
    point[2]+scale*(front*Math.cos(yaw)-side*Math.sin(yaw))];
}

export function duelPose({name,u,spin}){
  const rise=(a,b)=>smooth(u,a,b);
  const pulse=(a,b,c,d)=>rise(a,b)*(1-rise(c,d));
  const beat=pulse(.09,.43,.54,.96);
  const a=spinPose(0,false).angles;
  let turn=0,bank=0,lift=0,plant=0;
  const crouch=(amount,lean)=>{
    for(const [s,sign] of [['left',1],['right',-1]]){
      a[s+'Leg']=[-15-amount,0,sign*(6+amount*.27)];
      a[s+'Knee']=[30+amount*2,0,0];
      a[s+'Ankle']=[-15-amount,0,0];
    }
    a.body[0]+=lean;
    a.head[0]-=lean*.63;
  };
  if(spin){
    const pose=spinPose(u,spin==='evade');
    const weight=pulse(0,.07,.93,1);
    for(const k in a)a[k]=a[k].map((v,i)=>v+(pose.angles[k][i]-v)*weight);
    turn=pose.turn;bank=pose.bank;plant=spin==='kick'?weight:0;
  }else if(name.endsWith('直拳')||name.endsWith('勾拳')||name==='转身肘击'){
    const hook=name.endsWith('勾拳'),elbow=name==='转身肘击';
    const left=name.startsWith('左'),side=left?'left':'right',sign=left?1:-1;
    const wind=pulse(0,.19,.19,.44);
    const hit=pulse(.16,.46,.51,.88);
    turn=sign*(wind*18-hit*(elbow?68:hook?32:12));
    a.body=[9+12*beat,sign*(13*wind-23*hit),sign*6*beat];
    a.head=[-5*beat,sign*(hit*22-wind*16),0];
    a[side+'Arm']=[-42-51*hit+17*wind,sign*(hook?39:elbow?32:0)*hit,sign*(10+29*wind+(hook?37:elbow?51:-8)*hit)];
    a[side+'Elbow']=[-99+(elbow?-18:hook?27:94)*hit,0,0];
    a[left?'rightArm':'leftArm']=[-44+26*hit,0,-sign*(9+11*hit)];
    a.leftLeg[0]-=11*beat;a.rightLeg[0]+=10*beat;
  }else if(name.includes('格挡')){
    crouch(9*beat,-6*beat);
    for(const [s,sign] of [['left',1],['right',-1]]){
      const block=(name==='抬臂格挡'||name.startsWith(sign===1?'左':'右'))?beat:0;
      a[s+'Arm']=[-43-25*block,sign*9*block,sign*(10+9*block)];
      a[s+'Elbow']=[-100-16*block,0,0];
    }
    turn=(name==='右臂格挡'?1:-1)*beat*15;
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
  }else if(name==='腾空躲避'){
    const jump=arc(u,.21,.84);
    const load=pulse(0,.12,.12,.245)+pulse(.8,.88,.9,1);
    crouch(24*load+18*jump,14*load);
    lift=.46*jump;
    a.leftArm[2]+=61*jump;a.rightArm[2]-=60*jump;
    a.leftElbow[0]+=53*jump;a.rightElbow[0]+=47*jump;
    a.rightKnee[0]+=27*jump;
    turn=-18*jump;
  }else if(name==='高位侧踢'||name==='扫堂腿'||name==='腾空回旋踢'){
    const low=name==='扫堂腿',air=name==='腾空回旋踢';
    const chamber=pulse(.07,.32,.68,.9),extend=pulse(.285,.475,.59,.755);
    const load=pulse(0,.17,.185,.32)+pulse(.73,.84,.86,1);
    const bend=15+(low?46*chamber:18*load-9*chamber);
    plant=air?0:pulse(0,.22,.82,1);
    bank=low?0:-(air?26:39)*extend;
    turn=low||air?-232*rise(.1,.45)-72*rise(.405,.635)-56*rise(.59,.9):94*chamber;
    lift=air?.42*arc(u,.248,.79):0;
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
  return {angles:a,turn,bank,lift,plant};
}
