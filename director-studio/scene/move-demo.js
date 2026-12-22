import {T} from './scene.js?v=sequence1';
import {sampleShots} from './shot-preview.js?v=20261219a';
import {composeFrame} from './framing.js';
import {joins} from '../transitions.js';
import {joinPose} from './join-pose.js';
import {isFraming,isShoulder} from '../framing-presets.js';

// A self-contained miniature set. Foreground pylons, deck seams and the skyline
// provide depth cues even when the subject stays the same size (dolly zoom).
export function createDemo(){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
  renderer.setSize(576,324,false);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,16/9,.03,80);
  scene.background=new T.Color(0x405d7f);
  scene.fog=new T.FogExp2(0x55769a,.055);
  const key=new T.DirectionalLight(0xffdfbd,3.4),rim=new T.DirectionalLight(0x72dfff,4);
  key.position.set(-3,4,4);rim.position.set(1,3,-4);
  scene.add(key,rim,new T.HemisphereLight(0xd6edff,0x828397,1.35));
  const box=new T.BoxGeometry(),sphere=new T.SphereGeometry(.5,32,20);
  const matte=color=>new T.MeshStandardMaterial({color,roughness:.55});
  const glow=color=>new T.MeshBasicMaterial({color});
  const steel=matte(0x273952),black=matte(0x101721),sand=matte(0xff6515),white=matte(0xfff6e4);
  const blue=glow(0x84edff),warm=glow(0xffb557);
  function shape(geo,mat,x,y,z,w,h,d){
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);scene.add(mesh);
    return mesh;
  }
  const block=(...args)=>shape(box,...args),round=(...args)=>shape(sphere,...args);
  // Orange pressure suit, helmet and reflective visor.
  const suit=new T.Group();scene.add(suit);
  const start=scene.children.length;
  block(black,0,1.02,-.185,.44,.56,.24);
  round(sand,0,1,0,.51,.73,.37);
  round(black,0,.77,0,.47,.17,.38);
  round(black,0,1.31,0,.45,.14,.41);
  round(white,0,1.55,0,.54,.53,.52);
  round(new T.MeshStandardMaterial({color:0x10202e,roughness:.19,metalness:.65}),0,1.55,.115,.498,.376,.38);
  round(blue,-.11,1.635,.257,.12,.017,.015).rotation.z=.22;
  block(black,0,1.095,.174,.235,.155,.042);
  block(blue,-.026,1.12,.198,.13,.021,.008);
  for(const side of [-1,1]){
    round(black,side*.261,1.53,0,.064,.19,.18);
    round(sand,side*.274,1.062,0,.168,.402,.19).rotation.z=.19*side;
    round(sand,side*.32,.785,.039,.152,.335,.166).rotation.x=-.21;
    round(white,side*.32,.73,.055,.16,.085,.17);
    round(black,side*.321,.615,.085,.137,.19,.148);
    round(sand,side*.127,.556,0,.201,.49,.226).rotation.z=side*.085;
    round(black,side*.145,.367,.025,.195,.184,.229);
    round(sand,side*.15,.241,0,.185,.308,.198);
    round(black,side*.15,.092,.044,.213,.181,.34);
    for(const z of [.5,-2.5,-6,-10]){
      const x=side*(z>0?2.22:2.55);
      block(black,x,2.3,z,.43,5,.45);
      block(z>0?warm:blue,x-side*.19,2.22,z+.233,.032,4.2,.03);
      block(steel,x,.32,z,.64,.64,.65);
    }
    for(const x of [.92,1.02,2.1])block(x===.92?warm:steel,x*side,.004,-2,.019,.01,17);
    for(let i=0;i<16;i++){
      const x=side*(1.25+i*.93),h=1.3+Math.sin(i*19+side)**2*5;
      block(steel,x,h/2,-13+(i%4),.8,h,1.6);
      block(blue,x,h-.1,-12.18+(i%4),.52,.04,.02);
    }
  }
  for(const child of scene.children.slice(start)){
    if(Math.abs(child.position.x)<.6)suit.add(child);
  }
  const partner=suit.clone(),teal=matte(0x188b9c);
  partner.traverse(mesh=>{if(mesh.material===sand)mesh.material=teal;});
  scene.add(partner);
  const cast=[suit,partner].map(root=>({visual:{root,height:1.82}}));
  block(matte(0x243043),0,-.071,0,40,.14,40);
  for(let i=-10;i<6;i++)block(black,0,0,i,15,.004,.022);
  round(black,0,.004,0,1,.009,.55);
  for(const [r,mat] of [[2.1,steel],[1.97,blue],[1.87,steel]]){
    const ring=new T.Mesh(new T.TorusGeometry(r,mat===blue?.037:.09,8,96),mat);
    ring.position.set(0,1.47,-4.3);scene.add(ring);
  }
  const points=[];
  for(let i=0;i<100;i++)points.push(Math.sin(i*32)*6,Math.cos(i*127)*4+3,-1-i%9);
  const dust=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3)),new T.PointsMaterial({color:0xffdeac,size:.027}));
  scene.add(dust);
  function draw(mode,t,overlay=''){
    const pair=isShoulder(mode);
    partner.visible=pair;partner.rotation.y=Math.PI;partner.position.z=1.65;
    suit.rotation.y=isFraming(mode)&&!pair ? .18*Math.sin(t*Math.PI*2) : 0;
    const aim=new T.Vector3(0,1.04,0);
    camera.position.set(0,mode==='drop'?2.3:mode==='rise'?.55:1.21,3.5);
    if(mode==='slide'||mode==='left'){
      aim.x=camera.position.x=mode==='slide'?-.75:.75;
    }
    if(mode==='tilt')aim.y=.68;
    if(mode==='pan')aim.x=-.74;
    const focal=sampleShots({clips:[{mode,start:0,length:1,from:0,to:1}]},t,camera.position,aim,mode==='zoom'?27:30);
    const framing=isFraming(mode)&&composeFrame({mode,frame:overlay,start:0,length:1,from:0,to:1},t,pair?cast:[cast[0]],camera.aspect,camera.position,aim);
    if(framing){camera.position.copy(framing.position);aim.copy(framing.target);}
    if(Object.hasOwn(joins,mode)){
      const near={position:new T.Vector3(-1.3,1.45,4.8),target:new T.Vector3(0,.96,0),focal:35};
      const far={position:new T.Vector3(1.1,1.58,2.6),target:new T.Vector3(0,1.42,0),focal:60};
      const scale=mode==='continuous'?1:mode==='whip'?5:2.4;
      const pose=joinPose(near,far,mode,(t-.5)*scale+.5);
      camera.position.copy(pose.position);camera.setFocalLength(pose.focal);camera.lookAt(pose.target);
      if(pose.roll)camera.rotateZ(pose.roll);
    }else{
      camera.setFocalLength(framing?.focal||focal);camera.lookAt(aim);
    }
    dust.position.y=t*.42;
    renderer.render(scene,camera);
    return renderer.domElement;
  }
  return draw;
}
