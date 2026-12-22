import {approachDuel} from './timeline/approach.js';
import {supportHeight,seatDuelFeet} from './scene/backdrop-collision.js?v=bridge1';
import {speedOf,changeSpeed,partnerFor,splitSpeed} from './timeline/speed.js';
import {duelPoint,duelPhase,combatBeat} from './scene/duel.js';
import {duelCuts,duelCamera} from './scene/duel-camera.js?v=bridge1';
import {frameCast,isFraming,categoryOf} from './framing-presets.js';
import {composeFrame} from './scene/framing.js';
import {joins,joinWindow,joinPrompt} from './transitions.js';
import {joinPose} from './scene/join-pose.js';
import {timelineInfo,placedShots,withoutTiming,appendPerformance,routeAt} from './timeline/placement.js';
import {sampleBrief} from './director-plan.js';
import {cameraRail,railPosition,stabilizedPose} from './scene/camera-path.js';
import {editCameraPath} from './ui/camera-path-editor.js';
import {speedMenu} from './ui/speed-menu.js';
import {setupActions} from './ui/actions.js';
import {projects,projectKey,projectName,existing} from './projects.js';
import {performance as stagePerformance,mergePerformance} from './timeline/performance.js?v=cast3';
import {validateBlueprint} from './scene/chat-layout.js?v=fix1';
import {editShots} from './timeline/shot-edits.js?v=20261219b';
import {writtenShots,setShotLighting,lightIndex,matchWrittenShots} from './timeline/shot-lighting.js';
import {cameraViewMenu} from './ui/camera-view-menu.js';
import {cameraLayers} from './ui/camera-layers.js?v=20261219b';
import {clayPass} from './scene/clay.js?v=param2';
import {validLayout} from './scene/layout.js';
import {setupBlender} from './scene/blender.js?v=link2';
import {setupBackdrop,stationSettings,importProp,mountProp,dispose} from './scene/backdrop.js?v=link2';
import {setupDialogue} from './dialogue.js?v=link2';
import {shotEditor} from './shot-editor.js?v=projects1';
import {lights,moves,cameraTag,seconds,retime} from './cinematography.js?v=20261219b';
import {sampleShots,sceneLighting,overheadOffset} from './scene/shot-preview.js?v=fix1';
import {parseCommand, planApproach, compileSteps, keepIndependentClips, verifyDirection} from './commands.js?v=cast2';
import {clipsFor,routeClips,phase,routePhase,liveClip,programCamera,cameraSequence} from './timeline/sequence.js?v=20261219a';
import { icon, icon as assetIcon, iconButton, initializeIcons } from './ui/icons.js?v=cinema1';
import { sceneCollision,spaceCombatants } from './scene/collision.js?v=bridge1';
import { T, OrbitControls, TransformControls, createProp, buildSet, buildActor, renderPose, samplePath, ages, jointRange, reachJoint, jointLabels, bodyTypes, poseNames } from './scene/scene.js?v=bridge1';

const $ = id => document.getElementById(id);
const stage = $('stage'), preview = $('preview');
const { scene, grid, floor } = buildSet();
const renderStyle=clayPass(scene);
const lightScene=sceneLighting(scene);
let editor,chatPanel;
const sceneCamera = new T.PerspectiveCamera(48,1,.05,500);
sceneCamera.position.set(4,3.3,8.5);
const filmCamera = new T.PerspectiveCamera(40,16/9,.05,500);
const defaultAim = new T.Vector3(0,1.05,0);
const buildRenderer = () => {
  const renderer = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled=true;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  return renderer;
};
const viewport = buildRenderer(), film = buildRenderer();
stage.prepend(viewport.domElement); preview.append(film.domElement);
const orbit = new OrbitControls(sceneCamera,viewport.domElement);
orbit.target.set(0,.95,0); orbit.enableDamping=true; orbit.minDistance=2; orbit.maxDistance=180; orbit.update();
const transform = new TransformControls(sceneCamera,viewport.domElement);
transform.setSize(.75); scene.add(transform.getHelper());
const handle = new T.Object3D(); scene.add(handle);
const pathGuide = new T.Group(); scene.add(pathGuide);
const floorPlane = new T.Plane(new T.Vector3(0,1,0),0), raycaster = new T.Raycaster();
const exportCanvas = document.createElement('canvas'), output = exportCanvas.getContext('2d');
const colors=['#4f8ef7','#f75353','#41c554','#e2bb66'];
const propNames={chair:'椅子',table:'桌子',window:'窗户',lamp:'落地灯',bed:'床',dishes:'餐具',car:'汽车'};
const key=projectKey;
let safeScene=null,safeShapes=null,safeTime=0,checkingCollision=false,collisionBlocked=false;
let inspectorTab='properties', history=[], historyIndex=-1, restoring=false, gizmoMode='translate', jointDrag=null;
const entity = (id,name,type,pos,extras={}) => ({id,name,type,pos,begin:0,seconds:3,path:[],...extras});
const library=document.querySelector('.objects'), inspector=document.querySelector('.inspector');
const base = {
  backdrop:stationSettings(),
  aspect:'16:9', names:false, camera:'wide',
  items:[
    entity('a','角色A','actor',[0,0,0],{age:'adult',bodyType:'male',pose:'stand',joints:{},yaw:0,color:'#4f8ef7'}),
    entity('b','角色B','actor',[-1.8,0,0],{age:'adult',bodyType:'female',pose:'stand',joints:{},yaw:0,color:'#f75353'}),
    entity('c','角色C','actor',[1.6,0,0],{age:'child',bodyType:'child',pose:'stand',joints:{},yaw:-.6,color:'#41c554'}),
    entity('wide','机位1','camera',[0,2.2,7],{focal:35,aim:'',keys:[]}),
  ],
};
let data;
try {
  const saved=JSON.parse(localStorage.getItem(key)||'null');
  if (saved?.items?.some(item=>item.type==='camera')) data=saved;
} catch {}
data ||= structuredClone(base);
let selectedClip=null;
let currentId=data.items[0].id, cameraMode=false, routeDraft=null, time=0, playing=false, recorder=null, previousFrame=0;
const get = id => data.items.find(item=>item.id===id);
const active = () => get(currentId);
const cameraTree=cameraLayers($('camera-list'),{
  lookup:get,
  transferShot(item,clip,cameraId){
    try{
      updateShots([{source:{id:clip.id,cameraId:item.id},cameraId,transferOnly:true}],time);
      return true;
    }catch(error){setStatus(error.message);return false;}
  },
  changeMove(item,clip,mode,length=clip?.length??2){
    if(routeDraft||recorder||item.locked)return;
    if(clip){
      try{updateShots([{source:{id:clip.id,cameraId:item.id},cameraId:item.id,movement:mode,start:0,end:length}]);}
      catch(error){setStatus(error.message);}
    }else{
      select(item.id);addTimedClip('camera',length,mode);
    }
  },
  insertShot(shot){
    if(routeDraft||recorder)return;
    if(cameraMode)switchView(false);
    if(innerWidth<700)showPanel(null);
    editor.insertShot(shot);
  },
  selectCamera(id){
    if(routeDraft||recorder)return;
    seek(time);selectedClip=null;select(id);openDetails();tracks();save();
  },
  locate(id,start,clipId){
    if(routeDraft||recorder)return;
    seek(start);selectedClip=clipId?{owner:id,id:clipId}:null;
    $('timeline').hidden=false;$('events').hidden=true;$('tracks').hidden=false;
    $('event-toggle').ariaPressed='false';$('event-toggle').textContent='事件';
    select(id);tracks();save();
    const track=Array.from($('tracks').children).find(el=>el.dataset.camera===id);
    track?.scrollIntoView({block:'nearest'});
  }
});
function renderCameraTree(){
  if(library.hidden||$('camera-panel').hidden)return;
  cameraTree.render(orderedItems(),data.camera,selectedClip);
  const current=shot();
  cameraTree.update(current,liveClip(current,time));
}
// A manual preview must not rewrite camera cuts or the selected scene object.
let previewCameraId=null;
function shot(){
  if(cameraMode&&previewCameraId){
    const preview=get(previewCameraId);
    if(preview?.type==='camera'&&!preview.hidden)return preview;
    previewCameraId=null;
  }
  const cut=programCamera(data.items,time);
  if(cut)return cut;
  const chosen=get(data.camera);
  if(chosen?.shotPlan&&!chosen.hidden&&chosen.clips?.length)return chosen;
  const cameras=data.items.filter(i=>i.type==='camera'&&!i.shotPlan&&!i.hidden&&liveClip(i,time)?.kind==='camera');
  return cameras.sort((a,b)=>liveClip(b,time).start-liveClip(a,time).start || Number(b.id===data.camera)-Number(a.id===data.camera))[0]||get(data.camera);
}
let statusTimer,blockedUntil=0;
function setStatus(message){
  $('status').textContent=message;
  clearTimeout(statusTimer);
  statusTimer=setTimeout(()=>$('status').textContent='',4200);
}
function setClay(value){
  data.clay=value;save();
  setStatus(value?'布景已切换白模，人物保留原色':'已恢复原色');
}
$('clay').onclick=()=>setClay(!data.clay);
function save() {
  if(!existing)return;
  $('clay').setAttribute('aria-pressed',String(!!data.clay));
  if(!checkingCollision&&allModelsReady()){updateScene();if(!enforceCollisions())return;}
  const {items,...settings}=data;
  try {
    const value=JSON.stringify({...settings,items:items.map(({visual,tag,...item})=>item)});
    localStorage.setItem(key,value);
    document.querySelector('.project-title').textContent='已保存到本机';
    if(!restoring&&history[historyIndex]!==value){history=history.slice(0,historyIndex+1);history.push(value);if(history.length>60)history.shift();historyIndex=history.length-1;}
    $('undo').disabled=historyIndex<=0;$('redo').disabled=historyIndex>=history.length-1;
  } catch { document.querySelector('.project-title').textContent='保存失败';setStatus('请点击「保存工程」下载备份'); }
}
function allModelsReady(){return data.items.filter(i=>i.type==='actor').every(i=>i.visual?.loaded);}
function updateModelStatus(){
 const actors=data.items.filter(i=>i.type==='actor'),failed=actors.filter(i=>i.visual?.error),ready=actors.filter(i=>i.visual?.loaded).length;
 const banner=$('model-state');banner.dataset.state=failed.length?'error':ready===actors.length?'ready':'loading';
 banner.textContent=failed.length?'人物加载失败：'+failed.map(i=>i.name+' ('+i.visual.error+')').join('；'):ready===actors.length?'真实骨骼模型 '+ready+'/'+actors.length+' 已加载':'正在加载真实人物 '+ready+'/'+actors.length+'…';
 if(failed.length)setStatus('人物资源未加载成功。已停止输出，不会替换成木头人。');

}
function mount(item,model) {
  if (item.type==='actor') {
    item.color ||= colors[data.items.filter(i=>i.type==='actor').indexOf(item)%colors.length];
    item.visual=buildActor(item.color,item.bodyType||'male');
    item.visual.ready.then(updateModelStatus);
    queueMicrotask(updateModelStatus);
  } else if (item.type==='prop') {
    if(item.kind==='model'){
      const root=new T.Group();
      item.visual={root};
      if(model)root.add(model);else mountProp(root,item.hash).catch(error=>setStatus(item.name+' · '+error.message));
    }else if(item.kind==='block'){
      const root=new T.Group(),block=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xeeeeee}));
      block.position.y=.5;block.castShadow=block.receiveShadow=true;root.add(block);item.visual={root};
    }else item.visual={root:createProp(item.kind)};
    item.visual.root.rotation.y=item.yaw || 0;
  } else {
    const root=new T.Group();
    const body=new T.Mesh(new T.BoxGeometry(.3,.2,.26),new T.MeshBasicMaterial({color:'#8baefe'}));
    const lens=new T.Mesh(new T.BoxGeometry(.15,.14,.19),new T.MeshBasicMaterial({color:'#293b56'}));
    lens.position.z=-.2; root.add(body,lens);
    item.visual={root};
  }
  if(item.type!=='prop'){
    item.tag=document.createElement('span'); item.tag.className='tag'; item.tag.style.setProperty('--dot','#90a9c1');
    $('labels').append(item.tag);
    if(item.type==='camera'){
      item.tag.dataset.cameraId=item.id;
      item.tag.title='右键编辑机位路径或设置防抖';
    }
  }
  item.visual.root.position.fromArray(item.pos);
  item.visual.root.userData.entity=item.id;
  scene.add(item.visual.root);
}
data.items.forEach(item=>mount(item));
const duration = () => Math.max(data.totalSeconds||(data.items.some(i=>i.shotPlan&&i.clips?.length) ? .2 : 6),...data.items.flatMap(item=>[item.keys?.at(-1)?.time||0,...clipsFor(item).map(c=>c.start+c.length)]));
function cameraValue(item, t) {
  const keys=item.keys;
  if (!keys.length || item.id===currentId && transform.dragging) return {pos:item.pos,focal:item.focal};
  const right=keys.findIndex(key=>key.time>=t);
  if (right<=0) return right===0 ? keys[0] : keys.at(-1);
  const a=keys[right-1], b=keys[right], weight=T.MathUtils.smoothstep(t,a.time,b.time);
  return {pos:a.pos.map((value,i)=>T.MathUtils.lerp(value,b.pos[i],weight)),focal:T.MathUtils.lerp(a.focal,b.focal,weight)};
}
// Sampling the same heading for the gizmo and renderer prevents snap-back on paths.
function actorFrame(item,at=time){
    const frameTime=item.holdAt??at;
    item=routeAt(item,frameTime);
    const progress=routePhase(item,frameTime);
    const walking=item.path.length>1 && ['stand','walk','run'].includes(item.pose) && !item.attached;
    const value=walking ? samplePath(item.path, progress) : {point:item.pos,yaw:item.yaw||0,distance:0};
    if(walking && item.path.length>2){
      const radius=Math.min(.15,.25/Math.max(.01,value.distance));
      const before=samplePath(item.path,progress-radius).point;
      const after=samplePath(item.path,progress+radius).point;
      value.yaw=Math.atan2(after[0]-before[0],after[2]-before[2]);
    }
    const route=routeClips(item).find(c=>c.to>c.from&&frameTime>=c.start&&frameTime<c.start+c.length);
    const moving=walking&&item.holdAt==null&&route;
    if(routeClips(item)[0]?.reverse)value.yaw+=Math.PI;
    if(moving&&route.motion==='jump'){
      value.point[1]+=4*route.arc*progress*(1-progress);
    }
    if(!moving)value.distance=0;
    const action=liveClip(item,frameTime);
    const previous=item.clips?.reduce((last,c)=>c.start+c.length<=frameTime&&(!last||c.start>last.start)?c:last,null);
    const directed=action||(moving&&route.pathFrom!=null?null:previous);
    const driven=walking||!!directed?.transition;
    if(directed?.transition&&!moving){
      const {yaw,previous:from}=directed.transition;
      const mix=T.MathUtils.smoothstep(phase(directed,frameTime),0,.8);
      if(Number.isFinite(directed.turnFrom))value.yaw=directed.turnFrom;
      const turn=Math.atan2(Math.sin(yaw-value.yaw),Math.cos(yaw-value.yaw));
      value.yaw+=turn*(from==='stand'&&previous?.transition?.yaw!==yaw?mix:1);
    }
    const baseYaw=value.yaw;
    if(driven)value.yaw+=item.headingOffset||0;
    return {value,progress,action,directed,driven,baseYaw,frameTime};
}
function anglesOf(item){
  const angles=[...(item.rotation||[0,T.MathUtils.radToDeg(item.yaw||0),0])];
  if(item.type==='actor')angles[1]=T.MathUtils.radToDeg(actorFrame(item).value.yaw);
  return angles;
}
function setAngles(item,angles){
  const yaw=T.MathUtils.degToRad(angles[1]);
  if(item.type==='actor'){
    const {baseYaw,driven}=actorFrame(item);
    if(driven)item.headingOffset=yaw-baseYaw;
    else {item.yaw=yaw;delete item.headingOffset;}
  }else item.yaw=yaw;
  item.rotation=angles;
  if(item.type==='camera')item.manualRotation=true;
}
function updateActors(collisionOnly,at){
  const fighters=[];
  for (const item of data.items.filter(item=>item.type==='prop')) {
    item.visual.root.position.fromArray(item.pos);
    item.visual.root.rotation.set(...(item.rotation||[0,0,0]).map(T.MathUtils.degToRad));
    item.visual.root.scale.fromArray(item.scale||[1,1,1]);
    const door=item.visual.root.userData.door;
    if (door) door.rotation.y=item.open ? Math.PI*.58 : 0;
  }
  for (const item of data.items.filter(item=>item.type==='actor')) {
    const {value,progress,action,directed,frameTime}=actorFrame(item,at);
    const performer=routeAt(item,frameTime);
    const {root}=item.visual;
    root.position.fromArray(value.point); root.rotation.set(0,value.yaw,0,'YXZ');
    const prop=get(item.attached);
    if (prop) {
      const group=prop.visual.root;
      const local=get(item.attached).kind==='car' ? new T.Vector3(-.4,.2,-.15) : new T.Vector3(0,prop.kind==='bed'?.59:0,prop.kind==='bed'?.7:0);
      root.position.copy(group.localToWorld(local)); root.rotation.y=group.rotation.y;
      if (item.pose==='sit') root.position.y+=.46-.49*ages[item.age][1];
    }
    item.visual.duelMark=directed?.duel?value.point.slice():null;
    const stunt=routeClips(performer).find(c=>(c.motion||c.autoDuel)&&frameTime<c.start+c.length+(c.motion==='jump'?.25:0));
    const nextBeat=stunt&&item.clips?.find(c=>c.strike&&c.start>frameTime&&c.start-frameTime<.38);
    if(nextBeat){
      const turn=nextBeat.transition.yaw-root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*T.MathUtils.smoothstep(frameTime,nextBeat.start-.38,nextBeat.start);
    }
    // Keep the guard during short re-entries. Switching to a walking arm swing
    // for a fraction of a second can sweep the wrist through the upper arm.
    if(stunt?.autoDuel&&stunt.length<=.8&&frameTime>=stunt.start&&!action){
      const u=phase(stunt,frameTime);
      renderPose({...item,pose:'fight',collisionOnly,rotation:null,boneOverrides:null,jointAxes:null,joints:null,
        beat:{name:'进步',u,duel:true}},0,0);
    }else if(directed?.strike){
      const u=duelPhase(directed,phase(directed,frameTime));
      const beat=combatBeat(directed,item.clips,frameTime,u);
      if(directed.duel){
        beat.offset=duelPoint([0,0,0],0,directed.strike,u);
        value.point=duelPoint(value.point,directed.transition.yaw,directed.strike,u,item.scale?.[1]);
        root.position.fromArray(value.point);
      }
      if(!item.hidden&&item.visual.loaded)fighters.push({item,clip:directed,point:value.point,u});
      root.rotation.y=directed.transition.yaw;
      renderPose({...item,...directed.pose,collisionOnly,rotation:null,boneOverrides:null,jointAxes:null,joints:null,beat},0,0);
    }else if(stunt?.motion==='jump'){
      const u=(frameTime-stunt.start)/stunt.length;
      const bend=u<0?T.MathUtils.smoothstep(frameTime,stunt.start-.32,stunt.start-.08)*(1-T.MathUtils.smoothstep(frameTime,stunt.start-.08,stunt.start)):
        u>1?Math.sin(Math.PI*Math.min(1,(frameTime-stunt.start-stunt.length)/.25)):0;
      renderPose({...item,pose:'stand',rotation:null,boneOverrides:null,jointAxes:null,
        leap:{bend,air:Math.sin(Math.PI*T.MathUtils.clamp(u,0,1))}},0,0);
    }else if(stunt?.reverse){
      renderPose(item,1-progress,value.distance);
    }else if(stunt?.motion==='steps'){
      renderPose({...item,rotation:null,boneOverrides:null,jointAxes:null,tread:stunt.tread},progress,value.distance);
    }else if(value.distance&&action?.kind==='pose'&&action.transition){
      // A concurrent gesture controls the upper body, never the walking legs.
      const mix=T.MathUtils.smoothstep(phase(action,frameTime),0,.8);
      renderPose({...item,...action.pose,transition:{previous:action.transition.previous,mix}},progress,value.distance,item.pose==='run');
    }else if(!value.distance&&directed?.transition&&directed.kind==='pose'){
      const mix=T.MathUtils.smoothstep(phase(directed,frameTime),0,.8);
      const from=directed.transition.previous;
      const axes=directed.pose.jointAxes||{};
      const jointAxes=directed.transition.blendAxes
        ?Object.fromEntries(Object.entries(axes).map(([key,values])=>[key,values.map(v=>v*mix)])):axes;
      renderPose({...item,pose:directed.pose.pose,transition:{previous:from,mix},
        joints:directed.pose.joints||{},jointAxes,boneOverrides:directed.pose.boneOverrides||{}},0,0);
    }else if(action?.kind==='pose'){
      const strength=Math.sin(Math.PI*phase(action,frameTime))**2;
      renderPose({...item,...action.pose},progress,value.distance,item.pose==='run',true);
      const rig=item.visual;
      if(rig.loaded){
        const posedPosition=root.position.clone(),posedRotation=root.quaternion.clone();
        for(const bone of [...Object.values(rig.joints),...rig.clavicles,...rig.neck,...rig.twistBones])if(bone&&!(value.distance&&/_(Thigh|Calf|Foot)$/.test(bone.name)))bone.quaternion.copy(rig.rest[bone.name].clone().slerp(bone.quaternion,strength));
        if(!value.distance)root.position.lerpVectors(new T.Vector3().fromArray(value.point),posedPosition,strength);
        root.quaternion.slerpQuaternions(new T.Quaternion().setFromEuler(new T.Euler(0,value.yaw,0)),posedRotation,strength);
      }
    }else renderPose(!value.distance&&(performer.path.length>1||performer.holdAt!=null)&&['walk','run'].includes(performer.pose)?{...performer,pose:'stand'}:performer,progress,value.distance);
  }
  if(fighters.length>1)spaceCombatants(fighters);
  seatDuelFeet(data.items,scene.children.find(n=>n.userData.backdrop));
}
function updateScene(collisionOnly=false) {
  updateActors(collisionOnly,time);
  if(collisionOnly)return;
  const filming=shot();
  if(!library.hidden&&!$('camera-panel').hidden)cameraTree.update(filming,liveClip(filming,time));
  const label=$('live-camera');
  if(label.dataset.id!==filming.id||label.textContent!==filming.name){
    label.dataset.id=filming.id;label.textContent=filming.name;
    for(const track of $('tracks').querySelectorAll('[data-camera]')){
      track.toggleAttribute('data-camera-active',track.dataset.camera===filming.id);
    }
  }
  const lightCue=liveClip(filming,time) || (filming.shotPlan&&filming.clips?.find(c=>Math.abs(c.start+c.length-time)<1e-7));
  lightScene(lightCue?.lighting,data.lighting,data.items,!!lightCue?.duelCamera);
  viewport.toneMappingExposure=film.toneMappingExposure=data.lighting?.exposure??1;
  const bridge=joinWindow(data.items,time,cameraMode?previewCameraId:null);
  for (const item of data.items.filter(item=>item.type==='camera')) {
    const {root}=item.visual;
    let pose=resolvedPose(item,time);
    if(item===filming&&bridge){
      const {left,right,at,style,u}=bridge;
      // Evaluate the adjoining composition with the same live actor poses.
      const a=time<at-1e-7?pose:cameraPose(left.item,at-1e-7);
      const b=time>at+1e-7?pose:cameraPose(right.item,at+1e-7);
      pose=joinPose(a,b,style,u);
    }
    const {position,target,focal,roll,manual}=pose;
    root.position.copy(position);
    if(item===filming){
      filmCamera.position.copy(position);
      filmCamera.setFocalLength(focal);
      filmCamera.lookAt(target);
      if(roll)filmCamera.rotateZ(roll);
      if(manual)filmCamera.rotation.set(...item.rotation.map(T.MathUtils.degToRad));
      root.quaternion.copy(filmCamera.quaternion);
    }else{
      root.lookAt(target);root.rotateY(Math.PI);
      if(roll)root.rotateZ(roll);
      if(manual)root.rotation.set(...item.rotation.map(T.MathUtils.degToRad));
    }
  }
}
function resolvedPose(item,at){
  const tracking=item.stabilization&&(item.aim||item.clips?.some(c=>c.followCast?.length))&&
    data.items.some(a=>a.type==='actor'&&(a.path.length>1||a.clips?.length));
  let sampled=false;
  try{
    return stabilizedPose(item,at,t=>{
      if(tracking&&t!==at){sampled=true;updateActors(true,t);}
      return cameraPose(item,t);
    });
  }finally{
    if(sampled)updateActors(false,at);
  }
}
function cameraPose(item,time){
  const current=cameraValue(item,time);
  const position=new T.Vector3();
  const moving=item.path.length>1 && !item.pathHandles && !item.keys.length;
  position.fromArray(moving ? samplePath(item.path,routePhase(item,time)).point : current.pos);
  const person=get(item.aim);
  const target=person?.visual.joints?.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,-.15,0)) || (item.target ? new T.Vector3().fromArray(item.target) : defaultAim.clone());
  if(item.shotPlan&&item.manualRotation&&!person){
    const direction=new T.Vector3(0,0,-1).applyEuler(new T.Euler(...item.rotation.map(T.MathUtils.degToRad)));
    target.copy(position).addScaledVector(direction,Math.max(1,position.distanceTo(defaultAim)));
  }
  const motion=liveClip(item,time);
  let focal=current.focal,roll=0;
  // Keep the last composition through gaps, including when seeking backwards.
  const previous=motion?null:item.clips?.reduce((last,c)=>
    c.kind==='camera'&&c.start<=time&&(!last||c.start>last.start)?c:last,null);
  const duelEnd=previous?.duelCamera&&Math.abs(previous.start+previous.length-time)<1e-7;
  const cue=motion||((isFraming(previous?.mode)||duelEnd)?previous:null);
  const subjects=Array.isArray(cue?.followCast)?cue.followCast.map(get).filter(a=>a?.type==='actor'&&!a.hidden):[];
  const actionCamera=isFraming(cue?.mode)
    ?composeFrame(cue,time,subjects,filmCamera.aspect,position,target)
    :!person&&cue?.duelCamera&&duelCamera(cue,time,subjects,filmCamera.aspect);
  if(actionCamera){
    position.copy(actionCamera.position);target.copy(actionCamera.target);
    focal=actionCamera.focal;roll=actionCamera.roll||0;
  }else if(item.shotPlan&&item.clips){
    focal=sampleShots(item,time,position,target,focal);
    const follow=motion?.followCast||item.clips.find(c=>c.followCast&&Math.abs(c.start+c.length-time)<1e-7)?.followCast;
    if(!person&&Array.isArray(follow)){
      const subjects=follow.map(get).filter(a=>a?.type==='actor'&&!a.hidden);
      if(subjects.length){
        const centre=new T.Vector3();
        for(const a of subjects)centre.add(a.visual.root.position).y+=(a.visual.height||1.75)*.5;
        centre.divideScalar(subjects.length);
        const offset=position.clone().sub(target);
        const cut=motion||item.clips.find(c=>c.followCast===follow);
        const kicker=subjects.find(a=>a.clips?.some(c=>c.spin==='kick'&&c.start<cut.start+cut.length&&c.start+c.length>cut.start));
        if(kicker&&cut.mode!=='overhead'){
          const kick=kicker.clips.find(c=>c.spin==='kick'&&c.start<cut.start+cut.length&&c.start+c.length>cut.start);
          const u=phase(kick.duel?cut:kick,time);
          const sweep=T.MathUtils.smoothstep(u,0,1);
          const accent=T.MathUtils.smoothstep(u,.24,.5)*(1-T.MathUtils.smoothstep(u,.64,.94));
          const angle=kick.transition.yaw-Math.PI/2+(sweep-.5)*Math.PI/3;
          const radius=(3.8-.7*accent+(kick.duel ? .25 : 0))*focal/26;
          offset.set(Math.sin(angle)*radius,.45-.71*accent,Math.cos(angle)*radius);
          centre.set(0,0,0);
          for(const a of subjects)centre.add(new T.Vector3().fromArray(a.pos)).y+=(a.visual.height||1.75)*.49;
          centre.divideScalar(subjects.length);
        }
        // A near-vertical orbit hides both the stride and the landing.
        // Keep the original camera saved and frame this staged shot from the open side.
        if(cut.mode!=='overhead'&&offset.y>3*Math.hypot(offset.x,offset.z)&&subjects.length===2){
          const stair=subjects.flatMap(a=>a.routeClips||[]).find(c=>c.tread);
          if(stair){
            const [dx,,dz]=stair.tread.forward;
            const angle=T.MathUtils.smoothstep(phase(motion||item.clips.at(-1),time),0,1)*Math.PI/3;
            const span=subjects[0].visual.root.position.distanceTo(subjects[1].visual.root.position);
            const radius=4.3+Math.max(0,span-1.25)*.95;
            offset.set(-dz,0,dx).applyAxisAngle(new T.Vector3(0,1,0),angle-Math.PI/3);
            offset.multiplyScalar(radius);offset.y=radius*.81;
          }
        }
        target.copy(centre);position.copy(centre).add(offset);
      }
    }
  }else if(motion?.kind==='camera'){
    const u=T.MathUtils.smoothstep(phase(motion,time),0,1);
    const offset=position.clone().sub(target);
    if(motion.mode==='overhead')overheadOffset(offset);
    if(motion.mode==='orbit')offset.applyAxisAngle(new T.Vector3(0,1,0),u*Math.PI/3);
    if(motion.mode==='push'||motion.mode==='pull')offset.multiplyScalar(1+(motion.mode==='push'?-.35:.5)*u);
    if(motion.mode==='slide')offset.addScaledVector(new T.Vector3(offset.z,0,-offset.x).normalize(),1.5*u);
    position.copy(target).add(offset);
  }
  const rail=railPosition(item,time);
  if(rail)position.fromArray(rail);
  return {position,target,focal,roll,rotation:item.rotation,manual:!actionCamera&&!item.shotPlan&&item.manualRotation&&!person&&!motion};
}
function plainScene(){return {...data,items:data.items.map(({visual,tag,...item})=>structuredClone(item))};}
function recoverSafeScene(){
 const existing=new Map(data.items.map(i=>[i.id,i]));
 for(const item of data.items)if(!safeScene.items.some(i=>i.id===item.id)){if(['model','block'].includes(item.kind))dispose(item.visual.root);
  scene.remove(item.visual.root);item.tag?.remove();}
 data={...safeScene,items:safeScene.items.map(saved=>{const old=existing.get(saved.id);if(old){const {visual,tag}=old;return {...structuredClone(saved),visual,tag};}const item=structuredClone(saved);mount(item);return item;})};
 if(!get(currentId))currentId=data.items[0].id;
 time=safeTime;playing=false;iconButton($('play'),'play','播放');updateScene();
 handle.position.copy(active().visual.root.position);
 if(active().type==='actor'&&gizmoMode==='rotate')handle.position.y+=(active().visual.height||1.75)*(active().scale?.[1]||1)*.5;
 handle.rotation.set(...anglesOf(active()).map(T.MathUtils.degToRad));handle.scale.fromArray(active().scale||[1,1,1]);
 if(!transform.dragging&&!jointDrag)lists();
 localStorage.setItem(key,serialize());
}
function enforceCollisions(intermediate=false){
 if(checkingCollision||!allModelsReady())return true;
 checkingCollision=true;
 try{
  const checkStage=playing||transform.dragging||jointDrag||!safeShapes||time!==safeTime||
    data.items.some(i=>i.type==='actor'&&(i.visual.supportY??i.visual.root.position.y)<0);
  const backdrop=checkStage?scene.children.find(n=>n.userData.backdrop):null;
  const result=sceneCollision(data.items,safeShapes,backdrop);
  if(result.hit){
   const reason=time.toFixed(2)+' 秒 · '+result.hit.message;
   finishPreview('预演中断，'+reason);
   blockedUntil=performance.now()+2500;
   collisionBlocked=true;
   if(safeScene){recoverSafeScene();collisionBlocked=false;}
   else if(playing)seek(time);
   $('collision-state').textContent='已阻挡：'+reason;$('collision-state').dataset.state='blocked';
   setStatus((safeScene?'已退回安全位置。':'请调整起始站位。')+reason);
   if(recorder?.state==='recording'){recorder.interrupted=true;recorder.stop();}
   return false;
  }
  collisionBlocked=false;if(!intermediate||!safeScene)safeScene=plainScene();safeShapes=result.groups;safeTime=time;
  if(performance.now()>blockedUntil)$('collision-state').dataset.state='ready';
  return true;
 }finally{checkingCollision=false;}
}
function select(id) {
  if (!get(id)) return;
  stage.classList.remove('idle');
  currentId=id;
  $('edit-joints').hidden=active().type!=='actor';
  $('details').textContent=active().type==='camera'?'镜头':'属性';
  document.querySelector('[data-tab=motion]').hidden=active().type==='prop';
  if(active().type==='prop'&&inspectorTab==='motion')setInspector('properties');
  const item=active();
  if (item.type==='camera') { data.camera=item.id; cameraTree.mark(item.id); }
  for (const button of $('objects').children) button.ariaPressed=String(button.dataset.id===id);
  $('selected-title').textContent={actor:'角色',camera:'机位',prop:'道具'}[item.type];
  $('name-label').textContent=item.type==='actor'?'角色名':'名称';
  $('name').disabled=$('reference').disabled=!!item.locked;
  $('cast-tools').hidden=item.type!=='actor';
  $('reference').value=item.reference||'';
  $('name').value=item.name; $('note').value=item.note||''; $('note').parentElement.hidden=item.type==='prop';
  const shownPosition=item.type==='camera'?(railPosition(item,time)||cameraValue(item,time).pos):item.type==='actor'?actorFrame(item).value.point:item.pos;
  shownPosition.forEach((value,i)=>$( ['x','y','z'][i]).value=value.toFixed(2));
  $('actor-tools').hidden=item.type!=='actor';
  $('camera-tools').hidden=item.type!=='camera';
  $('motion-tools').hidden=item.type==='prop';
  $('prop-tools').hidden=item.type!=='prop';
  if (item.type==='actor') {
    $('actor-age').value=item.bodyType||'male'; $('pose').value=item.pose; $('joint-angle').value=item.joints[$('joint').value]||0;
  }
  if (item.type==='camera') {
    $('focal').value=cameraValue(item,time).focal; $('focal-label').textContent=Math.round(cameraValue(item,time).focal)+' mm';
    $('look-at').value=item.aim;
    $('stabilization').value=String(item.stabilization||0);
    $('stabilization').disabled=!!item.locked;
    $('edit-plan').hidden=!item.clips?.some(c=>c.kind==='camera');
  }
  if (item.type==='prop') {
    $('door').hidden=item.kind!=='car'; $('door').textContent=item.open?'关闭车门':'打开车门';
    $('use-prop').hidden=!['chair','bed','car'].includes(item.kind);
    $('use-prop').textContent=item.kind==='bed'?'让最近的角色躺下':item.kind==='car'?'最近角色上下车':'让最近的角色坐下';
  }
  $('begin').value=item.begin; $('seconds').value=item.seconds; $('clear-route').disabled=!item.path.length;
  $('draw-route').hidden=item.type!=='actor';
  $('begin').closest('.coordinates').hidden=item.type==='camera';
  $('draw-route').nextElementSibling.textContent=item.type==='camera'?'右键机位 → 编辑路径，可调整节点、曲线和时长。':'按住地面画路线，松开可续画，点完成保存。';
  $('pencil').title=item.type==='camera'?'画笔仅用于人物，右键机位编辑路径':'为当前人物画路径';
  handle.position.fromArray(shownPosition);
  const actorTurn=item.type==='actor'&&gizmoMode==='rotate';
  transform.showX=transform.showY=transform.showZ=true;
  if(actorTurn)handle.position.y+=(item.visual.height||1.75)*(item.scale?.[1]||1)*.5;
  const angles=anglesOf(item);
  handle.rotation.set(...angles.map(T.MathUtils.degToRad),item.type==='actor'?'YXZ':'XYZ');
  handle.scale.fromArray(item.scale||[1,1,1]);
  for(const [i,axis] of ['x','y','z'].entries()){$('r'+axis).value=angles[i].toFixed(1);$('s'+axis).value=(item.scale||[1,1,1])[i].toFixed(2);}
  $('uniform-scale').value=item.scale?.[0]||1;$('actor-color').value=item.color||'#4f8ef7';
  document.querySelector('[data-tab=pose]').disabled=item.type!=='actor';
  if(item.type!=='actor'&&inspectorTab==='pose')setInspector('properties');
  syncPose();
  for(const control of document.querySelectorAll('#properties-tab input,#pose-tab button,#pose-tab input,#motion-tab button,#motion-tab input'))control.disabled=!!item.locked;
  if (!cameraMode && !routeDraft && !item.attached && !item.locked && !playing && inspectorTab!=='pose') transform.attach(handle); else transform.detach();
  drawPath();
}
function orderedItems(){
  const rank=new Map((data.rowOrder||[]).map((id,index)=>[id,index]));
  return [...data.items].sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity));
}
function sortGrip(item,row,container){
  row.dataset.rowId=item.id;
  const grip=document.createElement('span');
  grip.className='sort-grip';grip.textContent='⠿';grip.title='按住上下拖动排序';
  grip.onclick=e=>e.stopPropagation();
  grip.onpointerdown=e=>{
    if(e.button!==0||recorder||routeDraft)return;
    e.stopPropagation();e.preventDefault();grip.setPointerCapture(e.pointerId);
    const rows=[...container.children].filter(r=>r.dataset.rowId&&!r.hidden);
    const startY=e.clientY;
    let target=null,after=false;
    function clear(){target?.classList.remove('insert-above','insert-below');}
    function locate(y){
      clear();
      target=rows.find(r=>y<=r.getBoundingClientRect().bottom)||rows.at(-1);
      const box=target.getBoundingClientRect();
      after=y>box.top+box.height/2;
      if(target!==row)target.classList.add(after?'insert-below':'insert-above');
    }
    grip.onpointermove=ev=>{
      if(ev.pointerId!==e.pointerId)return;
      const scroller=container.closest('#timeline,.objects');
      if(scroller){const box=scroller.getBoundingClientRect();if(ev.clientY<box.top+24)scroller.scrollTop-=12;else if(ev.clientY>box.bottom-24)scroller.scrollTop+=12;}
      locate(ev.clientY);
    };
    function finish(){clear();grip.onpointermove=grip.onpointerup=grip.onlostpointercapture=null;}
    grip.onlostpointercapture=finish;
    grip.onpointerup=ev=>{
      locate(ev.clientY);finish();
      if(target===row||Math.abs(ev.clientY-startY)<4)return;
      const ids=rows.map(r=>r.dataset.rowId).filter(id=>id!==item.id);
      ids.splice(ids.indexOf(target.dataset.rowId)+Number(after),0,item.id);
      const visible=new Set(ids);let i=0;
      data.rowOrder=orderedItems().map(o=>visible.has(o.id)?ids[i++]:o.id);
      lists();save();
    };
  };
  return grip;
}
function editLayerName(item,row,label){
  if(recorder||routeDraft)return;
  if(item.locked)return setStatus('请先解锁图层再改名');
  select(item.id);
  const input=document.createElement('input');
  input.id='layer-editor';
  input.setAttribute('aria-label','重命名图层');
  input.maxLength=$('name').maxLength;
  input.value=item.name;
  const list=$('objects');
  input.style.left=label.offsetLeft+'px';
  input.style.top=row.offsetTop+'px';
  input.style.height=row.offsetHeight+'px';
  list.append(input);
  let cancelled=false;
  input.onblur=()=>{
    input.remove();
    if(!cancelled&&get(item.id)===item)renameItem(item,input.value);
  };
  input.onkeydown=event=>{
    event.stopPropagation();
    if(event.isComposing||!['Escape','Enter'].includes(event.key))return;
    event.preventDefault();
    cancelled=event.key==='Escape';
    input.blur();
    if(!row.hidden)row.focus();
  };
  input.focus();
  input.select();
}
function prepareRemoval(){
  if(recorder||routeDraft)throw Error('请先结束录制或绘制。');
  if(playing)seek(time);
}
function removeItem(item){
  if(!data.items.includes(item))throw Error('该对象已不在当前工程中。');
  if(item.locked)throw Error('请先解锁「'+item.name+'」。');
  if(item.type==='camera'&&data.items.filter(i=>i.type==='camera').length===1)throw Error('至少保留一个机位。');
  prepareRemoval();
  if(currentId===item.id){transform.detach();selectedClip=null;}
  if(['model','block'].includes(item.kind))dispose(item.visual.root);
  scene.remove(item.visual.root);item.tag?.remove();data.items=data.items.filter(i=>i!==item);for(const i of data.items){if(i.attached===item.id)i.attached=null;if(i.aim===item.id)i.aim='';}
  if(data.camera===item.id)data.camera=data.items.find(i=>i.type==='camera').id;
  if(currentId===item.id)currentId=data.items[0].id;
  lists();save();setStatus('已删除「'+item.name+'」，可撤销。');
 };

function lists() {
  const entries=orderedItems().map(item=>{
    const button=document.createElement('button'); button.dataset.id=item.id;
    const dot=document.createElement('i'); dot.style.setProperty('--dot',{actor:'#88c8ad',camera:'#94b3ff',prop:'#dfb691'}[item.type]);
    const label=document.createElement('span'); label.textContent=item.name;
    label.className='layer-name';
    label.title='双击改名 · F2';
    label.ondblclick=()=>editLayerName(item,button,label);
    button.onkeydown=event=>{
      if(event.key!=='F2'||event.repeat)return;
      event.preventDefault();
      editLayerName(item,button,label);
    };
    const type=document.createElement('small'); type.textContent=item.type==='actor'?(bodyTypes[item.bodyType]||'人物'):item.type==='camera'?'机位':'道具';
    const actions=document.createElement('div');actions.className='object-actions';
    for(const [field,on,off] of [['hidden','◌','◉'],['locked','▣','▫']]){const control=document.createElement('span');control.append(icon(field==='hidden'?(item.hidden?'eyeOff':'eye'):(item.locked?'lock':'unlock')));control.title=field==='hidden'?(item.hidden?'显示':'隐藏'):(item.locked?'解锁':'锁定');control.onclick=e=>{e.stopPropagation();item[field]=!item[field];lists();save();};actions.append(control);}
    const del=document.createElement('span');
    del.textContent='×';del.title='删除'+item.name;del.className='layer-remove';
    del.setAttribute('role','button');del.setAttribute('aria-label',del.title);del.tabIndex=0;
    del.onclick=e=>{e.stopPropagation();try{removeItem(item);}catch(error){setStatus(error.message);}};
    del.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();del.click();}};
    actions.append(del);
    button.append(sortGrip(item,button,$('objects')),dot,label,type,actions);
    button.onclick=()=>{ if(routeDraft) return; select(item.id); save(); };
    return button;
  });
  $('objects').replaceChildren(...entries);
  for(const b of entries)b.hidden=!get(b.dataset.id).name.includes($('search').value);
  editor?.refreshCameras();
  $('look-at').replaceChildren(new Option('固定方向',''),...data.items.filter(i=>i.type==='actor').map(i=>new Option(i.name,i.id)));
  select(currentId); tracks();
}
function switchView(mode,previewId=null) {
  previewCameraId=mode?previewId:null;
  cameraMode=mode;
  stage.classList.toggle('filming',mode);
  $('director').ariaPressed=String(!mode); $('view-camera').ariaPressed=String(mode);
  orbit.enabled=!mode && !routeDraft; transform.enabled=!mode && !routeDraft;
  if(mode){transform.detach();chatPanel?.close();}
  else select(currentId);
}
let routePreview=null;
function finishPreview(result){
  if(!routePreview)return;
  routePreview.resolve(result);routePreview=null;
}
let lastRange=null,previewStart=null,recordEnd=null;
function seek(value) {
  if(playing&&!recorder&&previewStart!=null&&time-previewStart>=.25)lastRange=[previewStart,time];
  previewStart=null;
  finishPreview('已暂停');
  // Scrubbing jumps between independent frames. Validate the destination pose.
  safeShapes=null;
  time=T.MathUtils.clamp(value,0,duration()); playing=false;
  iconButton($('play'),'play','播放');
}
// OrbitControls owns director-view gestures. Keep their frame paused after release.
let navigating=false,spaceTap=false,spaceTimer;
function cancelSpaceTap(){
  spaceTap=false;
  clearTimeout(spaceTimer);
}
window.addEventListener('pointerdown',cancelSpaceTap,true);
window.addEventListener('blur',cancelSpaceTap);

orbit.addEventListener('start',()=>{
  if(cameraMode||recorder||routeDraft)return;
  cancelSpaceTap();
  navigating=true;
  if(playing)seek(time);
});
function endNavigation(){navigating=false;}
orbit.addEventListener('end',endNavigation);
viewport.domElement.addEventListener('pointercancel',endNavigation);
window.addEventListener('blur',endNavigation);
function playTimeline(){
  const cameras=data.items.filter(i=>i.type==='camera'&&!i.hidden&&i.clips?.some(c=>c.cut));
  if(!routeDraft&&!cameraMode&&(cameras.length>1||cameras.some(i=>i.clips.some(c=>c.duelCamera)))){
    switchView(true);
  }
  play();
}
function play() {
  if(routeDraft)return;transform.detach();
  if(time>=duration())seek(0);
  if(!recorder){previewStart=time;lastRange=null;}
  playing=true; iconButton($('play'),'pause','暂停');
}

function editable(item,c){
  if(c.kind==='route')item.routeClips??=routeClips(item);
  const clip=(c.kind==='route'?item.routeClips:item.clips).find(v=>v.id===c.id);
  if(clip.transition)clip.routeAction=false;
  return clip;
}
function overlaps(item,c,start,length){
  const candidates=c.cut?data.items.flatMap(i=>(i.clips||[]).filter(o=>o.cut||i===item)):clipsFor(item);
  return candidates.some(o=>o.kind===c.kind&&o.id!==c.id&&start<o.start+o.length-1e-8&&start+length>o.start+1e-8);
}
function selection(){
  const item=get(selectedClip?.owner);
  return item && !item.locked && clipsFor(item).find(c=>c.id===selectedClip.id);
}
const openSpeed=speedMenu();
function adjustSpeed(event,item,c){
  event.preventDefault();
  event.stopPropagation();
  if(routeDraft||recorder)return;
  if(item.locked)return setStatus('请先解锁'+item.name+'。');
  seek(time);
  selectedClip={id:c.id,owner:item.id};
  tracks();
  openSpeed(event,item,c,partnerFor(data.items,item,c),(speed,paired)=>{
    if(recorder||routeDraft||get(item.id)!==item||selection()?.id!==c.id)throw Error('片段已变动，请重新选择。');
    const progress=time>=c.start&&time<c.start+c.length?(time-c.start)/c.length:0;
    const length=changeSpeed(data.items,item,c,speed,paired);
    seek(c.start+length*progress);
    finishEdit();
    setStatus(c.label+' · '+speed+'× · '+seconds(length)+' 秒，可撤销');
  });
}
function tracks() {
  renderCameraTree();
  renderEvents();
  const range=duration();
  $('seek').max=range;$('total-sec').value=range;
  const selected=selection();
  for(const id of ['clip-sec','clip-color','split-clip','remove-clip'])$(id).disabled=!selected;
  $('clip-sec').value=selected?.length||''; $('clip-color').value=selected?.color||'#896345';
  $('tracks').replaceChildren(...orderedItems().filter(i=>i.type==='actor'||i.type==='camera').map(item=>{
    const track=document.createElement('div');track.className='track';
    if(item.type==='camera'){
      track.dataset.camera=item.id;
      if(item===shot())track.dataset.cameraActive='';
    }
    const name=document.createElement('span');name.textContent=item.name+(item.holdAt!=null?' · 暂停':'');
    const lane=document.createElement('div'); lane.className='lane'; lane.title='点击定位播放时间';
    const stacked=routeClips(item).length && item.clips?.length;
    if(stacked)lane.style.height='44px';
    for(const c of clipsFor(item)){
      const clip=document.createElement('button');
      if(stacked){clip.style.height='20px';clip.style.top=c.kind==='route'?'0':'22px';track.style.height='48px';}
      clip.className='clip';clip.textContent=c.label;clip.title=[c.label,c.frame,c.detail,'拖动调整开始时间'].filter(Boolean).join(' · ');
      if(c.kind==='camera'&&Object.hasOwn(moves,c.mode)){
        const tag=c.duelCamera?'@'+item.name+'@'+c.label+'@'+seconds(c.length)+'s':cameraTag(item.name,c.mode,c.length);
        clip.textContent=(c.duelCamera?c.label:tag)+(lights[c.lighting]?' · '+lights[c.lighting][0]:'');
        clip.title=c.duelCamera?tag:tag+' · '+clip.title;clip.setAttribute('aria-label',c.duelCamera?c.label:tag);
        if(c.joinStyle){
          const join=joins[c.joinStyle][0]+' · ';
          clip.title=join+clip.title;clip.textContent=join+clip.textContent;
        }
      }
      const rate=speedOf(c);
      if(rate!==1){
        const badge=document.createElement('span');
        badge.className='speed-label';badge.textContent=rate+'×';
        clip.prepend(badge);
      }
      clip.title+=' · '+rate+'× · 右键调速';
      clip.oncontextmenu=e=>adjustSpeed(e,item,c);
      clip.style.left=c.start/range*100+'%';clip.style.width=c.length/range*100+'%';clip.style.backgroundColor=c.color;
      clip.classList.toggle('chosen',selectedClip?.id===c.id && selectedClip.owner===item.id);
      lane.append(clip);
      clip.onpointerdown=e=>{
        if(item.locked||recorder||e.button!==0)return;
        e.stopPropagation();clip.setPointerCapture(e.pointerId);seek(time);
        const origin=e.clientX,initial=c.start;
        let next=initial;
        clip.onpointermove=ev=>{
          next=Math.max(0,Math.round((initial+(ev.clientX-origin)/lane.clientWidth*range)*10)/10);
          clip.style.left=next/range*100+'%';
        };
        clip.onpointerup=ev=>{
          clip.onpointermove=clip.onpointerup=null;
          if(Math.abs(ev.clientX-origin)>=4&&next!==initial){
            if(!overlaps(item,c,next,c.length))editable(item,c).start=next;
            else setStatus(c.cut?'不能和其他切换片段重叠。':'同一轨道的片段不能重叠。');
          }
          selectedClip={id:c.id,owner:item.id};
          if(Math.abs(ev.clientX-origin)<4)seek(Math.max(c.start,Math.min(c.start+c.length,(ev.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*range)));
          select(item.id);tracks();save();
        };
        clip.onpointercancel=()=>tracks();
      };
      clip.onclick=e=>e.stopPropagation();
    }
    for(const k of item.keys||[]){const node=document.createElement('i');node.className='key';node.style.left=k.time/range*100+'%';lane.append(node);}
    const cursor=document.createElement('i');cursor.className='cursor';lane.append(cursor);
    lane.onclick=event=>{if(routeDraft)return;seek((event.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*range);select(item.id);};
    name.prepend(sortGrip(item,track,$('tracks')));track.append(name,lane);return track;
  }));
}
function finishEdit(){tracks();save();}
function planActors(shots,intro,cuts,conflicts,appendAt=null){
  const actors=data.items.filter(item=>item.type==='actor');
  const start=appendAt==null?actors:actors.map(a=>{
    const {value,directed}=actorFrame(a,appendAt);
    if(directed?.duel)value.point=duelPoint(value.point,directed.transition.yaw,directed.strike,duelPhase(directed,phase(directed,appendAt)),a.scale?.[1]);
    return {...a,pos:[...value.point],yaw:value.yaw,path:[],routeClips:[],clips:[]};
  });
  let cast=stagePerformance(start,shots,intro,data.backdrop);
  if(cast.size===2&&[...cast.values()].every(p=>p.clips[0]?.strike))approachDuel(cast,shots,supportHeight(scene.children.find(n=>n.userData.backdrop)));
  if(appendAt!=null)cast=new Map([...cast].map(([a,p])=>[get(a.id),p]));
  for(const [index,cut] of cuts.entries()){
    if(isFraming(cut.mode)){
      const camera=get(shots[index].cameraId);
      cut.followCast=frameCast(cut.mode,data.items,[cut.frame,cut.detail,intro].filter(Boolean).join(' '),camera?.aim);
      continue;
    }
    const follow=[...cast].filter(([,p])=>[...p.clips,...(p.routeClips||[])].some(c=>
      (c.strike||c.motion)&&c.start<cut.start+cut.length&&c.start+c.length>cut.start)).map(([actor])=>actor.id);
    delete cut.followCast;
    if(follow.length&&['orbit','overhead'].includes(cut.mode))cut.followCast=follow;
  }
  for(const [actor,patch] of cast){
    if(appendAt!=null){appendPerformance(actor,patch);continue;}
    const {clips,removed,replacesRoute}=mergePerformance(actor,patch);
    const affected=[replacesRoute&&'原路线',removed&&removed+' 段动作',actor.holdAt!=null&&'暂停点'].filter(Boolean);
    if(affected.length)conflicts.push(actor.name+'（'+affected.join('、')+'）');
    patch.clips=clips;
  }
  return cast;
}
function commitActors(cast){
  for(const [actor,patch] of cast){
    delete actor.holdAt;
    delete actor.headingOffset;
    if(patch.path){delete actor.drawnPath;}
    Object.assign(actor,patch);
  }
}
function updateShots(shots,playhead,dialogue=false){
  if(routeDraft||recorder)throw Error('请先结束录制或画线。');
  // A linked prompt edits an existing camera cut. Validate the acting tracks
  // against the resulting times before committing either side of the edit.
  const bindings=dialogue?[]:shots.map(s=>{
    if(!isFraming(s.movement)||s.transferOnly)return;
    const old=get(s.source?.cameraId)?.clips?.find(c=>c.id===s.source.id);
    return frameCast(s.movement,data.items,[s.frame||old?.frame,s.detail||old?.detail].join(' '),get(s.cameraId)?.aim);
  });
  const staged=dialogue?data.items.filter(i=>i.type==='camera').map(i=>({...i,clips:structuredClone(i.clips)})):data.items;
  const edits=editShots(staged,shots);
  bindings.forEach((ids,i)=>{if(ids)edits[i].clip.followCast=ids;});
  if(dialogue){
    const conflicts=[];
    const cuts=edits.map(e=>e.clip);
    const frames=cuts.map((c,i)=>({cameraId:edits[i].target.id,frame:c.frame,detail:c.detail,start:c.start,end:c.start+c.length}));
    const cast=planActors(frames,'',cuts,conflicts);
    for(const {target,clip} of edits){
      if(clip.duelCamera)continue;
      const expanded=duelCuts(clip,cast);
      if(expanded.length>1)target.clips.splice(target.clips.indexOf(clip),1,...expanded);
    }
    if(conflicts.length&&!confirm('将替换已有动作：'+conflicts.join('、')+'。继续写入？可撤销。'))throw Error('已取消，原片段已保留。');
    for(const item of staged){
      const camera=get(item.id);
      camera.clips=item.clips;
      camera.shotPlan=item.shotPlan;
      camera.shotIntro=item.shotIntro;
    }
    commitActors(cast);
    safeShapes=null;
  }
  const {target,clip}=edits[0];
  selectedClip={owner:target.id,id:clip.id};
  select(target.id);seek(playhead??clip.start);finishEdit();
  return edits.map(({target,clip})=>cameraTag(target.name,clip.mode,clip.length)+'  '+clip.start+'–'+seconds(clip.start+clip.length)+' 秒').join('\n');
}
function addTimedClip(kind,length=2,mode){
  const item=active();if(item.locked)return;
  const existing=kind==='camera'?data.items.flatMap(i=>(i.clips||[]).filter(c=>c.cut||i===item)):item.clips||[];
  const start=Math.max(time,...existing.map(c=>c.start+c.length));
  const c={id:crypto.randomUUID(),kind,start,length,from:0,to:1};
  if(kind==='pose'){
    c.pose=Object.fromEntries(['pose','jointAxes','joints','boneOverrides'].map(k=>[k,structuredClone(item[k])]));
    c.label=poseNames[item.pose]+'动作';c.color='#466880';
    item.pose='stand';item.joints={};item.jointAxes={};item.boneOverrides={};
  }else{
    c.mode=mode||$('cam-move').value;c.label=moves[c.mode][0];c.color='#655987';
    if(isFraming(c.mode)){
      try{c.followCast=frameCast(c.mode,data.items,'',item.aim);}
      catch(error){return setStatus(error.message);}
    }
    c.cut=true;item.shotPlan||='时间轴运镜';$('edit-plan').hidden=false;
  }
  (item.clips??=[]).push(c);selectedClip={owner:item.id,id:c.id};seek(start);$('timeline').hidden=false;finishEdit();
}
$('animate-pose').onclick=()=>addTimedClip('pose');
$('add-shot').onclick=()=>addTimedClip('camera');
$('total-sec').onchange=e=>{data.totalSeconds=Math.max(.2,e.target.valueAsNumber||6);finishEdit();seek(Math.min(time,duration()));};
$('clip-sec').onchange=e=>resizeClip(get(selectedClip?.owner),selection(),e.target.valueAsNumber);
function resizeClip(item,c,n){
  if(c?.kind==='camera'&&item.shotPlan&&Number.isFinite(n)&&n>=.2){
    const sequence=c.cut?cameraSequence(data.items,item):[];
    const clips=c.cut?sequence.map(v=>v.clip):item.clips.filter(v=>v.kind==='camera').sort((a,b)=>a.start-b.start);
    const rows=clips.map(v=>({start:v.start,end:v.start+v.length}));
    retime(rows,clips.findIndex(v=>v.id===c.id),n);
    if(sequence.some(({item,clip},i)=>rows[i].start!==clip.start&&item.locked)){
      setStatus('后续机位已锁定，请先解锁。');tracks();return;
    }
    if(sequence.some(({item},i)=>item.clips.some(o=>!o.cut&&o.kind==='camera'&&rows[i].start<o.start+o.length-1e-8&&rows[i].end>o.start+1e-8))){
      setStatus('后续片段会覆盖已有运镜。');tracks();return;
    }
    delete c.normalLength;
    clips.forEach((clip,i)=>{clip.start=rows[i].start;clip.length=seconds(rows[i].end-rows[i].start);});
    seek(time);
  }else if(c&&Number.isFinite(n)&&n>=.2&&!overlaps(item,c,c.start,n)){const target=editable(item,c);target.length=n;delete target.normalLength;}
  else setStatus('片段至少 0.2 秒，不能覆盖同轨片段。');
  finishEdit();
}
$('clip-color').onchange=e=>{const c=selection();if(c)editable(get(selectedClip.owner),c).color=e.target.value;finishEdit();};
$('split-clip').onclick=()=>{
  const c=selection();if(!c)return;
  const n=time-c.start;if(n<.2||c.length-n<.2){setStatus('把播放头移到片段中间，两侧至少保留 0.2 秒。');return;}
  const item=get(selectedClip.owner),left=editable(item,c),middle=phase(c,time);
  const right={...structuredClone(left),id:crypto.randomUUID(),start:time,length:c.length-n,from:middle};
  splitSpeed(left,right);
  left.length=n;left.to=middle;(c.kind==='route'?item.routeClips:item.clips).push(right);
  selectedClip.id=right.id;finishEdit();
};
$('remove-clip').onclick=()=>{
  const c=selection();if(!c)return;const item=get(selectedClip.owner);
  if(c.kind==='route'){item.routeClips=routeClips(item).filter(o=>o.id!==c.id);if(!item.routeClips.length){item.path=[];delete item.drawnPath;delete item.pathHandles;}}
  else item.clips=item.clips.filter(o=>o.id!==c.id);
  if(item.type==='camera'&&!item.clips?.length){
    delete item.shotPlan;delete item.shotIntro;$('edit-plan').hidden=true;
  }
  selectedClip=null;finishEdit();
};
function setStabilization(item,level){
  if(!item||item.type!=='camera'||item.locked||recorder)return;
  item.stabilization=level;
  if(item===active())$('stabilization').value=String(level);
  cameraTree.refresh(item);save();
  setStatus(item.name+' · '+['防抖已关闭','标准防抖','强防抖'][level]);
}
function cameraMenu(event,item){
  event.preventDefault();
  if(recorder||routeDraft)return;
  if(item.locked||item.hidden)return setStatus('请先显示并解锁该机位');
  const menu=$('context-menu');
  menu.replaceChildren();
  const add=(name,run)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=name;
    b.onclick=()=>{menu.hidden=true;if(get(item.id)===item)run();};
    menu.append(b);
  };
  add('编辑路径',()=>openCameraPath(item));
  for(const [i,name] of ['关闭防抖','标准防抖','强防抖'].entries())
    add(name+((item.stabilization||0)===i?'　✓':''),()=>setStabilization(item,i));
  if(item.path.length>1)add('删除路径',()=>{
    select(item.id);$('clear-route').click();renderCameraTree();
  });
  menu.hidden=false;
  menu.style.left=Math.max(0,Math.min(event.clientX,innerWidth-menu.offsetWidth))+'px';
  menu.style.top=Math.max(0,Math.min(event.clientY,innerHeight-menu.offsetHeight))+'px';
}
function openCameraPath(item){
  seek(time);
  const originalPath=item.path,originalHandles=item.pathHandles;
  const clip=liveClip(item,time)||item.clips?.find(c=>c.kind==='camera'&&c.start>=time)||item.clips?.at(-1);
  const timings=routeClips(item).slice().sort((a,b)=>a.start-b.start);
  const first=timings[0],last=timings.at(-1);
  let begin=first?.start??clip?.start??item.keys[0]?.time??item.begin;
  let seconds=last?last.start+last.length-begin:clip?.length||(item.keys.at(-1)?.time-begin)||item.seconds;
  let points=structuredClone(item.path),note='';
  if(!points.length){
    if(clip||item.keys.length>1){
      try{
        const count=6;
        for(let i=0;i<=count;i++){
          const t=begin+(seconds-.00001)*i/count;
          updateActors(true,t);
          points.push(cameraPose(item,t).position.toArray());
        }
      }finally{updateActors(false,time);}
      note='已取样现有运镜。保存后，这段时间的位置由路径控制，原有焦距和朝向保留。';
    }
    const start=points[0]||[...item.pos];
    if(!points.some(p=>Math.hypot(...p.map((v,i)=>v-start[i]))>.01)){
      points=[start,[start[0]+2,start[1],start[2]]];
      note='已从当前机位向右预设 2 米，可拖动终点改变方向。';
    }
  }
  const landmarks=data.items.filter(a=>a!==item&&!a.hidden).map(a=>({
    name:a.name,p:a.visual.root.position.toArray(),color:a.type==='actor'?a.color:'#aebdd3'
  }));
  // Use a separate drawing surface. Neither the editor map nor its overlays enter the film.
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.toneMapping=viewport.toneMapping;renderer.toneMappingExposure=viewport.toneMappingExposure;
  function draw(canvas,camera){
    const helpers=[grid,pathGuide,transform.getHelper(),...data.items.filter(a=>a.type==='camera').map(a=>a.visual.root)];
    const visibility=helpers.map(n=>n.visible),fog=scene.fog;
    try{
      helpers.forEach(n=>n.visible=false);
      if(camera.isOrthographicCamera)scene.fog=null;
      renderer.setSize(canvas.width,canvas.height,false);
      renderer.render(scene,camera);
      canvas.getContext('2d').drawImage(renderer.domElement,0,0);
    }finally{
      scene.fog=fog;helpers.forEach((n,i)=>n.visible=visibility[i]);
    }
  }
  function pathData(draft){
    const {begin,seconds,points:path,handles:pathHandles,stabilization}=draft;
    const routed={...item,begin,seconds,path,pathHandles,stabilization};
    if(item.routeClips?.length&&timings.length){
      const scale=seconds/(last.start+last.length-first.start);
      routed.routeClips=timings.map(c=>({...c,start:begin+(c.start-first.start)*scale,length:c.length*scale}));
    }else delete routed.routeClips;
    return routed;
  }
  editCameraPath({
    name:item.name,points,handles:structuredClone(item.pathHandles),begin,seconds,note,landmarks,
    stabilization:item.stabilization??1,aspect:filmCamera.aspect,
    map(canvas,center,axis,scale){
      const w=canvas.width/scale/2,h=canvas.height/scale/2;
      // Cut away the ceiling or the nearest wall in elevation views.
      const camera=new T.OrthographicCamera(-w,w,h,-h,299,1000);
      const target=new T.Vector3(...center);
      camera.position.copy(target);
      if(axis===0){camera.position.y+=300;camera.up.set(0,0,-1);}
      else if(axis===1)camera.position.z+=300;
      else camera.position.x-=300;
      camera.lookAt(target);draw(canvas,camera);
    },
    preview(canvas,draft,u){
      const t=draft.begin+Math.max(0,draft.seconds-.00001)*u;
      const routed=pathData(draft);
      try{
        updateActors(false,t);
        const pose=resolvedPose(routed,t);
        const camera=new T.PerspectiveCamera(40,filmCamera.aspect,.05,500);
        camera.position.copy(pose.position);camera.setFocalLength(pose.focal);camera.lookAt(pose.target);
        if(pose.roll)camera.rotateZ(pose.roll);
        if(pose.manual)camera.rotation.set(...item.rotation.map(T.MathUtils.degToRad));
        draw(canvas,camera);
        return pose.position.toArray();
      }finally{updateActors(false,time);}
    },
    finish(draft){
      renderer.dispose();renderer.forceContextLoss();
      if(!draft)return;
      if(get(item.id)!==item||item.locked||item.path!==originalPath||item.pathHandles!==originalHandles)return setStatus('原机位已更改，未覆盖现有路径。');
      if(draft.remove){
        item.path=[];delete item.pathHandles;delete item.routeClips;
      }else{
        const next=pathData(draft);
        item.path=next.path;item.pathHandles=next.pathHandles;
        item.begin=next.begin;item.seconds=next.seconds;item.stabilization=next.stabilization;
        if(next.routeClips)item.routeClips=next.routeClips;else delete item.routeClips;
      }
      selectedClip=null;seek(item.begin);select(item.id);tracks();renderCameraTree();save();
      setStatus(item.name+(draft.remove?' · 已删除路径，可撤销':' · 路径已保存，切到机位视角可预演'));
    },canRemove:originalPath.length>1
  });
}
function drawPath() {
  for (const node of [...pathGuide.children]) { pathGuide.remove(node);node.geometry.dispose();node.material.dispose(); }
  const item=active(), draft=routeDraft?.points || item.path;
  const color=routeDraft?.color||routeColor(item);
  $('resume-motion').hidden=item.holdAt==null;
  $('resume-motion').disabled=!!item.locked;
  $('edit-route').hidden=item.path.length<2||item.type!=='actor';
  const camera=item.type==='camera';
  syncPins(camera?[]:draft,color);
  const points=(cameraRail(item)?.samples||draft).map(p=>new T.Vector3(p[0],camera?p[1]:.026,p[2]));
  if(points.length>1) pathGuide.add(new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color})));
  for(const point of points.filter((_,i)=>i===0||i===points.length-1)){
    const marker=new T.Mesh(new T.RingGeometry(.07,.125,24),new T.MeshBasicMaterial({color,side:T.DoubleSide,depthTest:true}));
    marker.userData.endpoint=true;marker.rotation.x=-Math.PI/2;marker.position.copy(point);pathGuide.add(marker);
  }
}
const routeColor=item=>item.routeColor||(item.type==='actor'?'#ff569f':'#59baff');
let dragPin=null;
function syncPins(points,color){
  const layer=$('route-pins');
  layer.style.setProperty('--ink',color);
  const last=points.length-1, segments=routeDraft?Math.min(8,last):1;
  const key=[last,segments,!!routeDraft].join('/');
  if(layer.dataset.key===key)return;
  layer.dataset.key=key;
  layer.replaceChildren();
  if(last<1)return;
  for(let n=0;n<=segments;n++){
    const index=Math.round(n*last/segments);
    const pin=document.createElement('button');
    pin.dataset.index=index;
    pin.textContent=n===0?'起':n===segments?'终':'';
    pin.title=routeDraft?'拖动调整路线':'编辑路线';
    pin.onpointerdown=e=>{
      e.stopPropagation();
      if(!routeDraft||e.button!==0||routeDraft.pointer!=null||dragPin)return;
      const origin=groundHit(e);
      if(!origin)return;
      dragPin={index,origin,id:e.pointerId,points:routeDraft.points};
      pin.setPointerCapture(e.pointerId);
    };
    pin.onclick=e=>{e.stopPropagation();if(!routeDraft)beginRoute();};
    pin.onpointermove=e=>{
      if(!dragPin||dragPin.id!==e.pointerId||!routeDraft)return;
      const hit=groundHit(e);
      if(!hit)return;
      const {origin,points:base}=dragPin;
      if(routeDraft.points===base)rememberRoute();
      const delta=hit.sub(origin);
      routeDraft.points=base.map(([x,y,z],i)=>{
        const weight=Math.max(0,1-Math.abs(i-index)/Math.max(1,last/segments));
        return [x+delta.x*weight,y,z+delta.z*weight];
      });
      draftUi();
    };
    pin.onlostpointercapture=()=>{dragPin=null;};
    layer.append(pin);
  }
}
function positionPins(){
  const layer=$('route-pins');
  layer.hidden=cameraMode||playing||!!recorder||active().hidden;
  if(layer.hidden)return;
  const points=routeDraft?.points||active().path;
  for(const pin of layer.children){
    const point=points[pin.dataset.index];
    if(!point){pin.hidden=true;continue;}
    const v=new T.Vector3(point[0],.026,point[2]).project(sceneCamera);
    pin.hidden=Math.abs(v.z)>1;
    pin.style.left=(50+50*v.x)+'%';
    pin.style.top=(50-50*v.y)+'%';
  }
}
function rememberRoute(){
  const {points,color,strokes,fresh}=routeDraft;
  strokes.push({points:points.slice(),color,fresh});
  if(strokes.length>40)strokes.shift();
}
function draftUi() {
  const count=routeDraft?.points.length ?? 0;
  for(const panel of document.querySelectorAll('header,.rail,.transport,#timeline,.view-switch,.view-tools'))panel.inert=!!routeDraft;
  if(routeDraft)chatPanel?.close();
  stage.classList.toggle('drawing-route',!!routeDraft); $('route-tools').hidden=!routeDraft;
  if(routeDraft){
    $('route-hint').textContent=active().name+' · '+(count>1?'拖点调整，空白处续画':'按住地面画路线');
    $('undo-point').disabled=!routeDraft.strokes.length;
    $('finish-route').disabled=$('reverse-route').disabled=count<2;
    $('redraw').disabled=!count;
    $('delete-route').hidden=!active().path.length;
    $('route-color').value=routeDraft.color;
  }
  drawPath();
}
function beginRoute() {
  const item=active();
  if(item.locked)return setStatus('请先在图层中解锁当前对象');
  if(item.type!=='actor')return setStatus('画笔仅用于人物。请右键机位，选择「编辑路径」。');
  if(routeDraft)return;
  closeInspector();
  showPanel(null);
  seek(0);switchView(false);
  routeDraft={id:item.id,points:structuredClone(item.path),color:routeColor(item),fresh:!item.path.length,strokes:[]};
  orbit.enabled=transform.enabled=false;transform.detach();draftUi();
}
function endRoute(commit) {
  if (!routeDraft) return;
  const {id,points,color,fresh}=routeDraft;
  routeDraft=dragPin=null;
  if(commit&&points.length>=2){
    const item=get(id);
    if(fresh){delete item.routeClips;delete item.headingOffset;}
    else if(!item.routeClips?.length)delete item.routeClips;
    if(color!==routeColor(item))for(const clip of item.routeClips||[])clip.color=color;
    item.routeColor=color;
    if(fresh||JSON.stringify(points)!==JSON.stringify(item.path)){
      delete item.holdAt;delete item.drawnPath;
      item.path=points;
      item.pos=[...points[0]];
      if(item.type==='actor'){if(!['walk','run'].includes(item.pose))item.pose='stand';item.attached=null;}
    }
    setStatus('路线已更新，可撤销');
    safeShapes=null;selectedClip=null;tracks();save();
  }
  transform.enabled=orbit.enabled=true;select(id);draftUi();
}
$('resume-motion').onclick=()=>{
  const item=active();
  if(item.locked)return;
  seek(time);delete item.holdAt;select(item.id);tracks();save();
};
$('edit-route').onclick=$('draw-route').onclick=beginRoute;
$('undo-point').onclick=()=>{const prior=routeDraft.strokes.pop();if(prior){Object.assign(routeDraft,prior);draftUi();}};
$('route-color').oninput=e=>{rememberRoute();routeDraft.color=e.target.value;draftUi();};
$('redraw').onclick=()=>{rememberRoute();routeDraft.points=[];routeDraft.fresh=true;draftUi();};
$('reverse-route').onclick=()=>{
  rememberRoute();
  routeDraft.points.reverse();draftUi();
};
$('finish-route').onclick=()=>endRoute(true);
$('cancel-route').onclick=()=>endRoute(false);
$('delete-route').onclick=$('clear-route').onclick=()=>{
  if(active().locked)return setStatus('请先解锁');
  if(routeDraft)endRoute(false);
  const item=active();
  item.path=[];delete item.holdAt;delete item.routeClips;delete item.drawnPath;delete item.pathHandles;
  selectedClip=null;select(currentId);tracks();save();setStatus('已删除路线，保留动作。可撤销');
};
const surface=viewport.domElement;
function groundHit(event){
  const box=surface.getBoundingClientRect();
  raycaster.setFromCamera(new T.Vector2(2*(event.clientX-box.left)/box.width-1,1-2*(event.clientY-box.top)/box.height),sceneCamera);
  const hit=raycaster.ray.intersectPlane(floorPlane,new T.Vector3());
  if(!hit||Math.abs(hit.x)>20||Math.abs(hit.z)>20)return;
  return hit;
}
function markGround(event,minDistance){
  const hit=groundHit(event);
  if(!hit)return;
  const last=routeDraft.points.at(-1);
  if(last&&Math.hypot(hit.x-last[0],hit.z-last[2])<minDistance)return;
  routeDraft.points.push([hit.x,get(routeDraft.id).pos[1],hit.z]);
  draftUi();
}
surface.addEventListener('pointerdown',event=>{
  if(!routeDraft||dragPin||event.button!==0||routeDraft.pointer!=null)return;
  routeDraft.pointer=event.pointerId;
  rememberRoute();
  if(!routeDraft.points.length&&active().type==='actor')routeDraft.points.push([...active().pos]);
  surface.setPointerCapture(event.pointerId);
  markGround(event,.01);
});
surface.addEventListener('pointermove',event=>{
  if(routeDraft?.pointer===event.pointerId)markGround(event,.07);
});
surface.addEventListener('pointerup',event=>{
  if(routeDraft?.pointer!==event.pointerId)return;
  markGround(event,.01);
  const first=routeDraft.strokes.at(-1)?.points.length;
  if(first===routeDraft.points.length)routeDraft.strokes.pop();
  else {
    const points=routeDraft.points;
    routeDraft.points=points.map((p,i)=>i<=first||i===points.length-1?p:p.map((v,j)=>(points[i-1][j]+2*v+points[i+1][j])/4));
    draftUi();
  }
  delete routeDraft.pointer;
});
surface.addEventListener('lostpointercapture',event=>{
  if(routeDraft?.pointer===event.pointerId)delete routeDraft.pointer;
});
stage.addEventListener('pointerup',event=>{
  if (routeDraft||cameraMode||recorder||jointDrag||event.button!==0||transform.axis||event.target.closest('button,#dialogue,#command,#route-tools,#context-menu')||pointerTravel>5) return;
  const box=stage.getBoundingClientRect();
  raycaster.setFromCamera(new T.Vector2((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2),sceneCamera);
  const hit=raycaster.intersectObjects(data.items.filter(item=>!item.hidden&&!item.locked).map(item=>item.visual.root),true)[0];
  if(hit){
    let mesh=hit.object;while(mesh&&!mesh.userData.entity)mesh=mesh.parent;
    if(mesh){
      select(mesh.userData.entity);
      stage.classList.remove('idle');
      if(active().type==='camera')openDetails();
    }
  }else if(event.target===surface){
    closeInspector();
    transform.detach();
    stage.classList.add('idle');
  }
});
window.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&routeDraft)endRoute(false);
});
function move(item,next) {
  const origin=item.type==='actor'?actorFrame(item).value.point:railPosition(item,time)||item.pos;
  const delta=next.map((n,i)=>n-origin[i]); item.pos=item.pos.map((n,i)=>n+delta[i]);
  for(const key of ["path","drawnPath"])if(item[key])item[key]=item[key].map(p=>p.map((n,i)=>n+delta[i]));
  if(item.type==='camera'&&item.keys.length&&!item.pathHandles){
    const previous=item.keys.find(k=>Math.abs(k.time-time)<.02);
    if(previous)previous.pos=[...next];
    else item.keys.push({time,pos:[...next],focal:item.focal});
    item.keys.sort((a,b)=>a.time-b.time);
  }
}
transform.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value; if(e.value){finishPreview('已暂停');playing=false;iconButton($('play'),'play','播放');}else{ select(currentId); tracks();save(); }});
transform.addEventListener('objectChange',()=>{if(transform.dragging){const item=active();if(gizmoMode==='translate')move(item,handle.position.toArray());else if(gizmoMode==='rotate'){setAngles(item,[handle.rotation.x,handle.rotation.y,handle.rotation.z].map(T.MathUtils.radToDeg));}else if(item.type==='actor'){
 const axis=({X:'x',Y:'y',Z:'z'})[transform.axis]||'x';
 item.scale=Array(3).fill(T.MathUtils.clamp(handle.scale[axis],.1,3));
 }else item.scale=handle.scale.toArray().map(x=>Math.max(.1,x));drawPath();}});
function renameItem(item,value){
  const name=value.trim();
  if(item.locked)return setStatus('请先解锁图层再改名');
  if(name===item.name)return;
  if(!name||data.items.some(other=>other!==item&&other.type===item.type&&other.name.toUpperCase()===name.toUpperCase())){
    return setStatus('请使用非空、未重复的名称');
  }
  item.name=name;editor?.refreshCameras();
  if(active()===item)$('name').value=name;
  // Keep the other rows mounted so a blur followed by a click still selects its target.
  const row=Array.from($('objects').children).find(el=>el.dataset.id===item.id);
  row.querySelector('.layer-name').textContent=name;
  row.hidden=!name.includes($('search').value);
  const option=Array.from($('look-at').options).find(entry=>entry.value===item.id);
  if(option)option.textContent=name;
  tracks();save();
}
$('name').onchange=event=>{
  renameItem(active(),event.target.value);
  event.target.value=active().name;
};
for(const id of ['name','reference']){
  $(id).onkeydown=event=>{
    if(event.key==='Enter')event.target.blur();
  };
}
$('reference').onchange=event=>{
  const actor=active();
  if(actor.type!=='actor'||actor.locked)return;
  actor.reference=event.target.value.trim();save();
};
$('copy-cast').onclick=async()=>{
  const rows=data.items.filter(item=>item.type==='actor'&&!item.hidden)
    .map(item=>'「'+item.name+'」对应'+(item.reference||'同名角色「'+item.name+'」'));
  const text='请按参考视频中人物头顶的名字匹配角色：'+rows.join('，')+'。保持各自外观和走位，成片去除姓名和辅助文字。';
  try{await navigator.clipboard.writeText(text);setStatus('已复制角色对应说明，可与参考视频一起使用');}
  catch{window.prompt('请复制以下角色对应说明',text);}
};
$('export-names').onchange=event=>{
  data.exportNames=event.target.checked;save();
  setStatus(data.exportNames?'机位视角、截图和录像将显示角色名':'已切回干净画面');
};
for(const [i,id] of ['x','y','z'].entries()) $(id).onchange=event=>{
  if(!Number.isFinite(event.target.valueAsNumber))return;
  if(active().locked)return;const selected=active();const p=[...(selected.type==='camera'?(railPosition(selected,time)||cameraValue(selected,time).pos):selected.type==='actor'?actorFrame(selected).value.point:selected.pos)];p[i]=event.target.valueAsNumber;move(active(),p);select(currentId);tracks();save();
};
for(const [key,label] of Object.entries(jointLabels)) $('joint').add(new Option(label,key));
$('joint').onchange=()=>$('joint-angle').value=active().joints[$('joint').value]||0;
$('joint-angle').oninput=event=>{active().joints[$('joint').value]=event.target.valueAsNumber;save();};
$('actor-age').onchange=event=>{changeBody(active(),event.target.value);save();};
$('pose').onchange=event=>applyPose(event.target.value);
$('begin').onchange=event=>{active().begin=T.MathUtils.clamp(event.target.valueAsNumber||0,0,60);select(currentId);tracks();save();};
$('seconds').onchange=event=>{active().seconds=T.MathUtils.clamp(event.target.valueAsNumber||.2,.2,30);select(currentId);tracks();save();};
$('door').onclick=()=>{active().open=!active().open;select(currentId);save();};
$('use-prop').onclick=()=>{
  const prop=active();
  const actors=data.items.filter(i=>i.type==='actor');
  const occupant=actors.find(i=>i.attached===prop.id);
  const actor=occupant || [...actors].sort((a,b)=>a.visual.root.position.distanceTo(prop.visual.root.position)-b.visual.root.position.distanceTo(prop.visual.root.position))[0];
  if(!actor)return;
  if(occupant&&prop.kind==='car'){
    actor.attached=null;actor.pose='stand';actor.pos=[prop.pos[0]-1.65,prop.pos[1],prop.pos[2]];actor.path=[];
  }else{
    actor.attached=prop.id;actor.pose=prop.kind==='bed'?'lie':'sit';
    if(prop.kind==='car')prop.open=true;
  }
  select(actor.id);save();
};
$('add').onclick=()=>{
  const value=$('asset').value,id=crypto.randomUUID(),seq=data.items.length;
  const pos=[(seq%5-2)*.86,0,2.3];
  const item=ages[value] ? entity(id,ages[value][0]+' '+(data.items.filter(i=>i.type==='actor').length+1),'actor',pos,{age:value,pose:'stand',joints:{},yaw:0})
    : entity(id,propNames[value],'prop',pos,{kind:value});
  data.items.push(item);mount(item);currentId=id;lists();save();
};
function addCamera(){
  const id=crypto.randomUUID(), position=sceneCamera.position.toArray();
  let number=1;
  while(data.items.some(i=>i.type==='camera'&&i.name.replaceAll(' ','')==='机位'+number))number++;
  const item=entity(id,'机位'+number,'camera',position,{focal:sceneCamera.getFocalLength(),target:orbit.target.toArray(),aim:'',keys:[]});
  data.items.push(item);mount(item);currentId=id;lists();save();return id;
}
$('add-camera').onclick=addCamera;
$('look-at').onchange=event=>{active().aim=event.target.value;cameraTree.refresh(active());save();};
$('focal').oninput=event=>{
  const item=active(); item.focal=event.target.valueAsNumber;
  const k=item.keys.find(k=>Math.abs(k.time-time)<.02);
  if(k)k.focal=item.focal;
  $('focal-label').textContent=item.focal+' mm';cameraTree.refresh(item);save();
};
$('stabilization').onchange=e=>setStabilization(active(),Number(e.target.value));
$('camera-key').onclick=()=>{
  if(active().path.length>1)return setStatus('当前机位使用移动路径，请右键机位编辑或删除路径后再记录关键帧。');
  const item=active(), sampled=cameraValue(item,time), value={time:Math.round(time*100)/100,pos:[...sampled.pos],focal:sampled.focal};
  item.keys=item.keys.filter(k=>Math.abs(k.time-value.time)>=.02);
  item.keys.push(value);item.keys.sort((a,b)=>a.time-b.time);
  item.path=[];select(currentId);tracks();save();setStatus(`已记录 ${value.time.toFixed(2)} 秒的机位。`);
};
$('director').onclick=()=>switchView(false);
const viewCamera=$('view-camera');
viewCamera.onclick=()=>{if(!routeDraft)switchView(true,previewCameraId);};
cameraViewMenu(viewCamera,{
  enabled:()=>!routeDraft&&!recorder,
  cameras:()=>orderedItems().filter(item=>item.type==='camera'&&!item.hidden),
  current:()=>shot().id,
  manual:()=>previewCameraId,
  choose(id){
    const camera=get(id);
    if(id&&(!camera||camera.hidden))return setStatus('该机位已隐藏或移除。');
    switchView(true,id);
    updateScene();
    setStatus(id?'已切换到「'+camera.name+'」 · 右键可恢复跟随时间轴':'已恢复跟随时间轴');
  }
});
$('top-view').onclick=()=>{switchView(false);sceneCamera.position.copy(orbit.target).add(new T.Vector3(0,9,.001));orbit.update();};
$('focus').onclick=()=>{switchView(false);orbit.target.copy(active().visual.root.position).add(new T.Vector3(0,.6,0));sceneCamera.position.copy(orbit.target).add(new T.Vector3(3,3,5));orbit.update();};
$('play').onclick=()=>{if(playing)seek(time);else playTimeline();};
$('rewind').onclick=()=>seek(0);
$('seek').oninput=e=>seek(e.target.valueAsNumber);

const sizes={'16:9':[1280,720],'9:16':[720,1280],'1:1':[960,960]};
function resizeFilm() {
  const [width,height]=sizes[data.aspect];
  $('export-names').checked=!!data.exportNames;
  $('film-names').width=width;
  $('film-names').height=height;
  filmCamera.aspect=width/height;filmCamera.updateProjectionMatrix();
  film.setSize(width,height,false);exportCanvas.width=width;exportCanvas.height=height;
  preview.style.aspectRatio=data.aspect.replace(':','/');
  preview.style.width=Math.min(100,310*(width/height)/Math.max(1,preview.parentElement.clientWidth-24)*100)+'%';
}
$('aspect').value=data.aspect;
$('aspect').onchange=e=>{data.aspect=e.target.value;resizeFilm();save();};

$('note').onchange=e=>{active().note=e.target.value.trim();save();};
function resizeStage() {
  const {clientWidth:w,clientHeight:h}=stage;
  if(!w||!h)return;
  viewport.setSize(w,h,false);sceneCamera.aspect=w/h;sceneCamera.updateProjectionMatrix();
}
new ResizeObserver(resizeStage).observe(stage);
function labelAnchor(actor) {
  return actor.visual.joints.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.29,0));
}
const nameLayer=$('film-names'), namePen=nameLayer.getContext('2d');
function renderNames(){
  const {width,height}=nameLayer;
  namePen.clearRect(0,0,width,height);
  const size=Math.round(Math.min(width,height)/32);
  const boxes=[];
  namePen.font='600 '+size+'px system-ui,sans-serif';
  namePen.textAlign='center';
  namePen.textBaseline='middle';
  for(const item of data.items){
    if(item.type!=='actor'||item.hidden||!item.visual.loaded)continue;
    const head=item.visual.joints.head.getWorldPosition(new T.Vector3()).project(filmCamera);
    if(Math.abs(head.x)>1||Math.abs(head.y)>1||Math.abs(head.z)>1)continue;
    const anchor=labelAnchor(item).project(filmCamera);
    const w=Math.min(width*.45,namePen.measureText(item.name).width+20),h=size+12;
    const x=T.MathUtils.clamp((head.x+1)*width/2-w/2,4,width-w-4);
    let y=T.MathUtils.clamp((1-anchor.y)*height/2-h,4,height-h-4);
    for(const other of boxes.slice().sort((a,b)=>b.y-a.y)){
      if(x<other.x+other.w&&x+w>other.x&&Math.abs(y-other.y)<h+3)y=other.y-h-3;
    }
    if(y<4)y=4;
    boxes.push({x,y,w});
    namePen.fillStyle='rgba(8,10,14,.86)';
    namePen.fillRect(x,y,w,h);
    namePen.fillStyle='#fff';
    namePen.fillText(item.name,x+w/2,y+h/2,w-16);
  }
}
function renderExport() {
  output.drawImage(film.domElement,0,0);
  if(data.exportNames){
    renderNames();
    output.drawImage(nameLayer,0,0);
  }
}
function frame(now) {
  if(document.getElementById('camera-path-editor')?.open){previousFrame=now;requestAnimationFrame(frame);return;}
  const delta=previousFrame===0 ? 0 : Math.min(.12,(now-previousFrame)/1000);
  previousFrame=now;
  const end=recorder?recordEnd:duration();
  const stopped=playing&&time+delta>=end;
  if(playing&&(!allModelsReady()||(data.backdrop&&!scene.children.some(n=>n.userData.backdrop)))){
    seek(time);
    setStatus('人物或布景尚未载入，暂不能检查碰撞。请载入后再播放。');
  }
  // Sample short takeoffs, treads and guard changes even on slow displays.
  if(playing){
    const next=Math.min(end,time+delta);
    // A sped-up kick can rotate through an entire guard between display
    // frames. Bound the phase increment as well as elapsed playback time.
    let step=Infinity;
    for(const a of data.items){
      if(a.type!=='actor'||a.hidden)continue;
      if(a.routeClips?.some(c=>c.motion&&c.start<=next&&c.start+c.length>=time))step=Math.min(step,1/60);
      for(const c of a.clips||[]){
        if(!c.strike||c.start>next||c.start+c.length<time)continue;
        const rate=(c.to-c.from)/c.length;
        step=Math.min(step,1/60,(c.spin||c.duel)&&rate>0?1/((c.spin?144:96)*Math.min(rate,5)):Infinity);
      }
    }
    if(step>0){
      while(playing&&next-time>step+1e-8){
        time+=step;updateScene(true);
        if(!enforceCollisions(true))break;
      }
    }
    if(playing)time=next;
  }
  if(!cameraMode&&!routeDraft)orbit.update();
  updateScene();
  enforceCollisions();
  if(routePreview&&time>=routePreview.end)finishPreview('预演完成');
  for(const item of data.items)item.visual.root.visible=!item.hidden;
  for(const marker of pathGuide.children.filter(n=>n.userData.endpoint)){
    marker.visible=!data.items.some(i=>i.type==='actor'&&!i.hidden&&Math.hypot(i.visual.root.position.x-marker.position.x,i.visual.root.position.z-marker.position.z)<.27*(i.scale?.[0]||1));
  }
  positionPins();
  updateJointHandles();
  filmCamera.updateMatrixWorld();
  floor.visible=!data.backdrop?.blueprint&&!data.backdrop?.belowGround;
  grid.visible=pathGuide.visible=transform.getHelper().visible=false;
  for(const item of data.items.filter(i=>i.type==='camera'))item.visual.root.visible=false;
  renderStyle(data,()=>{
  if(recorder||preview.getClientRects().length)film.render(scene,filmCamera);
  nameLayer.hidden=!cameraMode||!data.exportNames;
  if(!nameLayer.hidden&&!recorder)renderNames();
  if(cameraMode){
    const w=stage.clientWidth,h=stage.clientHeight;
    const rw=Math.min(w,h*filmCamera.aspect),rh=rw/filmCamera.aspect;
    if(!nameLayer.hidden){
      nameLayer.style.width=rw+'px';
      nameLayer.style.height=rh+'px';
    }
    viewport.setScissorTest(false);viewport.clear();
    viewport.setViewport((w-rw)/2,(h-rh)/2,rw,rh);
    viewport.setScissor((w-rw)/2,(h-rh)/2,rw,rh);viewport.setScissorTest(true);
    viewport.render(scene,filmCamera);viewport.setScissorTest(false);
  }else{
    viewport.setViewport(0,0,stage.clientWidth,stage.clientHeight);
    grid.visible=!data.backdrop;pathGuide.visible=true;
    transform.getHelper().visible=!!transform.object&&!playing&&!active().locked&&inspectorTab!=='pose';
    // A camera captured from this exact viewpoint can cover the director's lens.
    for(const item of data.items.filter(i=>i.type==='camera')){
      const root=item.visual.root;
      const depth=-root.position.clone().applyMatrix4(sceneCamera.matrixWorldInverse).z;
      root.visible=!item.hidden&&depth>.75;
    }
    // Keep the orbit target clear without changing the film camera or exports.
    const fog=scene.fog;
    if(fog?.isFog){
      const {near,far}=fog;
      const distance=sceneCamera.position.distanceTo(orbit.target);
      fog.near=Math.max(near,distance);
      fog.far=Math.max(far,distance*3);
      try{viewport.render(scene,sceneCamera);}
      finally{fog.near=near;fog.far=far;}
    }else viewport.render(scene,sceneCamera);
  }
  });
  const occupied=[];
  for(const item of data.items.filter(i=>i.tag)){
    const anchor=item.type==='actor'?labelAnchor(item):item.visual.root.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.24,0));
    const p=anchor.project(sceneCamera);
    item.tag.hidden=cameraMode||!item.visual.root.visible||Math.abs(p.z)>1||(item.type==='actor'&&!item.visual.loaded);
    if(item.tag.hidden)continue;
    const caption=[item.name,item.note].filter(Boolean).join(' · ');
    if(item.tag.textContent!==caption)item.tag.textContent=caption;
    const x=(p.x+1)*stage.clientWidth/2;
    let y=(1-p.y)*stage.clientHeight/2;
    const width=item.tag.offsetWidth;
    for(const other of occupied){
      if(Math.abs(other.x-x)<(width+other.width)/2+3&&Math.abs(other.y-y)<24)y=other.y-24;
    }
    occupied.push({x,y,width});
    occupied.sort((a,b)=>b.y-a.y);
    item.tag.style.left=x+'px';item.tag.style.top=y+'px';
  }
  if(recorder)renderExport();
  if(stopped){seek(time);if(recorder?.state==='recording')recorder.stop();}
  $('seek').value=time;
  $('clock').value=time.toFixed(1)+' / '+duration().toFixed(1)+' 秒';
  const progress=time/duration()*100+'%';
  for(const cursor of document.querySelectorAll('.cursor'))cursor.style.left=progress;
  requestAnimationFrame(frame);
}
const dbPromise=new Promise(resolve=>{
  const request=indexedDB.open('xinghe-spatial-v2-media',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('media',{keyPath:'id'});
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(null);
});
function mediaCard(entry,db) {
  const card=document.createElement('article'), video=entry.blob.type.startsWith('video');
  const item=document.createElement(video?'video':'img'), url=URL.createObjectURL(entry.blob);
  item.src=url;
  if(video){item.controls=true;item.preload='metadata';}
  else item.alt=entry.title;
  const link=document.createElement('a');
  link.href=url;link.download=entry.title;link.textContent=video?'下载视频':'下载截图';
  const title=document.createElement('div');title.textContent=entry.shot;
  const remove=document.createElement('button');remove.textContent='移除';
  remove.onclick=()=>{
    if(db)db.transaction('media','readwrite').objectStore('media').delete(entry.id);
    URL.revokeObjectURL(url);card.remove();
  };
  card.append(item,title,link,remove);$('media').prepend(card);
}
dbPromise.then(db=>{
  if(!db)return;
  const request=db.transaction('media').objectStore('media').getAll();
  request.onsuccess=()=>request.result.sort((a,b)=>a.when-b.when).forEach(entry=>mediaCard(entry,db));
});
async function addMedia(blob,ext,shotName) {
  const entry={id:crypto.randomUUID(),when:Date.now(),blob,shot:shotName,title:shotName+'.'+ext};
  const db=await dbPromise;
  mediaCard(entry,db);showPanel('media');
  if(db){
    const request=db.transaction('media','readwrite').objectStore('media').put(entry);
    request.onerror=()=>setStatus('浏览器未能保存素材，请现在下载。');
  }
}
function captureFrame(){
  const helpers=[grid,pathGuide,transform.getHelper(),...data.items.filter(i=>i.type==='camera').map(i=>i.visual.root)];
  const visibility=helpers.map(node=>node.visible);
  helpers.forEach(node=>node.visible=false);
  try{renderStyle(data,()=>film.render(scene,filmCamera));renderExport();}
  finally{helpers.forEach((node,i)=>node.visible=visibility[i]);}
}
$('capture').onclick=()=>{
  if(!allModelsReady()||collisionBlocked){setStatus('人物未就绪或存在碰撞，暂不能导出。');return;}
  const name=shot().name;
  captureFrame();
  exportCanvas.toBlob(blob=>{if(blob){addMedia(blob,'png',name);setStatus('截图已存到参考素材。');}},'image/png');
};
function lockForRecording(value){
  // Keep the record button available so the user can stop early.
  for(const element of document.querySelectorAll('main button, main input, main select, header button, #capture')){
    if(element.id==='record')continue;
    if(value){element.dataset.wasDisabled=String(element.disabled);element.disabled=true;}
    else{element.disabled=element.dataset.wasDisabled==='true';delete element.dataset.wasDisabled;}
  }
  transform.enabled=!value&&!cameraMode;
  orbit.enabled=!value&&!cameraMode;
}
$('record').onclick=()=>{
  if(recorder?.state==='recording'){recorder.stop();return;}
  if(recorder) return;
  if(!allModelsReady()||collisionBlocked){setStatus('人物未就绪或存在碰撞，暂不能录制。');return;}
  if(!window.MediaRecorder||!exportCanvas.captureStream){setStatus('当前浏览器不支持录制，可以先截图。');return;}
  if(routeDraft)return;
  if(playing)seek(time);
  if(lastRange&&lastRange[1]<=duration()&&(lastRange[0]>.01||lastRange[1]<duration()-.01)){
    $('record-part').textContent='刚才预演 · '+lastRange.map(n=>n.toFixed(2)).join(' – ')+' 秒';
    $('record-range').showModal();return;
  }
  recordRange(0,duration());
};
$('record-cancel').onclick=()=>$('record-range').close();
$('record-full').onclick=()=>recordRange(0,duration());
$('record-part').onclick=()=>recordRange(...lastRange);
function recordRange(start,end,secondTry=false){
  $('record-range').close();
  recordEnd=end;
  const formats=['video/mp4;codecs=avc1.42001f','video/webm;codecs=vp8'].filter(type=>MediaRecorder.isTypeSupported(type));
  const mimeType=formats[secondTry?1:0];
  if(!mimeType){setStatus('当前浏览器不支持所需录制格式。');return;}
  // Prime the recording canvas with the start of the shot before stream capture.
  seek(start);updateScene();filmCamera.updateMatrixWorld();
  captureFrame();
  const stream=exportCanvas.captureStream(30);
  let mediaRecorder;
  try {mediaRecorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5000000});}
  catch {stream.getTracks().forEach(t=>t.stop());setStatus('录像未能启动。');return;}
  const chunks=[],name=shot().name;
  mediaRecorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  mediaRecorder.onerror=()=>setStatus('录制失败，请重试。');
  mediaRecorder.onstop=()=>{
    const interrupted=mediaRecorder.interrupted;
    stream.getTracks().forEach(t=>t.stop());recorder=null;seek(time);
    lockForRecording(false);iconButton($('record'),'record','录制参考视频');
    if(!chunks.length){
      if(!secondTry&&!interrupted&&formats.length>1&&time>=end){recordRange(start,end,true);return;}
      setStatus(interrupted?'起始画面发生碰撞，已停止录制':'没有录到画面，请重试。');return;
    }
    const blob=new Blob(chunks,{type:mimeType});
    addMedia(blob,mimeType.startsWith('video/mp4')?'mp4':'webm',name);
    setStatus(interrupted?'碰撞导致录制中断，仅已录片段存入素材。':'视频已存到参考素材。');
  };
  recorder=mediaRecorder;
  try{
    mediaRecorder.start(500);
    renderExport();
    stream.getVideoTracks()[0].requestFrame?.();
  }
  catch{stream.getTracks().forEach(t=>t.stop());recorder=null;setStatus('录像未能启动。');return;}
  iconButton($('record'),'stop','停止录制');lockForRecording(true);setStatus('正在按时间轴录制…');play();
};

const thumbnailCache=new Map();
let thumbRenderer;
function actorThumbnail(type){
 if(thumbnailCache.has(type))return thumbnailCache.get(type);
 const promise=(async()=>{
  const visual=buildActor('#8997a9',type);await visual.ready;if(!visual.loaded)throw Error('thumbnail unavailable');
  thumbRenderer ||= new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});thumbRenderer.setSize(130,140,false);thumbRenderer.toneMapping=T.ACESFilmicToneMapping;
  const thumbnailScene=new T.Scene();thumbnailScene.add(new T.HemisphereLight('#ffffff','#5a6070',2.8));const light=new T.DirectionalLight('#ffffff',2);light.position.set(2,4,3);thumbnailScene.add(light,visual.root);
  const box=new T.Box3().setFromObject(visual.root),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());const camera=new T.PerspectiveCamera(35,130/140,.05,20);camera.position.copy(center).add(new T.Vector3(size.y*.25,size.y*.04,size.y*1.9));camera.lookAt(center);
  thumbRenderer.render(thumbnailScene,camera);const url=thumbRenderer.domElement.toDataURL('image/png');visual.root.traverse(n=>{if(n.isMesh)n.material.dispose();});return url;
 })();thumbnailCache.set(type,promise);return promise;
}

function showPanel(panel){
  library.hidden=!panel;
  $('prop-actions').hidden=panel!=='props';
  editor?.panel(panel);
  $('backdrop-panel').hidden=panel!=='backdrop';
  if(panel==='backdrop')blender.checkConnection();
  if(panel && innerWidth<=1120)closeInspector();
  if(panel && innerWidth<1500 && !(panel==='cameras'&&innerWidth>=700) && (innerWidth<860||!['lighting','movement'].includes(panel)))chatPanel?.close();
  $('scene-panel').hidden=panel!=='scene';$('asset-panel').hidden=!['actors','props'].includes(panel);$('camera-panel').hidden=panel!=='cameras';$('media-panel').hidden=panel!=='media';
  $('library-title').textContent=({lighting:'光效',movement:'镜头',backdrop:'场景',scene:'图层',actors:'添加角色',props:'道具',cameras:'机位',media:'参考素材'})[panel];
  document.querySelectorAll('[data-panel]').forEach(b=>b.ariaPressed=String(b.dataset.panel===panel));
  if(panel==='cameras')renderCameraTree();
  if(['actors','props'].includes(panel)){
    const entries=panel==='actors'?Object.entries(bodyTypes):Object.entries(propNames);
    $('asset-grid').replaceChildren(...entries.map(([kind,label])=>{const button=document.createElement('button');button.className='asset-card';const icon=document.createElement('div');icon.className='silhouette';icon.append(assetIcon(panel==='actors'?'actor':kind));const title=document.createElement('span');title.textContent=label;button.append(icon,title);button.onclick=()=>addAsset(kind,panel==='actors');if(panel==='actors')actorThumbnail(kind).then(url=>{const img=new Image();img.src=url;img.alt=label;img.className='model-thumb';icon.replaceWith(img);}).catch(()=>{});return button;}));
  }
}
function setInspector(tab){
 if(tab==='pose'||tab==='motion'){chatPanel?.close();inspector.hidden=false;}
 if(!inspector.hidden&&innerWidth<=1120)showPanel(null);
 inspectorTab=tab;document.body.classList.toggle('pose-edit',tab==='pose');document.querySelector('.inspector').classList.toggle('pose-open',tab==='pose');for(const t of ['properties','pose','motion'])$(t+'-tab').hidden=t!==tab;
 document.querySelectorAll('[data-tab]').forEach(b=>b.ariaPressed=String(b.dataset.tab===tab));
 if(tab==='pose'){seek(time);transform.detach();syncPose();}else if(active()&&!cameraMode&&!active().locked)transform.attach(handle);
 if(tab==='motion')$('timeline').hidden=false;
 resizeStage();
}
// Edit the same pose the renderer samples, including the held last AI action.
function poseAt(item,write=false){
 const {action,directed}=actorFrame(item);
 const clip=action|| (directed?.transition?directed:null);
 if(clip?.kind!=='pose')return item;
 if(write&&clip.transition)clip.routeAction=false;
 return clip.pose;
}
function syncPose(){
 if(active()?.type!=='actor')return;
 const item=poseAt(active());
 document.querySelectorAll('[data-pose]').forEach(b=>b.ariaPressed=String(item.pose===b.dataset.pose));
 for(const input of document.querySelectorAll('[data-joint]')){const value=item.jointAxes?.[input.dataset.joint]?.[Number(input.dataset.axis)]||0;input.value=value;input.nextElementSibling.value=Math.round(value)+'°';}
}
function applyPose(pose){
 const item=active();if(item.type!=='actor'||item.locked)return;
 item.pose=pose;item.joints={};item.jointAxes={};item.boneOverrides={};item.attached=null;seek(0);safeShapes=null;select(item.id);save();
}
function addAsset(kind,isActor){
 const id=crypto.randomUUID(),point=orbit.target.clone();point.y=0;
 point.x=Math.max(point.x,...data.items.filter(i=>i.type!=='camera').map(i=>i.pos[0]+(isActor?1.3:2.5)));
 const item=entity(id,(isActor?'角色':'')+(isActor?String.fromCharCode(65+data.items.filter(i=>i.type==='actor').length):propNames[kind]),isActor?'actor':'prop',[point.x,0,point.z],isActor?{bodyType:kind,age:kind==='child'?'child':'adult',pose:'stand',joints:{},yaw:0}:{kind});
 data.items.push(item);mount(item);currentId=id;lists();setInspector('properties');$('focus').click();save();
}
function changeBody(item,type){
 item.bodyType=type;if(['model','block'].includes(item.kind))dispose(item.visual.root);
  scene.remove(item.visual.root);item.tag?.remove();mount(item);select(item.id);lists();
}
function serialize(){return JSON.stringify({...data,items:data.items.map(({visual,tag,...item})=>item)});}
function validateProject(raw){
 const next=JSON.parse(raw);
 if(!Array.isArray(next.items)||!next.items.length||next.items.length>100||!next.items.some(i=>i.type==='camera'))throw Error('工程必须包含机位，且对象不超过100个');
 const finiteArray=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
 const ids=new Set();
 for(const item of next.items){
  if(typeof item.id!=='string'||ids.has(item.id)||typeof item.name!=='string'||!['actor','prop','camera'].includes(item.type)||!finiteArray(item.pos,3)||!Array.isArray(item.path)||!item.path.every(p=>finiteArray(p,3))||!Number.isFinite(item.begin)||!Number.isFinite(item.seconds)||item.seconds<=0)throw Error('工程对象格式不正确');
  if(item.holdAt!=null&&(!Number.isFinite(item.holdAt)||item.holdAt<0))throw Error('暂停时间错误');
  if(item.headingOffset!=null&&!Number.isFinite(item.headingOffset))throw Error('朝向格式错误');
  if(item.drawnPath&&(!Array.isArray(item.drawnPath)||!item.drawnPath.every(p=>finiteArray(p,3))))throw Error('原始路线格式错误');
  if(item.stabilization!=null&&![0,1,2].includes(item.stabilization))throw Error('机位防抖设置错误');
  if(item.pathHandles!=null&&(item.type!=='camera'||item.path.length<2||!Array.isArray(item.pathHandles)||
    item.pathHandles.length!==item.path.length||!item.pathHandles.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(p=>finiteArray(p,3)))))
    throw Error('机位曲线控制点格式错误');
  ids.add(item.id);
  for(const clip of [...(item.clips||[]),...(item.routeClips||[])]){
    if(!['route','pose','camera'].includes(clip.kind)||typeof clip.id!=='string'||![clip.start,clip.length,clip.from,clip.to].every(Number.isFinite)||clip.start<0||clip.length<=0||clip.from<0||clip.to>1||clip.to<clip.from)throw Error('片段数据不正确');
    if(clip.cut!=null&&(typeof clip.cut!=='boolean'||clip.kind!=='camera'||item.type!=='camera'))throw Error('机位切换格式错误');
    if(clip.joinStyle!=null&&(clip.kind!=='camera'||!Object.hasOwn(joins,clip.joinStyle)))throw Error('镜头衔接格式错误');
    if(clip.pathFrom!=null||clip.pathTo!=null){
      if(clip.kind!=='route'||!Number.isInteger(clip.pathFrom)||!Number.isInteger(clip.pathTo)||
        clip.pathFrom<0||clip.pathTo>item.path.length||clip.pathTo-clip.pathFrom<2)throw Error('衔接路线的控制点范围错误');
    }
    if(clip.kind==='camera'&&[clip.frame,clip.detail].some(v=>v!=null&&typeof v!=='string'))throw Error('分镜描述格式错误');
    if(clip.duelCamera&&(!Array.isArray(clip.accents)||!clip.accents.every(a=>Number.isFinite(a?.at)&&Number.isFinite(a?.strength))))throw Error('打斗运镜节奏数据错误');
    if(clip.kind==='pose'){
      const valid=name=>Object.hasOwn(poseNames,name)||['hug','lowHug'].includes(name);
      if(!valid(clip.pose?.pose)||clip.transition&&(!valid(clip.transition.previous)||!Number.isFinite(clip.transition.yaw)))throw Error('动作姿势无效');
    }
  }
  if(item.rotation&&!finiteArray(item.rotation,3)||item.scale&&(!finiteArray(item.scale,3)||item.scale.some(n=>n<=0)))throw Error('变换数据不正确');
  if(item.type==='actor'&&(!(item.bodyType in bodyTypes)||!(item.pose in poseNames)))throw Error('人物格式不正确');
  if(item.type==='prop'&&!Object.hasOwn(propNames,item.kind)&&item.kind!=='block'&&!(item.kind==='model'&&/^[a-f0-9]{64}$/.test(item.hash)))throw Error('未知道具');
  if(item.shotPlan&&(item.type!=='camera'||typeof item.shotPlan!=='string'||!Array.isArray(item.clips)||typeof (item.shotIntro??'')!=='string'))throw Error('分镜机位格式错误');
  if(item.type==='camera'&&(!Number.isFinite(item.focal)||item.focal<=0||!Array.isArray(item.keys)||!item.keys.every(k=>Number.isFinite(k.time)&&Number.isFinite(k.focal)&&finiteArray(k.pos,3))))throw Error('机位格式不正确');
 }
 if(next.lighting!=null&&(!next.lighting||typeof next.lighting!=='object'||Array.isArray(next.lighting)||
    Object.entries(next.lighting).some(([k,v])=>!['key','fill','exposure'].includes(k)||!Number.isFinite(v)||v<.1||v>3)))throw Error('光照参数无效');
 if(next.backdrop){
   const asset=next.backdrop;
   if(asset.blueprint)asset.blueprint=validateBlueprint(asset.blueprint);
   if(typeof asset.name!=='string'||(asset.layout?!validLayout(asset.layout):!(/^[a-f0-9]{64}$/).test(asset.hash))||!finiteArray([asset.scale,asset.angle,asset.x,asset.y,asset.z],5)||asset.scale<=0)throw Error('场景参数无效');
 }
 if(!sizes[next.aspect]||!next.items.some(i=>i.id===next.camera&&i.type==='camera'))throw Error('画幅或主机位无效');
 return next;
}
function restore(raw){
 const next=validateProject(raw);
 safeShapes=null;
 seek(0);safeScene=null;selectedClip=null;if(routeDraft)endRoute(false);transform.detach();
 for(const item of data.items){if(['model','block'].includes(item.kind))dispose(item.visual.root);
  scene.remove(item.visual.root);item.tag?.remove();}
 data=next;lastRange=null;syncBackdrop();currentId=data.items[0].id;data.items.forEach(item=>mount(item));$('aspect').value=data.aspect;resizeFilm();lists();
}
function historyStep(delta){
 const next=historyIndex+delta;if(next<0||next>=history.length||recorder)return;
 setStatus(delta<0?'已撤销':'已重做');
 restoring=true;try{restore(history[next]);historyIndex=next;save();}finally{restoring=false;}
 chatPanel?.refreshLighting(data.items);
}
let pointerStart=null,pointerTravel=0;
stage.addEventListener('pointerdown',e=>{pointerStart=[e.clientX,e.clientY];pointerTravel=0;},true);
stage.addEventListener('pointermove',e=>{if(pointerStart)pointerTravel=Math.max(pointerTravel,Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1]));},true);
const endpointLabels={leftHand:'左手',rightHand:'右手',leftFoot:'左脚',rightFoot:'右脚',leftElbow:'左肘',rightElbow:'右肘',leftKnee:'左膝',rightKnee:'右膝',head:'头部'};
const endpointChains={leftHand:['leftElbow','leftArm'],rightHand:['rightElbow','rightArm'],leftFoot:['leftKnee','leftLeg'],rightFoot:['rightKnee','rightLeg'],leftElbow:['leftArm'],rightElbow:['rightArm'],leftKnee:['leftLeg'],rightKnee:['rightLeg']};
const endpointButtons={};
function updateJointHandles(){
 const item=active(),enabled=inspectorTab==='pose'&&!routeDraft&&item.type==='actor'&&item.visual.loaded&&!item.locked&&!item.hidden&&!playing&&!cameraMode&&!recorder;
 $('joint-handles').hidden=!enabled;if(!enabled)return;
 for(const [name,button] of Object.entries(endpointButtons)){
  const endpoint=item.visual.endpoints[name];const p=endpoint.getWorldPosition(new T.Vector3()).project(sceneCamera);
  button.hidden=Math.abs(p.z)>1;button.style.left=(p.x+1)*stage.clientWidth/2+'px';button.style.top=(1-p.y)*stage.clientHeight/2+'px';
 }
}
function initializeEditor(){
 for(const [type,label] of Object.entries(bodyTypes))$('actor-age').add(new Option(label,type));
 for(const [pose,label] of Object.entries(poseNames)){
  $('pose').add(new Option(label,pose));const b=document.createElement('button');b.dataset.pose=pose;b.textContent=label;b.onclick=()=>applyPose(pose);$('pose-grid').append(b);
 }
 for(const [key,label] of Object.entries(jointLabels)){
  const group=document.createElement('div');group.className='joint-group';const title=document.createElement('h3');title.textContent=label;group.append(title);
  for(const [axis,text] of ['前后','扭转','侧向'].entries()){
   const [min,max]=jointRange(key)[axis];if(min===max)continue;
   const row=document.createElement('div');row.className='joint-slider';const name=document.createElement('span');name.textContent=text;
   const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.value=0;input.dataset.joint=key;input.dataset.axis=axis;input.ariaLabel=label+text;
   const out=document.createElement('output');out.value='0°';
   input.oninput=()=>{if(active().locked)return;const item=poseAt(active(),true);item.jointAxes||={};item.jointAxes[key]||=[0,0,0];item.jointAxes[key][axis]=Number(input.value);if(item.boneOverrides)delete item.boneOverrides[key];out.value=input.value+'°';};input.onchange=save;
   row.append(name,input,out);group.append(row);
  }$('joint-controls').append(group);
 }
 for(const [name,label] of Object.entries(endpointLabels)){
  const b=document.createElement('button');b.className='joint-handle';b.dataset.endpoint=name;b.ariaLabel='拖动'+label;b.title='拖动'+label;endpointButtons[name]=b;$('joint-handles').append(b);
  if(name==='head'){
   b.classList.add('head-stick');
   b.append(icon('move'),document.createTextNode('转头'));
   b.title='左右拖动转头，上下拖动俯仰';
   b.setAttribute('aria-label',b.title);
  }
  b.onpointerdown=e=>{
   if(e.button!==0)return; e.stopPropagation();e.preventDefault();const item=active();if(item.locked||!item.visual.loaded)return;
   seek(time);transform.detach();orbit.enabled=false;
   const origin=item.visual.endpoints[name].getWorldPosition(new T.Vector3());
   jointDrag={item,name,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,headAngles:[...(poseAt(item).jointAxes?.head||[0,0,0])],plane:new T.Plane().setFromNormalAndCoplanarPoint(sceneCamera.getWorldDirection(new T.Vector3()),origin)};b.setPointerCapture(e.pointerId);b.classList.add('dragging');setStatus('正在调整'+label+' · 松开保存，⌘Z 撤销');
  };
  const dragMove=e=>{
   if(!jointDrag||jointDrag.name!==name||e.pointerId!==jointDrag.pointerId)return;e.stopPropagation();
   jointDrag.item=get(jointDrag.item.id)||jointDrag.item;
   const edit=poseAt(jointDrag.item,true);
   if(name==='head'){
     const a=jointDrag.headAngles;
     edit.jointAxes||={};
     edit.jointAxes.head=[T.MathUtils.clamp(a[0]+(e.clientY-jointDrag.startY)*.6,-50,55),T.MathUtils.clamp(a[1]+(e.clientX-jointDrag.startX)*.6,-70,70),a[2]];
     if(edit.boneOverrides)delete edit.boneOverrides.head;
     return;
   }
   const r=stage.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),sceneCamera);
   const hit=raycaster.ray.intersectPlane(jointDrag.plane,new T.Vector3());if(hit){
     edit.boneOverrides||={};
     reachJoint({visual:jointDrag.item.visual,boneOverrides:edit.boneOverrides},jointDrag.name,hit,endpointChains[jointDrag.name]);
   }
  };
  window.addEventListener('pointermove',dragMove);
  const finish=e=>{if(!jointDrag||jointDrag.name!==name||e.pointerId!==jointDrag.pointerId)return;e.stopPropagation();jointDrag=null;orbit.enabled=!cameraMode&&!routeDraft;b.classList.remove('dragging');syncPose();save();setStatus(label+'已调整，可继续拖动其他关节。');};window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);
 }
 document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>showPanel(b.ariaPressed==='true'?null:b.dataset.panel));
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setInspector(b.dataset.tab));
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{gizmoMode=b.dataset.mode;transform.setMode(gizmoMode);setInspector('properties');document.querySelectorAll('[data-mode]').forEach(x=>x.ariaPressed=String(x===b));select(currentId);});
 $('edit-joints').onclick=()=>{if(active().type!=='actor'){setStatus('请先选中人物。');return;}switchView(false);setInspector('pose');$('focus').click();};
 $('search').oninput=lists;
 $('reset-pose').onclick=()=>applyPose('stand');
 $('timeline-toggle').onclick=()=>{$('timeline').hidden=!$('timeline').hidden;resizeStage();};$('timeline-close').onclick=()=>{$('timeline').hidden=true;resizeStage();};
 $('reset-view').onclick=()=>{switchView(false);sceneCamera.position.set(4,3.3,8.5);orbit.target.set(0,.95,0);orbit.update();};
 $('undo').onclick=()=>historyStep(-1);$('redo').onclick=()=>historyStep(1);
 for(const [i,axis] of ['x','y','z'].entries()){
  $('r'+axis).onchange=e=>{const item=active();if(item.locked||!Number.isFinite(e.target.valueAsNumber))return;const angles=anglesOf(item);angles[i]=e.target.valueAsNumber;setAngles(item,angles);select(currentId);save();};
  $('s'+axis).onchange=e=>{const item=active();if(item.locked||!Number.isFinite(e.target.valueAsNumber))return;item.scale||=[1,1,1];item.scale[i]=Math.max(.1,e.target.valueAsNumber);if(item.type==='actor')item.scale.fill(item.scale[i]);select(currentId);save();};
 }
 $('uniform-scale').oninput=e=>{if(active().locked)return;active().scale=Array(3).fill(e.target.valueAsNumber);};$('uniform-scale').onchange=()=>{select(currentId);save();};
 $('actor-color').oninput=e=>{const item=active();if(item.locked)return;item.color=e.target.value;item.visual.root.traverse(n=>{if(n.isMesh&&n.material?.color)n.material.color.set(item.color);});};$('actor-color').onchange=save;
 $('duplicate').onclick=()=>{const old=active();const {visual,tag,...plain}=old;const item=structuredClone(plain);item.id=crypto.randomUUID();for(const c of item.clips||[]){c.id=crypto.randomUUID();delete c.cut;}item.name+=' 副本';item.pos[0]+=1.3;delete item.drawnPath;item.path=item.path.map(p=>[p[0]+1.3,p[1],p[2]]);item.locked=false;data.items.push(item);mount(item);currentId=item.id;lists();save();};
 $('delete').onclick=()=>{try{removeItem(active());}catch(error){setStatus(error.message);}};

 $('export-project').onclick=()=>{const blob=new Blob([serialize()],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=projectName+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);setStatus('工程已导出为 JSON，可继续编辑；截图是 PNG，录像是 MP4 / WebM。');};
 $('help').onclick=()=>window.open(new URL('../guide/',document.baseURI),'_blank','noopener');
 function actorMenu(event,part){
   const menu=$('context-menu');menu.replaceChildren();
   const add=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{menu.hidden=true;fn()};menu.append(b)};
   for(const pose of ['stand','sit','squat','lie','cross'])add(poseNames[pose],()=>applyPose(pose));
   if(part){for(const [label,delta] of [['放大',.1],['缩小',-.1]])add(jointLabels[part]+' · '+label,()=>{
     const item=active();item.partScale||={};item.partScale[part]=T.MathUtils.clamp((item.partScale[part]||1)+delta,.75,1.35);save();
   });}
   add('删除角色',()=>$('delete').click());menu.hidden=false;
   Object.assign(menu.style,{position:'fixed',left:Math.max(0,Math.min(event.clientX,innerWidth-menu.offsetWidth))+'px',top:Math.max(0,Math.min(event.clientY,innerHeight-menu.offsetHeight))+'px'});
 }
 $('objects').addEventListener('contextmenu',e=>{
   const id=e.target.closest('[data-id]')?.dataset.id;
   if(get(id)?.type==='camera')return cameraMenu(e,get(id));
   if(get(id)?.type!=='actor'||get(id).locked||recorder)return;
   e.preventDefault();select(id);actorMenu(e,null);
 });
 $('camera-list').addEventListener('contextmenu',e=>{
   const item=get(e.target.closest('[data-camera-id]')?.dataset.cameraId);
   if(item)cameraMenu(e,item);
 });
 stage.addEventListener('contextmenu',e=>{
   e.preventDefault();if(cameraMode||recorder||routeDraft)return;
   const tagged=get(e.target.closest('[data-camera-id]')?.dataset.cameraId);
   if(tagged)return cameraMenu(e,tagged);
   const r=stage.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),sceneCamera);
   const hit=raycaster.intersectObjects(data.items.filter(i=>!i.hidden&&!i.locked).map(i=>i.visual.root),true)[0];
   const end=e.target.closest('[data-endpoint]')?.dataset.endpoint;
   if(!end&&!hit)return;
   if(!end){
     let n=hit.object;while(n&&!n.userData.entity)n=n.parent;
     if(!n)return;
     if(get(n.userData.entity)?.type==='camera')return cameraMenu(e,get(n.userData.entity));
     select(n.userData.entity);
   }
   const item=active();if(item.type!=='actor'||item.locked||!item.visual.loaded)return;
   const part=end?end.replace('Hand','Wrist').replace('Foot','Ankle'):Object.entries(item.visual.joints).sort((a,b)=>a[1].getWorldPosition(new T.Vector3()).distanceToSquared(hit.point)-b[1].getWorldPosition(new T.Vector3()).distanceToSquared(hit.point))[0][0];
   actorMenu(e,part);
 });
 window.addEventListener('pointerdown',e=>{if(!e.target.closest('#context-menu'))$('context-menu').hidden=true;});
 let holdingC=false;
 window.addEventListener('keyup',event=>{
  if(event.code==='KeyC')holdingC=false;
  if(event.code!=='Space'||!spaceTap)return;
  event.preventDefault();
  spaceTap=false;
  // A mouse press just after Space is released still belongs to the gesture.
  spaceTimer=setTimeout(()=>{
    if(!playing&&!navigating&&!recorder&&!routeDraft&&!document.querySelector('dialog[open]')&&
       !document.activeElement.closest('input,select,textarea,[contenteditable=true]'))playTimeline();
  },cameraMode?0:150);
 },true);
 window.addEventListener('blur',()=>{holdingC=false;});
 window.addEventListener('keydown',e=>{
  if($('record-range').open||$('models-dialog').open||$('action-library').open||e.isComposing||e.target.isContentEditable||e.target.closest('input,select,textarea')||recorder)return;
  if(e.code==='KeyC'&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey)holdingC=true;
  if((e.metaKey||e.ctrlKey||holdingC)&&e.key.toLowerCase()==='z'&&!e.altKey){
    e.preventDefault();
    if(e.repeat)return;
    if(routeDraft){
      if(!e.shiftKey&&routeDraft.pointer==null)$('undo-point').click();
    }else historyStep(e.shiftKey?1:-1);
    return;
  }
  if(routeDraft)return;
  const mode={w:'translate',e:'rotate',r:'scale'}[e.key.toLowerCase()];if(mode)document.querySelector('[data-mode='+mode+']').click();
  if(e.key.toLowerCase()==='f')$('focus').click();
  if(e.code==='Space'){
    e.preventDefault();
    cancelSpaceTap();
    if(navigating||e.repeat)return;
    if(playing)seek(time);
    else spaceTap=true;
  }
  if(e.key==='Escape'){$('context-menu').hidden=true;}
 });
 showPanel(null);
}



function renderEvents(){
  const events=data.items.flatMap(item=>clipsFor(item).map(clip=>({item,clip})));
  const list=$('events');
  list.replaceChildren();
  if(!events.length)list.textContent='先画一条路线，或在姿势面板把当前姿势做成动作。';
  for(const {item,clip} of events.sort((a,b)=>a.clip.start-b.clip.start)){
    const button=document.createElement('button');
    button.textContent=item.name+' · '+clip.label+'  '+clip.start.toFixed(1)+'–'+(clip.start+clip.length).toFixed(1)+' 秒';
    if(speedOf(clip)!==1)button.textContent+=' · '+speedOf(clip)+'×';
    button.title='右键调速';
    button.oncontextmenu=e=>adjustSpeed(e,item,clip);
    button.ariaPressed=String(selectedClip?.owner===item.id&&selectedClip.id===clip.id);
    button.onclick=()=>{
      selectedClip={owner:item.id,id:clip.id};
      seek(clip.start);select(item.id);tracks();
    };
    list.append(button);
  }
}

function initSnapshots(){
  const storageKey=key+'.snapshots';
  const form=$('snapshot-form'),list=$('snapshot-list');
  function read(){return JSON.parse(localStorage.getItem(storageKey)||'[]');}
  function draw(){
    list.replaceChildren();
    for(const entry of read()){
      const row=document.createElement('div');
      const load=document.createElement('button'),remove=document.createElement('button');
      load.textContent=entry.name;
      load.title='恢复快照，可撤销';
      load.onclick=()=>{
        try{restore(entry.scene);save();setStatus('已恢复 '+entry.name+'，可撤销');}
        catch(error){setStatus(error.message);}
      };
      remove.textContent='×';
      remove.title='删除快照';
      remove.onclick=()=>{
        if(!confirm('删除快照「'+entry.name+'」？'))return;
        localStorage.setItem(storageKey,JSON.stringify(read().filter(s=>s.id!==entry.id)));
        draw();
      };
      row.append(load,remove);list.append(row);
    }
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const input=form.querySelector('input');
    try{
      const entries=read();
      entries.unshift({id:crypto.randomUUID(),name:input.value.trim()||new Date().toLocaleString(),scene:serialize()});
      localStorage.setItem(storageKey,JSON.stringify(entries));
      draw();input.value='';setStatus('快照已保存到当前浏览器');
    }catch{setStatus('快照保存失败，请先下载工程备份');}
  };
  try{draw();}catch{setStatus('浏览器无法读取本地快照');}
}

function closeInspector(){
  inspector.hidden=true;
  setInspector('properties');
}
function openDetails(){
  chatPanel?.close();
  inspector.hidden=false;
  setInspector('properties');
  select(currentId);
}
function cameraSnapshot(id=data.camera){
  const item=get(id);
  if(item?.type!=='camera')throw Error('机位已移除，请重新选择。');
  const value=cameraValue(item,0);
  const pos=railPosition(item,0)|| (item.path.length>1&&!item.keys.length&&!item.pathHandles?samplePath(item.path,routePhase(item,0)).point:[...value.pos]);
  let target=item.target?.slice()||defaultAim.toArray();
  if(item.manualRotation&&!item.aim){
    const direction=new T.Vector3(0,0,-1).applyEuler(new T.Euler(...item.rotation.map(T.MathUtils.degToRad)));
    const start=new T.Vector3().fromArray(pos);
    target=start.addScaledVector(direction,Math.max(1,start.distanceTo(defaultAim))).toArray();
  }
  return {id:item.id,name:item.name,pos,target,aim:item.aim,aimName:get(item.aim)?.name,
    focal:value.focal,duration:duration()};
}
function moveCamera(id=data.camera){
  if(recorder||routeDraft)return;
  const item=get(id);
  if(item?.type!=='camera')return setStatus('机位已移除，请重新选择。');
  if(item.locked||item.hidden)return setStatus('请先在图层中显示并解锁当前机位。');
  seek(0);switchView(false);showPanel(null);select(item.id);
  if(item.shotPlan)$('timeline').hidden=true;
  updateScene();
  orbit.target.copy(item.visual.root.position).add(new T.Vector3(0,-.8,0));
  sceneCamera.position.copy(orbit.target).add(new T.Vector3(5,3,3));
  orbit.update();
  document.querySelector('[data-mode=translate]').click();openDetails();
  chatPanel?.close();
  setStatus('拖动坐标轴或修改右侧位置，调整机位起点。');
}
function timelineJoin(id){
  const cameras=data.items.filter(i=>i.type==='camera'&&!i.hidden&&i.clips?.some(c=>c.cut));
  const cuts=cameras.flatMap(i=>i.clips.filter(c=>c.cut)).sort((a,b)=>a.start-b.start);
  if(!id)return cuts.length&&cuts.every(c=>c.joinStyle===cuts[0].joinStyle)?cuts[0].joinStyle:null;
  if(recorder||routeDraft)return setStatus('请先结束录制或画线。');
  if(cameras.some(i=>i.locked))return setStatus('请先解锁时间轴中的机位。');
  const count=cuts.filter((c,i)=>i&&Math.abs(c.start-cuts[i-1].start-cuts[i-1].length)<1e-6).length;
  if(!count)return setStatus('请先在时间轴添加两段首尾相接的镜头。');
  seek(time);
  for(const c of cuts)c.joinStyle=id;
  for(const owner of cameras)owner.shotIntro=joinPrompt(owner.shotIntro||'',id);
  finishEdit();
  setStatus(joins[id][0]+' · 已更新 '+count+' 个衔接处，可撤销');
}
function previewWritten(binding){
  if(recorder||routeDraft)throw Error('请先结束录制或画线。');
  const first=binding[0],clip=get(first.cameraId)?.clips?.find(c=>c.id===first.ids[0]);
  if(!clip)throw Error('这段分镜已移除，请在时间轴选择要播放的镜头。');
  switchView(true);seek(clip.start);play();
}
function updateLighting(request,binding=writtenShots(data.items)){
  if(recorder||routeDraft)throw Error('请先结束录制或画线。');
  const index=lightIndex(request,binding.length);
  const {start,end,message}=setShotLighting(data.items,binding,index,request.name,request.all);
  previewCameraId=null;
  seek(time>=start&&time<end?time:request.all?start:(start+end)/2);
  finishEdit();
  return message;
}
function applyPlan(plan,placement){
  if(!placement)return writePlan(plan);
  const before=data;
  const info=timelineInfo(data.items);
  if(info.end!==placement.end||info.count!==placement.count)throw Error('时间轴已变化，请按最新时长重新选择。');
  const append=placement.mode==='append';
  const offset=append?info.end:0;
  const items=append?data.items.map(i=>({...i})):data.items.map(withoutTiming);
  data={...data,items};
  if(!append)delete data.totalSeconds;
  try{
    const preview=writePlan({...plan,shots:placedShots(plan,offset),replaceIds:[]},append?offset:null);
    if(!preview)data=before;
    return preview;
  }catch(error){
    if(data.items===items)data=before;
    throw error;
  }
}
function writePlan({camera,shots,text,intro,replaceIds=[]},appendAt=null){
  if(recorder||routeDraft)throw Error('请先结束录制或画线。');
  const incoming=new Map();
  const cuts=shots.map((s,i)=>{
    const item=get(s.cameraId);
    if(item?.type!=='camera')throw Error('第 '+(i+1)+' 段机位已移除，请重新编辑分镜。');
    if(item.hidden||item.locked)throw Error('请先在图层中显示并解锁'+item.name+'。');
    const clip={
      id:crypto.randomUUID(),kind:'camera',cut:true,mode:s.movement||'fixed',lighting:s.lighting,
      joinStyle:s.joinStyle,
      start:s.start,length:seconds(s.end-s.start),from:s.from??0,to:s.to??1,
      label:[moves[s.movement]?.[0]||'固定',lights[s.lighting]?.[0]].filter(Boolean).join(' · '),
      color:s.movement?['#365f8a','#53538d','#286b72'][i%3]:'#805e39',frame:s.frame,detail:s.detail
    };
    if(!incoming.has(item))incoming.set(item,[]);
    incoming.get(item).push(clip);
    return clip;
  });
  // Stage all track changes before committing. A locked camera or cancellation
  // must not leave the first half of an edit applied.
  const changes=new Map(),conflicts=[];
  const cast=planActors(shots,intro,cuts,conflicts,appendAt);
  const bindings=new Map();
  let countShots=0;
  for(const [item,source] of incoming){
    const expanded=source.flatMap(c=>{
      const parts=duelCuts(c,cast);
      bindings.set(c.id,{cameraId:item.id,ids:parts.map(part=>part.id)});
      return parts;
    });
    incoming.set(item,expanded);
    countShots+=expanded.length;
  }
  for(const item of data.items.filter(i=>i.type==='camera')){
    const added=incoming.get(item)||[];
    const existing=item.clips||[];
    const retained=existing.filter(c=>c.kind!=='camera'||(!replaceIds.includes(c.id)&&!(c.cut?cuts:added).some(next=>
      c.start<next.start+next.length-1e-8&&next.start<c.start+c.length-1e-8)));
    const count=existing.length-retained.length;
    if(!added.length&&!count)continue;
    if(item.locked)throw Error(item.name+' 的已有片段已锁定，请先解锁。');
    if(count)conflicts.push(item.name+'（'+count+' 段）');
    changes.set(item,[...retained,...added].sort((a,b)=>a.start-b.start));
  }
  if(conflicts.length&&!confirm('将替换已有片段：'+conflicts.join('、')+'。继续写入？可撤销。'))return;
  seek(appendAt??0);
  for(const [item,clips] of changes){
    item.clips=clips;
    if(incoming.has(item)){item.shotPlan=text;item.shotIntro=intro;}
    if(!clips.length){delete item.shotPlan;delete item.shotIntro;}
  }
  commitActors(cast);
  currentId=camera.id;data.camera=camera.id;
  $('events').hidden=true;$('tracks').hidden=false;
  $('event-toggle').ariaPressed='false';$('event-toggle').textContent='事件';
  selectedClip=null;showPanel(null);closeInspector();$('timeline').hidden=false;
  safeShapes=null;
  lists();save();
  if(get(camera.id)?.clips!==changes.get(get(camera.id)))throw Error('起点与现有角色或道具重叠，已保留原方案。');
  resizeStage();seek(cuts[0].start);
  $('tracks').querySelector('.track[data-camera-active]')?.scrollIntoView({block:'nearest'});
  setStatus((incoming.size>1?incoming.size+' 个机位自动切换':camera.name)+' · 已写入 '+countShots+' 段运镜'+(cast.size?'、'+cast.size+' 人动作':'')+'，可撤销');
  return cuts.map(c=>bindings.get(c.id));
}
function initWorkspace(){
  initSnapshots();
  $('cam-move').replaceChildren(...['运镜','景别','对话构图'].map(label=>{
    const group=document.createElement('optgroup');group.label=label;
    for(const [id,[name]] of Object.entries(moves))if(categoryOf(id)===label)group.append(new Option(name,id));
    return group;
  }));
  $('event-toggle').onclick=()=>{
    $('events').hidden=!$('events').hidden;
    $('tracks').hidden=!$('events').hidden;
    $('event-toggle').ariaPressed=String(!$('events').hidden);
    $('event-toggle').textContent=$('events').hidden?'事件':'切回轨道';
  };
  iconButton(document.querySelector('[data-panel=backdrop]'),'window','场景',true);
  function insertProp(name,model){
    const width=model?new T.Box3().setFromObject(model.group).getSize(new T.Vector3()).x:1;
    const right=data.items.filter(item=>item.type!=='camera'&&!item.hidden).map(item=>
      Math.max(item.pos[0]+.5,new T.Box3().setFromObject(item.visual.root).max.x));
    const x=Math.max(orbit.target.x,...right.map(v=>v+.4+width/2));
    const item=entity(crypto.randomUUID(),name,'prop',[x,0,orbit.target.z],
      model?{kind:'model',hash:model.hash}:{kind:'block'});
    data.items.push(item);mount(item,model?.group);currentId=item.id;
    lists();$('focus').click();openDetails();
    if(model){
      const bounds=new T.Box3().setFromObject(model.group);
      const radius=bounds.getSize(new T.Vector3()).length()*.5;
      orbit.target.copy(bounds.getCenter(new T.Vector3()));
      sceneCamera.position.copy(orbit.target).addScaledVector(new T.Vector3(3,2,5).normalize(),Math.max(2,radius*2.6));
      orbit.update();
    }
    save();
    setStatus(name+' 已添加到道具图层');
  }
  $('create-prop').onclick=()=>insertProp('方块');
  $('import-prop').onclick=()=>$('prop-file').click();
  $('prop-file').onchange=async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    const project=data;
    $('import-prop').disabled=true;
    try{
      const model=await importProp(file,setStatus);
      if(project!==data){dispose(model.group);return setStatus('工程已更改，请重新导入');}
      insertProp(file.name.replace(/\.(glb|blend)$/i,''),model);
    }catch(error){setStatus('道具导入失败，'+error.message);}
    finally{$('import-prop').disabled=false;}
  };
  $('create-scene').onclick=()=>$('new-white-scene').click();
  $('create-scene').prepend(icon('lighting'));
  $('import-scene').prepend(icon('folder'));
  $('import-scene').onclick=()=>$('scene-file').click();
  for(const [kind,title] of [['lighting','光效'],['movement','镜头']])iconButton(document.querySelector('[data-panel='+kind+']'),kind,title,true);
  iconButton($('pencil'),'pencil','画笔',true);
  iconButton($('help'),'help','帮助',true);
  for(const [panel,label] of Object.entries({scene:'图层',actors:'人物',props:'道具',cameras:'机位',media:'素材'})){
    const button=document.querySelector('[data-panel='+panel+']');
    const caption=document.createElement('small');
    caption.textContent=label;
    button.append(caption);
  }
  $('pencil').onclick=beginRoute;
  $('details').onclick=()=>inspector.hidden?openDetails():closeInspector();
  library.querySelector('.dismiss').onclick=()=>showPanel(null);
  inspector.querySelector('.dismiss').onclick=closeInspector;
  $('add-camera').addEventListener('click',()=>{
    openDetails();
    $('camera-list').querySelector('.cam-select[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  });
  const suggestions=$('suggestions');
  suggestions.textContent='对话示例 · 点击填入';
  const duelExample=document.createElement('button');
  duelExample.type='button';duelExample.textContent='双机位武打 · 俯拍与环绕';
  duelExample.onclick=async()=>{
    duelExample.disabled=true;
    try{
      const response=await fetch(new URL('./examples/双机位俯拍提示词.txt',import.meta.url));
      if(!response.ok)throw Error();
      const prompt=(await response.text()).trim();
      if(suggestions.hidden)return;
      suggestions.hidden=true;
      if(editor.snapshot().draft.rows.length)return setStatus('已有分段，请先保存或清空当前分段再使用双机位示例。');
      editor.fillExample(prompt);
    }catch{setStatus('双机位示例加载失败，请重试。');}
    finally{duelExample.disabled=false;}
  };
  suggestions.append(duelExample);
  for(const example of ['生成咖啡馆白模，左侧长吧台，右侧三扇拱窗，后方楼梯通向夹层','怎么用运镜表现角色 A 的紧张感？','让角色 A 用 4 秒走到角色 B 面前','让角色 B 挥手，然后坐下','@机位1@弧形环绕@5s','0–3秒 窗边柔光，缓慢推进；3–6秒 固定镜头']){
    const b=document.createElement('button');
    b.type='button';b.textContent=example;
    b.onclick=()=>{suggestions.hidden=true;editor.fillExample(example);};
    suggestions.append(b);
  }
  $('examples').onclick=()=>suggestions.hidden=!suggestions.hidden;
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#command'))suggestions.hidden=true;
  });
  editor=shotEditor({showPanel,camera:cameraSnapshot,addCamera,moveCamera,applyPlan,updateShots,updateLighting,timelineJoin,notify:setStatus,
    previewWritten,matchWritten:plan=>matchWrittenShots(data.items,plan),
    timeline:()=>timelineInfo(data.items),backdrop:()=>data.backdrop,
    actors:()=>data.items.filter(i=>i.type==='actor'&&!i.hidden),
    cameras:()=>data.items.filter(item=>item.type==='camera').map(({id,name})=>({id,name}))});
  const briefExample=document.createElement('button');
  briefExample.type='button';briefExample.textContent='30 秒车站武打 · 优化口语提示词';
  briefExample.onclick=()=>{suggestions.hidden=true;editor.fillExample(sampleBrief);};
  suggestions.prepend(briefExample);
  setupActions({actors:()=>data.items.filter(item=>item.type==='actor'),camera:()=>cameraSnapshot(shot().id),
    insert:(text,example)=>editor.addAction(text,example)});
  $('edit-plan').onclick=()=>{
    const item=active();
    const sequence=cameraSequence(data.items,item);
    // Reopen the original action prompt at its full duration. Treating the
    // first generated camera beat as the whole fight would compress all actors.
    const sources=[];
    for(const {item:owner,clip} of sequence){
      const previous=sources.at(-1);
      if(clip.duelGroup&&previous?.clip.duelGroup===clip.duelGroup&&owner===previous.item){
        previous.clip.length=clip.start+clip.length-previous.clip.start;
      }else sources.push({item:owner,clip:clip.duelGroup?{...clip,mode:clip.mode==='overhead'?'overhead':'orbit',detail:'',from:0,to:1}:clip});
    }
    const rows=sources.map(({item:owner,clip:c})=>({
      cameraId:owner.id,from:c.from,to:c.to,joinStyle:c.joinStyle,
      start:c.start,end:+(c.start+c.length).toFixed(6),frame:c.frame,detail:c.detail,
      lighting:Object.hasOwn(lights,c.lighting)?c.lighting:undefined,
      movement:Object.hasOwn(moves,c.mode)?c.mode:undefined
    }));
    if(editor.restore({replaceIds:sequence.map(v=>v.clip.id),intro:item.shotIntro||'',rows})){
      seek(0);switchView(false);closeInspector();$('timeline').hidden=true;
    }
  };
  chatPanel=setupDialogue({editor,currentBackdrop:()=>data.backdrop,removalRequest,
    frameBridge({at:[x,y,z]=[0,0,0],yaw=0,length,rise}){
      switchView(false);
      const a=yaw*Math.PI/180,d=length*1.28/Math.min(1.85,sceneCamera.aspect);
      orbit.target.set(x,z-rise*.28,-y);
      sceneCamera.position.set(x+Math.sin(a)*d,z+d*.16,-y+Math.cos(a)*d);
      orbit.update();
    },
    preparePanel(){
      if(!inspector.hidden)closeInspector();
      if(innerWidth<1500&&!library.hidden&&($('camera-panel').hidden||innerWidth<700))showPanel(null);
    },
    async applyFeedback({lighting,blueprint}){
      if(recorder||routeDraft)throw Error('录制或画线中，暂未应用修改。');
      if(playing)seek(time);
      if(blueprint){
        await blender.ready();
        await blender.buildAI(blueprint,{lighting,preserve:true});
      }else{
        data.lighting=lighting;
        save();
      }
    },
    execute:runCommand, notify:setStatus,
    blender,
    pauseForDirection:text=>{
      if(playing&&!recorder&&/找|走|跑|靠近|抱|面前|来到/.test(text))seek(time);
    },
    context:()=>({
      selected:active().name,lighting:data.lighting,backdrop:data.backdrop?.blueprint||data.backdrop?.layout||data.backdrop?.name,clay:!!data.clay,poses:Object.values(poseNames),
      items:data.items.filter(i=>!i.hidden).map(i=>({name:i.name,type:i.type,position:i.pos,held:i.holdAt!=null,locked:i.locked,path:!!i.path.length,pose:i.pose,rotation:i.rotation}))
    })
  });
  window.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||recorder)return;
    suggestions.hidden=true;
    if(!$('dialogue').hidden){chatPanel.close();return;}
    showPanel(null);closeInspector();
    $('prompt').blur();
  });
}

function runCommand(text,original=text){
  if(recorder||routeDraft)throw Error('请先结束绘制或录制');
  if(/^(?:切换到?|开启|打开|显示|使用)?白模(?:模式)?$/.test(text))return setClay(true);
  if(/^(?:(?:切换到?|恢复)?(?:原色|彩色)|(?:关闭|退出)白模)(?:模式)?$/.test(text))return setClay(false);
  if(text==='撤销')return historyStep(-1);
  if(text==='播放')return playTimeline();
  if(text==='暂停')return seek(time);
  if(text==='俯视图')return $('top-view').click();
  if(text==='机位视角')return switchView(true);
  if(text==='导演视角')return switchView(false);
  if(!allModelsReady())throw Error('请等待人物加载完成');
  const operation=text.trim().replace(/[。！!]$/,'').match(/^(?:请)?(选中|聚焦|编辑路线|打开属性|切换|旋转)(.+?)(?:到(-?\d+(?:\.\d+)?)度)?$/);
  if(operation){
    const [,op,name,degrees]=operation;
    const choices=data.items.filter(i=>!i.hidden&&i.name===name.trim()&&(op!=='切换'||i.type==='camera'));
    if(choices.length!==1)throw Error('请使用图层中唯一、可见的对象全名');
    const item=choices[0];
    if(['旋转','编辑路线'].includes(op)&&item.locked)throw Error('请先解锁'+item.name);
    if(op==='旋转'&&(!degrees||Math.abs(Number(degrees))>360||item.attached))throw Error('请使用独立对象并指定 -360 到 360 度');
    if(op==='编辑路线'&&(item.type==='prop'||item.keys?.length))throw Error('请选择角色或没有关键帧的机位');
    seek(time);select(item.id);
    if(op==='聚焦')$('focus').click();
    else if(op==='切换')switchView(true,item.id);
    else if(op==='打开属性')openDetails();
    else if(op==='编辑路线')beginRoute();
    else if(op==='旋转'){
      const angles=anglesOf(item);angles[1]=Number(degrees);
      setAngles(item,angles);select(item.id);save();
      if(get(item.id)!==item)throw Error('旋转时发生碰撞，已回退');
    }else switchView(false);
    return;
  }
  const actors=data.items.filter(item=>item.type==='actor'&&!item.hidden);
  const request=parseCommand(text,actors,actors.includes(active())?active():null,poseNames);
  verifyDirection(original,request,actors);
  const {actor,target,steps}=request;
  if(actor.locked)throw Error('请先在图层解锁'+actor.name);
  if(!target&&steps.length===1&&steps[0].pose!=='hold'){
    const {pose,seconds}=steps[0];
    select(actor.id);
    applyPose(pose);
    if(seconds&&get(actor.id)===actor){
      addTimedClip('pose',seconds);
      play();
    }
    return;
  }
  if(target?.attached)throw Error(target.name+' 正在使用道具，请先让该角色离开道具');
  const targetTime=target?.holdAt??time;
  const mover=actor.holdAt!=null&&!request.move?.along?{...actor,pos:actorFrame(actor).value.point}:actor;
  const route=target?planApproach({...request,actor:mover},actorFrame(target).value):null;
  const prior=actor.clips||[];
  const existing=route?keepIndependentClips(actor):prior;
  if(route)route.begin=Math.max(route.begin,...existing.map(c=>c.start+c.length));
  const start=route?route.begin+route.seconds:Math.max(time,...clipsFor(actor).map(c=>c.start+c.length));
  const clips=compileSteps(request,start,route?.yaw??actor.visual.root.rotation.y);
  seek(route?0:start);
  delete actor.holdAt;
  if(target&&(target.path.length>1||target.clips?.length))target.holdAt=targetTime;
  if(route){
    if(request.move?.along)actor.drawnPath??=actor.path;
    else delete actor.drawnPath;
    delete actor.headingOffset;
    actor.path=route.path;actor.pos=[...route.path[0]];
    actor.begin=route.begin;
    actor.seconds=route.seconds;
    actor.pose=request.move?.run?'run':'stand';
    actor.attached=null;
    delete actor.routeClips;
  }
  actor.clips=[...existing,...clips];
  selectedClip=null;
  select(actor.id);tracks();save();
  if(get(actor.id)!==actor)throw Error('起点发生碰撞，请调整站位');
  const summary=[target&&'走近'+target.name,...steps.map(step=>step.label)].filter(Boolean).join(' → ');
  setStatus(actor.name+' · '+summary+(existing.length<prior.length?'，已替换上次走位动作':'')+'，可撤销');
  play();
  if(route){
    const label=actor.name+' → '+target.name+'（原地）'+(steps.length?' · '+steps.map(s=>s.label).join(' → '):'');
    const done=new Promise(resolve=>{routePreview={resolve,end:clips.at(-1)?clips.at(-1).start+clips.at(-1).length:start};});
    return {label,done};
  }
}

const {sync:syncBackdrop,load:loadBackdrop,generate,remove:clearBackdrop}=setupBackdrop({scene,grid,project:()=>data,save,notify:setStatus,refreshRemoval});
const blender=setupBlender({notify:setStatus,
  generate:layout=>{seek(time);generate(layout);},load:loadBackdrop,project:()=>data,busy:()=>!!(recorder||routeDraft||playing)});
function components(asset){
  const plan=asset?.blueprint;
  return ['ops','parts'].flatMap(key=>(plan?.[key]||[]).map((row,index)=>({
    key,index,name:key==='ops'?row.name:row[1],count:key==='parts'?(row[9]??1):1,
    at:key==='ops'?row.at:row.slice(2,5)
  })));
}
async function removeScene(asset,part){
  if(!asset||asset!==data.backdrop)throw Error('当前场景已切换，请在场景面板选择要删除的内容。');
  prepareRemoval();
  if(!part||components(asset).length===1){
    clearBackdrop();
  }else{
    const plan=structuredClone(asset.blueprint);
    plan[part.key].splice(part.index,1);
    await blender.ready();
    if(asset!==data.backdrop)throw Error('场景已切换，未删除构件。');
    await blender.buildAI(plan,{preserve:true});
  }
  setStatus('已删除「'+(part?.name||asset.name)+'」，可撤销。');
}
function refreshRemoval(asset){
  $('scene-removal').hidden=!asset;
  const parts=components(asset),list=$('component-list');
  list.hidden=!parts.length;
  list.querySelector('summary').textContent='场景构件（'+parts.length+' 组）';
  list.querySelector('div').replaceChildren(...parts.map(part=>{
    const row=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button');
    label.textContent=part.name+(part.count>1?' × '+part.count:'');
    const pos=document.createElement('small');
    pos.textContent=(part.at||[]).map(v=>+v.toFixed(2)).join(', ');
    label.append(pos);button.textContent=parts.length===1?'删除场景':part.count>1?'删除整组':'删除';
    button.onclick=async()=>{
      button.disabled=true;
      try{await removeScene(asset,part);}catch(error){setStatus(error.message);}
      finally{button.disabled=false;}
    };
    row.append(label,button);return row;
  }));
}
$('remove-scene').onclick=()=>removeScene(data.backdrop).catch(error=>setStatus(error.message));
function removalRequest(text){
  const match=text.match(/^(?:请)?(?:(?:删除|删掉|移除|清除|清空)(.+?)|把(.+?)(?:删除|删掉|移除|清除|清空))[。！!]?$/);
  if(!match)return;
  const name=(match[1]||match[2]).trim(),asset=data.backdrop;
  if(/^(?:当前的?)?(场景|布景|白模|白模场景)$/.test(name)){
    if(!asset)throw Error('当前是空白片场。');
    return {label:'场景「'+asset.name+'」（保留人物、道具和机位）',run:()=>removeScene(asset)};
  }
  if(/^(?:当前的?)?(模型|物体|对象)$/.test(name))throw Error('请指明删除对象，例如“删除选中的模型”或“删除当前场景”。');
  const items=/^(?:当前)?选中(?:的)?(?:对象|模型|物体|角色|道具)$/.test(name)?[active()]:data.items.filter(i=>i.name===name);
  const parts=components(asset).filter(p=>p.name===name);
  const whole=asset?.name===name;
  const total=items.length+parts.length+Number(whole);
  if(!total)throw Error('未找到「'+name+'」。请使用图层或场景构件中的完整名称。');
  if(total>1)throw Error('有多个同名对象，请在图层或场景构件中选择要删除的那一项。');
  if(items.length){
    const item=items[0],label=item.name;
    return {label:'图层「'+label+'」',run:()=>{
      if(item.name!==label)throw Error('图层已改名，请按新名称选择。');
      removeItem(item);
    }};
  }
  if(!whole&&components(asset).length===1)return {label:'唯一构件「'+name+'」并清空布景',run:()=>removeScene(asset)};
  return {label:(whole?'场景':'构件')+'「'+name+'」'+(parts[0]?.count>1?'整组 '+parts[0].count+' 件':''),run:()=>removeScene(asset,parts[0])};
}
syncBackdrop();
initializeEditor();initializeIcons();initWorkspace();resizeStage();resizeFilm();lists();draftUi();save();
transform.detach();stage.classList.add('idle');
projects({base,validate:validateProject,busy:()=>!!recorder,checkpoint:rememberWorkspace});
if(existing){
  if(!data.items.some(item=>item.type==='actor'))updateModelStatus();
  try{
    const view=JSON.parse(localStorage.getItem(key+'.view'));
    if(view)resumeWorkspace(view);
  }catch(error){console.warn(error);setStatus('已打开工程，部分界面状态未能恢复。');}
  // Keep undo/redo within this tab only. Ignore it if another tab changed the project.
  try{
    const prior=JSON.parse(sessionStorage.getItem(key+'.undo'));
    if(prior?.entries?.[prior.index]===history[0]&&history.length===1){
      history=prior.entries;historyIndex=prior.index;
      $('undo').disabled=historyIndex<=0;$('redo').disabled=historyIndex>=history.length-1;
    }
  }catch{}
  window.addEventListener('pagehide',()=>{
    rememberWorkspace();
    try{
      const start=Math.max(0,historyIndex-15);
      const snapshot=JSON.stringify({entries:history.slice(start,historyIndex+6),index:historyIndex-start});
      if(snapshot.length<750000)sessionStorage.setItem(key+'.undo',snapshot);
    }catch{}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)rememberWorkspace();});
  setInterval(()=>{if(!document.hidden)rememberWorkspace();},2000);
  requestAnimationFrame(frame);
}
function rememberWorkspace(){
  if(!existing)return;
  const view={position:sceneCamera.position.toArray(),target:orbit.target.toArray(),time,cameraMode,
    currentId,selectedClip,gizmoMode,idle:stage.classList.contains('idle'),
    panel:library.hidden?null:document.querySelector('[data-panel][aria-pressed=true]')?.dataset.panel,
    tab:inspector.hidden?null:inspectorTab,timeline:!$('timeline').hidden,events:!$('events').hidden,
    draft:editor.snapshot(),chat:chatPanel.snapshot(),routeDraft,blender:$('blender-tools').open};
  try{
    const value=JSON.stringify(view);
    if(localStorage.getItem(key+'.view')!==value)localStorage.setItem(key+'.view',value);
  }catch{setStatus('浏览器存储空间不足，请导出工程备份。');}
}
function resumeWorkspace(view){
  if(get(view.currentId))currentId=view.currentId;
  seek(view.time);selectedClip=view.selectedClip;
  sceneCamera.position.fromArray(view.position);orbit.target.fromArray(view.target);orbit.update();
  $('blender-tools').open=view.blender;
  document.querySelector('[data-mode="'+view.gizmoMode+'"]')?.click();
  switchView(view.cameraMode);select(currentId);showPanel(view.panel);
  if(view.tab){inspector.hidden=false;setInspector(view.tab);}
  if(view.idle){transform.detach();stage.classList.add('idle');}
  $('timeline').hidden=!view.timeline;
  if(view.events&&$('events').hidden)$('event-toggle').click();
  tracks();editor.resume(view.draft);chatPanel.resume(view.chat);
  if(view.routeDraft?.id===currentId){
    beginRoute();
    if(routeDraft&&active().type==='actor'){routeDraft={...view.routeDraft,pointer:null};draftUi();}
  }
  resizeStage();
}
