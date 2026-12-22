import {setupReferences} from './scene/references.js';
import {connectionRequest,describeBlender} from './scene/blender-link.js';
import {sceneFeedback} from './scene/feedback.js';
import {sceneIntent,validateBlueprint} from './scene/chat-layout.js?v=fix1';
import {highlight} from './shot-editor.js?v=20261219b';
import {directorEndpoint} from './ai-config.js?v=star1';
import {directingBrief,briefSpec} from './director-plan.js';
import {reviewTags} from './ui/plan-tags.js';
import {lightingRequest} from './timeline/shot-lighting.js';

import {catalog,chat} from './xinghe-text.js?v=fix1';
export function setupDialogue({currentBackdrop,removalRequest,execute,applyFeedback,frameBridge,blender,context,notify,editor,preparePanel,pauseForDirection}){
  const $=id=>document.getElementById(id);
  const panel=$('dialogue'),log=$('messages'),input=$('prompt'),toggle=$('chat-toggle');
  const form=$('command'),home=document.createComment('stage composer');
  form.before(home);
  const history=[],status=$('ai-status'),send=form.querySelector('[type=submit]');
  let pending=false,version=0;
  const refs=setupReferences(form,notify,()=>pending);
  function close(){
    if(panel.hidden)return;
    home.after(form);
    panel.hidden=true;toggle.ariaExpanded='false';toggle.title='展开 AI 对话';
  }
  function show(){
    if(panel.hidden){
      preparePanel();
      status.before(form);
      blender.checkConnection();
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
    for(const card of log.querySelectorAll('.prompt-review'))card.updateInfo();
    const enabled=!!selected;
    $('auto-line').hidden=!enabled;
    $('model-open').textContent=enabled?selected.model:'连接模型';
    $('model-open').title=enabled?selected.route+' / '+selected.model:'选择星核文本模型';
    status.textContent=enabled?'已选择 '+selected.model+' · 发送后按星核积分计费。':'AI 模型未连接 · 优化提示词前请先连接模型。';
    if(log.childElementCount)message('system',enabled?'已启用 '+selected.model+'，新对话从这里开始。':'已断开模型连接。',false);
  }
  async function service(payload){
    const result=await fetch(directorEndpoint,{method:payload?'POST':'GET',credentials:'omit',redirect:'error',
      headers:payload?{'Content-Type':'application/json'}:{},signal:AbortSignal.timeout(payload?.blender?315000:95000),
      body:payload?JSON.stringify(payload):undefined});
    const data=await result.json();
    if(!result.ok)throw Object.assign(Error(data.error||'导演服务连接失败'),{status:result.status});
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
  function open(reason=''){
    $('models-title').textContent=selected?'星核模型':'连接 AI 模型';
    const hint=$('model-reason');
    hint.hidden=!reason;hint.textContent=reason;
    modal.showModal();info.textContent='';
    key.value=selected?.key||'';
    models=selected?.models||[];
    renderRoutes();
    if(shared&&!models.length)load();
    if(!shared&&!selected)key.focus();
  }
  function requireModel(reason){
    if(selected)return true;
    message('system',reason,false);
    open(reason);return false;
  }
  function reconnect(){
    selected=null;state();
    open('模型授权已失效，请重新连接。草稿已保留，不会自动重新发送。');
  }
  if(shared){
    $('key-line').hidden=true;
    $('models-info').textContent='统一服务端提供星核文本模型，无需个人密钥。';
  }
  $('model-open').onclick=()=>open();
  $('models-close').onclick=()=>modal.close();
  modal.onclose=()=>{revision++;key.value='';refresh.disabled=false;};
  save.onclick=()=>{
    if(!models.some(m=>m.route===route.value&&m.model===model.value))return;
    selected={key:shared?'':key.value.trim(),route:route.value,model:model.value,models};
    preferred=selected.route+'/'+selected.model;
    try{localStorage.setItem(store,preferred);}catch{}
    state();
    modal.close();notify('已启用 '+selected.model+(input.value.trim()?'，请确认原文后发送。':''));
  };
  $('models-clear').onclick=()=>{
    selected=null;preferred='';models=[];renderRoutes();
    try{localStorage.removeItem(store);}catch{}
    state();modal.close();notify('已清除文本模型配置');
  };
  async function ask(payload,progress){
    const {key,route,model}=selected;
    return shared?service({...payload,route,model}):chat({key,route,model},payload,progress);
  }
  const mode=$('blender-mode'),placeholder=input.placeholder;
  function sceneMode(enabled){
    mode.hidden=!enabled;
    input.placeholder=enabled?'描述空间、方位和陈设，例如左侧吧台、右侧拱窗的咖啡馆':placeholder;
    input.focus({preventScroll:true});
  }
  mode.onclick=()=>sceneMode(false);
  $('optimize-brief').onclick=()=>{
    $('skill-menu').hidden=true;$('skill-add').ariaExpanded='false';
    show();sceneMode(false);
    if(!/^优化(?:分镜|提示词)/.test(input.value)){
      input.setRangeText('优化提示词 ',0,0,'end');editor.paint();
    }
    input.focus();input.setSelectionRange(input.value.length,input.value.length);
    if(!requireModel('优化提示词需要连接文本模型。连接后可以继续编辑，确认发送才会调用模型。'))return;
    notify('先看优化后的提示词，可以直接修改，再确认生成分镜。');
  };
  $('new-white-scene').onclick=()=>{
    $('skill-menu').hidden=true;$('skill-add').ariaExpanded='false';
    show();sceneMode(true);
  };
  $('bridge-example').onclick=()=>{
    $('skill-menu').hidden=true;$('skill-add').ariaExpanded='false';
    if(pending)return;
    show();sceneMode(false);
    const line=message('system','江南石拱桥 · 本机 Blender 示例，无需模型。桥长 28 米，跨度 16 米，高 5 米。生成后替换布景，保留角色与机位，可撤销。',false);
    const controls=document.createElement('form');
    controls.className='bridge-controls';
    controls.innerHTML='<label>桥宽 <input type="number" min="1.5" max="8" step="0.1" value="4" required> 米</label><button>生成白模</button>';
    line.after(controls);received();
    controls.onsubmit=async event=>{
      event.preventDefault();
      if(pending)return;
      const check=version,scene=currentBackdrop(),button=controls.querySelector('button');
      const waiting=document.createElement('div');
      waiting.className='chat-wait';
      pending=send.disabled=button.disabled=true;
      try{
        const response=await fetch(new URL('./examples/jiangnan.json',import.meta.url));
        if(!response.ok)throw Error('示例加载失败');
        const plan=await response.json();
        plan.ops[0].width=controls.querySelector('input').valueAsNumber;
        await blender.ready();
        await renderScene(validateBlueprint(plan),scene,check,waiting);
      }catch(error){if(check===version)message('system',error.message,false);}
      finally{pending=send.disabled=button.disabled=false;}
    };
  };
  async function renderScene(blueprint,scene,check,waiting){
    if(check!==version||scene!==currentBackdrop())throw Error('当前布景已变动，已暂停替换。');
    waiting.textContent='Blender 正在建模并导出 GLB';
    log.append(waiting);received();
    const started=Date.now();
    const elapsed=setInterval(()=>{waiting.textContent='Blender 正在建模并导出 GLB · '+Math.floor((Date.now()-started)/1000)+' 秒';},1000);
    try{
      await blender.buildAI(blueprint);
      if(check!==version)return;
      const bridge=blueprint.ops?.find(o=>o.op==='bridge');
      if(bridge)frameBridge(bridge);
      const count=(blueprint.ops?.length||0)+blueprint.parts.reduce((sum,p)=>sum+(p[9]??1),0);
      message('assistant','Blender 已生成「'+blueprint.name+'」 · '+blueprint.width+' × '+blueprint.depth+' 米，'+count+' 个部件。可继续描述修改，或点顶部撤销。');
      if(!input.value)sceneMode(false);
    }finally{clearInterval(elapsed);waiting.remove();}
  }
  function reviewPrompt(prompt,source,original=prompt){
    const card=document.createElement('section');
    card.className='prompt-review';card.dataset.source=source;card.original=original;
    const head=document.createElement('strong'),note=document.createElement('small');
    const legacy=source==='本地优化';
    head.textContent=legacy?'历史本地模板 · 未调用模型':'优化后的提示词';
    const field=document.createElement('textarea');
    field.setAttribute('aria-label',head.textContent);
    field.value=prompt;field.spellcheck=false;
    const tags=reviewTags(field,editor.actors,editor.cameras);
    const tools=document.createElement('div'),expand=document.createElement('button'),reset=document.createElement('button');
    tools.className='review-tools';
    expand.type=reset.type='button';expand.textContent='放大编辑';reset.textContent='还原原稿';
    tools.append(reset,expand);
    const copy=document.createElement('button'),confirm=document.createElement('button');
    copy.type=confirm.type='button';
    copy.textContent='复制提示词';confirm.textContent='确认生成分镜';
    const info=()=>{
      tags.draw();
      const changed=field.value!==original;
      reset.hidden=!changed;
      note.textContent=(changed?'已修改，将使用当前内容。':'可直接编辑。')+(selected?'生成分镜会调用 '+selected.model+'，按积分计费。':'请先连接 AI 模型。');
      confirm.textContent=selected?'确认生成分镜':'连接模型';
      confirm.disabled=!field.value.trim();copy.textContent='复制提示词';
    };
    card.updateInfo=field.oninput=info;info();
    reset.onclick=()=>{field.value=original;info();field.focus();};
    expand.onclick=()=>{
      const dialog=document.createElement('dialog');
      dialog.className='review-editor';
      dialog.setAttribute('aria-label','编辑优化后的提示词');
      const title=document.createElement('strong'),area=document.createElement('textarea');
      const cancel=document.createElement('button'),save=document.createElement('button');
      title.textContent='编辑优化后的提示词';
      area.value=field.value;area.spellcheck=false;area.setAttribute('aria-label','编辑提示词');
      cancel.textContent='取消';save.textContent='保存修改';
      cancel.onclick=()=>dialog.close();
      save.onclick=()=>{field.value=area.value;info();dialog.close();};
      dialog.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing)save.click();};
      dialog.onclose=()=>dialog.remove();
      dialog.append(title,area,cancel,save);document.body.append(dialog);dialog.showModal();area.focus();
    };
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(field.value);copy.textContent='已复制';}
      catch{window.prompt('复制提示词',field.value);}
    };
    confirm.onclick=async()=>{
      if(pending||!field.value.trim())return;
      if(!requireModel('生成分镜需要连接模型。提示词已保留，连接后请再次确认。'))return;
      const text=field.value.trim(),scene=context(),check=version;
      let spec;
      try{
        spec=briefSpec(text,scene,editor.preferredCamera());
        spec.light=tags.light();
        if(selected&&text.length>1000)throw Error('请把提示词缩短到 1000 字以内。');
      }catch(error){note.textContent=error.message;return;}
      pending=send.disabled=field.readOnly=confirm.disabled=expand.disabled=reset.disabled=true;
      confirm.textContent='正在编排…';
      try{
        const result=await ask({text,storyboard:spec,history:[],scene:{items:scene.items}});
        if(check!==version)return;
        if(result.task)status.textContent='任务 '+result.task+' · 按星核积分计费';
        const proposal=editor.optimize(spec,result.shots),origin=selected.model;
        const {plan,snapshot}=proposal;
        plan.modelName=origin;
        const line=message('assistant','分镜与镜头语言 · '+spec.total+' 秒 · '+plan.shots.length+' 镜 · '+origin+'\n\n'+plan.display,false);
        editor.output(log,plan,snapshot);
        note.textContent='已生成下方分镜。修改提示词后可以重新生成。'+(selected?'重新生成会按积分计费。':'');
        line.parentElement.scrollIntoView({block:'start'});
      }catch(error){
        if(check!==version)return;
        note.textContent='未生成分镜。'+error.message+' 时间轴未改变。';
        if(error.status===401)reconnect();
      }
      finally{pending=send.disabled=field.readOnly=confirm.disabled=expand.disabled=reset.disabled=false;confirm.textContent=selected?'确认生成分镜':'连接模型';}
    };
    const turn=message(legacy?'system':'assistant',source,false).parentElement;
    turn.querySelector('small').append(' · '+source);
    card.append(head,tools,field,tags.strip,note,copy,confirm);turn.lastChild.replaceWith(card);
    received();
    field.style.height=Math.min(field.scrollHeight+4,Math.max(160,log.clientHeight-250))+'px';
    received();return turn;
  }
  toggle.onclick=()=>{
    if(!panel.hidden)return close();
    show();input.focus({preventScroll:true});
  };
  $('chat-close').onclick=close;
  $('chat-clear').onclick=()=>{version++;history.length=0;refs.clear();log.replaceChildren();};
  $('command').onsubmit=async event=>{
    event.preventDefault();
    $('suggestions').hidden=true;
    if(pending)return;
    const light=lightingRequest(input.value);
    if(light){
      try{
        if(refs.read().length)return notify('请分开发送光效调整和建模参考图。');
        const latest=Array.from(log.querySelectorAll('.shot-result')).at(-1);
        const note=editor.lightDraft(light)||(latest?latest.editLight(light):editor.updateLighting(light));
        message('user',input.value.trim(),false);
        input.value='';editor.paint();
        message('system',note,false);
      }catch(error){message('system',error.message,false);}
      show();return;
    }
    if(connectionRequest(input.value)){
      const request=input.value.trim();
      const checking=blender.checkConnection('reconnect');
      show();
      message('user',request,false);
      input.value='';editor.paint();
      const line=message('system','正在检查本机 Blender…',false);
      const result=await checking;
      line.textContent=describeBlender(result);
      if(result.state==='ready'&&line.isConnected){
        line.textContent+='。生成时会自动在后台运行。';
        const demo=document.createElement('button');
        demo.textContent='试用江南石拱桥示例';
        demo.onclick=()=>$('bridge-example').click();
        line.after(demo);
      }
      received();return;
    }
    let draft;
    try{draft=editor.read();}catch(error){return notify(error.message);}
    const {snapshot}=draft;
    const brief=input.value.trim();
    const explicit=/^(?:请|帮我|请帮我)?(?:优化提示词|优化分镜)/.test(brief);
    const optimize=mode.hidden&&!snapshot.rows.length&&!snapshot.lighting&&!snapshot.movement&&
      (explicit||!/@[^@\n]+@[^@\n]+@[\d.]+\s*(?:s|秒)/i.test(brief)&&directingBrief(brief));
    const plan=optimize?null:draft.plan;
    let images;
    try{images=refs.read();}catch(error){return notify(error.message);}
    if(images.length&&plan)return notify('请分开发送分镜和建模参考图。');
    const text=plan?.text||input.value.trim()||(images.length?'参考图片搭建可编辑的三维白模场景，保留主体比例和空间布局。':'');
    if(!text)return;
    show();
    if(plan?.shots.some(s=>s.source)){
      let summary;
      try{summary=editor.updateShots(plan.shots,undefined,true);}
      catch(error){message('system',error.message,false);return;}
      message('user',input.value.trim()||text,false);
      input.value='';editor.paint();editor.reset();
      message('system','已同步时间轴\n'+summary,false);
      input.focus({preventScroll:true});return;
    }
    if(!plan){
      let request;
      try{request=removalRequest(text);}catch(error){message('system',error.message,false);return;}
      if(request){
        message('user',text,false);input.value='';editor.paint();
        const button=document.createElement('button');
        button.textContent='确认删除'+request.label;
        button.onclick=async()=>{
          if(pending)return;
          pending=send.disabled=button.disabled=true;
          try{await request.run();message('system','已删除'+request.label+'，可在顶部撤销。',false);}
          catch(error){message('system',error.message,false);button.disabled=false;}
          finally{pending=send.disabled=false;}
        };
        log.append(button);received();return;
      }
    }
    const scene=context(),originalBackdrop=currentBackdrop();
    if(!images.length&&optimize){
      if(!requireModel('AI 模型未连接，尚未发送或优化。原文已保留，连接后请再次发送。'))return;
      if(text.length>1000)return notify('优化提示词限 1000 字，请缩短描述后发送。');
      if(/^(?:优化分镜|优化提示词)[\s：:]*$/.test(text))return notify('请再写一句想拍的画面，例如「30 秒车站对打」。');
      let spec;
      try{spec=briefSpec(text,scene,editor.preferredCamera(),true);}
      catch(error){message('system',error.message,false);return;}
      const check=version,waiting=document.createElement('div');
      message('user',text,false);
      pending=send.disabled=input.readOnly=true;
      waiting.className='chat-wait';waiting.textContent='正在优化表演节奏和镜头语言…';
      log.append(waiting);received();
      try{
        const result=await ask({text,storyboard:{...spec,promptOnly:true},history:[],scene:{items:scene.items}});
        if(check!==version)return;
        if(result.task)status.textContent='任务 '+result.task+' · 按星核积分计费';
        if(typeof result.prompt!=='string'||!result.prompt.trim()||result.prompt.length>1000||result.prompt.trim()===text)
          throw Error('模型没有返回有效的优化稿。');
        waiting.remove();
        if(input.value.trim()===text){input.value='';editor.paint();editor.reset();}
        reviewPrompt(result.prompt.trim(),selected.model);
      }catch(error){
        if(check!==version)return;
        message('system','提示词优化失败。'+error.message+' 原文已保留，未生成分镜。',false);
        if(error.status===401)reconnect();
      }finally{waiting.remove();pending=send.disabled=input.readOnly=false;}
      return;
    }
    const fix=!images.length&&!plan&&sceneFeedback(text,scene);
    if(fix){
      const check=version;
      message('user',text,false);
      input.value='';editor.paint();
      const run=async button=>{
        if(pending)return;
        if(button)button.disabled=true;
        const waiting=document.createElement('div');
        waiting.className='chat-wait';
        waiting.textContent=fix.blueprint?'Blender 正在调整现有布景':'正在调整光照';
        log.append(waiting);received();pending=send.disabled=true;
        try{
          if(check!==version||JSON.stringify(scene)!==JSON.stringify(context()))throw Error('场景已变化，未应用旧修改。');
          await applyFeedback(fix);
          if(check===version)message('assistant',fix.summary+'。可在顶部撤销。',false);
        }catch(error){
          if(check===version)message('system',error.message,false);
          if(!input.value){input.value=text;editor.paint();}
          if(button)button.disabled=false;
        }finally{waiting.remove();pending=send.disabled=false;}
      };
      if($('auto-run').checked)return run();
      const button=document.createElement('button');
      button.textContent='确认调整当前场景';button.onclick=()=>run(button);
      log.append(button);received();return;
    }
    const build=!plan&&(images.length>0||!mode.hidden||sceneIntent(text,scene.backdrop?.parts));
    if(!selected&&!plan){
      requireModel(images.length?'请连接支持图片的视觉模型。原文和参考图已保留。':'AI 模型未连接，消息尚未发送。连接后请再次发送。');
      return;
    }
    if(selected&&!plan&&text.length>1000)return message('system','展开预设后超过 1000 字，请分次发送。',false);
    if(selected&&!build)pauseForDirection(text);
    const payload={text,history:history.slice(),scene,blender:build,...(images.length?{images}:{})};
    const check=version;
    const longPlan=plan&&text.length>1000;
    message('user',text+(images.length?'（附 '+images.length+' 张建模参考图）':''),!!selected&&!longPlan);input.value='';editor.paint();input.focus({preventScroll:true});
    if(plan){
      editor.reset();editor.output(log,plan,snapshot);
      if(!selected||longPlan){
        message('system','按你填写的机位标签整理了分镜，未调用 AI。',false);
        return;
      }
    }
    const waiting=document.createElement('div');
    waiting.className='chat-wait';waiting.textContent=build?'正在检查 Blender 联动':'AI 导演正在回复';
    log.append(waiting);received();
    pending=true;send.disabled=true;
    try{
      if(build){
        await blender.ready();
        if(check!==version)return;
        waiting.textContent='AI 正在规划空间与道具';
      }
      const started=Date.now(),info={};
      const tick=()=>{
        waiting.textContent='AI 正在规划场景 · '+Math.floor((Date.now()-started)/1000)+' 秒'+(info.chars?' · 已接收 '+info.chars+' 字':'');
      };
      const timer=build?setInterval(tick,1000):null;
      let result;
      try{
        result=await ask(payload,update=>{
          Object.assign(info,update);
          if(check===version&&update.task)status.textContent='任务 '+update.task+' · 按星核积分计费';
        });
      }finally{clearInterval(timer);}
      if(check!==version)return;
      waiting.remove();
      if(result.task)status.textContent='任务 '+result.task+' · 按星核积分计费';
      if(plan)return message('assistant',result?.reply||'已保留分镜，可写入时间轴预演。');
      if(result?.blueprint){
        const blueprint=validateBlueprint(result.blueprint);
        if(images.length)refs.clear();
        const skipped=result.warnings?.length;
        const partial=result.truncated===true;
        if(partial){
          const count=blueprint.parts.length+(blueprint.ops?.length||0);
          message('system','模型输出达到上限，已保留 '+count+' 组完整构件，末尾内容可能缺失。当前场景未改变。可先用这些构件生成，不会再次调用 AI。'+(result.ref||''),false);
        }
        if(skipped)message('system','以下构件未通过检查，当前布景未改变。可以跳过这些构件生成其余部分，无需再次调用模型。\n'+result.warnings.join('\n'),false);
        let retry=false;
        if(!partial&&!skipped&&build&&$('auto-run').checked){
          try{await renderScene(blueprint,originalBackdrop,check,waiting);return;}
          catch(error){
            if(check!==version)return;
            message('system',error.message+' 搭建单已保留，可在此重试 Blender，无需再次调用 AI。',false);
            retry=true;
          }
        }
        message('assistant','将用 Blender 搭建「'+blueprint.name+'」，替换当前布景，保留人物和机位。');
        const run=document.createElement('button');
        run.textContent=retry?'仅重试 Blender':partial?'用已保留的构件生成':skipped?'跳过 '+skipped+' 组并生成其余布景':'确认用 Blender 生成';
        let target=originalBackdrop;
        if(target!==currentBackdrop()){
          target=currentBackdrop();
          run.textContent='确认将「'+(target?.name||'空白片场')+'」替换为「'+blueprint.name+'」';
        }
        run.onclick=async()=>{
          if(pending)return;
          if(target!==currentBackdrop()){
            target=currentBackdrop();
            run.textContent='确认将「'+(target?.name||'空白片场')+'」替换为「'+blueprint.name+'」';
            return;
          }
          pending=true;run.disabled=send.disabled=true;
          try{await blender.ready();await renderScene(blueprint,target,version,waiting);}
          catch(error){message('system',error.message,false);run.disabled=false;}
          finally{pending=false;send.disabled=false;}
        };
        log.append(run);received();return;
      }
      if(images.length)return message('system',result?.reply||'未获得白模方案，请确认所选模型支持图片。参考图已保留。',false);
      if(typeof result?.reply==='string'&&!result.command)return message('assistant',result.reply);
      if(build)throw Error('模型未返回 Blender 搭建数据，原布景已保留，请重试。');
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
      if(error.status===401)reconnect();
    }finally{
      waiting.remove();pending=false;send.disabled=false;
    }
  };
  state();
  return {close,
    refreshLighting(items){
      for(const bar of log.querySelectorAll('.shot-result'))bar.refreshLighting(items);
    },
    snapshot(){
      const turns=[...log.querySelectorAll('.chat-turn')].slice(-60).map(turn=>({
        role:turn.dataset.role,text:turn.sourceText??turn.querySelector('p')?.textContent??turn.querySelector('textarea')?.value??'',
        review:turn.querySelector('.prompt-review')?.dataset.source,original:turn.querySelector('.prompt-review')?.original,
        stamp:turn.querySelector('time').textContent,shot:turn.nextElementSibling?.shot
      }));
      return {turns,history,open:!panel.hidden,scene:!mode.hidden,scroll:log.scrollTop};
    },
    resume(saved){
      for(const turn of saved.turns){
        const row=turn.review?reviewPrompt(turn.text,turn.review,turn.original):message(turn.role,turn.text,false).parentElement;
        row.querySelector('time').textContent=turn.stamp;
        if(turn.shot)editor.output(log,turn.shot.plan,turn.shot.snapshot,
          Object.hasOwn(turn.shot,'written')?turn.shot.written:editor.matchWritten(turn.shot.plan));
      }
      history.push(...saved.history);
      if(saved.scene)sceneMode(true);
      if(saved.open)show();
      log.scrollTop=saved.scroll;
    }
  };
}
