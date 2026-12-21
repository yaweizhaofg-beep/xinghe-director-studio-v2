import {icon} from './icons.js?v=cinema1';

export function cameraViewMenu(anchor,{enabled,cameras,current,manual,choose}){
  const menu=document.createElement('div');
  menu.id='camera-view-menu';
  menu.className='cam-picker';
  menu.popover='auto';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label','切换摄像机');
  anchor.setAttribute('aria-controls',menu.id);
  document.body.append(menu);
  menu.onbeforetoggle=e=>{anchor.ariaExpanded=String(e.newState==='open');};
  function close(){
    menu.hidePopover();
    anchor.focus({preventScroll:true});
  }
  function open(event){
    event.preventDefault();
    event.stopPropagation();
    if(!enabled())return;
    const live=current(),selected=manual();
    menu.replaceChildren();
    function entry(id,name){
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('role','menuitemradio');
      button.setAttribute('aria-checked',String(selected===id));
      button.tabIndex=selected===id?0:-1;
      const label=document.createElement('span');
      label.textContent=name;
      button.append(icon(id?'camera':'timeline'),label);
      if(id===live){
        const badge=document.createElement('small');
        badge.textContent='出画';
        button.append(badge);
      }
      button.onclick=()=>{close();if(enabled())choose(id);};
      menu.append(button);
    }
    entry(null,'跟随时间轴');
    for(const camera of cameras())entry(camera.id,camera.name);
    if(!menu.matches(':popover-open'))menu.showPopover();
    const rect=anchor.getBoundingClientRect();
    menu.style.left=Math.max(6,Math.min(rect.right-menu.offsetWidth,innerWidth-menu.offsetWidth-6))+'px';
    menu.style.top=Math.max(6,Math.min(rect.bottom+8,innerHeight-menu.offsetHeight-6))+'px';
    menu.querySelector('[aria-checked=true]')?.focus({preventScroll:true});
  }
  anchor.addEventListener('contextmenu',open);
  anchor.addEventListener('keydown',e=>{if(e.key==='ArrowDown')open(e);});
  menu.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();close();return;}
    const rows=[...menu.children],index=rows.indexOf(document.activeElement);
    const next={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:rows.length-1}[e.key];
    if(Number.isInteger(next)){
      e.preventDefault();
      rows[(next+rows.length)%rows.length].focus();
    }
  };
}
