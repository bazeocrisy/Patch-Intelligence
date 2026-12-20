"use strict";

// Analytical views are generated solely from the selected stored source snapshot.
// They do not infer endpoint compliance, release supersedence, or tenant applicability.
const dashboardVersions = ["24H2","25H2","26H2"];
const dashboardProducts = [
 {id:"windows",name:"Windows 11",image:"windows.webp",description:"Compare servicing paths, KBs, builds and release health.",matches:r=>r.product==="Windows 11"},
 {id:"office",name:"Microsoft 365 & Office",image:"office.webp",description:"Review channel builds, security releases and application issues.",matches:r=>/office|365 apps/i.test(txt(r.product))},
 {id:"dotnet",name:".NET & .NET Framework",image:"dotnet.webp",description:"Explore runtime releases and separate Framework security advisories.",matches:r=>/^\.net/i.test(txt(r.product))},
 {id:"security",name:"Intune & Defender",image:"security.webp",description:"Follow service notices, intelligence versions and security advisories.",matches:r=>/intune|defender/i.test(txt(r.product))}
];
function dashboardDate(r,key="released_at"){const d=txt(r[key]).slice(0,10);return validDate(d)?d:"";}
function dashboardSort(a,b){return (dashboardDate(b,"updated_at")||dashboardDate(b)).localeCompare(dashboardDate(a,"updated_at")||dashboardDate(a))||txt(a.title).localeCompare(txt(b.title));}
function dashboardMonth(){return state.snapshot?.date?.slice(0,7)||"";}
function dashboardSourceWarning(r){
 const src=sourceMap().get(r.source_id);
 if(!src||src.status!=="ok"||(r.source_status&&r.source_status!=="ok"))return "Source check unavailable or failed; retained evidence";
 if(r.observed_in_latest===false)return "Not observed in latest collection; retained evidence";
 return "";
}
function dashboardCoverage(parent){
 if(!state.snapshot)return;
 const c=coverage(state.snapshot);
 if(c.total===0||c.failed>0)add(parent,"p","dashboard-note","Source coverage is incomplete. Missing or older entries do not establish that an update or issue is absent.");
 if(!isCurrent())add(parent,"p","dashboard-note","Historical snapshot — not current release health.");
 else if(overdue(state.snapshot)||Date.parse(state.snapshot.generated_at)>Date.now()+300000)add(parent,"p","dashboard-note","Snapshot freshness requires attention; review the collection timestamp before relying on the data.");
}
function dashboardTable(parent,label,headings){
 const wrap=add(parent,"div","matrix-wrap");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label",label);
 const table=add(wrap,"table","matrix-table overview-table"),caption=add(table,"caption","sr-only",label),thead=add(table,"thead"),row=add(thead,"tr");
 headings.forEach(h=>{const th=add(row,"th","",h);th.scope="col";});
 return add(table,"tbody");
}
function dashboardRowHeader(row,value){const th=add(row,"th","",value);th.scope="row";return th;}
function dashboardStatus(parent,status){
 const s=txt(status);
 const k=/^resolved|^fixed/i.test(s)?"good":/^confirmed|^investigating/i.test(s)?"bad":/mitigat|workaround/i.test(s)?"caution":"neutral";
 pill(parent,s||"Not reported",k);
}
function dashboardRecordDetails(parent,r,label="Details & Microsoft source"){
 const d=add(parent,"details","dashboard-issue-details record-details");add(d,"summary","",label);
 renderRecord(d,r);
 const warning=dashboardSourceWarning(r);if(warning)add(d,"p","dashboard-note",warning);
 // Fields absent from collector records are not interpreted as deployment approval.
 if(r.kb||r.build){
  add(d,"p","dashboard-note","Before deployment: confirm product edition, prerequisites, supersedence, restart guidance and any Intune policy considerations in the official release notes. A matching KB or build alone does not prove installation compliance.");
  if(!r.restart)add(d,"p","dashboard-note","Restart requirement not reported in this captured record.");
 }
 return d;
}
function dashboardWindowsReleases(m=dashboardMonth()){
 return records().filter(r=>r.product==="Windows 11"&&["Quality update","Hotpatch","Out-of-band"].includes(r.category)&&dashboardVersions.includes(r.version)&&dashboardDate(r).startsWith(m));
}
function dashboardLane(r){return r.servicing_path==="Standard"?"standard":/^Hotpatch/i.test(txt(r.servicing_path))?"hotpatch":"unknown";}
function dashboardStandalone(r){return /standalone/i.test(txt(r.update_type)+" "+txt(r.title));}
function dashboardType(r){
 if(dashboardStandalone(r))return "Standalone security update";
 if(/baseline/i.test(txt(r.title)+" "+txt(r.update_type)))return "Baseline";
 if(r.category==="Out-of-band")return dashboardLane(r)==="hotpatch"?"Hotpatch out-of-band":"Out-of-band";
 if(r.category==="Hotpatch")return "Hotpatch";
 if(/preview|non-security/i.test(txt(r.title)))return "Non-security preview";
 if(/security/i.test(txt(r.title)))return "Monthly security update";
 return txt(r.update_type)||txt(r.category)||"Update type not reported";
}
function dashboardLatest(rs){
 const latest=rs.map(r=>dashboardDate(r)).sort().pop();
 return latest?rs.filter(r=>dashboardDate(r)===latest):[];
}
function dashboardBuildCell(parent,rs){
 if(!rs.length){add(parent,"span","muted","No release captured");return;}
 rs.forEach(r=>{
  const cell=add(parent,"div","matrix-build");
  add(cell,"strong","",""+(txt(r.build)||"Build not reported"));
  add(cell,"small","",dashboardType(r));
  link(cell,txt(r.kb)||"Microsoft source",r.url);
  add(cell,"small","","Restart: "+(txt(r.restart)||"Not reported"));
  const warning=dashboardSourceWarning(r);if(warning)pill(cell,warning,"caution");
  dashboardRecordDetails(cell,r,"Details & source");
 });
}
function renderOverviewMatrix(parent){
 clear(parent);
 if(!state.snapshot){empty(parent,"No comparison published","Waiting for a collected Microsoft snapshot.");return;}
 const rs=dashboardWindowsReleases(),days=[...new Set(rs.map(r=>dashboardDate(r)).filter(Boolean))].sort();
 add(parent,"p","dashboard-note",monthName(dashboardMonth())+" · Release dates run from earliest to latest, left to right. Each Windows version has separate servicing-path rows; all captured releases are shown.");
 dashboardCoverage(parent);
 if(!days.length){empty(parent,"No dated releases captured","A missing record does not prove a release was absent.");return;}
 const labels=days.map(day=>new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(day+"T12:00:00Z")));
 const body=dashboardTable(parent,"Chronological Windows servicing build comparison for "+monthName(dashboardMonth()),["Windows version / path",...labels]);
 const table=body.closest("table");table.classList.add("chronological-matrix");
 table.style.minWidth=(170+days.length*205)+"px";
 const lanes=[["Standard path","standard",r=>dashboardLane(r)==="standard"&&!dashboardStandalone(r)],["Hotpatch path","hotpatch",r=>dashboardLane(r)==="hotpatch"&&!dashboardStandalone(r)],["Standalone / companion","companion",dashboardStandalone]];
 if(rs.some(r=>dashboardLane(r)==="unknown"&&!dashboardStandalone(r)))lanes.push(["Path not reported","unknown",r=>dashboardLane(r)==="unknown"&&!dashboardStandalone(r)]);
 for(const version of dashboardVersions){
  const scoped=rs.filter(r=>r.version===version);
  lanes.forEach(([label,lane,matches],i)=>{
   const row=add(body,"tr","chrono-row chrono-"+lane+(i===0?" chrono-group-start":""));
   const heading=dashboardRowHeader(row,version);add(heading,"small","chrono-path",label);
   for(const day of days){
    const cell=add(row,"td"),updates=scoped.filter(r=>dashboardDate(r)===day&&matches(r)).sort((a,b)=>txt(a.kb).localeCompare(txt(b.kb))||txt(a.build).localeCompare(txt(b.build)));
    dashboardBuildCell(cell,updates);
   }
  });
 }
 add(parent,"p","dashboard-note","Scroll horizontally when needed. A missing entry means no release was captured for that date and path, not proof a release was absent. The sequence is not an installation or supersedence recommendation. Confirm restart requirements in the KB.");
}
function dashboardGroups(rs){
 const groups=new Map();
 for(const r of rs){
  const k=JSON.stringify([dashboardDate(r),dashboardLane(r),dashboardType(r),txt(r.kb)||r.id,txt(r.restart)]);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(r);
 }
 return [...groups.values()].sort((a,b)=>dashboardType(a[0]).localeCompare(dashboardType(b[0]))||txt(a[0].kb).localeCompare(txt(b[0].kb)));
}
function renderTimelineGroup(parent,group){
 const r=group[0],item=add(parent,"div","timeline-item");
 const heading=add(item,"strong");link(heading,txt(r.kb)||"Microsoft record",r.url);
 add(item,"p","",dashboardType(r));
 add(item,"small","",group.map(x=>x.version+(x.build?" · "+x.build:"")).join(" / "));
 if(dashboardStandalone(r))pill(item,"Companion package","info");
 const warned=group.filter(dashboardSourceWarning);if(warned.length)pill(item,"Includes retained evidence","caution");
 const detail=add(item,"details","dashboard-issue-details record-details");add(detail,"summary","","Release details");
 group.forEach(x=>{renderRecord(detail,x);const w=dashboardSourceWarning(x);if(w)add(detail,"p","dashboard-note",w);});
}
function renderOverviewTimeline(parent,month=dashboardMonth()){
 clear(parent);
 if(!state.snapshot){empty(parent,"No timeline published","Waiting for a collected Microsoft snapshot.");return;}
 const rs=dashboardWindowsReleases(month),days=[...new Set(rs.map(r=>dashboardDate(r)))].filter(Boolean).sort();
 add(parent,"p","dashboard-note",monthName(month)+" · Actual release dates captured from public source records, grouped across versions where the KB, type and restart fields agree.");
 dashboardCoverage(parent);
 if(!days.length){empty(parent,"No dated Windows releases captured","A missing entry does not establish that a release was absent.");return;}
 const timeline=add(parent,"div","dashboard-timeline");
 for(const day of days){
  const row=add(timeline,"article","timeline-row");
  const d=add(row,"time","timeline-date");d.dateTime=day;add(d,"span","sr-only",dateOnly(day));add(d,"small","",new Date(day+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",timeZone:"UTC"})).setAttribute("aria-hidden","true");add(d,"strong","",day.slice(8)).setAttribute("aria-hidden","true");
  const scoped=rs.filter(r=>dashboardDate(r)===day);
  for(const [lane,label] of [["standard","Standard"],["hotpatch","Hotpatch / companion"]]){
   const laneEl=add(row,"div","timeline-lane timeline-"+lane);add(laneEl,"h3","",label);
   const groups=dashboardGroups(scoped.filter(r=>dashboardLane(r)===lane));
   if(!groups.length)add(laneEl,"p","muted","No release captured");
   else groups.forEach(g=>renderTimelineGroup(laneEl,g));
  }
  const unclassified=scoped.filter(r=>dashboardLane(r)==="unknown");
  if(unclassified.length){
   const lane=add(row,"div","timeline-lane");add(lane,"h3","","Path not reported");
   dashboardGroups(unclassified).forEach(g=>renderTimelineGroup(lane,g));
  }
 }
}
function dashboardIssueGroups(rs){
 const groups=new Map();
 for(const r of rs.filter(isIssue)){
  const k=JSON.stringify([txt(r.product),txt(r.title),txt(r.status)]);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(r);
 }
 const recent=g=>g.map(r=>dashboardDate(r,"updated_at")||dashboardDate(r)).sort().pop()||"";
 const rank=g=>/^resolved|^fixed/i.test(txt(g[0].status))?2:/mitigat|workaround/i.test(txt(g[0].status))?1:0;
 return [...groups.values()].sort((a,b)=>Number(b.some(isChanged)&&!isBaseline(state.snapshot))-Number(a.some(isChanged)&&!isBaseline(state.snapshot))||recent(b).localeCompare(recent(a))||rank(a)-rank(b)||txt(a[0].title).localeCompare(txt(b[0].title)));
}
function dashboardSearch(view,filters={}){
 state.filters[view]={q:"",product:"",category:"",status:"",change:"",...filters};
 state.limits[view]=30;navigate(view);
}
function dashboardAction(parent,label,fn){const b=add(parent,"button","button dashboard-record-button",label);b.type="button";b.addEventListener("click",fn);return b;}
function renderOverviewIssues(parent,rs=records(),limit=8,button=true){
 clear(parent);
 if(!state.snapshot){empty(parent,"No issue snapshot published","Waiting for Microsoft source observations.");return;}
 const groups=dashboardIssueGroups(rs);
 dashboardCoverage(parent);
 if(!groups.length){empty(parent,"No issues captured","This does not prove that there are no active issues.");return;}
 add(parent,"p","dashboard-note",groups.length+" grouped issue records ("+rs.filter(isIssue).length+" individual observations). Includes historical and resolved records; status is not a tenant health measurement.");
 const body=dashboardTable(parent,"Grouped Microsoft known issues",["Reported issue","Affected product / version","Microsoft status","Updated / details"]);
 groups.slice(0,limit).forEach(group=>{
  const r=group[0],row=add(body,"tr");dashboardRowHeader(row,r.title);
  const product=add(row,"td","",r.product);
  const versions=[...new Set(group.map(x=>txt(x.version)).filter(Boolean))];
  if(versions.length)add(product,"small","",versions.join(", "));
  else add(product,"small","","Version not reported");
  const status=add(row,"td");dashboardStatus(status,r.status);
  if(group.some(dashboardSourceWarning))pill(status,"Includes retained evidence","caution");
  const info=add(row,"td");
  const last=group.map(x=>dashboardDate(x,"updated_at")).sort().pop();
  add(info,"span","",last?dateOnly(last):"Not reported");
  const detail=add(info,"details","dashboard-issue-details record-details");add(detail,"summary","","Read source details");
  group.forEach(x=>{renderRecord(detail,x);const w=dashboardSourceWarning(x);if(w)add(detail,"p","dashboard-note",w);});
 });
 if(button)dashboardAction(parent,"Open known issues tracker",()=>dashboardSearch("issues"));
}
function dashboardOpenProduct(id){
 state.dashboardProduct=id;state.dashboardFocus=true;navigate("products");
}
function renderProductCards(parent){
 clear(parent);const grid=add(parent,"div","product-dashboard-grid");
 dashboardProducts.forEach(p=>{
  const card=add(grid,"article","product-dashboard-card");
  const img=add(card,"img","product-card-image");img.src="assets/"+p.image;img.alt="";img.width=960;img.height=540;img.loading="lazy";img.decoding="async";
  img.addEventListener("error",()=>img.hidden=true,{once:true});
  const content=add(card,"div","product-card-body");add(content,"h3","",p.name);add(content,"p","",p.description);
  if(state.snapshot){
   const matches=records().filter(p.matches);
   add(content,"small","",matches.length+" retained records"+
     (!isBaseline(state.snapshot)?" · "+matches.filter(isChanged).length+" changed observations":""));
  }else add(content,"small","","Awaiting data");
  dashboardAction(content,"Explore "+p.name+" dashboard",()=>dashboardOpenProduct(p.id));
 });
}
function dashboardSection(parent,title,description){
 const box=add(parent,"section","panel product-detail-section");add(box,"h3","",title);
 if(description)add(box,"p","dashboard-note",description);
 return box;
}
function dashboardDataTable(parent,rows,label,columns,limit=12){
 if(!rows.length){empty(parent,"No captured records for this section","Review source coverage and Microsoft documentation.");return;}
 const body=dashboardTable(parent,label,columns.map(c=>c[0]).concat(["Source details"]));
 rows.slice(0,limit).forEach(r=>{
  const row=add(body,"tr");
  columns.forEach(([label,format],i)=>{
   const value=format(r)||"Not reported";
   if(i===0)dashboardRowHeader(row,value);
   else add(row,"td","",value);
  });
  const detail=add(row,"td");
  if(dashboardSourceWarning(r))pill(detail,"Retained evidence","caution");
  if(r.kb)link(detail,r.kb,r.url);else link(detail,"Microsoft ↗",r.url);
  dashboardRecordDetails(detail,r);
 });
 if(rows.length>limit)add(parent,"p","dashboard-note","Showing "+limit+" of "+rows.length+" matching records. Use the tracker for all captured rows.");
}
function dashboardLatestPer(rs,key){
 const groups=new Map();
 rs.forEach(r=>{const k=key(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);});
 return [...groups.values()].flatMap(dashboardLatest).sort(dashboardSort);
}
function dashboardAdvisories(parent,rs){
 const section=dashboardSection(parent,"Security advisory index","Captured MSRC product/severity groups and selected individual advisories; expand to view CVE references and remediation evidence.");
 dashboardDataTable(section,rs.filter(r=>r.category==="Security advisory").sort(dashboardSort),"Security advisory index",[["Advisory",r=>r.title],["Severity",r=>r.severity],["Updated",r=>dateOnly(dashboardDate(r,"updated_at"))]]);
}
function renderProductDashboard(){
 const parent=$("products-content");if(!parent)return;clear(parent);
 const p=dashboardProducts.find(x=>x.id===state.dashboardProduct)||dashboardProducts[0];
 const tabs=add(parent,"div","product-dashboard-tabs");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Product dashboards");
 dashboardProducts.forEach(x=>{
  const btn=dashboardAction(tabs,x.name,()=>dashboardOpenProduct(x.id));btn.setAttribute("aria-pressed",String(x.id===p.id));
 });
 const heading=add(parent,"div","product-detail-heading");add(heading,"h2","",p.name);add(heading,"p","",p.description);
 const lessons={windows:[["Versions, editions and builds","M03/M03.L1"],["Patch Tuesday and hotpatching","M07/M07.L1"],["December’s two servicing paths","M27/M27.L1"]],office:[["KBs, CVEs and advisories","M05/M05.L1"],["Prioritize vulnerabilities","M23/M23.L1"]],dotnet:[["What .NET does for an app","M09/M09.L1"]],security:[["Microsoft Defender update streams","M10/M10.L1"],["Choose the right Intune policy","M16/M16.L1"]]};
 const academy=add(heading,"div","academy-lesson-links");add(academy,"strong","","Related Academy lessons: ");
 for(const [label,index] of lessons[p.id]){const a=add(academy,"a","tag",label+" ↗");a.href="https://bazeocrisy.github.io/Microsoft-Update-Academy/#"+index;a.target="_blank";a.rel="noopener noreferrer";}

 if(!state.snapshot){empty(parent,"Awaiting source records","This dashboard will be populated by the scheduled source collection.");piRenderProductInsights(parent,p.id,[],null);return;}
 dashboardCoverage(parent);
 const rs=records().filter(p.matches);
 if(!rs.length){empty(parent,"No captured product records","Review source health; this is not an all-clear.");piRenderProductInsights(parent,p.id,rs,state.snapshot);return;}
 add(heading,"small","",rs.length+" retained records · Snapshot "+dateOnly(state.snapshot.date));
 if(p.id==="windows"){
  const matrix=dashboardSection(parent,"Windows build comparison","Follow each Windows version and servicing path from the first release of the month to the latest.");renderOverviewMatrix(add(matrix,"div"));
  const timeline=dashboardSection(parent,"Monthly release timeline");renderOverviewTimeline(add(timeline,"div"));
  const issues=dashboardSection(parent,"Windows release health");renderOverviewIssues(add(issues,"div"),rs,12,false);
  dashboardAdvisories(parent,rs);
  dashboardAction(parent,"Open Windows tracker",()=>dashboardSearch("updates",{product:"Windows 11"}));
 }else if(p.id==="office"){
  const channels=dashboardSection(parent,"Microsoft 365 Apps channel builds","Most recent dated record(s) per channel and version in this snapshot; supported channel/version combinations and tenant applicability must still be verified.");
  dashboardDataTable(channels,dashboardLatestPer(rs.filter(r=>r.category==="Office update"&&r.source_id==="office-history"),r=>JSON.stringify([r.channel||r.source_id,r.version])),"Microsoft 365 Apps channel builds",[["Channel",r=>r.channel||"Not reported"],["Version",r=>r.version],["Build",r=>r.build],["Released",r=>dateOnly(dashboardDate(r))]],18);
  const security=dashboardSection(parent,"Office security updates","Captured security update records for Microsoft 365 Apps, Office and LTSC.");
  dashboardDataTable(security,rs.filter(r=>r.category==="Office security update").sort(dashboardSort),"Office security updates",[["Security update",r=>r.title],["Product",r=>r.product],["KB / build",r=>r.kb||r.build],["Released",r=>dateOnly(dashboardDate(r))]]);
  const issues=dashboardSection(parent,"Office application known issues");renderOverviewIssues(add(issues,"div"),rs,12,false);
  dashboardAdvisories(parent,rs);
  dashboardAction(parent,"Open Office and Microsoft 365 tracker",()=>dashboardSearch("updates",{scope:"Microsoft 365 Apps / Office"}));
 }else if(p.id==="dotnet"){
  const runtimes=dashboardSection(parent,".NET runtime releases","The public .NET release metadata reports runtime versions separately from Windows .NET Framework servicing.");
  dashboardDataTable(runtimes,rs.filter(r=>r.product===".NET"&&["Security update","Runtime update"].includes(r.category)).sort(dashboardSort),".NET runtime releases",[["Runtime",r=>r.title],["Version",r=>r.version],["Runtime build",r=>r.build],["Classification",r=>r.category],["Released",r=>dateOnly(dashboardDate(r))]]);
  const framework=dashboardSection(parent,".NET Framework advisories","MSRC advisory records are distinct from cumulative update packages and do not establish a device installation inventory. Consult each individual CVE's applicable KBs.");
  dashboardDataTable(framework,rs.filter(r=>r.product===".NET Framework"&&r.category==="Security advisory").sort(dashboardSort),".NET Framework security advisories",[["Advisory",r=>r.title],["Version",r=>r.version],["Severity",r=>r.severity],["Updated",r=>dateOnly(dashboardDate(r,"updated_at"))]]);
  dashboardAdvisories(parent,rs.filter(r=>r.product===".NET"));
  dashboardAction(parent,"Open .NET tracker",()=>dashboardSearch("updates",{scope:".NET"}));
 }else{
  const defender=dashboardSection(parent,"Defender security intelligence","Microsoft's public release record is not proof of the installed definition version or protection state on a device.");
  dashboardDataTable(defender,rs.filter(r=>r.category==="Security intelligence").sort(dashboardSort),"Defender intelligence",[["Intelligence record",r=>r.title],["Version",r=>r.version],["Released",r=>dateOnly(dashboardDate(r))]]);
  const intune=dashboardSection(parent,"Intune public service notices","Public service update notices may roll out to tenants at different times.");
  dashboardDataTable(intune,rs.filter(r=>r.category==="Service release").sort(dashboardSort),"Intune public service notices",[["Service notice",r=>r.title],["Week beginning",r=>dateOnly(dashboardDate(r))],["Status",r=>r.status]],18);
  dashboardAdvisories(parent,rs);
  dashboardAction(parent,"Open Defender tracker",()=>dashboardSearch("updates",{product:"Microsoft Defender"}));
  dashboardAction(parent,"Open Intune tracker",()=>dashboardSearch("updates",{product:"Microsoft Intune"}));
 }
 piRenderProductInsights(parent,p.id,rs,state.snapshot);
}
function renderDashboard(){
 if($("overview-matrix"))renderOverviewMatrix($("overview-matrix"));
 if($("overview-timeline"))renderOverviewTimeline($("overview-timeline"));
 if($("overview-issues"))renderOverviewIssues($("overview-issues"));
 if($("product-dashboards"))renderProductCards($("product-dashboards"));
 if(state.view==="products"){
  renderProductDashboard();
  // route() runs after the hash navigation, when the destination is visible.
  if(state.dashboardFocus){const heading=$("products-content")?.querySelector("h2");if(heading){heading.tabIndex=-1;heading.focus();}state.dashboardFocus=false;}
 }
}
