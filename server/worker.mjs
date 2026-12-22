import {catalog,chat} from '../director-studio/xinghe-text.js';
export default {
  async fetch(request,env){
    const origin=request.headers.get('Origin');
    const url=new URL(request.url);
    if(url.pathname!=='/api/director')return new Response(null,{status:404});
    if(origin&&origin!==url.origin&&origin!==env.SITE_ORIGIN)return new Response(null,{status:403});
    const headers={'Access-Control-Allow-Origin':origin||url.origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Cache-Control':'no-store','Vary':'Origin'};
    const send=(body,status=200)=>Response.json(body,{headers,status});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(!env.MODEL_KEY)return send({error:'未配置星核员工 Key'},503);
    if(!env.LIMIT||!(await env.LIMIT.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'})).success)
      return send({error:'请求太频繁，请稍后重试'},429);
    if(request.method==='GET'){
      try{
        const list=await catalog(env.MODEL_KEY);
        list.models=list.models.filter(m=>env.ALLOWED_MODELS?.includes(m.route+'/'+m.model));
        return send(list);
      }
      catch{return send({error:'无法读取星核文本目录'},502);}
    }
    if(request.method!=='POST'||!origin||!request.headers.get('Content-Type')?.startsWith('application/json'))return send({error:'请求格式错误'},400);
    const maxBody=2750000;
    if(!request.body||Number(request.headers.get('Content-Length'))>maxBody)return send({error:'请求过大'},413);
    let input;
    try{
      const chunks=[];let size=0;
      for await(const part of request.body){
        size+=part.length;
        if(size>maxBody)return send({error:'请缩短对话或精简场景'},413);
        chunks.push(part);
      }
      input=JSON.parse(await new Blob(chunks).text());
      const {images,...other}=input;
      if(new TextEncoder().encode(JSON.stringify(other)).length>48000)return send({error:'请缩短对话或精简场景'},413);
      if(!input?.text?.trim()||input.text.length>1000||!Array.isArray(input.scene?.items)||!Array.isArray(input.history))throw Error();
    }catch{return send({error:'请检查输入和场景'},400);}
    try{
      const {route,model,text,history,scene}=input;
      if(!Array.isArray(env.ALLOWED_MODELS)||!env.ALLOWED_MODELS.includes(route+'/'+model))
        return send({error:'此线路或模型未获授权'},403);
      return send(await chat({key:env.MODEL_KEY,route,model},{text,images:input.images,history:history.slice(-6),scene,
        storyboard:input.blender?undefined:input.storyboard,blender:input.blender===true}));
    }catch(error){return send({error:error.publicMessage||'星核文本服务异常，请检查配置'},error.status===401?401:502);}
  }
};
