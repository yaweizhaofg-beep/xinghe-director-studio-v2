const $ = id => document.getElementById(id);
import {templates,parseLayout} from './layout.js';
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

export function setupBlender({openPanel,notify,load,project,busy,generate}){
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
      status('已断开联动');
      return;
    }
    try{
      directory=await window.showDirectoryPicker({mode:'readwrite',id:'xinghe-stage'});
      $('link-folder').textContent='断开联动';
      $('send-job').hidden=false;
      status('已选 '+directory.name+'，请确认插件也选了此文件夹');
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
      pending=null;
      $('cancel-job').hidden=true;
      await load(file,templates[task.job.kind]);
      status('已接收 '+templates[task.job.kind]+'，可撤销');
    }catch(error){
      if(error.name==='NotFoundError'&&task===pending){
        setTimeout(()=>receive(task),800);
        return;
      }
      if(pending&&pending!==task)return;
      status(error.message);
    }
    pending=null;
    waiting(false);
  }

  $('send-job').onclick=async()=>{
    if(!directory||pending)return;
    try{
      const task={job:recipe(),directory,project:project(),original:project().backdrop,deadline:Date.now()+90000};
      pending=task;
      waiting(true);
      const handle=await directory.getFileHandle('xinghe-request.json',{create:true});
      const existing=await handle.getFile();
      if(existing.size && (existing.size>32768||JSON.parse(await existing.text()).format!=='xinghe-stage-1')){
        throw Error('同名文件已存在，请改用专用空文件夹');
      }
      const stream=await handle.createWritable();
      if(pending!==task){await stream.abort();return;}
      await stream.write(JSON.stringify(task.job));
      await stream.close();
      status('等待 Blender 搭建 '+templates[task.job.kind]+'…');
      receive(task);
    }catch(error){pending=null;waiting(false);status('发送失败：'+error.message);}
  };

  $('build-local').onclick=()=>{
    try{generate(recipe());}catch(error){status(error.message);}
  };
  return text=>{
    const layout=parseLayout(text,project().backdrop?.layout);
    if(!layout)return false;
    for(const key of ['kind',...fields])$('build-'+key).value=layout[key];
    if(/blender/i.test(text)){
      openPanel();$('blender-tools').open=true;
      status('搭建单已准备好，'+(directory?'点「发送搭建」':'请选择联动文件夹或下载搭建单'));
    }else generate(layout,/白模/.test(text)?true:/彩色|原色/.test(text)?false:undefined);
    return true;
  };
}
