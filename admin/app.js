"use strict";
const cloudMode=document.documentElement.dataset.auth==="google";
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const labels={name:"名称",role:"职称或身份",affiliation:"单位",location:"所在地",intro:"研究简介",email:"邮箱",background:"个人介绍",scholar:"Google Scholar",github:"GitHub",orcid:"ORCID",id:"ID",topic:"研究方向 ID",title:"标题",authors:"作者（英文逗号分隔）",year:"Scholar 年份",issueYear:"卷期年份",journal:"期刊",volume:"卷",pages:"页码或文章号",doi:"DOI",kind:"成果类型",group:"研究类别",focus:"方向页标题",overview:"方向页简介",figures:"配图",src:"图片地址",original:"原图链接",caption:"图注",credit:"图源",source:"出版商链接",heading:"栏目",items:"条目",detail:"说明",period:"日期或期间",chinese:"中文名称",application:"申请号",publication:"公开号",filed:"申请日",published:"公开日",inventors:"发明人",applicant:"申请人",status:"状态",url:"记录链接",description:"说明",collectorUrl:"统计接收地址"};
const templates={papers:{id:"",topic:"transport",title:"",authors:"",year:"",issueYear:"",journal:"",volume:"",pages:"",doi:"",kind:"Journal article",figures:[]},topics:{id:"",group:"first",name:"",description:"",focus:"",overview:"",figures:[]},figures:{src:"",caption:"",credit:""},items:{title:"",period:"",detail:""},experience:{heading:"",items:[]},patents:{title:"",chinese:"",application:"",publication:"",filed:"",published:"",inventors:"",applicant:"",status:"Published application",url:""}};
let docs,base,dirty=false,active="工作台";
const sections=["工作台","首页设置","个人资料","研究方向","论文","经历与获奖","专利","访问统计","统计设置"];
const defaultProfile={chineseName:"陈科",discipline:"Heat transfer & fluid mechanics",avatar:""};
const homeFields=["name","chineseName","role","affiliation","location","discipline","intro","background","avatar"];
Object.assign(labels,{name:"名称",chineseName:"中文名",discipline:"学科短句",avatar:"自定义头像地址（可选）"});
const artFiles={boiling:"boiling.webp",exchanger:"exchanger.svg",lattice:"lattice.webp"};
const artOf=t=>t.art??({transport:"boiling",systems:"exchanger",materials:"lattice"}[t.id]||"none");
const onHome=t=>t.home?t.home==="yes":t.group!=="collaborative";
function note(text){$("status").textContent=text;}
async function api(path,body){
  const headers = {"Content-Type":"application/json"};
  if (body !== undefined && !cloudMode) {
    const challenge = await fetch("/api/form-token", {cache:"no-store"});
    if (!challenge.ok) throw new Error("管理台连接已中断，请刷新后重新登录");
    headers["X-Form-Token"] = (await challenge.json()).token;
  }
  const response=await fetch("/api/"+path,body===undefined?{}:{method:"POST",headers,body:JSON.stringify(body)});
  const data=await response.json().catch(()=>{throw new Error(cloudMode?"管理台连接已中断。请在新标签页打开管理台确认登录后重试。":"管理台连接已中断，请刷新后重新登录");});
  if(response.status===401&&cloudMode)throw new Error("Google 登录会话已结束。请在新标签页重新登录，再回到这里重试。");
  if(!response.ok)throw new Error(data.error||"请求失败");
  return data;
}
function setDirty(){dirty=true;$("publish").disabled=false;$("discard").hidden=false;note("有未发布的修改，可切换栏目继续编辑。");}
function button(text,action){const b=node("button",text);b.type="button";b.onclick=action;return b;}
function block(type,cls,...children){
  const el=node(type);el.className=cls;el.append(...children);return el;
}
function choice(container,title,options,value,action){
  const select=node("select");
  for(const [id,name] of options){const opt=node("option",name);opt.value=id;select.append(opt);}
  select.value=value;
  select.onchange=()=>{action(select.value);setDirty();};
  container.append(block("label","",title,select));
  return select;
}
function artImage(file,alt=""){
  const img=node("img");img.alt=alt;img.referrerPolicy="no-referrer";
  img.src="https://cauchychen-ht.github.io/assets/"+file;
  return img;
}
function validAvatar(value){
  if(!value)return true;
  try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password;}
  catch{return false;}
}
function selectedPapers(){
  const {featured,papers,profile}=docs.portfolio;
  if(Array.isArray(featured))return featured.map(id=>papers.find(p=>p.id===id)).filter(Boolean);
  return papers.filter(p=>p.authors.split(",")[0].trim()===profile.name)
    .sort((a,b)=>Number(b.year)-Number(a.year)).slice(0,3);
}
function homeSettings(container){
  const site=docs.portfolio,p=site.profile;
  const editor=block("div","home-editor"),profile=block("section","panel",node("h2","姓名与简介"));
  const preview=block("aside","panel preview"),settings=block("section","panel");
  const playback=block("section","panel heat-setting");
  function heatToggle(id,key,title,description){
    const input=node("input"),state=node("span"),help=node("small",description);
    input.type="checkbox";input.id=id;input.checked=site[key]!==false;
    input.setAttribute("role","switch");
    help.id=id+"-help";input.setAttribute("aria-describedby",help.id);
    state.setAttribute("aria-hidden","true");
    function updateState(){state.textContent=input.checked?"已开启":"已关闭";}
    updateState();
    input.onchange=()=>{site[key]=input.checked;updateState();setDirty();refresh();};
    playback.append(block("label","heat-toggle",node("strong",title),state,input),help);
    return input;
  }
  function heatRate(id,key,title,rates,unit,fallback,description){
    const options=rates.map(rate=>[String(rate),rate+unit]);
    const select=choice(playback,title,options,String(site[key]??fallback),value=>{
      site[key]=Number(value);refresh();
    });
    select.id=id;select.setAttribute("aria-label",title);
    const help=node("small",description);
    help.id=id+"-help";select.setAttribute("aria-describedby",help.id);
    playback.append(help);
    return select;
  }
  const autoplay=heatToggle("heat-autoplay","heatAutoplay","自动播放热扩散模型",
    "开启后，首页模型会自动循环播放。关闭后，访客可点击播放。系统启用「减少动态效果」时，模型默认静止。");
  const speed=heatRate("heat-speed","heatSpeed","播放速度",[0.5,0.75,1,1.25,1.5,2],"×",1,
    "自动和手动播放均使用此速度。1× 为原速。");
  const rotate=heatToggle("heat-auto-rotate","heatAutoRotate","自动旋转",
    "模型播放时自动旋转。拖动时暂停旋转，松开 3 秒后继续。系统启用「减少动态效果」时，模型不会自动旋转。");
  const period=heatRate("heat-rotation-period","heatRotationPeriod","旋转速度",[120,90,60,45,30]," 秒/圈",90,
    "每圈用时越短，转得越快。播放倍速不影响旋转速度。");
  const heatCaption=node("textarea");
  heatCaption.id="heat-caption";heatCaption.rows=2;heatCaption.maxLength=180;
  heatCaption.value=site.heatCaption??"Hot spots spread and cool. Height and color show relative temperature across the plate.";
  heatCaption.oninput=()=>{site.heatCaption=heatCaption.value.trim();setDirty();refresh();};
  const captionHelp=node("small","模型仅示意热脉冲在薄板内的扩散。图注最多 180 字，留空可隐藏。");
  captionHelp.id="heat-caption-help";heatCaption.setAttribute("aria-describedby",captionHelp.id);
  playback.append(block("label","heat-caption","模型图注",heatCaption),captionHelp);
  const avatar=artImage("scholar-cat.jpg","主页头像");
  const topics=block("div","mini-topics");
  for(const t of site.topics.filter(onHome)){
    const file=artFiles[artOf(t)];
    const row=block("div","mini-topic",node("strong",t.name));
    if(file)row.prepend(artImage(file));
    topics.append(row);
  }
  function refresh(){
    const papers=selectedPapers();
    const identity=block("div","mini-name",node("strong",[p.name,p.chineseName??defaultProfile.chineseName].join(" ")),
      node("span",p.role),node("small",[p.affiliation,p.location].filter(Boolean).join(" · ")));
    if(!p.avatar){
      const src=site.avatarJpeg?"data:image/jpeg;base64,"+site.avatarJpeg:"https://cauchychen-ht.github.io/assets/scholar-cat.jpg";
      if(avatar.src!==src)avatar.src=src;
      identity.prepend(avatar);
    }
    preview.replaceChildren(node("h2","首页简略预览"),node("small",p.discipline??defaultProfile.discipline),identity);
    if(p.avatar)preview.append(node("small",validAvatar(p.avatar)?"预览不加载外部头像。":"头像地址须以 https:// 开头，且不能包含账号和密码。"));
    const model=block("div","mini-playback",node("strong","Heat diffusion"),
      block("div","mini-motion",node("span",(autoplay.checked?"自动循环播放":"点击播放")+" · "+speed.value+"×"),
        node("span",rotate.checked?"自动旋转 · "+period.value+" 秒/圈":"自动旋转已关闭")));
    if(heatCaption.value.trim())model.append(node("small",heatCaption.value.trim()));
    preview.append(node("p",p.intro),model);
    if(topics.childElementCount)preview.append(node("h3","研究方向"),topics);
    if(papers.length)preview.append(node("h3","精选论文"),...papers.map(a=>node("p",a.year+" · "+a.title)));
    if(p.background)preview.append(node("h3","个人介绍"),node("p",p.background));
  }
  function picks(){
    const manual=Array.isArray(site.featured);
    settings.replaceChildren(node("h2","精选论文"));
    choice(settings,"展示方式",[["auto","自动 · 最新 3 篇第一作者论文"],["manual","手动选择 · 最多 3 篇"]],manual?"manual":"auto",mode=>{
      site.featured=mode==="auto"?"auto":selectedPapers().map(p=>p.id);picks();refresh();
    });
    if(!manual)return;
    settings.append(node("small","按下拉框顺序展示。全部留空可隐藏精选论文。"));
    const papers=[...site.papers].sort((a,b)=>Number(b.year)-Number(a.year));
    for(let i=0;i<3;i++){
      const id=site.featured[i]||"";
      choice(settings,"第 "+(i+1)+" 篇",[["","不展示"],...papers.map(a=>[a.id,a.year+" · "+a.title])],id,next=>{
        const ids=site.featured;
        const other=ids.indexOf(next);
        if(other!==-1)ids[other]=id;
        ids[i]=next;site.featured=ids.filter(Boolean);
        picks();refresh();
      });
    }
  }
  const pair=block("div","paired");
  profile.append(pair);
  for(const key of homeFields)field(["name","chineseName","affiliation","location"].includes(key)?pair:profile,p,key);
  const address=profile.querySelector('input[type="url"]');
  const upload=node("input");
  upload.type="file";upload.accept="image/jpeg,image/png,image/webp";
  const caption=node("small");
  function updatePhoto(){
    caption.textContent=site.avatarJpeg?"已选择本地图片。保存并发布后，方形缩略图会写入公开仓库。":p.avatar?"发布后访客将从该网址加载头像。":"当前使用 Google 学术的魔法猫咪。";
    refresh();
  }
  function resetImage(){
    upload.value="";
    delete site.avatarJpeg;
    address.value=p.avatar="";
    setDirty();updatePhoto();
  }
  address.addEventListener("input",()=>{delete site.avatarJpeg;upload.value="";updatePhoto();});
  upload.onchange=async()=>{
    const file=upload.files[0];
    if(!file)return;
    if(file.size>12*1024*1024 || !upload.accept.split(",").includes(file.type)){
      upload.value="";note("请选择 12 MB 以内的 JPG、PNG 或 WebP 图片。");return;
    }
    $("desk").inert=true;
    try{
      const bitmap=await createImageBitmap(file);
      const side=Math.min(bitmap.width,bitmap.height);
      const canvas=node("canvas");canvas.width=canvas.height=384;
      const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,384,384);
      ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,384,384);
      bitmap.close();
      const data=canvas.toDataURL("image/jpeg",.86).split(",")[1];
      if(!data||data.length>180000)throw new Error();
      address.value=p.avatar="";site.avatarJpeg=data;
      setDirty();updatePhoto();
    }catch{upload.value="";note("这张图片无法处理，请换一张较小的图片。");}
    finally{$("desk").inert=false;}
  };
  profile.append(block("label","","更换头像（本地选图会自动居中裁剪为正方形）",upload),
    block("div","actions",button("恢复魔法猫咪",resetImage),caption));
  updatePhoto();
  profile.addEventListener("input",refresh);
  picks();refresh();
  editor.append(playback,profile,settings,block("div","actions",button("编辑研究方向",()=>go("研究方向")),button("联系方式与个人资料",()=>go("个人资料"))));
  container.append(block("div","home-layout",editor,preview));
}
function field(container,obj,key){
  if(["scholarId","id","home","art","featured"].includes(key))return;
  const value=obj[key]??defaultProfile[key];
  if(Array.isArray(value)){container.append(node("h3",labels[key]||key));list(container,value,key);return;}
  const label=node("label",key==="name"&&obj===docs.portfolio.profile?"英文名":labels[key]||key);
  if(key==="group"){
    const select=node("select");
    for(const [id,title] of [["first","第一作者研究"],["collaborative","合作研究"]]){
      const option=node("option",title);option.value=id;select.append(option);
    }
    select.value=value;select.onchange=()=>{obj.group=select.value;if(!obj.home)container.querySelector(".display-home").value=onHome(obj)?"yes":"no";setDirty();};
    label.append(select);container.append(label);return;
  }
  if(key==="topic"){
    const select=node("select");
    for(const t of [...docs.portfolio.topics,{id:"unassigned",name:"待归类"}]){
      const option=node("option",t.name);option.value=t.id;select.append(option);
    }
    select.value=value;select.onchange=()=>{obj.topic=select.value;setDirty();};label.textContent="研究方向";label.append(select);container.append(label);return;
  }
  const input=node(["intro","overview","background","description","detail","caption","title","authors","inventors"].includes(key)?"textarea":"input");
  input.value=value??"";
  if(key==="avatar"){input.type="url";input.placeholder="https://";input.autocomplete="off";input.spellcheck=false;}
  input.oninput=()=>{obj[key]=key==="avatar"?input.value.trim():input.value;setDirty();};
  label.append(input);container.append(label);
}
function list(container,values,key){
  const box=node("div");container.append(box);
  function item(obj,open=false){
    const detail=node("details");detail.open=open;
    const summary=node("summary",obj.title||obj.name||obj.heading||obj.caption||"新条目");detail.append(summary);
    if(key==="topics"){
      const view=block("div","paired");
      choice(view,"首页展示",[["yes","显示"],["no","隐藏"]],onHome(obj)?"yes":"no",v=>obj.home=v).className="display-home";
      choice(view,"首页插图",[["boiling","沸腾"],["exchanger","换热器"],["lattice","晶格"],["none","无图"]],artOf(obj),v=>obj.art=v);
      detail.append(view);
    }
    for(const k of Object.keys(obj))field(detail,obj,k);
    detail.addEventListener("input",()=>{summary.textContent=obj.title||obj.name||obj.heading||obj.caption||"新条目";});
    const actions=block("div","actions");
    function move(offset){
      const i=values.indexOf(obj),j=i+offset;
      if(j<0||j>=values.length)return;
      values.splice(i,1);values.splice(j,0,obj);
      if(offset<0)detail.previousElementSibling.before(detail);else detail.nextElementSibling.after(detail);
      setDirty();detail.scrollIntoView({block:"nearest"});
    }
    if(key!=="papers")actions.append(button("↑ 上移",()=>move(-1)),button("↓ 下移",()=>move(1)));
    const remove=button("移除此项",()=>{
      const count=key==="topics"?docs.portfolio.papers.filter(p=>p.topic===obj.id).length:0;
      if(!confirm(count?"移除这个方向后，关联的 "+count+" 篇论文将移到「待归类」。继续吗？":"从本次编辑中移除这个条目？"))return;
      const site=docs.portfolio;
      if(key==="papers"&&Array.isArray(site.featured))site.featured=site.featured.filter(id=>id!==obj.id);
      if(key==="topics")for(const paper of site.papers)if(paper.topic===obj.id)paper.topic="unassigned";
      values.splice(values.indexOf(obj),1);detail.remove();setDirty();
    });
    remove.className="danger";actions.append(remove);detail.append(actions);
    box.append(detail);
  }
  values.forEach(obj=>item(obj));
  if(key==="papers"){
    const search=node("input");search.type="search";search.placeholder="按标题或作者查找论文";search.setAttribute("aria-label",search.placeholder);
    search.oninput=()=>{const q=search.value.toLocaleLowerCase().trim();[...box.children].forEach((child,i)=>{child.hidden=!((values[i].title+" "+values[i].authors).toLocaleLowerCase().includes(q));});};container.insertBefore(search,box);
  }
  container.append(button("添加条目",()=>{const obj=structuredClone(templates[key]);if(key==="papers"||key==="topics"){obj.id=(key==="papers"?"paper-":"topic-")+crypto.randomUUID();if(key==="papers")obj.topic=docs.portfolio.topics[0]?.id||"unassigned";}values.push(obj);item(obj,true);setDirty();}));
}
function table(target,heading,columns,rows){
  const panel=node("div");panel.className="panel";panel.append(node("h2",heading));target.append(panel);
  if(!rows.length){panel.append(node("p","暂无访问记录"));return;}
  const t=node("table"),h=node("tr");
  columns.forEach(c=>h.append(node("th",c)));t.append(h);
  rows.forEach(r=>{const tr=node("tr");r.forEach(v=>tr.append(node("td",v)));t.append(tr);});panel.append(t);
}
async function render(){
  const here=active,c=$("content");
  const helpSection={"访问统计":"stats","统计设置":"stats","首页设置":"edit","个人资料":"edit","论文":"papers-guide","经历与获奖":"edit","专利":"edit"}[here] || "guide";
  $("help-link").hash=helpSection;c.replaceChildren();$("title").textContent=here;
  document.querySelectorAll("nav button").forEach(b=>{if(b.textContent===here)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  $("publish").hidden=["工作台","访问统计"].includes(here)&&!dirty;$("publish").disabled=!dirty;
  $("discard").hidden=!dirty;
  if(here==="工作台"){startPanel(c);return;}
  if(here==="首页设置"){homeSettings(c);return;}
  if(here==="访问统计"){
    const s=await api("stats");if(active===here)showStats(c,s,!!docs.portfolio.collectorUrl);return;
  }
  if(here==="个人资料"){
    const profile=docs.portfolio.profile;
    const panel=block("section","panel",node("h2","联系方式与学术链接"));
    Object.keys(profile).filter(k=>!homeFields.includes(k)).forEach(k=>field(panel,profile,k));
    panel.append(button("修改姓名、单位和简介 → 首页设置",()=>go("首页设置")));c.append(panel);return;
  }
  if(here==="统计设置"){
    const advanced=node("details");advanced.append(node("summary","自定义采集地址"));field(advanced,docs.portfolio,"collectorUrl");
    const cloud=/\.workers\.dev\/visit$/.test(docs.portfolio.collectorUrl || "");
    c.append(node("h2","后台访问统计"),node("p",cloud?"当前使用 Cloudflare。管理台关闭或休眠时，网站仍可记录访问。":"当前尚未切换至 Cloudflare。工作区休眠时，原采集服务会暂停。"));
    if(cloudMode){
      c.append(node("p","云端管理台只读绑定现有 D1 访问数据库，不会创建、重建或清空数据库。"));
      c.append(node("p","采集地址："+docs.portfolio.collectorUrl));
      c.append(button("核验 D1 读取",async()=>{$("desk").inert=true;try{const r=await api("collector/check",{});note(r.verified?"已成功读取现有 D1 访问数据库。":"核验未通过");}catch(e){note(e.message);}finally{$("desk").inert=false;}}));return;
    }
    const setup=node("details");setup.open=!cloud;setup.append(node("summary",cloud?"重新部署云端采集服务":"连接 Cloudflare 并启用后台采集"));
    setup.append(node("p","使用免费 Workers 和 D1 即可。先在 Workers & Pages 启用 workers.dev 子域名，再从账户概览复制账户 ID。"));
    const link=node("a","在 Cloudflare 创建部署令牌");link.href="https://dash.cloudflare.com/profile/api-tokens";link.target="_blank";link.rel="noopener";setup.append(link);
    setup.append(node("p","选择自定义令牌，限定到自己的一个账户，并授予 Workers Scripts 和 D1 的编辑权限。部署令牌仅用于本次连接。"));
    const account=node("input"),token=node("input");
    account.autocomplete="off";token.type="password";token.autocomplete="off";
    for(const [name,input] of [["Cloudflare 账户 ID",account],["部署令牌",token]]){const label=node("label",name);label.append(input);setup.append(label);}
    setup.append(button("连接、验证并发布",async()=>{
      if(dirty){note("请先发布当前编辑。");return;}
      if(!account.value.trim() || !token.value.trim()){note("请填写账户 ID 和部署令牌。");return;}
      $("desk").inert=true;note("正在创建云端采集服务并验证数据库读写…");
      try{await api("collector/cloud",{account:account.value.trim(),token:token.value.trim(),base});await openDesk();go("访问统计");note("读写验证通过。GitHub Pages 部署完成后，新访问会自动记入云端。");}
      catch(e){note(e.message);}finally{token.value="";$("desk").inert=false;}
    }));c.append(setup);
    c.append(button(cloud?"核验后台采集":"检查现有采集地址",async()=>{
      if(dirty){note("请先发布当前编辑，再启用访问统计。");return;}
      $("desk").inert=true;
      try{const r=await api("collector/check",{});const draft=structuredClone(docs);draft.portfolio.collectorUrl=r.url;
        await api("publish",{base,documents:draft});await openDesk();note("采集设置已发布，网站部署后开始记录。");
      }catch(e){note(e.message);}finally{$("desk").inert=false;}
    }),advanced);return;
  }
  if(here==="论文")scholarControls(c);
  const [obj,k]={"研究方向":[docs.portfolio,"topics"],"论文":[docs.portfolio,"papers"],"经历与获奖":[docs,"experience"],"专利":[docs,"patents"]}[here];
  list(c,obj[k],k);
}
const currentWorkspace=location.hostname.match(/^([a-z0-9-]+)-4181\.app\.github\.dev$/)?.[1];
if(!cloudMode)$("bind-option").hidden=!currentWorkspace;
function startPanel(c){
  if(currentWorkspace && docs.portfolio.adminWorkspace!==currentWorkspace){
    const setup=node("div");setup.className="setup";setup.append(node("h2","把此管理台绑定到个人主页"),node("p","绑定后，换手机或电脑都能从主页的管理入口直接登录。"));
    setup.append(button("绑定此管理台",async()=>{
      if(dirty){note("请先发布当前编辑。");return;}
      $("desk").inert=true;
      try{await api("workspace/bind",{base});await openDesk();note("绑定已提交。GitHub Pages 部署后，管理入口将直接连接这里。");}catch(e){note(e.message);}finally{$("desk").inert=false;}
    }));c.append(setup);
  }
  const tasks=node("div");tasks.className="tasks";
  for(const [name,desc,tab] of [
    ["首页设置","更换头像、编辑个人简介、选择精选论文，实时预览草稿","首页设置"],
    ["个人资料","更新邮箱和学术链接","个人资料"],
    ["同步与管理论文",docs.portfolio.papers.length+" 篇论文 · Google Scholar 同步、添加与修改","论文"],
    ["查看访问数据","每日浏览趋势与热门页面","访问统计"],
    ["更新经历与获奖","教育背景、学术经历与荣誉","经历与获奖"],
    ["管理专利",docs.patents.length+" 项专利记录","专利"],
    ["调整研究方向","编辑主题、插图和首页顺序","研究方向"],
    ["统计设置","查看采集地址与连接状态","统计设置"]
  ]){
    const b=button("",()=>go(tab));b.className="task";b.append(node("strong",name),node("small",desc));tasks.append(b);
    if(tab==="首页设置"&&cloudMode)b.prepend(artImage("scholar-cat.jpg"));
  }
  c.append(tasks);
}
async function openDesk(){
  const data=await api("site");docs=data.documents;base=data.base;dirty=false;
  docs.portfolio.collectorUrl??="";if(!cloudMode)$("login").hidden=true;$("desk").hidden=false;$("logout").hidden=false;
  await render();
}
async function go(section){active=section;window.scrollTo(0,0);try{await render();}catch(e){note(e.message);}}
const discard=button("放弃修改",async()=>{
  if(!dirty||!confirm("放弃所有栏目中未发布的修改，并重新载入最新资料？"))return;
  $("desk").inert=true;
  try{await openDesk();note("已载入最新资料。");}catch(e){note(e.message);}finally{$("desk").inert=false;}
});
discard.id="discard";discard.hidden=true;$("publish").before(discard);
sections.forEach(s=>$("menu").append(button(s,()=>go(s))));
if(!cloudMode)$("signin").onsubmit=async e=>{e.preventDefault();try{await api("login",{password:$("password").value});$("password").value="";await openDesk();note("");
    if(currentWorkspace && $("remember-space").checked && docs.portfolio.adminWorkspace!==currentWorkspace){
      $("desk").inert=true;
      try{await api("workspace/bind",{base});await openDesk();note("已设为常用管理台。部署后可从个人主页直接登录。");}
      catch(error){note("已登录。常用入口绑定失败："+error.message);}
      finally{$("desk").inert=false;}
    }}catch(err){note(err.message);}};
$("publish").onclick=async()=>{
  if(!dirty)return;
  if(!validAvatar(docs.portfolio.profile.avatar)){note("请在「首页设置」中填写有效的 HTTPS 头像地址，或留空使用魔法猫咪。");return;}
  $("publish").disabled=true;$("desk").inert=true;note("正在生成页面并提交到 GitHub…");
  try{
    const r=await api("publish",{base,documents:docs});base=r.sha;dirty=false;discard.hidden=true;
    note(r.unchanged?"没有内容变动":"已提交 "+base.slice(0,8)+"。GitHub Pages 正在部署。");
  }catch(e){note(e.message);}finally{$("desk").inert=false;$("publish").disabled=!dirty;}
};
$("logout").onclick=async()=>{if(dirty&&!confirm("放弃未发布的修改并退出？"))return;try{await api("logout",{});dirty=false;location.replace("/");}catch(e){note(e.message);}};
if(cloudMode)window.addEventListener("pageshow",event=>{if(event.persisted&&!dirty)location.reload();});
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
if(cloudMode){openDesk().then(()=>note("")).catch(e=>note(e.message));}else openDesk().catch(e=>{if(e.message!=="请登录")note(e.message);});
