// Absolute distance, not frame count, drives the stride. A timeline seek or
// a split clip must land on the same foot without replaying earlier frames.
const pi=Math.PI,rad=pi/180;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const sides=[['left',1],['right',-1]];

// Measure each rig in root space. In the supplied meshes even a straight leg
// points slightly backwards and the thigh and shin have different lengths.
export function measureLegs(joints,local){
  const legs={};
  for(const [side] of sides){
    const [hip,knee,ankle]=['Leg','Knee','Ankle'].map(k=>local(joints[side+k]));
    const upper=knee.clone().sub(hip),lower=ankle.clone().sub(knee);
    legs[side]={
      upper:Math.hypot(upper.y,upper.z),lower:Math.hypot(lower.y,lower.z),
      thighBias:Math.atan2(-upper.z,-upper.y),shinBias:Math.atan2(-lower.z,-lower.y),
      hipX:hip.x,hipZ:hip.z,ankleY:ankle.y,spread:Math.abs(ankle.x)
    };
  }
  return legs;
}

// Resolve a contact in the current root frame, so the planted foot follows
// the curve's original contact point rather than orbiting a turning character.
export function pathContact(path,progress,distance,root,sample){
  const radius=Math.min(.15,.25/distance);
  const sin=Math.sin(root.rotation.y),cos=Math.cos(root.rotation.y);
  const sx=root.scale.x,sz=root.scale.z;
  const heading=p=>{
    const a=sample(path,p-radius).point,b=sample(path,p+radius).point;
    return Math.atan2(b[0]-a[0],b[2]-a[2]);
  };
  return (reach,side,hipZ)=>{
    const at=progress+reach*sz/distance;
    const [x,,z]=sample(path,at).point;
    const dx=x-root.position.x,dz=z-root.position.z;
    const delta=heading(at)-root.rotation.y;
    const s=Math.sin(delta),c=Math.cos(delta);
    return {
      lateral:(dx*cos-dz*sin+hipZ*sz*s)/sx+side*(c-1),
      forward:(dx*sin+dz*cos-side*sx*s)/sz+hipZ*(c-1)-reach,
      angle:Math.atan2(s,c)/rad
    };
  };
}

export function gaitPose(legs,t,distance,running,seconds,parts={},type,contact){
  const compact=type==='chibi';
  const length=legs.left.upper+legs.left.lower;
  const speed=seconds>0?distance/seconds/length:(running?3.25:1.45);
  const effort=running?smooth((speed-1.65)/3.1):smooth((speed-.45)/1.65);
  const nominal=length*(running?1.82+.73*effort:1.03+.55*effort)*(compact? .76:1);
  // Short-legged rigs need a longer flight instead of cycling their feet
  // several times between adjacent preview frames.
  const stepLimit=running&&seconds>0?Math.ceil(seconds*5.2):Infinity;
  const steps=Math.max(1,Math.min(stepLimit,Math.round(2*distance/nominal)));
  const stride=2*distance/steps;
  const phase=t*steps*.5,theta=2*pi*phase;
  const blend=smooth(Math.min(t,1-t)*steps/.65)*smooth(distance/(length*.6));
  const stance=running?Math.min(.395-.075*effort,.8*length/stride):.62-.034*effort;
  const weight=Math.cos(theta),swing=Math.sin(theta),double=Math.cos(2*theta);
  const yaw=(running?8:5)*swing*blend;
  const shift=length*(running? .018:.034)*weight*blend;
  const lean=running?(compact?5:10+6*effort):2+2*effort;
  const depth=running? .895-.028*effort+.075*(1-double)/2:.979-.061*(1-double)/2;
  const angles={
    body:[(lean-(running?2:1)*double)*blend,-(running?12:7)*Math.sin(theta-.18)*blend,-2.6*weight*blend],
    head:[(-lean*.8+1.2*double)*blend,.75*(running?12:7)*swing*blend,1.8*weight*blend]
  };
  for(const [side,sign] of sides){
    const rig=legs[side];
    const upper=rig.upper*clamp(parts?.[side+'Leg']||1,.75,1.35);
    const lower=rig.lower*clamp(parts?.[side+'Knee']||1,.75,1.35);
    const L=upper+lower;
    const p=(phase+(sign<0? .5:0)+stance/2)%1;
    const u=clamp((p-stance)/(1-stance),0,1);
    const arc=Math.sin(pi*u)**2;
    // Stance moves backwards exactly as fast as the root moves forwards.
    // On recovery the heel folds first, the knee leads, then the shin opens.
    const sweep=smooth(u-(running? .105:.048)*arc);
    const span=running?Math.min(stride,nominal):stride;
    const reach=stride*(stance/2-p+sweep)+(stride-span)*arc*(u-sweep);
    const lift=L*arc*(1+(running? .52:.34)*Math.cos(pi*u))*(running?(compact? .22:.34+.095*effort):.083+.022*effort);
    const toeOff=smooth((p/stance-.65)/.35)*(1-smooth(u/.68));
    const heelStrike=(1-smooth(p/(stance*.22)))+smooth((u-.74)/.26);
    const pitch=(running?30:23)*toeOff+(running?32:16)*arc-(running?4:11)*heelStrike;
    const roll=pitch*rad,lever=L*(pitch>0? .18:-.062);
    const heelLift=lever*Math.sin(roll)+rig.ankleY*(Math.cos(roll)-1);
    const inward=clamp(rig.spread-L*(running? .096:.112),0,L*.087);
    const anchor=contact?.(reach,sign*(rig.spread-inward),rig.hipZ);
    const lateral=clamp(anchor?.lateral||0,-L*.036,L*.036);
    const forward=reach+clamp(anchor?.forward||0,-L*.07,L*.07)
      +rig.ankleY*Math.sin(roll)+lever*(1-Math.cos(roll))+rig.hipX*Math.sin(yaw*rad);
    const down=L*depth-lift-heelLift;
    const knee=Math.acos(clamp((forward*forward+down*down-upper*upper-lower*lower)/(2*upper*lower),-1,.999));
    const thigh=-Math.atan2(forward,down)-Math.atan2(lower*Math.sin(knee),upper+lower*Math.cos(knee));
    const hip=(thigh-rig.thighBias)/rad,bend=(knee+rig.thighBias-rig.shinBias)/rad;
    const adduct=-Math.atan2((sign*inward-lateral)*blend+shift,Math.max(down,L*.65))/rad;
    angles[side+'Leg']=[hip*blend,-yaw,adduct];
    angles[side+'Knee']=[bend*blend,0,0];
    angles[side+'Ankle']=[(pitch-hip-bend)*blend,clamp(anchor?.angle||0,-7,7)*blend,-adduct];
    const arm=-sign*Math.sin(theta-.10),lag=-sign*Math.sin(theta-.42);
    const amplitude=running?(compact?26:34+9*effort):13+8*effort;
    angles[side+'Arm']=[((running?-24:-13)+arm*amplitude)*blend,
      -sign*(running?11:5)*(1-arm)*.5*blend,sign*(type==='female'?7*blend*(2-blend):2.5*blend)];
    angles[side+'Elbow']=[((running?(compact?-62:-79):-21)+(running?15:10)*lag)*blend,0,0];
    angles[side+'Wrist']=[-5*lag*blend,0,sign*3*arm*blend];
  }
  const flight=clamp(((phase+stance/2)%.5-stance)/(.5-stance),0,1);
  const air=running?4*flight*(1-flight)*length*(.037+.038*effort)*blend:0;
  return {angles,air,yaw,shift,steps};
}
