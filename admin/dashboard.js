"use strict";
function showStats(target, data, connected){
  const days = data.days;
  const total = data.daily.reduce((n,r)=>n+r.views,0);
  const barPanel = node("section"); barPanel.className="panel";
  const label=node("label","时间范围 ");
  const select=node("select");
  for(const n of [7,30]){const option=node("option","最近 "+n+" 天");option.value=n;option.selected=n===days;select.append(option);}
  label.append(select);barPanel.append(label);
  select.onchange=async()=>{select.disabled=true;try{const next=await api("stats?days="+select.value);if(active==="访问统计"){target.replaceChildren();showStats(target,next,connected);}}catch(e){note(e.message);}finally{select.disabled=false;}};
  barPanel.append(node("h2","每日浏览量"),node("p","过去 "+days+" 天共记录 "+total+" 次页面浏览（UTC）。"));
  if(data.warning)barPanel.prepend(node("p",data.warning));
  if(!connected)barPanel.append(node("p","尚未启用访问统计。"),button("前往启用",()=>go("统计设置")));
  if(total){
    const counts=new Map(data.daily.map(r=>[r.day,r.views]));
    const bars=node("div");bars.className="daily-bars";
    const max=Math.max(...counts.values());
    for(let i=days-1;i>=0;i--){
      const date=new Date(Date.parse(data.today+"T00:00:00Z")-i*86400000).toISOString().slice(0,10);
      const n=counts.get(date)||0, cell=node("div");cell.className="daily-bar";cell.tabIndex=0;cell.title=date+" · "+(n?n+" 次浏览":"无记录");cell.setAttribute("aria-label",cell.title);
      const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),rect=document.createElementNS(ns,"rect");
      svg.setAttribute("viewBox","0 0 10 100");svg.setAttribute("preserveAspectRatio","none");svg.setAttribute("aria-hidden","true");
      const height=n?Math.max(1,100*n/max):0;rect.setAttribute("y",100-height);rect.setAttribute("width",10);rect.setAttribute("height",height);svg.append(rect);cell.append(svg);bars.append(cell);
    }
    const ends=node("div");ends.className="axis";ends.append(node("span",bars.firstChild.title.slice(0,10)),node("span",data.today));
    barPanel.append(bars,ends,node("small","空列表示当天没有收到访问记录。"));
  }else barPanel.append(node("p","这段时间尚无访问记录。采集服务收到第一次访问后，趋势图将在这里显示。"));
  target.append(barPanel);
  const names = new Intl.DisplayNames(["zh-CN"],{type:"region"});
  const countryName = code => code ? names.of(code) : "未知";
  const source = node("section");source.className="panel";
  source.append(node("h2","访客网络来源"));
  const countries = data.countries || [];
  const located = countries.reduce((sum,row)=>sum+row.views,0);
  source.append(node("p","过去 "+days+" 天共 "+total+" 次浏览，其中 "+located+" 次可识别国家或地区。每次打开页面计一次。"));
  for(const row of countries){
    const line=node("div");line.className="rank";
    const meter=node("meter");meter.min=0;meter.max=countries[0].views;meter.value=row.views;
    meter.setAttribute("aria-label",countryName(row.country)+" "+row.views+" 次浏览");
    line.append(node("span",countryName(row.country)),meter,node("strong",row.views));source.append(line);
  }
  if(data.geoReady===false)source.append(node("p","离线地理库暂不可用。已取得的 IP 可在地理库就绪后解析。"));
  const credit=node("a","DB-IP");credit.href="https://db-ip.com/";credit.rel="noopener";credit.target="_blank";
  const geoNote=node("small");geoNote.append(data.cloud?"云端记录使用 Cloudflare 定位，原工作区记录的 IP 归属地由 ":"IP 归属地由 ",credit," 提供，表示网络出口。VPN、校园网和移动网络会影响定位。");source.append(geoNote);
  target.append(source);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const when = new Intl.DateTimeFormat("zh-CN", {dateStyle:"short", timeStyle:"medium", hour12:false});
  if (data.recent?.length) {
    table(target, "最近访问（最多 100 条）", ["访问时间（"+zone+"）","访客 IP","国家 / 地区","省 / 州","访问页面"],
      data.recent.map(event => [when.format(new Date(event.time)), event.ip || "未取得", countryName(event.country), event.region || "未知", event.path]));
  } else {
    const empty = node("section");
    empty.className = "panel";
    empty.append(node("h2","最近访问"), node("p","此范围内暂无逐次记录。升级前的数据可在每日汇总中查看。"));
    target.append(empty);
  }
  if(data.pages.length){
    const section=node("section");section.className="panel";section.append(node("h2","热门页面"));
    for(const row of data.pages){const line=node("div");line.className="rank";const meter=node("meter");meter.min=0;meter.max=data.pages[0].views;meter.value=row.views;meter.setAttribute("aria-label",row.path+" 浏览量");line.append(node("span",row.path),meter,node("strong",row.views));section.append(line);}
    target.append(section);
    const detail=node("details");detail.append(node("summary","查看每日明细"));table(detail,"访问记录",["日期（UTC）","浏览量"],data.daily.map(r=>[r.day,r.views]));target.append(detail);
  }
}
function scholarControls(container){
  const box=node("section");box.className="panel";box.append(node("h2","Google Scholar"));
  const profile=node("a","打开我的 Google Scholar 主页");profile.href=docs.portfolio.profile.scholar;profile.target="_blank";profile.rel="noopener";box.append(profile);
  const action=async(path,payload)=>{
    if(dirty){note("请先发布当前编辑，再同步论文。");return;}
    $("desk").inert=true;note("正在核对论文并发布到 GitHub…");
    try{const result=await api(path,{base,...payload});await openDesk();note("核对 "+result.matched+" 篇，新增 "+result.added+" 篇，更新 "+result.updated+" 篇。主页共 "+result.total+" 篇。"+(result.unchanged?"已是最新。":"已提交至 GitHub，Pages 正在部署。"));}
    catch(e){note(e.message);}finally{$("desk").inert=false;}
  };
  const trigger=button("同步 Google Scholar 并发布",()=>action("scholar/sync",{}));trigger.className="primary";
  const group=node("div");group.className="actions";group.append(trigger);box.append(group);
  const fallback=node("details");fallback.append(node("summary","Google 要求验证？从 Scholar CSV 导入"));
  const label=node("label","在自己的作者页勾选论文，选择「导出 → CSV」，然后选择文件。");
  const file=node("input");file.type="file";file.accept=".csv,text/csv";label.append(file);
  fallback.append(label,button("导入 CSV 并发布",async()=>{if(!file.files.length){note("请先选择 CSV 文件。");return;}if(file.files[0].size>800000){note("CSV 文件过大。");return;}await action("scholar/import",{csv:await file.files[0].text()});}));
  if(cloudMode){
    const pasteLabel=node("label","也可以粘贴 CSV 内容（含表头）");
    const pasted=node("textarea");
    pasted.maxLength=800000;
    pasted.spellcheck=false;
    pasteLabel.append(pasted);
    fallback.append(pasteLabel,button("导入粘贴的 CSV 并发布",async()=>{
      if(!pasted.value.trim()){note("请先粘贴 CSV 内容。");return;}
      await action("scholar/import",{csv:pasted.value});
    }));
  }
  box.append(fallback);container.append(box);
}
