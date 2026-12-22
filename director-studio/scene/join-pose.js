import * as T from '../../vendor/three/three.module.js';

const lerp=T.MathUtils.lerp;
const arc=(a,b,t)=>a+t*Math.atan2(Math.sin(b-a),Math.cos(b-a));
const up=new T.Vector3(0,1,0);
function aim(pose){
  if(!pose.manual)return pose.target;
  const direction=new T.Vector3(0,0,-1).applyEuler(new T.Euler(...pose.rotation.map(T.MathUtils.degToRad)));
  return pose.position.clone().addScaledVector(direction,Math.max(1,pose.position.distanceTo(pose.target)));
}
// Orbit around the interpolated subject, rather than travelling through it
// when two cameras are on opposite sides. Use the same function in the gallery.
export function joinPose(a,b,style,u){
  if(style==='cut')return u<.5?a:b;
  if(u<=0)return a;
  if(u>=1)return b;
  const t=T.MathUtils.smootherstep(u,0,1);
  const start=aim(a),end=aim(b);
  if(style==='whip'){
    // Accelerate out of the first frame and enter the next with the same pan direction.
    const outgoing=u<.5;
    const {position,focal,roll}=outgoing?a:b;
    const v=outgoing?2*u:2*(1-u);
    const target=(outgoing?start:end).clone().sub(position)
      .applyAxisAngle(up,(outgoing?-1:1)*v*v*1.1).add(position);
    return {position,target,focal,roll:(roll||0)+Math.sin(Math.PI*u)**2*.10};
  }
  const x=new T.Spherical().setFromVector3(a.position.clone().sub(start));
  const y=new T.Spherical().setFromVector3(b.position.clone().sub(end));
  const target=start.clone().lerp(end,t);
  const z=new T.Spherical(lerp(x.radius,y.radius,t),lerp(x.phi,y.phi,t),arc(x.theta,y.theta,t));
  const position=new T.Vector3().setFromSpherical(z).add(target);
  const roll=arc(a.roll||0,b.roll||0,t);
  return {position,target,focal:lerp(a.focal,b.focal,t),roll};
}
