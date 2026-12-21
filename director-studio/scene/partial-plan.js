// Recover only whole JSON entries. Never close a truncated row, string or number.
// Keep the header as supplied, including floorZ, and require the usual validation.
export function completePrefix(text){
  const stack=[];
  let quoted=false,escaped=false,end=0,suffix='';
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(escaped)escaped=false;
      else if(ch==='\\')escaped=true;
      else if(ch==='"')quoted=false;
      continue;
    }
    if(ch==='"'){quoted=true;continue;}
    if(ch==='['||ch==='{'){
      const list=stack.length===2&&ch==='['&&/"(?:parts|ops)"\s*:\s*$/.test(text.slice(Math.max(0,i-64),i));
      stack.push({close:ch==='['?']':'}',list});
    }else if(ch===']'||ch==='}'){
      const node=stack.pop();
      if(!node||node.close!==ch)return null;
      if(stack.length===3&&stack[2].list){end=i+1;suffix=']}}';}
      if(node.list&&stack.length===2){end=i+1;suffix='}}';}
      if(stack.length===1&&ch==='}'){end=i+1;suffix='}';}
    }
  }
  if(!end)return null;
  try{return JSON.parse(text.slice(0,end)+suffix)?.blueprint??null;}
  catch{return null;}
}
