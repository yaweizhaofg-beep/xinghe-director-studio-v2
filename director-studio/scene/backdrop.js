import {buildLayout,templates} from './layout.js';
import { GLTFLoader } from '../../vendor/three/GLTFLoader.js';
import * as T from '../../vendor/three/three.module.js';

const stationHash='c53f6b8ea0af4c7540499128bcbcdf15c363f19f93efb2c074ac0c99bad6d88d';
export function stationSettings(){
  return {hash:stationHash,name:'车站大厅',x:0,y:0,z:0,scale:1,angle:0};
}
async function station(){
  const response=await fetch(new URL('../models/station.glb',import.meta.url));
  if(!response.ok)throw Error('车站场景载入失败，请重试');
  return response.blob();
}

// The project stores a content hash. Embedded textures and geometry stay on this device.
function storeAsset(hash, file) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('xinghe-spatial-v2-scenes',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('assets');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction('assets',file?'readwrite':'readonly');
      const store=tx.objectStore('assets');
      const op=file?store.put(file,hash):store.get(hash);
      tx.oncomplete=()=>{db.close();resolve(op.result);};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  });
}

async function decode(buffer){
  const header=new DataView(buffer);
  if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2)throw Error('请选择 Blender 导出的 GLB 2.0 文件');
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>{
    if(!/^(blob:|data:)/.test(url))throw Error('请把外部纹理打包到 GLB');
    return url;
  });
  const result=await new GLTFLoader(manager).parseAsync(buffer,'');
  const root=result.scene;
  root.traverse(n=>{if(n.isMesh)n.receiveShadow=true;});
  const bounds=new T.Box3().setFromObject(root);
  if(bounds.isEmpty())throw Error('文件里没有可显示的模型');
  const group=new T.Group();
  group.add(root);
  return group;
}
function dispose(group){
  group?.traverse(node=>{
    if(node.isInstancedMesh)node.dispose();
    node.geometry?.dispose();
    for(const material of [node.material].flat()){
      if(!material)continue;
      for(const value of Object.values(material))if(value?.isTexture)value.dispose();
      material.dispose();
    }
  });
}

export function setupBackdrop({scene,grid,project,save,notify,refreshRemoval}){
  const $=id=>document.getElementById(id);
  let current, hash, revision=0;
  function display(group,asset){
    if(current){scene.remove(current);dispose(current);}
    current=group;hash=asset?.hash;
    if(group){group.userData.backdrop=true;scene.add(group);}
    $('download-scene').hidden=!!asset?.layout;
    if(asset?.layout)for(const field of ['kind','width','depth','rows'])$('build-'+field).value=asset.layout[field];
    grid.visible=!group;
    $('backdrop-name').textContent=asset?.name||'空白片场';
    $('backdrop-options').hidden=!asset;
    refreshRemoval(asset);
    if(!asset)$('backdrop-options').open=false;
    if(asset){
      for(const key of ['x','y','z','scale','angle'])$('scene-'+key).value=asset[key];
      place(asset);
    }
  }
  function place(asset){
    if(!current)return;
    current.position.set(asset.x,asset.y,asset.z);
    current.scale.setScalar(asset.scale);
    current.rotation.y=T.MathUtils.degToRad(asset.angle);
  }
  $('station').onclick=async()=>{
    const token=++revision;
    try{
      const group=await decode(await (await station()).arrayBuffer());
      if(token!==revision){dispose(group);return;}
      const asset=stationSettings();
      project().backdrop=asset;
      display(group,asset);save();notify('已载入车站大厅');
    }catch(error){notify(error.message);}
  };
  $('scene-file').onchange=async event=>{
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    const token=++revision;
    try{
      const model=await modelFile(file,notify);
      if(token===revision)await load(model,model.name);
    }catch(error){notify('导入失败：'+error.message);}
  };
  async function load(file,name,blueprint,options={}){
    const token=++revision;
    notify('正在读取 '+name);
    const buffer=await file.arrayBuffer();
    const digest=await crypto.subtle.digest('SHA-256',buffer);
    const id=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    const group=await decode(buffer);
    try{await storeAsset(id,file);}catch{dispose(group);throw Error('浏览器空间不足，无法保存场景');}
    if(token!==revision){dispose(group);throw Error('已切换场景');}
    const previous=(options.preserve||$('retain-placement').checked)?project().backdrop:null;
    const asset={x:0,y:0,z:0,scale:1,angle:0,...previous,hash:id,name};
    delete asset.layout;
    asset.belowGround=new T.Box3().setFromObject(group).min.y<-.25;
    if(blueprint)asset.blueprint=blueprint;
    else delete asset.blueprint;
    if(blueprint&&!options.preserve)project().clay=true;
    if(options.lighting)project().lighting=options.lighting;
    project().backdrop=asset;
    display(group,asset);save();notify('已载入 '+name+'，可在场景面板调节位置和比例');
  }
  $('download-scene').onclick=async()=>{
    const asset=project().backdrop;
    if(!asset)return;
    try{
      const file=asset.hash===stationHash?await station():await storeAsset(asset.hash);
      if(!file)throw Error('本机缺少原始布景，请先导入 GLB');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);
      a.download=asset.name.replace(/\.glb$/i,'')+'.glb';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),5000);
      notify('已下载原始布景，人物、机位与摆放参数请另存工程');
    }catch(error){notify(error.message);}
  };
  function remove(){
    revision++;delete project().backdrop;display(null);save();
  };
  for(const key of ['x','y','z','scale','angle']){
    $('scene-'+key).onchange=event=>{
      const asset=project().backdrop;
      const value=event.target.valueAsNumber;
      if(!Number.isFinite(value)||(key==='scale'&&value<=0)){event.target.value=asset[key];return;}
      asset[key]=value;place(asset);save();
    };
  }
  async function sync(){
    const token=++revision,asset=project().backdrop;
    if(!asset){display(null);return;}
    if(asset.layout){display(buildLayout(asset.layout),asset);return;}
    if(current&&asset.hash===hash){
      refreshRemoval(asset);
      $('backdrop-name').textContent=asset.name;
      place(asset);
      for(const key of ['x','y','z','scale','angle'])$('scene-'+key).value=asset[key];
      return;
    }
    display(null,asset);
    try{
      const file=asset.hash===stationHash?await station():await storeAsset(asset.hash);
      if(!file)throw Error('请在「场景」重新导入 '+asset.name);
      const group=await decode(await file.arrayBuffer());
      if(token!==revision){dispose(group);return;}
      display(group,asset);
    }catch(error){if(token===revision)notify(error.message);}
  };
  function generate({kind,width,depth,rows}){
    const layout={kind,width,depth,rows},group=buildLayout(layout);
    const previous=$('retain-placement').checked?project().backdrop:null;
    const asset={x:0,y:0,z:0,scale:1,angle:0,...previous,layout,name:templates[kind]};
    delete asset.hash;delete asset.blueprint;delete asset.belowGround;
    revision++;project().backdrop=asset;
    display(group,asset);save();
    notify(asset.name+' · '+width+' × '+depth+' 米 · '+rows+' 排，可撤销');
  }
  return {sync,load,generate,remove};
}

async function modelFile(file,notify){
  if(file.size>128*1024*1024)throw Error('模型不能超过 128 MB。');
  if(/\.glb$/i.test(file.name))return file;
  if(!/\.blend$/i.test(file.name))throw Error('请使用 .blend 或 .glb 文件。');
  if(!['http://127.0.0.1:8764','http://localhost:8764'].includes(location.origin))
    throw Error('直接导入 .blend 需要本地版，当前页面请导入 GLB。');
  notify('本机 Blender 正在转换 '+file.name);
  let response;
  try{
    response=await fetch('http://127.0.0.1:8765/convert',{
      method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file,signal:AbortSignal.timeout(115000)
    });
  }catch{throw Error('请启动最新版 Blender 联动服务，或在 Blender 中导出 GLB 后导入。');}
  if(!response.ok)throw Error(await response.text()||'请更新 Blender 联动服务。');
  return new File([await response.blob()],file.name.replace(/\.blend$/i,'.glb'),{type:'model/gltf-binary'});
}
function propGeometry(group){
  const bounds=new T.Box3().setFromObject(group);
  const center=bounds.getCenter(new T.Vector3());
  group.position.set(-center.x,-bounds.min.y,-center.z);
  return group;
}
export async function importProp(file,notify){
  const model=await modelFile(file,notify);
  const bytes=await model.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  const group=propGeometry(await decode(bytes));
  try{await storeAsset(hash,model);}catch{dispose(group);throw Error('本机模型存储空间不足。');}
  return {hash,group};
}
export async function mountProp(root,hash){
  const stored=await storeAsset(hash);
  if(!stored)throw Error('本机未找到道具模型，请重新导入。');
  const group=propGeometry(await decode(await stored.arrayBuffer()));
  if(root.parent)root.add(group);else dispose(group);
}
export {dispose};
