export function connectionRequest(text){
  const phrase=text.trim().toLowerCase().replace(/[\s，。！？,.!?]+/g,'')
    .replace(/^(?:请)?(?:帮我|给我|麻烦你|怎么|如何)?(?:先)?/,'').replace(/(?:一下|吧|了吗|了没|吗|了|没|呢)$/,'')
    .replace(/这个|的连接$/g,'');
  const name='(?:本机|本地)?(?:blender|belander|blander)(?:联动|服务)?';
  const action='(?:重新)?(?:连接|链接|联动|重连|开启|打开|启动|检查|检测|恢复|连上|连)(?:一下)?';
  return new RegExp('^(?:'+action+name+'|'+name+'(?:是否|已|有没有|能否)?'+action+'(?:成功)?|'+name+'(?:连接状态|未连接|没连上|连不上|连接失败))$').test(phrase);
}

export const localStudio=['http://127.0.0.1:8764','http://localhost:8764'].includes(globalThis.location?.origin);
const api='/api/blender/',legacy='http://127.0.0.1:8765/';
const choices={credentials:'omit',redirect:'error'};
export async function inspectBlender(action='status'){
  if(!localStudio)return {state:'web'};
  try{
    const response=await fetch(api+action,{...choices,method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(action==='choose'?135000:20000)});
    if(response.ok)return await response.json();
    // Older local installations still run the standalone bridge.
    if([404,501,405].includes(response.status)&&action!=='choose'){
      const probe=await fetch(legacy+'build',{...choices,signal:AbortSignal.timeout(2500)});
      if(probe.ok&&await probe.text()==='xinghe-blender-1')return {state:'ready',legacy:true};
    }
  }catch{}
  return {state:'offline'};
}

export function describeBlender(result){
  switch(result.state){
    case 'ready':return 'Blender'+(result.version?' '+result.version:'')+' 已连接'+(result.temporary?'，仅本次有效':'');
    case 'folder':return '已选择联动文件夹，请确认 Blender 插件也选择了同一文件夹。';
    case 'missing':return result.picker?'已安装请点「选择 Blender」，找到本机的 Blender 程序。':'未找到 Blender，请检查安装位置和系统 PATH。';
    case 'unusable':return 'Blender 无法启动，请重新选择可用的 blender.exe 或 Blender.app。';
    case 'web':return '网页版请使用场景面板的插件联动。自动连接请在电脑上双击「启动空间导演台」打开本地版。';
    case 'cancelled':return '已取消选择，原连接设置不变。';
    case 'picking':return '请在已打开的系统窗口中选择 Blender。';
    case 'pickerError':return '文件选择窗口未能打开，请重试或将 Blender 安装在默认位置。';
    case 'unsupported':return '请将 Blender 加入系统 PATH 后重新启动导演台。';
    default:return '本地服务未响应。请关闭旧版导演台服务，双击最新版「启动空间导演台」后重连。';
  }
}

export async function sendBlender(kind,body,signal,connection){
  const link=connection||await inspectBlender();
  if(!localStudio||link.state!=='ready')throw Error(describeBlender(link));
  const headers={'Content-Type':kind==='convert'?'application/octet-stream':'application/json'};
  try{
    return await fetch((link.legacy?legacy:api)+kind,{...choices,method:'POST',body,headers,signal});
  }catch(error){
    if(signal.aborted)throw error;
    throw Error('本地连接已中断，请在 AI 对话中点击「重连」后重试。');
  }
}
