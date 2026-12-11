"use strict";
const cloudMode=document.documentElement.dataset.auth==="google";
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const labels={name:"名称",role:"职称或身份",affiliation:"单位",location:"所在地",intro:"研究简介",email:"邮箱",background:"个人介绍",scholar:"Google Scholar",github:"GitHub",orcid:"ORCID",id:"ID",topic:"研究方向 ID",title:"标题",authors:"作者（英文逗号分隔）",year:"Scholar 年份",issueYear:"卷期年份",journal:"期刊",volume:"卷",pages:"页码或文章号",doi:"DOI",kind:"成果类型",group:"研究类别",focus:"方向页标题",overview:"方向页简介",figures:"配图",src:"图片地址",original:"原图链接",caption:"图注",credit:"图源",source:"出版商链接",heading:"栏目",items:"条目",detail:"说明",period:"日期或期间",chinese:"中文名称",application:"申请号",publication:"公开号",filed:"申请日",published:"公开日",inventors:"发明人",applicant:"申请人",status:"状态",url:"记录链接",description:"说明",collectorUrl:"统计接收地址"};
const templates={papers:{id:"",topic:"transport",title:"",authors:"",year:"",issueYear:"",journal:"",volume:"",pages:"",doi:"",kind:"Journal article",figures:[]},topics:{id:"",group:"first",name:"",description:"",focus:"",overview:"",figures:[]},figures:{src:"",caption:"",credit:""},items:{title:"",period:"",detail:""},experience:{heading:"",items:[]},patents:{title:"",chinese:"",application:"",publication:"",filed:"",published:"",inventors:"",applicant:"",status:"Published application",url:""}};
let docs,base,dirty=false,active="工作台";
const sections=["工作台","访问统计","个人资料","研究方向","论文","经历与获奖","专利","统计设置"];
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
function setDirty(){dirty=true;$("publish").disabled=false;note("有未发布的修改");}
function button(text,action){const b=node("button",text);b.type="button";b.onclick=action;return b;}
function field(container,obj,key){
  if(key==="scholarId" || key==="id")return;
  const value=obj[key];
  if(Array.isArray(value)){container.append(node("h3",labels[key]||key));list(container,value,key);return;}
  const label=node("label",labels[key]||key);
  if(key==="group"){
    const select=node("select");
    for(const [id,title] of [["first","第一作者研究"],["collaborative","合作研究"]]){
      const option=node("option",title);option.value=id;select.append(option);
    }
    select.value=value;select.onchange=()=>{obj.group=select.value;setDirty();};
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
  input.oninput=()=>{obj[key]=input.value;setDirty();};
  label.append(input);container.append(label);
}
function list(container,values,key){
  const box=node("div");container.append(box);
  function item(obj,open=false){
    const detail=node("details");detail.open=open;
    const summary=node("summary",obj.title||obj.name||obj.heading||obj.caption||"新条目");detail.append(summary);
    for(const k of Object.keys(obj))field(detail,obj,k);
    detail.addEventListener("input",()=>{summary.textContent=obj.title||obj.name||obj.heading||obj.caption||"新条目";});
    detail.append(button("移除此项",()=>{if(confirm("从本次编辑中移除这个条目？")){values.splice(values.indexOf(obj),1);detail.remove();setDirty();}}));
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
  const helpSection={"访问统计":"stats","统计设置":"stats","个人资料":"edit","论文":"papers-guide","经历与获奖":"edit","专利":"edit"}[here] || "guide";
  $("help-link").hash=helpSection;c.replaceChildren();$("title").textContent=here;
  document.querySelectorAll("nav button").forEach(b=>{if(b.textContent===here)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  $("publish").hidden=["工作台","访问统计"].includes(here)&&!dirty;$("publish").disabled=!dirty;
  if(here==="工作台"){startPanel(c);return;}
  if(here==="访问统计"){
    const s=await api("stats");if(active===here)showStats(c,s,!!docs.portfolio.collectorUrl);return;
  }
  if(here==="个人资料"){Object.keys(docs.portfolio.profile).forEach(k=>field(c,docs.portfolio.profile,k));return;}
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
    ["编辑个人主页","修改个人介绍、单位与联系方式","个人资料"],
    ["同步与管理论文",docs.portfolio.papers.length+" 篇论文 · Google Scholar 同步、添加与修改","论文"],
    ["查看访问数据","每日浏览趋势与热门页面","访问统计"],
    ["更新经历与获奖","教育背景、学术经历与荣誉","经历与获奖"],
    ["管理专利",docs.patents.length+" 项专利记录","专利"],
    ["调整研究方向","编辑首页的研究主题与简介","研究方向"]
  ]){
    const b=button("",()=>go(tab));b.className="task";b.append(node("strong",name),node("small",desc));tasks.append(b);
  }
  c.append(tasks);
}
async function openDesk(){
  const data=await api("site");docs=data.documents;base=data.base;dirty=false;
  docs.portfolio.collectorUrl??="";if(!cloudMode)$("login").hidden=true;$("desk").hidden=false;$("logout").hidden=false;
  await render();
}
async function go(section){active=section;try{await render();}catch(e){note(e.message);}}
sections.forEach(s=>$("menu").append(button(s,()=>go(s))));
if(!cloudMode)$("signin").onsubmit=async e=>{e.preventDefault();try{await api("login",{password:$("password").value});$("password").value="";await openDesk();note("");
    if(currentWorkspace && $("remember-space").checked && docs.portfolio.adminWorkspace!==currentWorkspace){
      $("desk").inert=true;
      try{await api("workspace/bind",{base});await openDesk();note("已设为常用管理台。部署后可从个人主页直接登录。");}
      catch(error){note("已登录。常用入口绑定失败："+error.message);}
      finally{$("desk").inert=false;}
    }}catch(err){note(err.message);}};
$("publish").onclick=async()=>{if(!dirty)return;$("publish").disabled=true;$("desk").inert=true;note("正在生成页面并提交到 GitHub…");try{const r=await api("publish",{base,documents:docs});base=r.sha;dirty=false;note(r.unchanged?"没有内容变动":"已提交 "+base.slice(0,8)+"。GitHub Pages 正在部署。");}catch(e){note(e.message);}finally{$("desk").inert=false;$("publish").disabled=!dirty;}};
$("logout").onclick=async()=>{if(dirty&&!confirm("放弃未发布的修改并退出？"))return;try{await api("logout",{});dirty=false;location.replace("/");}catch(e){note(e.message);}};
if(cloudMode)window.addEventListener("pageshow",event=>{if(event.persisted&&!dirty)location.reload();});
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
if(cloudMode){openDesk().then(()=>note("")).catch(e=>note(e.message));}else openDesk().catch(e=>{if(e.message!=="请登录")note(e.message);});
