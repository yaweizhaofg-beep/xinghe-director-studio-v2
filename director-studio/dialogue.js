// Accept a single, reviewable command from an OpenAI-compatible chat endpoint.
export function setupDialogue({execute,context,notify}){
  const $=id=>document.getElementById(id);
  const log=$('messages'),history=[];
  function message(role,text){
    const line=document.createElement('p');
    line.textContent=(role==='user'?'你 · ':'导演 · ')+text;
    log.append(line);log.scrollTop=log.scrollHeight;
    history.push({role,content:text});
    if(history.length>12)history.shift();
  }
  const panel=$('dialogue');
  $('chat-toggle').onclick=()=>{panel.hidden=!panel.hidden;log.scrollTop=log.scrollHeight;};
  $('chat-close').onclick=()=>panel.hidden=true;
  $('chat-clear').onclick=()=>{history.length=0;log.replaceChildren();};
  let pending=false;
  $('command').onsubmit=async event=>{
    event.preventDefault();
    $('suggestions').hidden=true;
    const input=$('prompt'),text=input.value.trim();
    if(!text||pending)return;
    const previous=history.slice();
    message('user',text);
    input.value='';input.blur();
    try{
      if(!$('use-model').checked){
        execute(text);
        message('assistant','已处理「'+text+'」');
        return;
      }
      panel.hidden=false;
      const url=new URL($('endpoint').value);
      if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname))throw Error('请使用 HTTPS 模型接口');
      const model=$('model-id').value.trim();
      if(!model)throw Error('请填写模型名称');
      const headers={'Content-Type':'application/json'};
      const key=$('model-key').value.trim();
      if(key)headers.Authorization='Bearer '+key;
      const system='你是导演助手。结合当前场景和对话理解指代。可以用中文解释或追问。若需操作，只返回一条 JSON {"command":"指令"}。可用指令：搭建办公室，宽20米，深24米，4排（也支持车站大厅、宫殿正厅；仅填入参数，由用户确认发送）、让角色A用4秒去找角色B、让角色A走到角色B面前蹲下来拥抱角色B、让角色A沿粉色路径跑去找角色B、让角色A挥手、让角色A踢腿3秒、播放、暂停、撤销、俯视图、机位视角、导演视角。可将同一人的走位和多个连续动作合并在一条指令中。可替换角色全名、秒数和姿势。不要编造不支持的功能。当前场景：'+JSON.stringify(context());
      pending=true;input.placeholder='正在等待模型回复…';
      const response=await fetch(url,{method:'POST',headers,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000),
        body:JSON.stringify({model,messages:[{role:'system',content:system},...previous,{role:'user',content:text}]})});
      if(!response.ok)throw Error('模型接口返回 '+response.status);
      const reply=(await response.json()).choices?.[0]?.message?.content;
      if(typeof reply!=='string')throw Error('模型没有返回文本');
      let command;
      try{command=JSON.parse(reply).command;}catch{}
      if(typeof command!=='string'){message('assistant',reply);return;}
      message('assistant','建议执行「'+command+'」');
      const run=document.createElement('button');
      run.textContent='执行这条指令';
      run.onclick=()=>{
        try{execute(command);run.disabled=true;message('assistant','已执行 '+command);}
        catch(error){notify(error.message);message('assistant',error.message);}
      };
      log.append(run);log.scrollTop=log.scrollHeight;
    }catch(error){
      const reason=error instanceof TypeError?'请检查接口地址、网络和跨域设置':error.message;
      message('assistant',reason);notify(reason);
      if(!input.value)input.value=text;
    }finally{
      pending=false;input.placeholder='试试「让 A 用 4 秒去找 B」';
    }
  };
}
