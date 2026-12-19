"use strict";

// All release facts come from the selected snapshot or a dated archive at/before it.
// Static lifecycle references are labeled separately from recorded release evidence.
const PI_ADV_REFS = {
 cycle:"https://learn.microsoft.com/en-us/windows/deployment/update/release-cycle",
 hotpatch:"https://learn.microsoft.com/en-us/windows/deployment/windows-autopatch/manage/windows-autopatch-hotpatch-updates",
 windows:"https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information",
 winSupport:"https://learn.microsoft.com/en-us/windows/release-health/supported-versions-windows-client",
 home:"https://learn.microsoft.com/en-us/windows/release-health/status-windows-11-24h2",
 office:"https://learn.microsoft.com/en-us/microsoft-365-apps/updates/overview-update-channels",
 officeHistory:"https://learn.microsoft.com/en-us/officeupdates/update-history-microsoft365-apps-by-date",
 office2021:"https://learn.microsoft.com/en-us/lifecycle/announcements/office-ltsc-2021-end-of-support",
 office2024:"https://learn.microsoft.com/en-us/lifecycle/products/office-ltsc-2024",
 dotnet:"https://dotnet.microsoft.com/en-us/platform/support/policy",
 framework:"https://learn.microsoft.com/en-us/dotnet/framework/migration-guide/versions-and-dependencies",
 msrc:"https://msrc.microsoft.com/update-guide"
};
let piAdvView="history";
let piAdvRequestedMonth="",piAdvProduct="all",piAdvYear=0,piAdvPresentation="windows";
let piAdvDrafts=Object.create(null),piAdvRenderSeq=0;
const piAdvMonths=/^\d{4}-(0[1-9]|1[0-2])$/;
function piAdvDate(r){const d=txt(r?.released_at).slice(0,10);return validDate(d)?d:"";}
function piAdvShift(m,offset){if(!piAdvMonths.test(m||""))return "";const [year,mon]=m.split("-").map(Number);return new Date(Date.UTC(year,mon-1+offset,1)).toISOString().slice(0,7);}
function piAdvSecondTuesday(month){if(!piAdvMonths.test(month||""))return "";const start=new Date(month+"-01T12:00:00Z");return month+"-"+String(8+(2-start.getUTCDay()+7)%7).padStart(2,"0");}
function piAdvRefs(parent,pairs){const box=add(parent,"div","pi-adv-refs");for(const [label,url] of pairs)link(box,label,url,"tag");}
function piAdvBtn(parent,label,fn,cls="button"){const b=add(parent,"button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
function piAdvControl(parent,label,options,value){const box=add(parent,"label","pi-adv-control");add(box,"span","",label);const sel=add(box,"select");sel.setAttribute("aria-label",label);for(const [v,n] of options){const op=add(sel,"option","",n);op.value=v;}sel.value=value;return sel;}
function piAdvPanel(root,title,desc){const panel=add(root,"section","panel pi-adv-panel");add(panel,"h2","",title);if(desc)add(panel,"p","muted",desc);return panel;}
function piAdvTable(parent,label,headers){const wrapper=add(parent,"div","pi-adv-scroll");wrapper.tabIndex=0;wrapper.setAttribute("role","region");wrapper.setAttribute("aria-label",label);const t=add(wrapper,"table","pi-adv-table");const cap=add(t,"caption","sr-only",label);const h=add(add(t,"thead"),"tr");for(const title of headers){const cell=add(h,"th","",title);cell.scope="col";}return add(t,"tbody");}
function piAdvRowHeader(tr,value){const h=add(tr,"th","",value);h.scope="row";return h;}
function piAdvEvidenceClass(r){
 // Exclude issue/advisory/individual-CVE records, which are not releases/packages.
 if(!r||!piAdvDate(r)||isIssue(r)||/advisory|vulnerability|cve/i.test(txt(r.category)))return null;
 const p=txt(r.product),v=txt(r.version),ch=txt(r.channel),kb=txt(r.kb),build=txt(r.build);
 if(p==="Windows 11"&&["24H2","25H2","26H2"].includes(v)&&kb&&build&&["Quality update","Hotpatch","Out-of-band"].includes(r.category)){
  const path=txt(r.servicing_path),type=txt(r.update_type),title=txt(r.title);
  let lane=/standalone|companion/i.test(type+" "+title)?"Standalone / companion":/hotpatch/i.test(path)?"Hotpatch":path==="Standard"?"Standard":"Other path";
  return {filter:"windows-"+v,group:"Windows 11 "+v+" · "+lane,key:[v,lane,kb,build,piAdvDate(r)].join("|"),identity:kb+" · "+build};
 }
 if(/office|Microsoft 365 Apps/i.test(p)&&build&&ch&&/update|release|build/i.test(txt(r.category))){
  // Exact channel/edition identity is significant; do not normalize M365 and LTSC.
  return {filter:"office",group:"Office · "+ch,key:[ch,v,build,piAdvDate(r)].join("|"),identity:(v?"v"+v+" · ":"")+build+(kb?" · "+kb:"")};
 }
 if(p===".NET"&&build&&v&&/update|release|runtime/i.test(txt(r.category)))return {filter:"dotnet",group:".NET · "+v,key:[v,build,piAdvDate(r)].join("|"),identity:build};
 if(p===".NET Framework"&&kb&&/update|release|package/i.test(txt(r.category)))return {filter:"framework",group:".NET Framework · "+(v||"Version not reported"),key:[v,kb,piAdvDate(r)].join("|"),identity:kb+(build?" · "+build:"")};
 return null;
}
function piAdvGrouped(snapshot,month,filter="all"){
 const out=new Map();for(const r of records(snapshot)){
  const ev=piAdvEvidenceClass(r);if(!ev||piAdvDate(r).slice(0,7)!==month||piAdvDate(r)>snapshot.date||filter!=="all"&&ev.filter!==filter)continue;
  if(!out.has(ev.group))out.set(ev.group,new Map());const group=out.get(ev.group);const old=group.get(ev.key);
  // Prefer direct, observed evidence and stable source order for duplicate source rows.
  const verified=x=>sourceMap(snapshot).get(x.source_id)?.status==="ok"&&x.observed_in_latest!==false&&(!x.source_status||x.source_status==="ok");
  if(!old||!verified(old.record)&&verified(r))group.set(ev.key,{record:r,identity:ev.identity});
 }
 return new Map([...out.entries()].map(([group,vals])=>[group,[...vals.values()].sort((a,b)=>piAdvDate(a.record).localeCompare(piAdvDate(b.record))||a.identity.localeCompare(b.identity))]));
}
function piAdvEvidenceCell(td,values,snapshot){
 if(!values?.length){add(td,"span","muted","No captured release evidence");return;}
 add(td,"strong","pi-adv-count",`${values.length} captured release identit${values.length===1?"y":"ies"}`);
 const detail=add(td,"details","pi-adv-evidence");add(detail,"summary","","Review all dates and builds");const list=add(detail,"ul");const sources=sourceMap(snapshot);
 for(const x of values){const r=x.record,li=add(list,"li");add(li,"span","pi-adv-release-date",dateOnly(piAdvDate(r)));link(li,x.identity,r.url);if(r.update_type||r.category)add(li,"small","muted",txt(r.update_type||r.category));if(sources.get(r.source_id)?.status!=="ok"||r.observed_in_latest===false||r.source_status&&r.source_status!=="ok")add(li,"small","pi-adv-warning","Retained / source not verified this run");}
 const last=values[values.length-1],row=add(td,"div","pi-adv-latest");add(row,"small","muted","Last dated evidence: "+dateOnly(piAdvDate(last.record))+" · not an installation recommendation");link(row,last.identity,last.record.url);
}
async function piAdvSnapshotForMonth(snapshot,archive,month){
 if(!snapshot)return {snapshot:null,label:"No snapshot available"};
 if(month===snapshot.date.slice(0,7))return {snapshot,label:"Selected snapshot"};
 const date=archive.filter(x=>x.date.startsWith(month)&&x.date<=snapshot.date).map(x=>x.date).sort().at(-1);
 if(!date)return {snapshot,label:"Retained historical records in selected snapshot; no stored daily archive for month"};
 if(date===snapshot.date)return {snapshot,label:"Selected snapshot"};
 try{const s=await getJSON("data/archive/"+date+".json");if(!validateSnapshot(s)||s.date!==date)throw Error("Invalid archive");return {snapshot:s,label:"Latest stored archive for month"};}
 catch{return {snapshot,label:"Archive could not be loaded; retained records in selected snapshot"};}
}
function piAdvHistory(panel,snapshot,archive,active){
 add(panel,"p","", "Compare dated release identities side by side. Windows standard, hotpatch and standalone packages stay separate; Office is grouped by exact channel or edition, and .NET Framework is separate from modern .NET. A count of captured evidence is not a count of security vulnerabilities or installed devices.");
 const cutoff=snapshot?.date||"";
 if(!cutoff){empty(panel,"No historical comparison is available","Stored official release records are needed. The calendar and presentation practice remain available.");return;}
 const months=new Set([cutoff.slice(0,7)]);for(const r of records(snapshot)){const d=piAdvDate(r);if(d&&d<=cutoff&&piAdvEvidenceClass(r))months.add(d.slice(0,7));}for(const x of archive){if(x.date<=cutoff)months.add(x.date.slice(0,7));}
 if(!months.has(piAdvRequestedMonth))piAdvRequestedMonth=cutoff.slice(0,7);
 const controls=add(panel,"div","pi-adv-controls");const sel=piAdvControl(controls,"Comparison month",[...months].sort().reverse().map(m=>[m,monthName(m)]),piAdvRequestedMonth);
 const scope=piAdvControl(controls,"Product / version",[["all","All covered products"],["windows-24H2","Windows 11 24H2"],["windows-25H2","Windows 11 25H2"],["windows-26H2","Windows 11 26H2"],["office","Office / Microsoft 365 Apps"],["dotnet","Modern .NET"],["framework",".NET Framework"]],piAdvProduct);
 const note=add(panel,"div","pi-adv-note");add(note,"strong","","How to interpret differences");add(note,"p","","Compare like-for-like servicing lanes, and check source dates. The first or partial-month archive may not include all releases; no captured evidence does not mean zero releases. Catalog-only .NET Framework packages without a verified release date are excluded from dated comparisons; inspect the product dashboard for those records. Later release dates and higher builds do not prove supersedence or that an update is applicable.");
 const results=add(panel,"div","pi-adv-results");let serial=0;
 const render=async()=>{
  const n=++serial;const month=sel.value;piAdvRequestedMonth=month;piAdvProduct=scope.value;
  const periods=[piAdvShift(month,-12),piAdvShift(month,-1),month];clear(results);const loading=add(results,"p","muted","Loading historical evidence…");loading.setAttribute("role","status");
  const data=await Promise.all(periods.map(m=>piAdvSnapshotForMonth(snapshot,archive,m)));
  if(n!==serial||!active()||!results.isConnected)return;
  clear(results);const cards=add(results,"div","pi-adv-periods");const maps=data.map((d,i)=>piAdvGrouped(d.snapshot,periods[i],piAdvProduct));
  data.forEach(({snapshot:s,label},i)=>{const card=add(cards,"article","pi-adv-period");add(card,"small","muted",["Same month last year","Prior month","Selected month"][i]);add(card,"h3","",monthName(periods[i]));const sum=[...maps[i].values()].reduce((n,rows)=>n+rows.length,0);add(card,"strong","pi-adv-big",sum?String(sum):"—");add(card,"small","",sum?"Captured identities across selected lanes":"No captured release evidence");add(card,"p","muted",label+(s?" · "+dateOnly(s.date):""));if(s){const end=new Date(Date.UTC(Number(periods[i].slice(0,4)),Number(periods[i].slice(5)),0)).toISOString().slice(0,10);const c=coverage(s);add(card,"small","muted",`${c.successful}/${c.total} source checks at that snapshot`);if(s.date<end)add(card,"small","pi-adv-warning","Month not fully elapsed at snapshot date");}});
  const keys=[...new Set(maps.flatMap(m=>[...m.keys()]))].sort((a,b)=>{const order=x=>x.startsWith("Windows")?0:x.startsWith("Office")?1:x.startsWith(".NET Framework")?3:2;return order(a)-order(b)||a.localeCompare(b);});
  if(!keys.length){empty(results,"No captured release evidence for this selection","Try a different month or product. Historical coverage grows with daily collection; official history links below remain available.");return;}
  const table=piAdvTable(results,"Historical captured release identities",["Product and servicing lane",...periods.map(monthName)]);
  for(const key of keys){const row=add(table,"tr");piAdvRowHeader(row,key);maps.forEach((m,i)=>piAdvEvidenceCell(add(row,"td"),m.get(key),data[i].snapshot));}
  add(results,"p","muted","Counts use distinct product-lane / date / KB or build identities within each period. A shared KB may appear in different Windows version or servicing-path rows. Totals are not unique Microsoft packages, CVEs, or a complete inventory.");
 };
 sel.addEventListener("change",render);scope.addEventListener("change",render);render();
 piAdvRefs(panel,[["Windows release history",PI_ADV_REFS.windows],["Office release history",PI_ADV_REFS.officeHistory],[".NET support and patch policy",PI_ADV_REFS.dotnet],[".NET Framework documentation",PI_ADV_REFS.framework]]);
}
function piAdvWindowsB(r){const e=piAdvEvidenceClass(r);return e&&e.filter.startsWith("windows-")&&(/\bB$/i.test(txt(r.update_type))||/monthly security update|baseline \(restart\)/i.test(txt(r.title)))&&!/out-of-band|standalone|companion/i.test(txt(r.update_type)+" "+txt(r.title));}
function piAdvCalendar(panel,snapshot){
 const today=snapshot?.date||easternNow().date,baseYear=Number(today.slice(0,4));if(!piAdvYear||piAdvYear<baseYear-2||piAdvYear>baseYear+3)piAdvYear=baseYear;
 const thisMonth=today.slice(0,7),thisTuesday=piAdvSecondTuesday(thisMonth),next=piAdvSecondTuesday(thisTuesday>today?thisMonth:piAdvShift(thisMonth,1));
 const hero=add(panel,"div","pi-adv-calendar-hero");const n=add(hero,"div");add(n,"small","muted","Next expected Windows Patch Tuesday after "+dateOnly(today));add(n,"h3","",dateOnly(next));add(n,"p","","Typically 10 AM Pacific / 1 PM Eastern. This date follows Microsoft's regular cadence, not an announced package release.");
 const h=add(hero,"div");add(h,"strong","","Plan your research");add(h,"p","","The daily 7 AM Eastern briefing may precede the scheduled afternoon release. Check Microsoft's release history later that day or in the next daily briefing.");
 const controls=add(panel,"div","pi-adv-controls");const years=Array.from({length:6},(_,i)=>String(baseYear-2+i));const sel=piAdvControl(controls,"Calendar year",years.map(y=>[y,y]),String(piAdvYear));
 const schedule=add(panel,"div","pi-adv-calendar-grid");
 const render=()=>{piAdvYear=Number(sel.value);clear(schedule);for(let m=1;m<=12;m++){
  const month=piAdvYear+"-"+String(m).padStart(2,"0"),date=piAdvSecondTuesday(month),baseline=(m-1)%3===0,confirmed=records(snapshot).filter(r=>piAdvWindowsB(r)&&piAdvDate(r)===date&&date<=today);
  const card=add(schedule,"article","pi-adv-month"+(month===thisMonth?" current":""));add(card,"h3","",monthName(month));add(card,"strong","pi-adv-cal-date",dateOnly(date));
  if(confirmed.length){const currentEvidence=confirmed.some(r=>sourceMap(snapshot).get(r.source_id)?.status==="ok"&&r.observed_in_latest!==false&&(!r.source_status||r.source_status==="ok"));pill(card,currentEvidence?"Matching Windows release captured":"Matching retained Windows record",currentEvidence?"good":"caution");}else pill(card,date>=today?"Projected date":"Past pattern · no matching record","neutral");
  add(card,"p","",baseline?"Planned hotpatch baseline month (restart expected)":"Planned hotpatch month (eligible, current-baseline devices)");
  if(confirmed.length){const details=add(card,"details","pi-adv-evidence");add(details,"summary","","Matching Windows evidence");for(const r of [...new Map(confirmed.map(r=>[r.kb+"|"+r.version,r])).values()]){const line=add(details,"p");link(line,r.version+" · "+r.kb,r.url);}}
 }};sel.addEventListener("change",render);render();
 const notes=add(panel,"div","pi-adv-tip-grid");
 for(const [title,body] of [["Windows preview and OOB","Optional non-security previews are generally offered in week four when Microsoft publishes them. OOB releases are exception-driven. Neither gets an invented calendar date."],["Hotpatch eligibility and exceptions","Planned baseline months are January, April, July and October. A security exception can trigger a baseline in another month. A device missing its current baseline or otherwise ineligible may still need a restart."],["Office and .NET timing","Microsoft 365 Apps security releases, when needed, normally follow the second Tuesday; other channel updates may occur separately. Modern .NET servicing patches follow the monthly second-Tuesday cadence. Confirm actual .NET Framework/Office packages, builds and applicability in their release notes."]]){const box=add(notes,"article","pi-adv-note");add(box,"strong","",title);add(box,"p","",body);}
 piAdvRefs(panel,[["Microsoft Windows release cycle",PI_ADV_REFS.cycle],["Autopatch / hotpatch schedule",PI_ADV_REFS.hotpatch],["Microsoft 365 Apps channel cadence",PI_ADV_REFS.office],[".NET patch schedule",PI_ADV_REFS.dotnet]]);
 const lifecycle=add(panel,"section","pi-adv-lifecycle");add(lifecycle,"h3","","Lifecycle support checkpoints");add(lifecycle,"p","muted","Static Microsoft reference milestones checked December 19, 2026, not collector-derived or historical snapshot facts. Always recheck the official edition-specific source. Full product support, extended support and service connectivity are distinct. Observing a release after a support milestone does not restore normal support or establish device eligibility.");
 const rows=[
 ["October 13, 2026","Windows 11 24H2 Home/Pro GAC","End of updates",PI_ADV_REFS.home],
 ["October 13, 2026","Office LTSC 2021","End of support",PI_ADV_REFS.office2021],
 ["October 12, 2027","Windows 11 24H2 Enterprise/Education GAC","End of updates",PI_ADV_REFS.winSupport],
 ["October 12, 2027","Windows 11 25H2 Home/Pro GAC","End of updates",PI_ADV_REFS.winSupport],
 ["October 10, 2028","Windows 11 25H2 Enterprise/Education GAC and 26H2 Home/Pro GAC","End of updates",PI_ADV_REFS.winSupport],
 ["November 14, 2028","Modern .NET 10 (LTS) and 11 (STS)","End of support",PI_ADV_REFS.dotnet],
 ["October 9, 2029","Windows 11 26H2 Enterprise/Education GAC","End of updates",PI_ADV_REFS.winSupport],
 ["October 10, 2029","Office LTSC 2024","Mainstream end date — per lifecycle listing (PT)",PI_ADV_REFS.office2024]
 ];
 const body=piAdvTable(lifecycle,"Source-checked lifecycle checkpoints",["Milestone","Product and servicing option","What to check"]);for(const [date,product,what,url] of rows){const tr=add(body,"tr");piAdvRowHeader(tr,date);add(tr,"td","",product);const td=add(tr,"td","",what);link(add(td,"div"),"Microsoft lifecycle evidence",url);}
}
const PI_ADV_SCENARIOS={
 windows:{title:"Windows build and servicing-path briefing",summary:"Distinguish feature version, build, release type, KB and servicing lane. Explain why a standard LCU and hotpatch release are not interchangeable even when they share a date.",filter:r=>piAdvEvidenceClass(r)?.filter.startsWith("windows-")&&/standard/i.test(txt(r.servicing_path)),facts:r=>`${r.version} · ${r.kb} · OS build ${r.build} · ${r.servicing_path||"Path not reported"}`,extra:"Verify the KB for prerequisites, restart guidance and known issues. For hotpatch, verify eligible OS/device and baseline. Use a small representative pilot and check installation evidence before expanding.",general:"A hypothetical 25H2 device on the standard servicing path encounters a monthly update. Verify the actual KB, OS build, applicability and reboot guidance before proposing a pilot.",question:"A hotpatch and standard update share a release date. What is the correct way to brief their relationship?",answers:["A newer or larger build always replaces every other package.","Identify each servicing lane; establish applicability, prerequisites and release content from its KB before comparing.","One KB proves all devices and companion components are updated."],correct:1,feedback:"Different servicing lanes and companion packages can coexist. Compare documented applicability and prerequisites, not just release dates or numeric builds.",refs:[["Windows release cycle",PI_ADV_REFS.cycle],["Windows release history",PI_ADV_REFS.windows]]},
 office:{title:"Office channel and quality-fix briefing",summary:"State the product (Microsoft 365 Apps, retail or LTSC), version, build and exact channel. Distinguish security advisories from build history and published non-security fixes. Do not generalize across Office products.",filter:r=>piAdvEvidenceClass(r)?.filter==="office",facts:r=>`${r.product} · ${r.channel||"Channel not reported"} · ${r.version||"Version not reported"} · Build ${r.build}`,extra:"Match the edition/channel to the release notes. Check app-specific impact, feature visibility, and fixed issues; pilot relevant workloads such as Outlook, Word and Excel. A source release is not proof of deployed build.",general:"A hypothetical Office device has an older build. Confirm its edition and channel before deciding which documented package or release applies.",question:"Two Office channels publish different builds in the same month. What should an analyst compare?",answers:["Only the largest build number; every Office device should use it.","Only the Windows OS version, because Office channels do not affect updates.","The documented product/edition, channel, version, build and affected/fixed issue details for each release."],correct:2,feedback:"Office update channel and product determine applicable releases. Channel-specific evidence is required to interpret feature/security and non-security fixes.",refs:[["Office update channels",PI_ADV_REFS.office],["Office build history",PI_ADV_REFS.officeHistory]]},
 dotnet:{title:"Modern .NET versus .NET Framework briefing",summary:"Modern .NET runtime versions and SDK versions are not Windows .NET Framework cumulative KBs. Identify the runtime or framework component an application uses, its installed version, and the applicable support lifecycle.",filter:r=>["dotnet","framework"].includes(piAdvEvidenceClass(r)?.filter),facts:r=>`${r.product} · ${r.version||"Version not reported"} · ${r.kb||r.build||"Package not reported"}`,extra:"Check application dependencies, side-by-side runtime installations, self-contained deployment where relevant, supported release line and framework version. Read applicable KB or modern runtime release notes, test a representative workload, then verify the installed component rather than relying on OS build alone.",general:"A hypothetical workload uses modern .NET and another uses .NET Framework. Identify each dependency and its specific release evidence; do not apply a runtime package to the wrong component.",question:"Does updating a modern .NET runtime necessarily service Windows .NET Framework for all apps?",answers:["No. They are distinct servicing mechanisms; confirm the component and application dependency before testing the relevant update.","Yes. The highest .NET version always includes updates to all .NET Framework releases.","Yes, whenever both updates are published on Patch Tuesday."],correct:0,feedback:"Modern .NET and Windows .NET Framework have different versioning and update mechanisms. Map each installed application dependency to official release evidence separately.",refs:[[".NET support & servicing",PI_ADV_REFS.dotnet],[".NET Framework dependencies",PI_ADV_REFS.framework]]}
};
function piAdvPresentationPanel(panel,snapshot){
 add(panel,"p","","Practice giving a three-minute technical briefing as if speaking to an enterprise audience. Study the method first, inspect the evidence and sample, then answer the concept question and evaluate your own draft. No employer or device data is required.");
 const method=add(panel,"ol","pi-adv-method");for(const [title,desc] of [["Identify","Name the product, edition or channel, version/build, release type/date and KB if present."],["Interpret","Explain what the release means, and distinguish official facts from possible operational impact."],["Evaluate","Describe applicable devices or dependencies, prerequisites, risk and unknowns. Separate severity from exploitation."],["Verify","Explain pilot, rollback/restart planning and installation verification. Do not present public evidence as device compliance."]]){const li=add(method,"li");add(li,"strong","",title);add(li,"p","",desc);}
 const controls=add(panel,"div","pi-adv-controls");const sel=piAdvControl(controls,"Presentation scenario",Object.entries(PI_ADV_SCENARIOS).map(([k,v])=>[k,v.title]),piAdvPresentation);
 const area=add(panel,"div");
 function draw(){piAdvPresentation=sel.value;clear(area);const d=PI_ADV_SCENARIOS[sel.value];add(area,"h3","",d.title);add(area,"p","",d.summary);const evidence=add(area,"article","pi-adv-note");add(evidence,"strong","","Evidence for your briefing");
 const rs=records(snapshot).filter(r=>d.filter(r)&&piAdvDate(r)<=snapshot.date).sort((a,b)=>piAdvDate(b).localeCompare(piAdvDate(a))||txt(a.id).localeCompare(txt(b.id)));const r=rs.find(x=>sourceMap(snapshot).get(x.source_id)?.status==="ok"&&x.observed_in_latest!==false&&(!x.source_status||x.source_status==="ok"))||rs[0];
 if(r){add(evidence,"p","",d.facts(r));add(evidence,"p","",`${dateOnly(piAdvDate(r))} · ${txt(r.update_type||r.category)}`);add(evidence,"p","muted","Snapshot: "+dateOnly(snapshot.date)+(sourceMap(snapshot).get(r.source_id)?.status!=="ok"||r.observed_in_latest===false||r.source_status&&r.source_status!=="ok"?" · Retained or unverified current evidence":" · Source checked"));link(evidence,"Read the captured Microsoft source",r.url);}else add(evidence,"p","",d.general+" (Practice scenario, not a captured release.)");
 const sample=add(area,"details","pi-adv-sample");add(sample,"summary","","Study an example technical presentation");add(sample,"p","",r?`In the public Microsoft source captured for ${dateOnly(piAdvDate(r))}, I can identify ${d.facts(r)}. This is a published record, not proof of installation or applicability on every device.`:d.general+" No source record is available, so I will not claim a particular package or release occurred.");add(sample,"p","",d.extra);piAdvRefs(area,d.refs);
 const form=add(area,"form","pi-adv-check");const field=add(form,"fieldset");add(field,"legend","",d.question);d.answers.forEach((answer,i)=>{const l=add(field,"label","pi-adv-choice");const input=add(l,"input");input.type="radio";input.name="pi-adv-answer";input.value=String(i);input.required=true;add(l,"span","",answer);});const submit=add(form,"button","button primary","Check concept");submit.type="submit";const feedback=add(form,"p","pi-adv-feedback");feedback.setAttribute("role","status");form.addEventListener("submit",e=>{e.preventDefault();const checked=field.querySelector("input:checked");if(!checked)return;const ok=Number(checked.value)===d.correct;feedback.className="pi-adv-feedback "+(ok?"correct":"review");feedback.textContent=(ok?"Correct. ":"Not quite. ")+d.feedback;});
 const draft=add(area,"section","pi-adv-draft");add(draft,"h3","","Write your three-minute briefing");add(draft,"p","muted","The draft stays in this tab until refresh. Download a copy if you want to keep it.");const label=add(draft,"label","pi-adv-control");add(label,"span","","Your presentation draft");const ta=add(label,"textarea");ta.rows=8;ta.maxLength=8000;ta.value=piAdvDrafts[sel.value]||"";ta.placeholder="Release / significance / applicability and evidence / validation and uncertainty";ta.setAttribute("aria-label","Your presentation draft");ta.addEventListener("input",()=>{piAdvDrafts[sel.value]=ta.value;download.disabled=!ta.value.trim();});
 const rubric=add(draft,"fieldset","pi-adv-rubric");add(rubric,"legend","","Self-review rubric (one point each)");const rubricCriteria=["I named the precise product, version/build/channel/lane and release date or KB where reported.","I explained what the release changes and why it matters without claiming unsupported facts.","I distinguished possible applicability, prerequisites, restart needs, risks or unknowns from evidence.","I described pilot/verification steps and cited at least one authoritative Microsoft source."];const checks=[];for(const criterion of rubricCriteria){const l=add(rubric,"label","pi-adv-choice");const chk=add(l,"input");chk.type="checkbox";checks.push(chk);add(l,"span","",criterion);}const score=add(draft,"p","pi-adv-self-score","0 / 4 criteria checked · self-assessment, not AI scoring");score.setAttribute("role","status");checks.forEach(c=>c.addEventListener("change",()=>{const n=checks.filter(c=>c.checked).length;score.textContent=`${n} / 4 criteria checked · self-assessment, not AI scoring${n===4?" · review your sources before sharing":""}`;}));
 const download=piAdvBtn(draft,"Download presentation draft",()=>{const blob=new Blob([ta.value],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=el("a");a.href=url;a.download="patch-intelligence-presentation.txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);});download.disabled=!ta.value.trim();
 }
 sel.addEventListener("change",draw);draw();
}
function piRenderAdvanced(root){
 if(!root)return;const run=++piAdvRenderSeq,snapshot=state.snapshot,archive=state.archive.slice();clear(root);
 const nav=add(root,"div","pi-adv-tabs");nav.setAttribute("role","group");nav.setAttribute("aria-label","Advanced research sections");
 const content=add(root,"div","pi-adv-content");let local=0;
 const draw=()=>{local++;const generation=local;clear(content);for(const b of nav.querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.advView===piAdvView));
  if(piAdvView==="history")piAdvHistory(piAdvPanel(content,"Historical patch comparison","Month-over-month and year-over-year release research using stored Microsoft evidence."),snapshot,archive,()=>run===piAdvRenderSeq&&generation===local&&piAdvView==="history");
  else if(piAdvView==="calendar")piAdvCalendar(piAdvPanel(content,"Patch Tuesday calendar","Plan around Microsoft's regular cadence without treating projected dates as confirmed publications."),snapshot);
  else piAdvPresentationPanel(piAdvPanel(content,"Technical presentation practice","Learn to explain public Microsoft release evidence and communicate operational uncertainty."),snapshot);
 };
 for(const [key,label] of [["history","Historical comparisons"],["calendar","Patch Tuesday calendar"],["presentation","Presentation practice"]]){const b=piAdvBtn(nav,label,()=>{piAdvView=key;draw();},"button");b.dataset.advView=key;}
 draw();
}
