"use strict";

const $ = id => document.getElementById(id);
const VIEWS = {briefing:"Daily briefing",updates:"Update tracker",issues:"Known issues",archive:"Monthly archive",products:"Product dashboards",learning:"Learning center",advanced:"Advanced research",sources:"Source health"};
const state = {latest:null,snapshot:null,archive:[],ai:null,aiError:false,view:"briefing",selectedDate:null,month:null,loading:false,filters:{updates:{q:"",product:"",category:"",status:"",change:""},issues:{q:"",product:"",category:"",status:"",change:""}},limits:{updates:30,issues:30}};
const fmtDate = new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"long",day:"numeric",year:"numeric"});
const fmtTime = new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"});
const fmtMonth = new Intl.DateTimeFormat("en-US",{timeZone:"UTC",month:"long",year:"numeric"});
const txt = v => typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : Array.isArray(v)?v.map(txt).filter(Boolean).join(", "):"";
const array = v => Array.isArray(v)?v:[];
const validDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s+"T12:00:00Z"));
const isoValid = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}T/.test(s) && !Number.isNaN(Date.parse(s));
function dateOnly(s){return validDate(s)?fmtDate.format(new Date(s+"T12:00:00Z")):isoValid(s)?fmtDate.format(new Date(s)):"Not reported";}
function time(s){return isoValid(s)?fmtTime.format(new Date(s)):validDate(s)?dateOnly(s):"Not reported";}
function monthName(s){return /^\d{4}-\d{2}$/.test(s||"")?fmtMonth.format(new Date(s+"-01T12:00:00Z")):s||"No archive";}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=txt(text);return n;}
function add(parent,tag,cls,text){const n=el(tag,cls,text);parent.append(n);return n;}
function clear(id){const e=typeof id==="string"?$(id):id;e.replaceChildren();return e;}
function set(id,value){$(id).textContent=txt(value);}
function show(id,on){$(id).classList.toggle("hidden",!on)}
function notify(message){set("announcement",message)}
function focusLocation(target){if(!target)return; if(!target.matches("button, input, select, textarea, a[href], summary, [tabindex]"))target.tabIndex=-1;target.focus();}
function warn(message){set("error-bar",message);show("error-bar",!!message)}
function safeUrl(input){
  if(typeof input!=="string" || input.length>2048)return null;
  try {const u=new URL(input);
    if(u.protocol!=="https:" || u.username || u.password || u.port)return null;
    const h=u.hostname.toLowerCase();
    if(h==="microsoft.com"||h.endsWith(".microsoft.com")||h==="aka.ms"||(h==="github.com"&&/^\/(microsoft|dotnet|microsoftdocs)\//i.test(u.pathname)))return u.href;
  }catch(e){}
  return null;
}
function link(parent,label,url,cls=""){const valid=safeUrl(url);if(!valid)return add(parent,"span",cls,label);const a=add(parent,"a",cls,label);a.href=valid;a.target="_blank";a.rel="noopener noreferrer";return a;}
function pill(parent,label,kind="neutral"){const p=add(parent,"span","pill "+kind);add(p,"i");p.append(document.createTextNode(" "+label));return p;}
function setPill(id,label,kind="neutral"){const p=$(id);p.className="pill "+kind;p.replaceChildren(el("i"),document.createTextNode(" "+label));}
function empty(parent,title,description){const e=add(parent,"div","empty");add(e,"strong","",title);add(e,"p","",description);return e;}
function isIssue(r){return r.category!=="Office fixed issue" && /issue|safeguard|incident/i.test(txt(r.category));}
function records(s=state.snapshot){return array(s?.records);}
function sourceMap(s=state.snapshot){return new Map(array(s?.sources).map(src=>[txt(src.id),src]));}
function isBaseline(s){return !s||s.baseline===true||!isoValid(s.previous_generated_at)}
function isChanged(r){return r.change==="new"||r.change==="revised";}
function coverage(s){const ss=array(s?.sources);const total=ss.length, successful=ss.filter(x=>x.status==="ok").length;return {total,successful,failed:total-successful};}
function isCurrent(){return state.snapshot!==null && state.snapshot===state.latest;}
function officialRecord(r){return typeof r==="object"&&r!==null&&typeof r.id==="string"&&typeof r.title==="string"&&typeof r.source_id==="string";}
function validateSnapshot(s){return s!==null&&typeof s==="object"&&s.schema_version===1&&validDate(s.date)&&isoValid(s.generated_at)&&Array.isArray(s.sources)&&Array.isArray(s.records)&&s.records.every(officialRecord);}
async function getJSON(path,allow404=false){const response=await fetch(path,{cache:"no-store",credentials:"same-origin",headers:{Accept:"application/json"}});if(allow404&&response.status===404)return null;if(!response.ok)throw Error("HTTP "+response.status);return await response.json();}
function parseArchive(index){return array(index?.dates).filter(x=>x&&validDate(x.date)).map(x=>({date:x.date,generated_at:isoValid(x.generated_at)?x.generated_at:null,changes:Number.isInteger(x.changes)&&x.changes>=0?x.changes:null})).sort((a,b)=>b.date.localeCompare(a.date)).filter((x,i,arr)=>!i||arr[i-1].date!==x.date);}
function easternNow(){const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(new Date());const o=Object.fromEntries(p.map(x=>[x.type,x.value]));return {date:o.year+"-"+o.month+"-"+o.day,hour:Number(o.hour)};}
function overdue(s){const e=easternNow();return !!s&&(Date.now()-Date.parse(s.generated_at)>30*3600000||(e.hour>=7&&s.date<e.date));}
function freshness(s){const now=Date.now(),t=Date.parse(s.generated_at);if(!Number.isFinite(t))return "Snapshot time unavailable";if(t>now+300000)return "Snapshot date is ahead of browser clock";const age=(now-t)/3600000;return overdue(s)?"Previous briefing · collected "+time(s.generated_at):"Last collected "+time(s.generated_at);}
async function refresh(){
 if(state.loading)return;
 state.loading=true;$("refresh").disabled=true;notify("Checking the latest stored briefing.");
 try{
   const jobs=await Promise.allSettled([getJSON("data/latest.json",true),getJSON("data/index.json",true),getJSON("data/ai.json",true)]);
   const old=state.latest;
   if(jobs[0].status==="fulfilled"&&jobs[0].value&&validateSnapshot(jobs[0].value)){state.latest=jobs[0].value;if(!state.selectedDate||state.snapshot===old)state.snapshot=state.latest;}
   else if(jobs[0].status==="fulfilled"&&jobs[0].value===null){warn("The first collection has not published a daily snapshot. This does not indicate that Microsoft has no updates.");}
   else {warn("Could not read a valid latest snapshot. Previous loaded data is retained; refresh again later.");}
   if(jobs[1].status==="fulfilled")state.archive=parseArchive(jobs[1].value);
   if(jobs[2].status==="fulfilled"){state.ai=jobs[2].value;state.aiError=false;}else state.aiError=true;
   if(state.latest && jobs[0].status==="fulfilled"&&validateSnapshot(jobs[0].value)){
      if(jobs[1].status==="rejected")warn("Latest snapshot loaded, but archive is temporarily unavailable.");
      else if(Date.parse(state.latest.generated_at)>Date.now()+300000||state.latest.date>easternNow().date)warn("Latest snapshot appears to have a future timestamp; check collection and browser clocks before relying on it.");
      else if(overdue(state.latest))warn("Today’s 7 AM briefing has not been published yet or the stored snapshot is stale. The daily workflow may be delayed or failed; review source health.");
      else warn("");
   }
   render();
   notify(state.snapshot?"Briefing ready for "+dateOnly(state.snapshot.date)+".":"No published snapshot is available yet.");
 }catch(e){warn("The briefing could not be loaded. Refresh when the source data has been published.");render();}
 finally{state.loading=false;$("refresh").disabled=false;}
}
function route(){
 const previousView=state.view;const raw=location.hash.slice(1);
 if(raw==="content"){ $("content").focus();return; }
 const shortcut=["analysis-title","overview-matrix-title","dashboards-title","overview-timeline-title","overview-issues-title"].includes(raw);
 if(shortcut&&previousView==="briefing"){const target=$(raw);if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"start"});}return;}
 state.view=Object.hasOwn(VIEWS,raw)?raw:"briefing";
 for(const id of Object.keys(VIEWS)){show("view-"+id,id===state.view);const a=document.querySelector('[data-view="'+id+'"]');if(id===state.view)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");}
 set("breadcrumb",VIEWS[state.view]);$("nav-group").classList.remove("open");$("menu-toggle").setAttribute("aria-expanded","false");render();
 if(previousView!==state.view){window.scrollTo(0,0);if(!$("view-"+state.view).contains(document.activeElement))focusLocation($(state.view+"-title"));}
 if(shortcut&&$(raw)){$(raw).tabIndex=-1;$(raw).focus({preventScroll:true});$(raw).scrollIntoView({block:"start"});}
}
function navigate(view){if(location.hash==="#"+view)route();else location.hash=view;}
function returnLatest(){state.selectedDate=null;state.snapshot=state.latest;render();navigate("briefing");}
function archiveBanner(){
 const prev=$("archive-banner");if(prev)prev.remove();
 if(!state.selectedDate||!state.snapshot)return;
 const bar=el("div","notice archive-banner");bar.id="archive-banner";add(bar,"span","","Viewing archived snapshot · "+dateOnly(state.snapshot.date));
 const btn=add(bar,"button","button","Return to latest");btn.type="button";btn.addEventListener("click",returnLatest);
 $("view-briefing").before(bar);
}
function render(){
 archiveBanner();
 const s=state.snapshot;
 if(!s){setPill("connection","No snapshot yet");renderBriefing();renderTracker("updates");renderTracker("issues");renderArchive();renderSources();renderDashboard();if(state.view==="learning")piRenderLearning($("learning-root"));if(state.view==="advanced")piRenderAdvanced($("advanced-root"));return;}
 const c=coverage(s);
 if(!isCurrent())setPill("connection","Archived snapshot","info");
 else if(Date.parse(s.generated_at)>Date.now()+300000||s.date>easternNow().date)setPill("connection","Future snapshot","caution");
 else if(overdue(s))setPill("connection","Briefing may be late","caution");
 else if(c.total===0||c.successful===0)setPill("connection","No verified checks","bad");
 else if(c.failed>0)setPill("connection","Partial coverage","caution");
 else setPill("connection","Sources checked","good");
 renderBriefing();renderTracker("updates");renderTracker("issues");renderArchive();renderSources();renderDashboard();if(state.view==="learning")piRenderLearning($("learning-root"));if(state.view==="advanced")piRenderAdvanced($("advanced-root"));
}
function renderBriefing(){
 const s=state.snapshot,list=clear("daily-list");
 if(!s){set("brief-date","Pending publication");set("as-of","No snapshot available");["count-new","count-revised","count-issues","count-sources"].forEach(id=>set(id,"—"));set("count-new-note","Waiting for comparison");set("count-revised-note","Waiting for comparison");set("count-sources-note","No checks published");show("baseline",false);show("source-baseline",false);set("daily-title","Latest changes");set("daily-subtitle","No source snapshot has been collected.");empty(list,"Awaiting first collection","The scheduled process will collect public Microsoft records. This is not an all-clear status.");renderAnalysis();renderProducts();return;}
 const c=coverage(s),rs=records(),baseline=isBaseline(s),changed=rs.filter(isChanged),countIssues=rs.filter(isIssue).length;
 set("brief-date",dateOnly(s.date));set("as-of",freshness(s));
 set("count-new",baseline?"—":rs.filter(r=>r.change==="new").length);set("count-new-note",baseline?"Initial discovery is not an overnight release":"New observations since prior snapshot");
 set("count-revised",baseline?"—":rs.filter(r=>r.change==="revised").length);set("count-revised-note",baseline?"No earlier snapshot for comparison":"Changed records since prior snapshot");
 set("count-issues",countIssues);set("count-sources",c.successful+"/"+c.total);set("count-sources-note",c.failed?c.failed+" checks not successful":"Successful checks in this snapshot");
 show("baseline",baseline);if(baseline)set("baseline","First available snapshot — initial records are a baseline, not necessarily new today. Daily change detection starts with the next comparison.");
 const newSources=array(s.sources).filter(x=>x.initial_collection_date===s.date&&x.status==="ok");
 const newDetails=array(s.sources).some(x=>x.detail_initial_collection_date===s.date&&x.status==="ok");
 const baselineNames=newSources.map(x=>x.name);if(newDetails&&!newSources.some(x=>x.id==="msrc"))baselineNames.push("Expanded MSRC individual advisory details");
 show("source-baseline",!baseline&&baselineNames.length>0);if(baselineNames.length)set("source-baseline","New source baselines: "+baselineNames.join(" · ")+". Initial historical discoveries are not counted as overnight changes. Explore their records in the product dashboards.");
 set("daily-title",baseline?"Initial source discoveries":"Latest recorded changes");
 set("daily-subtitle",baseline?"Initial observations from Microsoft sources. Use release dates to establish recency.":"Compared with snapshot "+time(s.previous_generated_at)+". Changes indicate observed source differences, not necessarily overnight releases.");
 const items=(baseline?rs:changed).slice().sort((a,b)=>(txt(b.updated_at)||txt(b.released_at)).localeCompare(txt(a.updated_at)||txt(a.released_at))||txt(b.last_seen).localeCompare(txt(a.last_seen)));
 if(!items.length)empty(list,baseline?"No records collected":"No new or revised records detected",c.failed||c.total===0?"Coverage is incomplete; missing data does not establish an all-clear.":"No changes were detected in the successfully checked public sources during this comparison.");
 else {renderEvidenceTable(list,items.slice(0,12),false,baseline);if(items.length>12){const n=add(list,"button","button","Open full update tracker");n.type="button";n.addEventListener("click",()=>{state.filters.updates={q:"",product:"",category:"",status:"",change:""};navigate("updates");});}}
 renderAnalysis();renderProducts();
}
function analysisValid(a,s){
 const textOkay=(v,limit)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=limit;
 if(!a||a.schema_version!==1||a.snapshot_generated_at!==s.generated_at||!isoValid(a.generated_at)||!["ok","partial"].includes(a.status)||!textOkay(a.summary,1800))return false;
 if(coverage(s).failed>0&&a.status!=="partial")return false;
 if(!Array.isArray(a.bullets)||a.bullets.length>12||!Array.isArray(a.caveats)||a.caveats.length>10||!a.caveats.every(c=>textOkay(c,500)))return false;
 const ids=new Set(records(s).map(r=>r.id));
 return a.bullets.every(b=>b&&textOkay(b.text,1200)&&Array.isArray(b.record_ids)&&b.record_ids.length>0&&b.record_ids.length<=12&&b.record_ids.every(id=>typeof id==="string"&&ids.has(id)));
}
function renderAnalysis(){
 const parent=clear("analysis-content"),s=state.snapshot,a=state.ai;
 if(!s){setPill("ai-status","Awaiting data");add(parent,"p","muted","No briefing can be generated until source records are published.");return;}
 const rs=records(),c=coverage(s),baseline=isBaseline(s),byId=new Map(rs.map(r=>[r.id,r]));
 if(analysisValid(a,s)){
   setPill("ai-status",a.status==="ok"?"AI-assisted briefing":"AI · partial","info");
   add(parent,"p","",a.summary);const ls=el("ul");let n=0;
   array(a.bullets).forEach(b=>{if(!b||typeof b.text!=="string")return;const valid=array(b.record_ids).map(id=>byId.get(id)).filter(Boolean);if(!valid.length)return;const li=add(ls,"li","",b.text);const sources=add(li,"details","evidence-disclosure");const unique=[...new Map(valid.map(r=>[r.url,r])).values()];add(sources,"summary","",unique.length+" Microsoft reference"+(unique.length===1?"":"s"));const refs=add(sources,"div","evidence-list");unique.forEach(r=>link(refs,txt(r.kb)||txt(r.title)||"Source",""+r.url,"tag"));n++;});if(n)parent.append(ls);
   if(array(a.caveats).length){add(parent,"h3","","Limitations");const caveats=add(parent,"ul");array(a.caveats).forEach(c=>{if(typeof c==="string")add(caveats,"li","",c)})}
   add(parent,"p","muted","Analysis generated "+time(a.generated_at)+". Check the linked source records before acting.");return;
 }
 let label=!isCurrent()?"Rule-based archive":a?"Rule-based · AI not aligned":state.aiError?"Rule-based · AI unavailable":"Rule-based · AI not published";
 setPill("ai-status",label,"neutral");
 if(baseline)add(parent,"p","",c.successful+" of "+c.total+" configured source checks succeeded. This is the first stored snapshot, containing "+rs.length+" records. A prior baseline is needed to establish what changed overnight.");
 else add(parent,"p","",rs.filter(r=>r.change==="new").length+" new observations and "+rs.filter(r=>r.change==="revised").length+" revised observations are present in the stored comparison. Review official release times before describing any record as a new release.");
 const ul=add(parent,"ul");
 add(ul,"li","",c.total===0?"No configured source checks are present in this snapshot.":c.failed?c.failed+" source checks did not succeed. Review Source health and retained record dates.":"All "+c.total+" configured source checks completed successfully.");
 add(ul,"li","",rs.filter(isIssue).length+" known issue records are retained. Check each official status and observation date.");
 add(ul,"li","","Confirm applicable edition, servicing path, KB/build, and restart state against the official Microsoft page before changing an enterprise deployment.");
 add(parent,"p","muted",a&&!analysisValid(a,s)?"An AI artifact exists but does not match this snapshot. It is not shown.":"This briefing is generated from collected facts without AI interpretation.");
}
const productScope=[
 ["Windows 11 24H2",r=>r.product==="Windows 11"&&r.version==="24H2"],
 ["Windows 11 25H2",r=>r.product==="Windows 11"&&r.version==="25H2"],
 ["Windows 11 26H2",r=>r.product==="Windows 11"&&r.version==="26H2"],
 ["Microsoft 365 Apps / Office",r=>/office|365 apps|outlook|excel|word/i.test(r.product)],
 [".NET",r=>/\.net|dotnet/i.test(r.product)],
 ["Microsoft Defender",r=>/defender/i.test(r.product)],
 ["Microsoft Intune",r=>/intune/i.test(r.product)]
];
function renderProducts(){
 const p=clear("product-summary");const all=records();
 for(const [name,matcher] of productScope){
   const row=add(p,"div","product-row"),l=add(row,"span");add(l,"i","product-dot");add(l,"strong","",name);
   if(!state.snapshot){add(row,"small","","Pending");continue;}
   const matches=all.filter(matcher);
   if(matches.length){const b=add(row,"button","",matches.length+" "+(matches.length===1?"record":"records"));b.type="button";b.setAttribute("aria-label",b.textContent+" for "+name);b.addEventListener("click",()=>{state.filters.updates={q:"",product:"",category:"",status:"",change:"",scope:name};navigate("updates");});}
   else add(row,"small","","No records");
 }
 add(p,"p","muted","Counts are retained observations, not confirmed installations.");
}
function renderRecord(parent,r,baseline=isBaseline(state.snapshot)){
 const n=add(parent,"article","record");
 const tags=add(n,"div","record-tags");add(tags,"span","tag",txt(r.product)||"Product not stated");if(txt(r.category))add(tags,"span","tag",r.category);
 if(!baseline&&isChanged(r))add(tags,"span","tag change-"+r.change,r.change==="new"?"New observation":"Revised");
 if(txt(r.severity))add(tags,"span","tag severity",r.severity);
 const sources=sourceMap(),src=sources.get(r.source_id);
 if(src&&src.status!=="ok")pill(tags,"Source check failed; retained","caution");
 else if(src&&r.last_seen&&r.last_seen!==state.snapshot?.generated_at && isoValid(r.last_seen) && Date.parse(state.snapshot?.generated_at)-Date.parse(r.last_seen)>24*3600000)pill(tags,"Older observation","caution");
 const heading=add(n,"h3");link(heading,txt(r.title)||"Untitled source record",r.url);
 if(txt(r.summary))add(n,"p","",r.summary);
 const facts=[["KB",txt(r.kb)],["OS / app build",txt(r.build)],["Version / channel",txt(r.version)],["Source status",txt(r.status)],["Update type",txt(r.update_type)],["Servicing path",txt(r.servicing_path)],["Restart",txt(r.restart)],["Resolution KB",txt(r.resolution_kb)],["Released",r.released_at?time(r.released_at):""],["Updated",r.updated_at?time(r.updated_at):""]].filter(x=>x[1]);
 if(facts.length){const dl=add(n,"div","record-facts");for(const [label,value] of facts){const f=add(dl,"span");add(f,"b","",label);f.append(document.createTextNode(value));}}
 renderCVEs(n,r);renderRemediations(n,r);
 if(r.detail_selection){const details=add(n,"details","record-details");add(details,"summary","","Individual CVE intelligence & revision history");details.addEventListener("toggle",()=>{if(details.open&&!details.dataset.loaded){details.dataset.loaded="true";piRenderCveDetail(details,r,state.snapshot);}});}
 if(r.category==="Framework cumulative update"){if(r.support_url)link(n,"Verified Support KB",r.support_url,"tag");if(r.release_note_url)link(n,"Matched Learn release note",r.release_note_url,"tag");if(r.prior_verified_detail){const prior=r.prior_verified_detail,d=add(n,"details","record-details");add(d,"summary","","Previously verified detail — not refreshed this run");add(d,"p","","Observed: "+time(prior.observed_at)+" · release: "+dateOnly(prior.released_at)+" · restart: "+(prior.restart||"Not reported")+" · CVEs: "+(txt(prior.cves)||"Not reported"));if(prior.support_url)link(d,"Previous Microsoft Support evidence",prior.support_url);if(prior.release_note_url)link(d,"Previous Learn evidence",prior.release_note_url);}const rows=array(r.catalog_packages);if(rows.length){const d=add(n,"details","record-details");add(d,"summary","","Catalog package variants");for(const v of rows){const line=add(d,"p","",[v.architecture,v.classification,v.updated_at].map(txt).filter(Boolean).join(" · "));link(line," Microsoft Catalog",v.url);}}}
 const meta=add(n,"div","record-meta");add(meta,"span","",txt(src?.name)||txt(r.source_id));add(meta,"span","","Last observed: "+time(r.last_seen));link(meta,"Official source ↗",r.url);
 const learn=add(meta,"button","button small learn-record-action","Explain this record");learn.type="button";learn.addEventListener("click",()=>piLearnRecord(r.id));
 return n;
}
function renderCVEs(parent,r){
 const ids=[...new Set((txt(r.cves).match(/CVE-\d{4}-\d{4,}/ig)||[]).map(x=>x.toUpperCase()))];if(!ids.length)return;
 let holder=parent;
 if(ids.length>5){holder=add(parent,"details","record-details");add(holder,"summary","",ids.length+" individual CVE references");}
 else add(holder,"p","record-label",ids.length===1?"CVE reference":"CVE references");
 const rows=add(holder,"div","cve-links");ids.forEach(id=>link(rows,id,"https://msrc.microsoft.com/update-guide/vulnerability/"+id,"tag"));
}
function renderRemediations(parent,r){
 const variants=array(r.remediations).filter(x=>x&&typeof x==="object");if(!variants.length)return;
 const details=add(parent,"details","record-details");add(details,"summary","",variants.length+" MSRC remediation "+(variants.length===1?"path":"paths"));
 const wrap=add(details,"div","matrix-wrap remediation-wrap");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Scrollable MSRC remediation paths");
 const table=add(wrap,"table","matrix-table");add(table,"caption","sr-only","MSRC remediation paths");const thead=add(table,"thead"),tr=add(thead,"tr");["KB","Fixed build","Type","Restart"].forEach(t=>{const th=add(tr,"th","",t);th.scope="col"});
 const body=add(table,"tbody");variants.forEach(v=>{const row=add(body,"tr");["kb","build","update_type","restart"].forEach(k=>add(row,"td","",txt(v[k])||"Not reported"));});
}
// Evidence inventory is deliberately collapsed into a sortable, accessible table.
function renderEvidenceTable(parent,rows,issues=false,baseline=isBaseline(state.snapshot),limit=rows.length){
 const wrap=add(parent,"div","matrix-wrap evidence-wrap");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label",issues?"Scrollable issue evidence table":"Scrollable update evidence table");
 const table=add(wrap,"table","matrix-table overview-table evidence-table");add(table,"caption","sr-only",issues?"Known issue evidence":"Update evidence");const head=add(table,"thead"),tr=add(head,"tr"),body=add(table,"tbody");
 const cols=[["title",issues?"Issue / details":"Update / details"],["product","Product / version"],["status",issues?"Microsoft status":"KB / build"],["released_at",issues?"Last updated":"Release date"]];
 let sortKey="",asc=true,more=null;
 function draw(){
  clear(body);const ordered=rows.slice();
  if(sortKey)ordered.sort((a,b)=>{let v=r=>sortKey==="status"&&!issues?txt(r.kb)+" "+txt(r.build):sortKey==="released_at"&&issues?txt(r.updated_at):txt(r[sortKey]);return (asc?1:-1)*v(a).localeCompare(v(b),undefined,{numeric:true});});
  const sources=sourceMap();
  for(const r of ordered.slice(0,limit)){
   const row=add(body,"tr"),name=add(row,"th"),d=add(name,"details","detail-panel evidence-row-detail");name.scope="row";name.setAttribute("aria-label",txt(r.title)||"Untitled record");const title=add(d,"summary","",txt(r.title)||"Untitled record");
   add(title,"small","",txt(r.category)||"Category not reported");renderRecord(d,r,baseline);
   if(!baseline&&isChanged(r))pill(name,r.change==="new"?"New observation":"Revised","info");
   if(sources.get(r.source_id)?.status!=="ok")pill(name,"Source not verified this run","caution");
   else if(r.observed_in_latest===false)pill(name,"Retained observation","caution");
   const product=add(row,"td","",txt(r.product)||"Not reported");if(r.version)add(product,"small","",r.version);if(r.channel)add(product,"small","",r.channel);
   const value=add(row,"td");if(issues){const status=txt(r.status)||"Not reported";pill(value,status,/^fixed|^resolved/i.test(status)?"good":/mitigat|workaround/i.test(status)?"caution":/confirmed|investigat/i.test(status)?"bad":"neutral");}else{if(r.kb)link(value,r.kb,r.url);else add(value,"span","",txt(r.severity)||txt(r.status)||"Not reported");if(r.build)add(value,"small","build-value",r.build);if(r.servicing_path)add(value,"small","",r.servicing_path);}
   add(row,"td","",dateOnly(issues?r.updated_at:r.released_at));
  }
  if(more){more.hidden=limit>=rows.length;more.textContent="Show more ("+Math.max(0,rows.length-limit)+" remaining)";}
 }
 for(const [key,label] of cols){const th=add(tr,"th");th.scope="col";const b=add(th,"button","table-sort",label+" ↕");b.type="button";b.addEventListener("click",()=>{asc=sortKey!==key||!asc;sortKey=key;for(const c of tr.children){c.removeAttribute("aria-sort");c.firstChild.textContent=c.firstChild.dataset.label+" ↕";}th.setAttribute("aria-sort",asc?"ascending":"descending");b.textContent=label+(asc?" ↑":" ↓");draw();});b.dataset.label=label;}
 if(rows.length>limit){more=add(parent,"button","button","Show more");more.type="button";more.addEventListener("click",()=>{const previousLimit=limit;limit+=30;draw();const row=body.children[previousLimit];focusLocation(row?.querySelector("summary")||body.lastElementChild);notify(Math.min(limit,rows.length)+" of "+rows.length+" records shown.");});}
 draw();
}
function filterControl(form,key,label,values,chosen,change){
 const l=add(form,"label","filter-label",label);const sel=add(l,"select");sel.name=key;const first=add(sel,"option","","All "+label.toLowerCase());first.value="";
 values.forEach(v=>{const o=add(sel,"option","",v);o.value=v;});sel.value=chosen&&values.includes(chosen)?chosen:"";sel.addEventListener("change",()=>change(sel.value));return sel;
}
function renderTracker(view){
 const all=records().filter(r=>view==="updates"||isIssue(r));const parent=clear(view+"-filter"),f=state.filters[view];
 const form=add(parent,"div","filter-form");
 const searchLabel=add(form,"label","filter-label search","Search");const search=add(searchLabel,"input");search.type="search";search.placeholder="KB, CVE, build, product or title";search.value=f.q;
 function update(key,value){f[key]=value;if(key==="product")delete f.scope;state.limits[view]=30;renderList();}
 search.addEventListener("input",()=>update("q",search.value));
 for(const [key,label] of [["product","Products"],["version","Versions / channels"],["category","Categories"],["status","Statuses"],["change","Changes"]]){
   const values=[...new Set(all.map(r=>txt(r[key])).filter(Boolean))].sort();filterControl(form,key,label,values,f[key],v=>update(key,v));
 }
 const reset=add(form,"button","button","Clear filters");reset.type="button";reset.addEventListener("click",()=>{state.filters[view]={q:"",product:"",category:"",status:"",change:""};state.limits[view]=30;renderTracker(view);$(view+"-filter").querySelector("input")?.focus();});
 const status=add(parent,"p","filter-status");status.setAttribute("aria-live","polite");
 function renderList(){
  const l=clear(view+"-list");if(!state.snapshot){status.textContent="No snapshot loaded.";empty(l,"Waiting for first snapshot","Records will be available after collection; no conclusion is drawn from missing data.");return;}
  const q=(f.q||"").toLowerCase().trim();
  const scope=f.scope?productScope.find(x=>x[0]===f.scope)?.[1]:null;
  const matched=all.filter(r=>(!scope||scope(r))&&["product","version","category","status","change"].every(k=>!f[k]||txt(r[k])===f[k])&&(!q||[r.id,r.product,r.category,r.status,r.kb,r.build,r.version,r.title,r.summary,txt(r.cves),r.severity,r.url,r.servicing_path,r.update_type,r.resolution_kb,r.channel,r.framework_versions,r.architecture,r.reported_month].map(txt).join(" ").toLowerCase().includes(q))).sort((a,b)=>(txt(b.updated_at)||txt(b.released_at)).localeCompare(txt(a.updated_at)||txt(a.released_at))||txt(b.last_seen).localeCompare(txt(a.last_seen)));
  status.textContent=matched.length+" of "+all.length+" retained records"+(f.scope?" · "+f.scope:"");
  if(!matched.length){empty(l,"No matching records",all.length?"Try another search or clear the filters.":"The source collection has no retained records in this view. This is not an all-clear.");return;}
  renderEvidenceTable(l,matched,view==="issues",isBaseline(state.snapshot),state.limits[view]);
 }
 renderList();
}
function renderArchive(){
 const archive=state.archive,select=clear("month"),list=clear("archive-list");
 if(!archive.length){const o=add(select,"option","","No archive yet");o.value="";select.disabled=true;empty(list,"No archived snapshots","Daily snapshots will appear here when published.");renderMatrix(state.latest?.date?.slice(0,7));renderOverviewTimeline($("archive-timeline"));return;}
 select.disabled=false;const months=[...new Set(archive.map(x=>x.date.slice(0,7)))];if(!months.includes(state.month))state.month=months[0];
 months.forEach(m=>{const o=add(select,"option","",monthName(m));o.value=m;});select.value=state.month;
 for(const d of archive.filter(x=>x.date.startsWith(state.month))){
  const row=add(list,"div","archive-row"),heading=add(row,"div");add(heading,"strong","",dateOnly(d.date));add(heading,"small","","Collected "+time(d.generated_at));add(row,"span","muted",d.changes===null?"Change count not listed":d.changes+" recorded "+(d.changes===1?"change":"changes"));const b=add(row,"button","button","Open snapshot");b.type="button";b.setAttribute("aria-label","Open snapshot for "+dateOnly(d.date));b.addEventListener("click",()=>loadArchive(d.date,b));
 }
 renderMatrix(state.month);renderOverviewTimeline($("archive-timeline"),state.month);
}
function renderMatrix(month){
 const target=clear("matrix-list");if(!month||!state.latest){empty(target,"No release matrix yet","The matrix needs a current Microsoft release snapshot.");return;}
 const rs=records(state.latest).filter(r=>/windows 11/i.test(txt(r.product))&&!isIssue(r)&&(/^\d{4}-\d{2}/.test(txt(r.released_at)))&&txt(r.released_at).startsWith(month)&&/update|hotpatch|out-of-band/i.test(txt(r.category))).sort((a,b)=>txt(a.version).localeCompare(txt(b.version))||txt(b.released_at).localeCompare(txt(a.released_at)));
 add(target,"p","matrix-status",monthName(month)+" · "+rs.length+" collected Windows release records. Source coverage may be incomplete.");
 if(!rs.length){empty(target,"No dated Windows release records","A missing entry does not establish that a release was absent.");return;}
 const wrap=add(target,"div","matrix-wrap");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Scrollable Windows servicing release matrix");const table=add(wrap,"table","matrix-table");add(table,"caption","sr-only","Windows servicing release matrix");const thead=add(table,"thead"),tr=add(thead,"tr");["Version","Release date","Update type / path","KB / build","Restart","Reference"].forEach(t=>{const th=add(tr,"th","",t);th.scope="col"});const body=add(table,"tbody");
 rs.forEach(r=>{const row=add(body,"tr");const version=add(row,"th","",txt(r.version)||"Not reported");version.scope="row";add(row,"td","",dateOnly(txt(r.released_at).slice(0,10)));const type=add(row,"td","",txt(r.update_type)||txt(r.category));if(txt(r.servicing_path))add(type,"small","",r.servicing_path);const kb=add(row,"td","",txt(r.kb)||"Not reported");if(txt(r.build))add(kb,"small","",r.build);add(row,"td","",txt(r.restart)||"Not reported");link(add(row,"td"),"Microsoft ↗",r.url)});
}
async function loadArchive(date,button){
 if(!validDate(date)||!state.archive.some(x=>x.date===date))return;
 button.disabled=true;notify("Loading archived snapshot "+dateOnly(date)+".");
 try{const s=await getJSON("data/archive/"+date+".json");if(!validateSnapshot(s)||s.date!==date)throw Error("Invalid archived data");state.snapshot=s;state.selectedDate=date;warn("");navigate("briefing");render();notify("Archived snapshot "+dateOnly(date)+" loaded.");}
 catch(e){warn("Could not load archived snapshot "+date+". The current view has not changed.");}
 finally{button.disabled=false;}
}
function renderSources(){
 const list=clear("source-list"),ss=array(state.snapshot?.sources);
 if(!ss.length){empty(list,"No source checks published","The initial collection will show check outcomes, source URLs and record counts here.");return;}
 ss.forEach(s=>{
  const row=add(list,"article","record source-card"),left=add(row,"div");const h=add(left,"h3");link(h,txt(s.name)||txt(s.id),s.url);add(left,"small","",txt(s.url));const right=add(row,"div","source-meta");pill(right,s.status==="ok"?"Checked successfully":s.status==="error"?"Check failed":"Not confirmed",s.status==="ok"?"good":"caution");
  const det=add(right,"div");add(det,"p","","Checked: "+time(s.checked_at));add(det,"p","","Last successful check: "+time(s.last_success_at));if(Number.isInteger(s.record_count))add(det,"p","",s.record_count+" records reported");if(s.initial_collection_date)add(det,"p","","First successful collection: "+dateOnly(s.initial_collection_date));if(s.detail_initial_collection_date)add(det,"p","","Expanded CVE detail baseline: "+dateOnly(s.detail_initial_collection_date));
  if(txt(s.error))add(row,"p","source-error","Collection detail: "+txt(s.error).slice(0,500));
 });
}
$("refresh").addEventListener("click",refresh);$("menu-toggle").addEventListener("click",()=>{const open=$("nav-group").classList.toggle("open");$("menu-toggle").setAttribute("aria-expanded",String(open));});
$("month").addEventListener("change",e=>{state.month=e.target.value;renderArchive()});
$("download-records").addEventListener("click",()=>{if(!state.snapshot){notify("No snapshot is available to export.");return;}const url=URL.createObjectURL(new Blob([JSON.stringify(state.snapshot,null,2)],{type:"application/json"}));const a=el("a");a.href=url;a.download="patch-intelligence-"+state.snapshot.date+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)});
window.addEventListener("hashchange",route);
function setupTheme(){
 const btn=$("theme-toggle");if(!btn)return;
 let theme="light";try{theme=localStorage.getItem("patch-intelligence-theme")==="dark"?"dark":"light";}catch{}
 function apply(){document.documentElement.dataset.theme=theme;btn.textContent="Dark mode";btn.setAttribute("aria-pressed",String(theme==="dark"));}
 btn.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";try{localStorage.setItem("patch-intelligence-theme",theme)}catch{}apply();});apply();
}
function renderMeeting(){
 const content=clear("meeting-content"),s=state.snapshot;
 if(!s){empty(content,"No briefing available","Load a published snapshot first.");return;}
 const c=coverage(s);
 add(content,"h2","","Microsoft servicing briefing · "+dateOnly(s.date));
 add(content,"p","muted","Collected "+time(s.generated_at)+" · "+c.successful+"/"+c.total+" source checks successful");
 if(!isCurrent())add(content,"p","notice","Archived snapshot — not the current briefing.");
 if(Date.parse(s.generated_at)>Date.now()+300000||s.date>easternNow().date)add(content,"p","warning","Snapshot timestamp appears to be in the future. Verify collection and browser clocks.");
 else if(overdue(s))add(content,"p","warning","Stored snapshot may be stale. Verify current official sources.");
 if(isBaseline(s))add(content,"p","notice","Initial baseline — not a report of overnight releases.");
 if(c.failed||!c.total)add(content,"p","warning","Incomplete source coverage. Retained data may be older.");
 add(content,"h3","","Executive summary");const a=state.ai;
 if(analysisValid(a,s)){
  add(content,"p","",a.summary);
  const recordsById=new Map(records().map(r=>[r.id,r]));const ul=add(content,"ul");
  for(const b of a.bullets){const li=add(ul,"li","",b.text);const refs=add(li,"div","meeting-links");for(const r of new Map(b.record_ids.map(id=>recordsById.get(id)).filter(Boolean).map(r=>[r.url,r])).values())link(refs,txt(r.kb)||txt(r.title),r.url,"tag");}
  if(a.caveats.length){add(content,"h3","","Limitations");const ul=add(content,"ul");a.caveats.forEach(x=>add(ul,"li","",x));}
 }else{
  add(content,"p","",isBaseline(s)?records().length+" initial collected records; no prior comparison available.":records().filter(r=>r.change==="new").length+" new and "+records().filter(r=>r.change==="revised").length+" revised observations since prior snapshot.");
  add(content,"p","muted","Rule-based briefing; no validated AI interpretation for this snapshot.");
 }
 add(content,"h3","","Discussion checklist");const ul=add(content,"ul");["Confirm affected feature version, edition and servicing path.","Validate the applicable KB, restart and prerequisites against Microsoft documentation.","Review release health, device observations and change control before making deployment decisions."].forEach(x=>add(ul,"li","",x));
 link(content,"Windows release health","https://learn.microsoft.com/en-us/windows/release-health/");add(content,"span",""," · ");link(content,"MSRC Security Update Guide","https://msrc.microsoft.com/update-guide");add(content,"span",""," · ");link(content,"Microsoft 365 Apps release history","https://learn.microsoft.com/en-us/officeupdates/update-history-microsoft365-apps-by-date");
 add(content,"p","muted","Public-source intelligence only. No tenant or device telemetry; not deployment authorization.");
}
function setupMeeting(){
 const dlg=$("meeting-dialog"),open=$("meeting-brief");if(!dlg||!open)return;
 open.addEventListener("click",()=>{renderMeeting();dlg.showModal();});
 $("meeting-close").addEventListener("click",()=>dlg.close());
 $("meeting-print").addEventListener("click",()=>{document.body.classList.add("printing-meeting");try{window.print();}finally{document.body.classList.remove("printing-meeting");}});
}
document.addEventListener("DOMContentLoaded",()=>{setupTheme();setupMeeting();route();refresh();});
