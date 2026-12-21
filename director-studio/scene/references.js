const maxImages=3;
async function compress(file){
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>20*1024*1024)
    throw Error('请选择 20 MB 以内的 JPG、PNG 或 WebP 图片。');
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    for(const edge of [1536,1152,896,640]){
      const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const url=canvas.toDataURL('image/jpeg',.84);
      if(url.startsWith('data:image/jpeg;base64,')&&url.length<=900000)return url;
    }
    throw Error('图片太大，请缩小后重试。');
  }finally{bitmap.close();}
}

export function setupReferences(form,notify,blocked){
  const $=id=>document.getElementById(id);
  const picker=$('reference-files'),tray=$('reference-tray'),add=$('reference-add');
  let images=[],reading=false,revision=0;
  function draw(){
    tray.hidden=!images.length&&!reading;
    add.disabled=reading||images.length>=maxImages;
    const nodes=images.map((src,i)=>{
      const cell=document.createElement('div'),img=new Image(),remove=document.createElement('button');
      img.src=src;img.alt=i?'补充图 '+i:'主参考图';
      remove.type='button';remove.textContent='×';remove.title='移除'+img.alt;
      remove.setAttribute('aria-label',remove.title);
      remove.onclick=()=>{if(blocked())return notify('请等待本次生成结束。');images.splice(i,1);draw();};
      cell.append(img,remove);return cell;
    });
    const note=document.createElement('small');
    note.textContent=reading?'正在读取图片…':'白模参考 · '+images.length+'/3，首图为主。发送时交给所选视觉模型，仅用于本次建模。';
    tray.replaceChildren(...nodes,note);
  }
  async function attach(files){
    if(blocked()||reading)return notify('请等待当前任务完成。');
    if(images.length+files.length>maxImages)return notify('最多添加 3 张参考图，请先移除多余图片。');
    const token=revision;
    reading=true;draw();
    try{
      const urls=[];
      for(const file of files)urls.push(await compress(file));
      if(token===revision)images.push(...urls);
    }catch(error){notify(error.name==='Error'?error.message:'图片无法读取，请重新选择。');}
    finally{reading=false;draw();}
  }
  add.onclick=()=>picker.click();
  picker.onchange=()=>{const files=[...picker.files];picker.value='';if(files.length)attach(files);};
  form.addEventListener('paste',e=>{
    const files=[...e.clipboardData.files];
    if(files.length){e.preventDefault();attach(files);}
  });
  form.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});
  form.addEventListener('drop',e=>{
    if(e.dataTransfer.files.length){e.preventDefault();e.stopPropagation();attach([...e.dataTransfer.files]);}
  });
  return {
    read(){if(reading)throw Error('请等参考图读取完成再发送。');return images.slice();},
    clear(){revision++;images=[];draw();}
  };
}
