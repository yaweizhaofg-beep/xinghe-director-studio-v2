// $A and $B are replaced with the visible actors selected in the picker.
export const categories=[
  ['组合分镜',[
    ['十二秒双人连招','霓虹夜景，站前广场。0—2秒 $A 左直拳、右直拳、左勾拳，$B 格挡闪避。2—4秒 $B 右拳横扫、高位侧踢，$A 弯腰下潜。4—7秒 $A 俯身回旋踢，$B 后仰闪避。7—9秒 $B 冲刺反击，$A 抬臂格挡、转身肘击、扫堂腿。9—12秒 $B 腾空躲避，落地后迅速反击，$A 腾空回旋踢，双方交错而过，背对背回望。',12],
    ['俯身回旋踢','霓虹夜景，站前广场，$A 俯身回旋踢，$B 后仰闪避',4],
    ['下楼、跳下、交手','$A 从楼梯下来，$B 跳下来和 $A 打了起来',8],
    ['跑向并拥抱','$A 跑向 $B，两人相拥',5],
    ['挥手后鞠躬','$A 挥手，然后鞠躬，再站起来',5],
    ['双人回应','$A 招手，$B 鞠躬',3],
    ['走近后伸手','$A 走向 $B 并伸手',4],
    ['跳下后对打','$A 跳下来和 $B 对打',6]
  ]],
  ['走位与转向',[
    ...['向前走 3 米','向前跑 5 米','后退 1 米','向左走 2 米','向右走 2 米','左转','右转','转身'].map(word=>[word,'$A '+word,word.includes('转')?1.5:3]),
    ...['走向','跑向','靠近','去找'].map(word=>[word, '$A '+word+' $B',4])
  ]],
  ['楼梯与跳跃',[
    ['下楼梯','$A 从楼梯下来',5],['上楼梯','$A 走上楼梯',5],
    ['原地跳跃','$A 原地跳起',1.4],['从高处跳下','$A 跳下来',1.8]
  ]],
  ['交流与表演',[
    ...['挥手','招手','伸手','鞠躬','叉腰','抱臂','思考','看手机','倚靠','推开','投掷','踢球'].map(word=>[word,'$A '+word,2]),
    ['拥抱','$A 走向 $B 并拥抱',5]
  ]],
  ['姿势变化',['站立','坐下','站起来','蹲下','单膝跪地','双膝跪地','躺下','T型'].map(word=>[word,'$A '+word,2])],
  ['交手与防守',[
    ['双人对打','$A 和 $B 打了起来',5],
    ...['格斗架势','出拳','左直拳','右直拳','格挡','闪避','踢腿'].map(word=>[word,'$A '+word,1.4])
  ]]
];
export function wording(template,a,b){
  return template.replace(/\$[AB]/g,key=>'@'+(key==='$A'?a:b));
}
export function setupActions({actors,camera,insert}){
  const $=id=>document.getElementById(id),dialog=$('action-library'),a=$('action-a'),b=$('action-b');
  const box=$('action-options'),search=$('action-filter');
  function draw(){
    box.replaceChildren();
    const term=search.value.trim();
    for(const [title,items] of categories){
      const matches=items.filter(([name,text])=>(title+name+text).includes(term));
      if(!matches.length)continue;
      const section=document.createElement('section'),label=document.createElement('h3');
      label.textContent=title;section.append(label);
      for(const [name,template,seconds] of matches){
        const button=document.createElement('button');
        button.textContent=name;
        const pair=template.includes('$B');
        button.disabled=!a.value||(pair&&(!b.value||a.value===b.value));
        button.title=button.disabled?'请先选择不同的主角和搭档':wording(template,a.value,b.value);
        button.onclick=()=>{
          const text=wording(template,a.value,b.value);
          dialog.close();
          insert(text,'@'+camera().name+'@弧形环绕@'+seconds+'s '+text);
        };
        section.append(button);
      }
      box.append(section);
    }
    if(!box.childElementCount)box.textContent='没有匹配的动作词。';
  }
  $('actions-open').onclick=()=>{
    const names=actors().filter(i=>!i.hidden&&!i.locked).map(i=>i.name);
    for(const el of [a,b]){
      el.replaceChildren(...names.map(name=>new Option(name,name)));
      if(!names.length)el.add(new Option('请先添加人物',''));
    }
    if(names.length>1)b.selectedIndex=1;
    search.value='';draw();dialog.showModal();box.scrollTop=0;
  };
  a.onchange=b.onchange=search.oninput=draw;
  $('actions-close').onclick=()=>dialog.close();
}
