import {highlight} from './shot-editor.js?v=20261219b';
import {directorEndpoint} from './ai-config.js?v=star1';

import {catalog,chat} from './xinghe-text.js?v=20261219a';
export function setupDialogue({execute,context,notify,editor,preparePanel,pauseForDirection}){
  const $=id=>document.getElementById(id);
  const panel=$('dialogue'),log=$('messages'),input=$('prompt'),toggle=$('chat-toggle');
  const form=$('command'),home=document.createComment('stage composer');
  form.before(home);
  const history=[],status=$('ai-status'),send=form.querySelector('[type=submit]');
  let pending=false,version=0;
  function close(){
    if(panel.hidden)return;
    home.after(form);
    panel.hidden=true;toggle.ariaExpanded='false';toggle.title='展开 AI 对话';
  }
  function show(){
    if(panel.hidden){
      preparePanel();
      status.before(form);
    }
    panel.hidden=false;toggle.ariaExpanded='true';toggle.title='收起 AI 对话';
    toggle.removeAttribute('data-unread');
    log.scrollTop=log.scrollHeight;
  }
  function received(){
    if(panel.hidden)toggle.setAttribute('data-unread','');
    else log.scrollTop=log.scrollHeight;
  }
  function message(role,text,remember=true){
    const turn=document.createElement('div'),meta=document.createElement('small');
    turn.className='chat-turn';turn.dataset.role=role;
    const stamp=document.createElement('time'),now=new Date();
    stamp.dateTime=now.toISOString();
    stamp.textContent=now.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
    meta.append(({user:'你',assistant:'AI 导演',system:'导演台'})[role],stamp);
    const line=document.createElement('p');
    highlight(line,text,editor.actors());
    turn.append(meta,line);log.append(turn);received();
    if(remember)history.push({role,content:text});
    if(history.length>6)history.shift();
    return line;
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
    const line=message('assistant','正在预演 '+result.label),entry=history.at(-1);
    result.done.then(outcome=>{
      entry.content=outcome+' · '+result.label;
      line.textContent=entry.content;if(line.isConnected)received();
    });
  }
  function state(){
    version++;history.length=0;
    const enabled=!!selected;
    $('auto-line').hidden=!enabled;
    $('model-open').textContent=enabled?selected.model:'选模型';
    $('model-open').title=enabled?selected.route+' / '+selected.model:'选择星核文本模型';
    status.textContent=enabled?'发送时将提交场景摘要和近期对话，按星核积分计费。':'选择模型后可与 AI 导演对话。分镜编排和预演可直接使用。';
    if(log.childElementCount)message('system',enabled?'已启用 '+selected.model+'，新对话从这里开始。':'已断开模型连接。',false);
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
  $('model-open').onclick=open;
  $('models-close').onclick=()=>modal.close();
  modal.onclose=()=>{revision++;key.value='';refresh.disabled=false;};
  save.onclick=()=>{
    if(!models.some(m=>m.route===route.value&&m.model===model.value))return;
    selected={key:shared?'':key.value.trim(),route:route.value,model:model.value,models};
    preferred=selected.route+'/'+selected.model;
    try{localStorage.setItem(store,preferred);}catch{}
    state();
    modal.close();notify('已启用 '+selected.model);
  };
  $('models-clear').onclick=()=>{
    selected=null;preferred='';models=[];renderRoutes();
    try{localStorage.removeItem(store);}catch{}
    state();modal.close();notify('已清除文本模型配置');
  };
  async function ask(payload){
    const {key,route,model}=selected;
    return shared?service({...payload,route,model}):chat({key,route,model},payload);
  }
  toggle.onclick=()=>{
    if(!panel.hidden)return close();
    show();input.focus({preventScroll:true});
  };
  $('chat-close').onclick=close;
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
    show();
    if(plan?.shots.some(s=>s.source)){
      let summary;
      try{summary=editor.updateShots(plan.shots);}
      catch(error){message('system',error.message,false);return;}
      message('user',input.value.trim()||text,false);
      input.value='';editor.paint();editor.reset();
      message('system','已同步时间轴\n'+summary,false);
      input.focus({preventScroll:true});return;
    }
    if(!selected&&!plan){
      message('system','消息尚未发送。请先选择模型，再发送输入框里保留的内容。',false);
      return;
    }
    if(selected&&text.length>1000)return message('system','展开预设后超过 1000 字，请分次发送。',false);
    if(selected)pauseForDirection(text);
    const payload={text,history:history.slice(),scene:context()};
    const check=version;
    message('user',text,!!selected);input.value='';editor.paint();input.focus({preventScroll:true});
    if(plan){
      editor.reset();editor.output(log,plan,snapshot);
      if(!selected){
        message('system','分镜已整理好，可写入时间轴预演。',false);
        return;
      }
    }
    const waiting=document.createElement('div');
    waiting.className='chat-wait';waiting.textContent='AI 导演正在回复';
    log.append(waiting);received();
    pending=true;send.disabled=true;
    try{
      const result=await ask(payload);
      if(check!==version)return;
      waiting.remove();
      if(result.task)status.textContent='任务 '+result.task+' · 按星核积分计费';
      if(plan)return message('assistant',result?.reply||'已保留分镜，可写入时间轴预演。');
      if(typeof result?.reply==='string'&&!result.command)return message('assistant',result.reply);
      if(typeof result?.command!=='string'||!result.command.trim()||result.command.length>1000)throw Error('未获得可执行的指令');
      const command=result.command.trim();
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
      apply(command,text);
    }catch(error){
      if(check!==version)return;
      const reason=error.name==='TimeoutError'?'请求超时，可能已计费，请先核对星核任务记录':error instanceof TypeError||error instanceof SyntaxError?'服务未返回有效指令，请检查连接后重试':error.message;
      waiting.remove();message('system',reason,false);
      if(!plan&&!input.value){input.value=text;editor.paint();}
    }finally{
      waiting.remove();pending=false;send.disabled=false;
    }
  };
  state();
  return {close};
}
