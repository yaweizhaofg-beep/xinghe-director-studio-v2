import {highlight} from './shot-editor.js';
import {directorEndpoint} from './ai-config.js?v=star1';

import {catalog,chat} from './xinghe-text.js?v=cinema1';
export function setupDialogue({execute,context,notify,editor,pauseForDirection}){
  const $=id=>document.getElementById(id);
  const panel=$('dialogue'),log=$('messages'),input=$('prompt'),toggle=$('chat-toggle');
  const history=[],status=$('ai-status'),retry=$('ai-retry');
  let mode='local',pending=false,version=0;
  function message(role,text,remember=true){
    const line=document.createElement('p');
    highlight(line,(role==='user'?'你 · ':'导演 · ')+text);
    log.append(line);log.scrollTop=log.scrollHeight;
    if(remember)history.push({role,content:text});
    if(history.length>6)history.shift();
  }
  const modal=$('models-dialog'),key=$('star-key'),route=$('text-route'),model=$('text-model');
  const info=$('models-error'),refresh=$('refresh-all'),save=$('models-save');
  const shared=!!directorEndpoint,store='xinghe.director.text.selection';
  let selected=null,models=[],revision=0;
  const option=(label,value)=>new Option(label,value);
  let preferred='';
  try{preferred=localStorage.getItem(store)||'';}catch{}
  function apply(command,original){
    const result=execute(command,original);
    if(!result?.done)return message('assistant','已执行「'+command+'」');
    message('assistant','正在预演 '+result.label);
    const line=log.lastElementChild,entry=history.at(-1);
    result.done.then(outcome=>{
      entry.content=outcome+' · '+result.label;
      line.textContent='导演 · '+entry.content;
    });
  }
  function state(enabled,hint){
    version++;
    history.length=0;
    log.replaceChildren();
    mode=enabled?'ai':'local';
    toggle.textContent=enabled?'AI 对话':'本地指令';
    status.textContent=hint;
    retry.hidden=!shared||enabled;
    $('offline').hidden=!enabled;
    $('model-open').textContent=enabled?selected.model:'选模型';
    $('model-open').title=enabled?selected.route+' / '+selected.model:'选择星核文本模型';
    input.placeholder=enabled?'描述你想让人物或机位做什么':'描述画面，或点 ＋ 添加光效和运镜';
  }
  async function service(payload){
    const result=await fetch(directorEndpoint,{method:payload?'POST':'GET',credentials:'omit',redirect:'error',
      headers:payload?{'Content-Type':'application/json'}:{},signal:AbortSignal.timeout(95000),
      body:payload?JSON.stringify(payload):undefined});
    const data=await result.json();
    if(!result.ok)throw Error(data.error||'导演服务连接失败');
    return data;
  }
  function renderModels(){
    model.replaceChildren(...models.filter(m=>m.route===route.value).map(m=>option(m.model,m.model)));
    const match=models.find(m=>m.route===route.value&&m.route+'/'+m.model===preferred);
    if(match)model.value=match.model;
    save.disabled=!model.value;
  }
  function renderRoutes(){
    const routes=new Map(models.map(m=>[m.route,m.name]));
    route.replaceChildren(...Array.from(routes,([id,name])=>option(name+' · '+id,id)));
    const match=models.find(m=>m.route+'/'+m.model===preferred);
    if(match)route.value=match.route;
    renderModels();
  }
  route.onchange=renderModels;
  key.oninput=()=>{revision++;models=[];renderRoutes();refresh.disabled=false;info.textContent='';};
  async function load(){
    const id=++revision;
    refresh.disabled=save.disabled=true;
    info.textContent='正在查询星核文本线路…';
    try{
      const result=shared?await service():await catalog(key.value.trim());
      if(id!==revision)return;
      models=result.models;
      if(!models?.length)throw Error('没有可用的文本模型，请检查授权');
      renderRoutes();
      info.textContent='已读取 '+models.length+' 个文本模型'+(result.failed?'，部分线路不可用':'');
    }catch(error){
      if(id!==revision)return;
      models=[];renderRoutes();
      info.textContent=error instanceof TypeError?'连接失败，请检查网络和跨域设置':error.message;
    }finally{if(id===revision)refresh.disabled=false;}
  }
  refresh.onclick=load;
  function open(){
    modal.showModal();info.textContent='';
    key.value=selected?.key||'';
    models=selected?.models||[];
    renderRoutes();
    if(shared&&!models.length)load();
  }
  if(shared){
    $('key-line').hidden=true;
    $('models-info').textContent='统一服务端提供星核文本模型，无需个人密钥。';
  }
  retry.onclick=$('configure-ai').onclick=$('model-open').onclick=open;
  $('models-close').onclick=()=>modal.close();
  modal.onclose=()=>{revision++;key.value='';refresh.disabled=false;};
  save.onclick=()=>{
    if(!models.some(m=>m.route===route.value&&m.model===model.value))return;
    selected={key:shared?'':key.value.trim(),route:route.value,model:model.value,models};
    preferred=selected.route+'/'+selected.model;
    try{localStorage.setItem(store,preferred);}catch{}
    state(true,'星核文本 · '+preferred+'。发送时将提交场景摘要和最近对话，按星核积分计费。');
    modal.close();notify('已启用 '+selected.model);
  };
  $('offline').onclick=()=>state(false,'当前使用本地指令。点选模型可重新启用。');
  $('models-clear').onclick=()=>{
    selected=null;preferred='';models=[];renderRoutes();
    try{localStorage.removeItem(store);}catch{}
    state(false,'已清除文本模型配置');modal.close();notify('已清除文本模型配置');
  };
  async function ask(payload){
    const {key,route,model}=selected;
    return shared?service({...payload,route,model}):chat({key,route,model},payload);
  }
  toggle.onclick=()=>{panel.hidden=!panel.hidden;log.scrollTop=log.scrollHeight;};
  $('chat-close').onclick=()=>panel.hidden=true;
  $('chat-clear').onclick=()=>{version++;history.length=0;log.replaceChildren();};
  $('command').onsubmit=async event=>{
    event.preventDefault();
    $('suggestions').hidden=true;
    if(pending)return;
    let draft;
    try{draft=editor.read();}catch(error){return notify(error.message);}
    const {plan,snapshot}=draft;
    const text=plan?.text||input.value.trim();
    if(!text)return;
    if(text.length>1000&&(!plan||mode!=='local'))return notify('展开预设后超过 1000 字，请分次发送。');
    if(mode!=='local')pauseForDirection(text);
    const payload={text,history:history.slice(),scene:context()};
    const check=version,usingAI=mode!=='local';
    message('user',text);input.value='';input.blur();
    if(plan){
      editor.reset();panel.hidden=false;
      editor.output(log,plan,snapshot);
      if(!usingAI)return;
    }
    try{
      let command=text;
      if(usingAI){
        pending=true;input.placeholder='正在理解你的要求…';
        panel.hidden=false;
        const result=await ask(payload);
        if(check!==version)return;
        if(result.task)status.textContent='星核文本 · '+preferred+' · 任务 '+result.task;
        if(plan)return message('assistant',result?.reply||'已保留分镜。点击新建机位预演查看运镜。');
        if(typeof result?.reply==='string'&&!result.command)return message('assistant',result.reply);
        if(typeof result?.command!=='string'||!result.command.trim()||result.command.length>1000)throw Error('未获得可执行的指令');
        command=result.command.trim();
        if(JSON.stringify(payload.scene)!==JSON.stringify(context()))throw Error('场景已改变，请重新发送');
        if(command==='撤销'||!$('auto-run').checked){
          message('assistant','建议执行「'+command+'」');
          const run=document.createElement('button');
          run.textContent='确认执行';
          run.onclick=()=>{
            run.disabled=true;
            try{if(check!==version||JSON.stringify(payload.scene)!==JSON.stringify(context()))throw Error('场景或配置已改变，请重新发送');apply(command,text);}
            catch(error){notify(error.message);message('assistant',error.message,false);}
          };
          log.append(run);log.scrollTop=log.scrollHeight;return;
        }
      }
      apply(command,text);
    }catch(error){
      if(check!==version)return;
      const reason=error.name==='TimeoutError'?'请求超时，可能已计费，请先核对星核任务记录':error instanceof TypeError||error instanceof SyntaxError?'服务未返回有效指令，请检查连接后重试':error.message;
      message('assistant',reason,false);notify(reason);panel.hidden=false;
      if(!plan&&!input.value)input.value=text;
    }finally{
      pending=false;
      input.placeholder=mode==='local'?'描述画面，或点 ＋ 添加光效和运镜':'描述你想让人物或机位做什么';
    }
  };
  state(false,'点「选模型」启用星核文本对话，当前仅执行本地指令。');
}
