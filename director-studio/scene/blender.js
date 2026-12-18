const $ = id => document.getElementById(id);
const templates = {station:'车站大厅', office:'办公室', palace:'宫殿正厅'};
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

export function setupBlender({openPanel,notify,load,project,busy}){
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

  return text=>{
    const match=text.match(/^(?:请)?(?:用\s*Blender\s*)?(?:搭建|创建|生成)(?:一个)?(办公室|车站大厅|车站|宫殿正厅|宫殿)(.*)$/i);
    if(!match)return false;
    openPanel();
    $('blender-tools').open=true;
    $('build-kind').value=match[1].startsWith('车站')?'station':match[1].startsWith('宫殿')?'palace':'office';
    const parameters=match[2];
    const values=[parameters.match(/宽\s*(\d+)/),parameters.match(/(?:深|长)\s*(\d+)/),parameters.match(/(\d+)\s*排/)];
    fields.forEach((key,i)=>{if(values[i])$('build-'+key).value=values[i][1];});
    recipe();
    status('请核对搭建参数，'+(directory?'点「发送搭建」':'选择联动文件夹或下载搭建单'));
    return true;
  };
}
