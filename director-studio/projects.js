const $=id=>document.getElementById(id);
const legacy='xinghe.spatial.v2',catalog=legacy+'.projects';
const read=()=>{
  try{
    const data=JSON.parse(localStorage.getItem(catalog)||'[]');
    return data.filter(p=>typeof p?.name==='string'&&(p.key===legacy||p.key?.startsWith(legacy+'.project.')));
  }catch{return [];}
};
const first=read().find(entry=>localStorage.getItem(entry.key));
const tabKey=legacy+'.active';
const tab=read().find(p=>p.key===sessionStorage.getItem(tabKey)&&localStorage.getItem(p.key));
export const projectKey=tab?.key||first?.key||legacy;
export const projectName=tab?.name||first?.name||'我的工程';
export const existing=!!localStorage.getItem(projectKey);

export function projects({base,validate,busy,checkpoint}){
  const dialog=$('projects'),name=$('project-name'),error=$('project-error');
  if(existing)sessionStorage.setItem(tabKey,projectKey);
  function recent(){
    const list=read();
    if(localStorage.getItem(legacy)&&!list.some(p=>p.key===legacy))list.push({key:legacy,name:'我的工程'});
    return list.filter(p=>localStorage.getItem(p.key));
  }
  function activate(entry,scene){
    if(busy())throw Error('请先结束录制或路线绘制。');
    if(existing)checkpoint();
    const entries=recent().filter(p=>p.key!==entry.key);
    if(scene)localStorage.setItem(entry.key,JSON.stringify(scene));
    localStorage.setItem(catalog,JSON.stringify([entry,...entries]));
    sessionStorage.setItem(tabKey,entry.key);
    location.reload();
  }
  function create(scene,title){
    activate({key:legacy+'.project.'+crypto.randomUUID(),name:title},scene);
  }
  function open(){
    if(dialog.open)return;
    const list=recent();
    error.textContent='';
    dialog.classList.toggle('first',!existing);
    $('project-close').hidden=!existing;
    name.value='未命名工程 '+(list.length+1);
    $('recent-wrap').hidden=!list.length;
    $('recent-projects').replaceChildren(...list.map(entry=>{
      const b=document.createElement('button'),hint=document.createElement('small');
      b.textContent=entry.name;hint.textContent=entry.key===projectKey?'当前工程':'打开 →';b.append(hint);
      b.onclick=()=>{try{if(entry.key===projectKey)dialog.close();else activate(entry);}catch(e){error.textContent=e.message;}};
      return b;
    }));
    dialog.showModal();name.select();
  }
  dialog.oncancel=e=>{if(!existing)e.preventDefault();};
  $('project-list').textContent=projectName;
  $('project-close').onclick=()=>dialog.close();
  $('project-list').onclick=$('new-project').onclick=open;
  $('create-project').onsubmit=e=>{
    e.preventDefault();
    const scene=structuredClone(base);
    if(new FormData(e.target).get('start')==='empty'){
      scene.items=scene.items.filter(item=>item.type==='camera');delete scene.backdrop;
    }
    try{create(scene,name.value.trim()||'未命名工程');}catch(err){error.textContent=err.message;}
  };
  $('open-json').onclick=$('import-project').onclick=()=>$('project-file').click();
  $('project-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      if(file.size>5e6)throw Error('工程文件过大');
      const scene=validate(await file.text());
      create(scene,file.name.replace(/\.json$/i,''));
    }catch(err){open();error.textContent='无法打开工程，'+err.message;}
  };
  if(!existing)open();
}
