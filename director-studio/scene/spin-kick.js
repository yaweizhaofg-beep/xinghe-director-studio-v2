// Motion is sampled from clip phase, including when scrubbing or changing speed.
const ease=(t,a,b)=>{
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
};
export function spinPose(u,defender){
  const pulse=(a,b,c,d)=>ease(u,a,b)*(1-ease(u,c,d));
  const punch=pulse(.01,.165,.20,.32);
  const duck=pulse(.025,.135,.25,.42);
  const evade=pulse(.32,.465,.665,.84);
  const wind=pulse(.19,.36,.39,.48);
  const extend=pulse(.35,.51,.611,.758);
  const snap=pulse(.414,.536,.59,.71);
  const lifted=pulse(.275,.39,.727,.82);
  const settle=pulse(.70,.804,.83,.97);
  const a={};
  if(defender){
    a.body=[9+16*punch-33*evade,-21*punch+9*evade,-9*evade];
    a.head=[-7*punch-12*evade,12*punch,0];
    a.rightArm=[-42-49*punch+35*evade,0,-9+8*punch-18*evade];
    a.rightElbow=[-100+93*punch+38*evade,0,0];
    a.leftArm=[-45+37*evade+16*punch,0,11+20*evade];
    a.leftElbow=[-94+73*evade,0,0];
    for(const side of ['left','right']){
      const sign=side==='left'?1:-1;
      a[side+'Leg']=[-17+sign*10-15*evade+6*punch,0,sign*8];
      a[side+'Knee']=[32+30*evade-12*punch,0,0];
      a[side+'Ankle']=[-15-sign*10-15*evade+6*punch,0,0];
    }
    return {angles:a,turn:0,bank:0};
  }
  // Slow briefly as the extended foot crosses the camera, then accelerate out.
  const turn=-248*ease(u,.217,.507)-44*ease(u,.47,.675)-68*ease(u,.643,.818)+14*duck;
  const bank=-42*extend-8*wind;
  const bend=15+39*duck+17*settle-10*extend;
  a.leftLeg=[-bend,0,-bank+6*(1-lifted)];
  a.leftKnee=[2*bend,0,0];
  a.leftAnkle=[-bend,0,0];
  a.rightLeg=[-bend-38*lifted*(1-extend),0,-6-66*extend-10*lifted*(1-extend)];
  a.rightKnee=[2*bend*(1-lifted)+lifted*(93-88*snap),0,0];
  a.rightAnkle=[-bend*(1-lifted)+(8+10*snap)*lifted,0,0];
  a.body=[9+33*duck+16*wind+5*extend+13*settle,14*duck-16*wind+12*extend,-17*extend];
  a.head=[-14*duck-11*extend,-40*pulse(.16,.31,.36,.46)+39*pulse(.34,.49,.61,.74),-7*extend];
  a.leftArm=[-46+53*lifted+33*duck,0,10+57*lifted];
  a.leftElbow=[-100+76*lifted,0,0];
  a.rightArm=[-39+21*duck-22*lifted,0,-9-30*lifted];
  a.rightElbow=[-102+57*lifted,0,0];
  return {angles:a,turn,bank};
}
