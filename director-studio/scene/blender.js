import {localStudio,inspectBlender,describeBlender,sendBlender} from './blender-link.js';
import {validateBlueprint} from './chat-layout.js?v=fix1';
const $ = id => document.getElementById(id);
import {templates} from './layout.js';
const fields = ['width','depth','rows'];

function recipe(){
  const job = {format:'xinghe-stage-1',id:crypto.randomUUID().replaceAll('-',''),kind:$('build-kind').value};
  for(const key of fields){
    const field = $('build-'+key);
    if(!field.reportValidity()) throw Error('请检查尺寸和排数');
    job[key] = field.valueAsNumber;
  }
  return job;
}

export function setupBlender({notify,load,project,busy,generate}){
  let directory, pending;
  function status(message){
    $('link-status').textContent=message;
    notify(message);
  }
  function waiting(value){
    $('send-job').disabled=value;
    $('cancel-job').hidden=!value;
  }
  function cancel(){
    pending?.controller?.abort();
    pending?.reject?.(Error('已停止接收 Blender 场景。'));
    pending=null;
    waiting(false);
    status('已停止接收，已发送的任务仍可在 Blender 中完成');
  }
  $('cancel-job').onclick=cancel;
  $('link-folder').onclick=async()=>{
    if(directory){
      if(pending)cancel();
      directory=null;
      $('link-folder').textContent='选择联动文件夹';
      $('send-job').hidden=true;
      checkConnection();status('已断开联动');
      return;
    }
    try{
      directory=await window.showDirectoryPicker({mode:'readwrite',id:'xinghe-stage'});
      $('link-folder').textContent='断开联动';
      $('send-job').hidden=false;
      checkConnection();status('已选 '+directory.name+'，请确认插件也选了此文件夹');
    }catch(error){
      if(error.name!=='AbortError')status('无法访问文件夹，请下载搭建单');
    }
  };
  if(!window.showDirectoryPicker){
    $('link-folder').hidden=true;
    $('link-status').textContent='此浏览器请使用搭建单，或在桌面 Chrome 中联动。';
  }
  $('download-job').onclick=()=>{
    try{
      const job=recipe();
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(job)],{type:'application/json'}));
      a.download=templates[job.kind]+'-搭建单.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
      status('在 Blender 的导演台面板点「打开搭建单」');
    }catch(error){status(error.message);}
  };

  async function receive(task){
    if(task!==pending)return;
    try{
      if(task.project!==project()||task.original!==project().backdrop)return cancel();
      if(Date.now()>task.deadline)throw Error('等待超时。请检查插件是否在物体模式、文件夹是否一致，也可以手动导入回传的 GLB。');
      const handle=await task.directory.getFileHandle('xinghe-'+task.job.id+'.glb');
      const file=await handle.getFile();
      if(task!==pending)return;
      if(busy()||task.project!==project()||task.original!==project().backdrop){
        throw Error('场景已切换或正忙，请稍后手动导入 '+file.name);
      }
      $('cancel-job').hidden=true;
      const name=task.job.blueprint?.name||templates[task.job.kind];
      await load(file,name,task.job.blueprint,task.options);
      status('已接收 '+name+'，可撤销');
      task.resolve?.();
    }catch(error){
      if(error.name==='NotFoundError'&&task===pending){
        setTimeout(()=>receive(task),800);
        return;
      }
      if(pending&&pending!==task)return;
      status(error.message);task.reject?.(error);
    }
    pending=null;
    waiting(false);
  }

  function sendFolder(job,options){
    return new Promise((resolve,reject)=>{
      const task={job,options,directory,project:project(),original:project().backdrop,deadline:Date.now()+120000,resolve,reject};
      writeFolder(task).catch(error=>{
        if(pending===task){pending=null;waiting(false);}
        reject(error);
      });
    });
  }
  async function writeFolder(task){
      pending=task;
      waiting(true);
      const handle=await task.directory.getFileHandle('xinghe-request.json',{create:true});
      const existing=await handle.getFile();
      if(existing.size && (existing.size>32768||JSON.parse(await existing.text()).format!=='xinghe-stage-1')){
        throw Error('同名文件已存在，请改用专用空文件夹');
      }
      const stream=await handle.createWritable();
      if(pending!==task){await stream.abort();return;}
      await stream.write(JSON.stringify(task.job));
      await stream.close();
      status('等待 Blender 搭建 '+(task.job.blueprint?.name||templates[task.job.kind])+'…');
      receive(task);
  }
  $('send-job').onclick=async()=>{
    if(!directory||pending)return;
    try{await sendFolder(recipe());}catch(error){status(error.message);}
  };

  let connection,checking;
  function paintLink(result){
    const connected=result.state==='ready',folder=result.state==='folder',web=result.state==='web';
    for(const prefix of ['scene','chat']){
      const label=$(prefix+'-ready'),help=$(prefix+'-help'),check=$(prefix+'-check'),choose=$(prefix+'-choose');
      label.dataset.state=connected?'ready':folder?'folder':'offline';
      label.textContent=connected?describeBlender(result):folder?'已选择联动文件夹':web?'网页版 · 插件联动':'Blender 未连接';
      help.hidden=connected||folder;
      help.textContent=help.hidden?'':describeBlender(result);
      if(result.state==='missing'){
        const a=document.createElement('a');
        a.href='https://www.blender.org/download/';a.target='_blank';a.rel='noopener';a.textContent='下载 Blender';
        help.append(' ',a);
      }
      if(web){
        const a=document.createElement('a');
        a.href='http://127.0.0.1:8764/';a.target='_blank';a.rel='noopener';a.textContent='打开已启动的本地版';
        help.append(' ',a);
      }
      check.hidden=folder||web||(prefix==='scene'&&connected);
      choose.hidden=!result.picker||connected;
      check.disabled=choose.disabled=false;
    }
  }
  function checkConnection(action='status'){
    if(directory){
      connection={state:'folder'};paintLink(connection);
      return Promise.resolve(connection);
    }
    if(checking)return checking;
    for(const prefix of ['scene','chat']){
      $(prefix+'-check').disabled=$(prefix+'-choose').disabled=true;
      if(!connection||action!=='status'){
        const label=$(prefix+'-ready');label.dataset.state='checking';
        label.textContent=action==='choose'?'请选择 Blender…':'检查 Blender 连接中';
      }
    }
    checking=inspectBlender(action).then(result=>{
      if(directory)result={state:'folder'};
      if(result.state==='cancelled'&&connection)result=connection;
      connection=result;paintLink(result);
      return result;
    }).finally(()=>{checking=null;});
    return checking;
  }
  for(const prefix of ['scene','chat']){
    $(prefix+'-check').onclick=async()=>notify(describeBlender(await checkConnection('reconnect')));
    $(prefix+'-choose').onclick=async()=>notify(describeBlender(await checkConnection('choose')));
  }
  window.addEventListener('focus',()=>{if(localStudio&&!pending)checkConnection();});
  checkConnection();
  async function ready(){
    if(pending||busy())throw Error('请先暂停播放、录制或绘制，等待当前搭建完成。');
    const result=await checkConnection();
    if(!['ready','folder'].includes(result.state))throw Error(describeBlender(result));
  }
  async function buildAI(value,options){
    const blueprint=validateBlueprint(value);
    const job={format:'xinghe-stage-1',kind:'freeform',blueprint,id:crypto.randomUUID().replaceAll('-','')};
    const body=JSON.stringify(job);
    if(new Blob([body]).size>32768)throw Error('搭建单过大，请减少部件。');
    if(pending||busy())throw Error('请暂停播放、录制或绘制，等待当前搭建完成。');
    if(directory)return sendFolder(job,options);
    if(!localStudio)throw Error(describeBlender({state:'web'}));
    const task={project:project(),original:project().backdrop,controller:new AbortController()};
    pending=task;waiting(true);
    const timeout=setTimeout(()=>task.controller.abort(),110000);
    try{
      status('Blender 正在搭建 '+blueprint.name+'…');
      const response=await sendBlender('build',body,task.controller.signal,connection);
      if(!response.ok)throw Error((await response.text()).slice(0,160)||'Blender 搭建失败');
      const file=await response.blob();
      if(task!==pending||busy()||task.project!==project()||task.original!==project().backdrop)
        throw Error('场景状态已改变，未替换当前布景。');
      await load(file,blueprint.name,blueprint,options);
      status('Blender 已生成 '+blueprint.name+'，可撤销');
    }catch(error){
      if(error.name==='AbortError')throw Error('已取消或等待 Blender 超时。');
      checkConnection('reconnect');
      throw error;
    }finally{
      clearTimeout(timeout);
      if(pending===task){pending=null;waiting(false);}
    }
  }

  $('build-local').onclick=()=>{
    try{generate(recipe());}catch(error){status(error.message);}
  };
  return {buildAI,ready,checkConnection};
}
