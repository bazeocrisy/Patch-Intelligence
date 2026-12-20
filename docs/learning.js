"use strict";

/* A browser-local study workspace. No private notes or questions enter the public feed. */
const PI_LEARN_KEY = "patch-intelligence-study-v1";
const PI_LEARN_TABS = [
 ["lesson","Daily lesson"],["compare","Compare updates"],["glossary","Technical glossary"],["cases","Case studies"],
 ["assess","Knowledge checks"],["notebook","Study notebook"],["ask","Ask AI"]
];
let piLearningTab="lesson",piLearningRecordId="",piLearningFilter="",piLearningGlossaryQuery="",piLearningGlossaryProduct="",piLearningCaseId="",piLearningEditor=null,piLearningDraft="",piLearningActiveRoot=null;
let piLearningData=null,piLearningStorageIssue=false,piLearningStorageConflict=false,piLearningLastStored;
let piLearningCompareIds=["",""],piLearningCompareSearch=["",""];
function piLearnPlain(value,max=5000){return typeof value==="string"?value.slice(0,max):"";}
function piLearnArray(v){return Array.isArray(v)?v:[];}
function piLearnObj(v){return !!v&&typeof v==="object"&&!Array.isArray(v);}
function piLearnOwn(o,k){return Object.hasOwn(o,k);}
function piLearnId(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);}
function piLearnDate(s){return typeof s==="string"&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString():"Date not recorded";}
function piLearnTime(){return new Date().toISOString();}
function piLearnSafeNotes(items){
 const result=[],seen=new Set();
 for(const n of piLearnArray(items).slice(0,200)){
  if(!piLearnObj(n))continue;
  const id=piLearnPlain(n.id,100),title=piLearnPlain(n.title,180).trim(),body=piLearnPlain(n.body,10000).trim();
  if(!id||seen.has(id)||!title||!body)continue;
  const iso=typeof n.updated==="string"&&Number.isFinite(Date.parse(n.updated))?n.updated:piLearnTime();
  result.push({id,title,body,updated:iso,recordId:piLearnPlain(n.recordId,250)});seen.add(id);
 }
 return result;
}
function piLearnSafeProgress(v,kind){
 const out=Object.create(null);
 if(!piLearnObj(v))return out;
 for(const [key,x] of Object.entries(v).slice(0,800)){
  if(!/^[\w.:~|+-]{1,250}$/.test(key)||["__proto__","constructor","prototype"].includes(key))continue;
  if(kind==="concepts"){if(x===true||typeof x==="string")out[key]=typeof x==="string"?piLearnPlain(x,60):true;}
  else if(kind==="cases"){if(piLearnObj(x)&&Number.isInteger(x.score)&&Number.isInteger(x.total)&&x.total>0&&x.total<=100&&x.score>=0&&x.score<=x.total)out[key]={score:x.score,total:x.total,completed:piLearnPlain(x.completed,60)};}
  else if(kind==="assessments"){
   if(!piLearnObj(x)||!["daily","monthly"].includes(x.mode)||!Number.isInteger(x.score)||!Number.isInteger(x.total)||x.total<1||x.total>100||x.score<0||x.score>x.total)continue;
   const answers=Object.create(null);
   if(piLearnObj(x.answers))for(const [q,a] of Object.entries(x.answers).slice(0,100))if(/^[\w.:~|+-]{1,250}$/.test(q)&&Number.isInteger(a)&&a>=0&&a<=100)answers[q]=a;
   out[key]={mode:x.mode,scope:piLearnPlain(x.scope,10),snapshot:piLearnPlain(x.snapshot,60),total:x.total,score:x.score,best:Number.isInteger(x.best)?Math.min(x.total,Math.max(x.score,x.best)):x.score,attempts:Number.isInteger(x.attempts)?Math.min(10000,Math.max(1,x.attempts)):1,completed_at:piLearnPlain(x.completed_at,60),answers};
  }
 }
 return out;
}
function piLearningStore(){
 if(piLearningData)return piLearningData;
 let raw=null;try{const saved=localStorage.getItem(PI_LEARN_KEY);piLearningLastStored=saved;if(saved&&saved.length<3000000)raw=JSON.parse(saved);}catch(e){piLearningStorageIssue=true;}
 if(!piLearnObj(raw)||raw.version!==1)raw={};
 piLearningData={version:1,notes:piLearnSafeNotes(raw.notes),concepts:piLearnSafeProgress(raw.concepts,"concepts"),cases:piLearnSafeProgress(raw.cases,"cases"),assessments:piLearnSafeProgress(raw.assessments,"assessments")};
 return piLearningData;
}
function piLearnStorageWarning(){
 const root=piLearningActiveRoot;if(!root)return;
 let warning=root.querySelector(".pi-learn-storage-warning");
 if(!warning){warning=add(root,"div","warning pi-learn-storage-warning");warning.setAttribute("role","alert");root.prepend(warning);}
 warning.textContent=piLearningStorageConflict?"Study data changed in another tab. To protect that newer data, changes in this tab are session-only and will not be saved. Export notebook notes now, then reload before continuing. Study progress changed in this tab may need to be repeated.":"Local browser storage is unavailable or could not be read. Export notebook notes before leaving; progress may not persist.";
}
function piLearningSave(){
 const data=piLearningStore();
 try{
  if(piLearningLastStored===undefined)throw Error("Storage baseline unavailable");
  if(piLearningStorageConflict||localStorage.getItem(PI_LEARN_KEY)!==piLearningLastStored){
   piLearningStorageIssue=true;piLearningStorageConflict=true;piLearnStorageWarning();return false;
  }
  const next=JSON.stringify(data);localStorage.setItem(PI_LEARN_KEY,next);piLearningLastStored=next;return true;
 }catch(e){piLearningStorageIssue=true;piLearnStorageWarning();return false;}
}
function piLearnContent(){return typeof PI_LEARNING_CONTENT==="object"&&PI_LEARNING_CONTENT?PI_LEARNING_CONTENT:{concepts:[],cases:[]};}
function piLearnButton(parent,label,action,cls="button"){const b=add(parent,"button",cls,label);b.type="button";b.addEventListener("click",action);return b;}
function piLearnSection(parent,title,subtitle=""){
 const panel=add(parent,"section","panel pi-learn-panel");add(panel,"h2","",title);if(subtitle)add(panel,"p","pi-learn-sub",subtitle);return panel;
}
function piLearnLabel(parent,label,type="text",val="",placeholder=""){
 const l=add(parent,"label","pi-learn-label",label);const input=add(l,type==="textarea"?"textarea":"input","pi-learn-input");if(type!=="textarea")input.type=type;input.value=val;input.placeholder=placeholder;return input;
}
function piLearnCurriculumUrl(value){
 if(safeUrl(value))return {url:safeUrl(value),external:false};
 try{const u=new URL(value);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&["www.first.org","first.org","www.cisa.gov","cisa.gov"].includes(u.hostname))return {url:u.href,external:true};}catch(e){}
 return null;
}
function piLearnSources(parent,sources){
 const valid=piLearnArray(sources).filter(s=>s&&s.label&&piLearnCurriculumUrl(s.url));if(!valid.length)return;
 const area=add(parent,"div","pi-learn-sources");add(area,"strong","","Official reading");for(const s of valid){const u=piLearnCurriculumUrl(s.url);if(!u.external)link(area,s.label,s.url,"pi-learn-link");else{const a=add(area,"a","pi-learn-link",s.label+" (external standard)");a.href=u.url;a.target="_blank";a.rel="noopener noreferrer";}}
}
function piLearnFeedback(parent,text,kind="info"){const box=add(parent,"p","pi-learn-feedback "+kind,text);box.setAttribute("role","status");return box;}
function piLearnHeading(root,tab){
 const h=add(root,"h2","pi-learn-view-heading",PI_LEARN_TABS.find(t=>t[0]===tab)?.[1]||"Study");h.tabIndex=-1;return h;
}
function piLearningOpen(tab){
 if(!PI_LEARN_TABS.some(t=>t[0]===tab))tab="lesson";piLearningTab=tab;
 if(state.view!=="learning"){navigate("learning");return;}
 if(piLearningActiveRoot){piRenderLearning(piLearningActiveRoot);piLearningActiveRoot.querySelector(".pi-learn-view-heading")?.focus();}
}
function piLearnRecord(recordId){
 piLearningRecordId=typeof recordId==="string"?recordId:"";
 piLearningFilter="";piLearningOpen("lesson");
}
function piLearnGroup(r){
 const p=txt(r?.product).toLowerCase();
 if(p.includes("windows"))return "Windows";
 if(p.includes("office")||p.includes("365")||/outlook|excel|word/.test(p))return "Office";
 if(p.includes(".net")||p.includes("dotnet"))return ".NET";
 if(p.includes("defender"))return "Defender";
 if(p.includes("intune"))return "Intune";
 return "Other";
}
function piLearnRecords(){
 const rs=records().slice();const s=state.snapshot;
 // Real changed records first; dates and IDs then keep ordering stable.
 return rs.sort((a,b)=>{
  const ca=!isBaseline(s)&&isChanged(a),cb=!isBaseline(s)&&isChanged(b);
  const qa=!!safeUrl(a.url),qb=!!safeUrl(b.url);
  return Number(qb)-Number(qa)||Number(cb)-Number(ca)||(txt(b.updated_at)||txt(b.released_at)).localeCompare(txt(a.updated_at)||txt(a.released_at))||txt(a.id).localeCompare(txt(b.id));
 });
}
function piLearnRecommended(rs){
 if(!rs.length)return null;
 const s=state.snapshot,changed=!isBaseline(s)&&rs.filter(isChanged);
 // Prefer one transparent regular record to a multi-CVE category index.
 const pool=changed&&changed.length?changed:rs;
 return pool.find(r=>safeUrl(r.url)&&r.kb&&r.build&&!isIssue(r)&&r.servicing_path)||pool.find(r=>safeUrl(r.url)&&r.kb&&r.build&&!isIssue(r))||pool.find(r=>safeUrl(r.url)&&r.kb&&r.build)||pool.find(r=>safeUrl(r.url)&&r.build)||pool.find(r=>safeUrl(r.url))||pool[0];
}
function piLearnConceptScore(c,r){
 const label=(txt(c.title)+" "+txt(c.id)).toLowerCase();
 const desc=(txt(r.title)+" "+txt(r.category)+" "+txt(r.update_type)+" "+txt(r.servicing_path)+" "+txt(r.status)).toLowerCase();
 let score=0;
 for(const t of ["hotpatch","out-of-band","oob","cumulative","baseline","known issue","restart","reboot","supersedence","security","cve","cvss","channel","office","framework","runtime","sdk","build","windows","feature","quality","safeguard","driver"]){
  if(label.includes(t)&&desc.includes(t))score+=4;
 }
 const g=piLearnGroup(r).toLowerCase();
 if(txt(c.product).toLowerCase().includes(g))score+=2;
 if(/general|all|security|servicing/.test(txt(c.product).toLowerCase()))score++;
 return score;
}
function piLearnRelated(r){
 return piLearnArray(piLearnContent().concepts).map(c=>({c,s:piLearnConceptScore(c,r)})).filter(x=>x.s>1).sort((a,b)=>b.s-a.s).slice(0,4).map(x=>x.c);
}
function piLearnConceptOpen(id){
 piLearningGlossaryQuery="";piLearningGlossaryProduct="";piLearningOpen("glossary");const section=piLearningActiveRoot?.querySelector('[data-concept-id="'+CSS.escape(id)+'"]');if(section){section.open=true;section.querySelector("summary")?.focus();section.scrollIntoView({block:"nearest"});}
}
function piLearnEnterprise(r){
 const g=piLearnGroup(r);
 const common=["Read the exact linked Microsoft source for applicability, package prerequisites and any supersedence or rollback guidance; do not infer them from a date or build alone.","Map the observed issue or vulnerability to a hypothetical inventory. Separate official severity, exploitation evidence and actual exposure. Unknown prerequisites remain questions for research.","Plan a bounded pilot, success criteria, reboot handling, recovery plan and post-update verification; this is a study exercise, not authorization to deploy."];
 const extra={Windows:"Identify feature version, edition, OS build, architecture and standard/hotpatch servicing path. Verify servicing eligibility and whether the required baseline or companion package exists before comparing builds.",Office:"Identify Microsoft 365 Apps versus Office LTSC/other perpetual releases, update channel, app, architecture and exact installed build. An unrelated channel’s build is not an applicability target.",".NET":"Identify .NET Framework versus modern .NET runtime/SDK, architecture and supported release line. Determine whether an app is framework-dependent or self-contained; an OS KB and a standalone runtime update are not interchangeable.",Defender:"Distinguish intelligence/signature, engine and platform updates; check protection version and product-specific applicability.",Intune:"Distinguish public service rollout notice from operating-system patch. Verify supported platform, policy scope and service applicability; public timing does not show any individual tenant rollout."};
 if(extra[g])common.unshift(extra[g]);return common;
}
function piLearnFacts(parent,r){
 const facts=add(parent,"dl","pi-learn-facts");
 for(const [label,value] of [["Product",r.product],["Version",r.version],["Channel",r.channel],["KB",r.kb],["Build",r.build],["Update type",r.update_type||r.category],["Servicing path",r.servicing_path],["Release date",r.released_at?dateOnly(r.released_at):""],["Source update date",r.updated_at?dateOnly(r.updated_at):""],["Microsoft status",r.status],["Restart",r.restart],["Severity",r.severity],["Resolution KB",r.resolution_kb]]){
  const pair=add(facts,"div","");add(pair,"dt","",label);add(pair,"dd","",txt(value)||"Not reported");
 }
}
function piLearnSnapshotNotice(parent){
 const s=state.snapshot;if(!s)return;
 const c=coverage(s),parts=["Evidence snapshot: "+dateOnly(s.date),c.successful+" / "+c.total+" source checks"];
 if(isBaseline(s))parts.push("Initial baseline, not overnight releases");
 else if(!isCurrent())parts.push("Archived snapshot");
 if(overdue(s)&&isCurrent())parts.push("May be stale");
 if(c.failed||c.total===0)parts.push("Coverage incomplete");
 if(Date.parse(s.generated_at)>Date.now()+300000)parts.push("Future timestamp — check clock");
 add(parent,"p","pi-learn-snapshot",parts.join(" · "));
}
function piLearnLesson(root){
 const rs=piLearnRecords(),p=piLearnSection(root,"Explain an update","Select a published record, inspect its evidence, then apply the enterprise reasoning checklist.");
 piLearnSnapshotNotice(p);
 const filters=add(p,"div","pi-learn-form-grid");
 const q=piLearnLabel(filters,"Find a record","search",piLearningFilter,"KB, CVE, build, title or product");q.maxLength=200;
 const lab=add(filters,"label","pi-learn-label","Published evidence");const sel=add(lab,"select","pi-learn-input");sel.setAttribute("aria-label","Select published evidence");
 const count=add(p,"p","pi-learn-sub");count.setAttribute("aria-live","polite");
 const evidence=add(p,"div","pi-learn-evidence");
 function renderOptions(){
  clear(sel);
  const term=piLearningFilter.toLowerCase().trim();
  const matching=rs.filter(r=>piLearnRecordSearch(r,term));
  const selected=matching.find(r=>r.id===piLearningRecordId)||piLearnRecommended(matching);
  piLearningRecordId=selected?.id||"";
  if(!matching.length){const o=add(sel,"option","","No matching records");o.value="";sel.disabled=true;}
  else{sel.disabled=false;for(const r of matching){const o=add(sel,"option","",[(r.released_at||r.updated_at||"Undated"),r.product,r.version,r.channel,r.title].map(txt).filter(Boolean).join(" · "));o.value=r.id;}sel.value=piLearningRecordId;}
  count.textContent=matching.length+" matching record"+(matching.length===1?"":"s")+". "+(!state.snapshot?"Awaiting a published snapshot.":"Source references open in a new tab.");
  renderRecord(selected);
 }
 function renderRecord(r){
  clear(evidence);
  if(!r){empty(evidence,rs.length?"No matching record":"Awaiting source records",rs.length?"Try a different search.":"The glossary and case studies remain available without the daily feed.");return;}
  const src=sourceMap().get(r.source_id);const tags=add(evidence,"div","record-tags");
  add(tags,"span","tag",txt(r.category)||"Category not reported");
  add(tags,"span","tag",txt(r.product)||"Product not reported");
  if(src?.status!=="ok"||r.observed_in_latest===false||r.source_status==="failed")pill(tags,"Retained or not verified this run","caution");
  if(!isBaseline(state.snapshot)&&isChanged(r))pill(tags,r.change==="new"?"New observation":"Revised observation","info");
  add(evidence,"h3","pi-learn-record-title",r.title);piLearnFacts(evidence,r);
  const grid=add(evidence,"div","pi-learn-card-grid");
  const what=add(grid,"article","pi-learn-mini");add(what,"h3","","What Microsoft reports");add(what,"p","",txt(r.summary)||"The collector captured the title but no detailed summary. Open the official source.");link(what,"Official source ↗",r.url);
  const why=add(grid,"article","pi-learn-mini");add(why,"h3","","Why it matters");
  const aligned=typeof analysisValid==="function"&&state.snapshot&&analysisValid(state.ai,state.snapshot);
  const commentary=aligned?piLearnArray(state.ai.bullets).filter(b=>piLearnArray(b.record_ids).includes(r.id)):[];
  if(commentary.length){add(why,"small","tag","AI-assisted interpretation · verify in source");for(const b of commentary)add(why,"p","",txt(b.text));}
  else add(why,"p","","The exact technical cause, fixes and operational consequences may not be captured in the feed. Identify them in the linked Microsoft article rather than guessing from this record.");
  if(isIssue(r))add(why,"p","","An issue status is a Microsoft public observation, not proof that a particular endpoint or environment is affected.");
  const affected=add(grid,"article","pi-learn-mini");add(affected,"h3","","Who could be affected");
  add(affected,"p","",txt(r.product)||"Product not reported");add(affected,"p","",r.version?"Reported version: "+txt(r.version):"Exact affected version not reported.");if(r.channel)add(affected,"p","","Reported channel: "+txt(r.channel));add(affected,"p","","Confirm edition, architecture, applicability conditions and affected configurations in the source. No endpoint or tenant information is collected.");
  const cves=piLearnArray(r.cves).filter(v=>typeof v==="string"&&/^CVE-\d{4}-\d{4,}$/i.test(v));if(cves.length){add(affected,"p","",cves.length+" referenced CVE"+(cves.length===1?"":"s"));const cveBox=add(affected,"details","pi-learn-disclosure");add(cveBox,"summary","","View individual CVEs");for(const v of [...new Set(cves)])link(cveBox,v,"https://msrc.microsoft.com/update-guide/vulnerability/"+v,"pi-learn-link");}
  const checks=add(grid,"article","pi-learn-mini");add(checks,"h3","","Enterprise reasoning");const ul=add(checks,"ul","");for(const item of piLearnEnterprise(r))add(ul,"li","",item);
  const related=piLearnRelated(r);if(related.length){const concepts=add(evidence,"div","pi-learn-related");add(concepts,"h3","","Underlying concepts");const row=add(concepts,"div","pi-learn-actions");for(const c of related)piLearnButton(row,c.title,()=>piLearnConceptOpen(c.id),"button small");}
  const actions=add(evidence,"div","pi-learn-actions");piLearnButton(actions,"Save a study note",()=>{piLearningEditor={id:"",title:txt(r.kb)||txt(r.title).slice(0,180),body:"",recordId:r.id};piLearningOpen("notebook");});piLearnButton(actions,"Compare with another record",()=>{piLearningCompareIds[0]=r.id;piLearningCompareSearch[0]="";piLearningOpen("compare");});piLearnButton(actions,"Build an AI study question",()=>piLearningOpen("ask"));piLearnButton(actions,"Take knowledge checks",()=>piLearningOpen("assess"),"button primary");
 }
 q.addEventListener("input",()=>{piLearningFilter=q.value;renderOptions();});sel.addEventListener("change",()=>{piLearningRecordId=sel.value;renderRecord(rs.find(r=>r.id===sel.value));});renderOptions();
}
function piLearnRecordSearch(r,term){
 return !term||[r.title,r.kb,r.resolution_kb,r.build,r.product,r.category,r.version,r.channel,r.servicing_path,r.update_type,r.status,...piLearnArray(r.cves)].map(txt).join(" ").toLowerCase().includes(term.trim().toLowerCase());
}
function piLearnCompare(root){
 const rs=piLearnRecords(),p=piLearnSection(root,"Compare published evidence","Choose two records to evaluate how release dates, KBs, builds, servicing paths and issue observations differ. This is evidence comparison, not an installation recommendation.");
 piLearnSnapshotNotice(p);
 if(rs.length<2){empty(p,"Two records needed","Choose the glossary or case studies while more evidence becomes available.");return;}
 const regularRelease=r=>!isIssue(r)&&!!(r.kb&&r.build&&r.servicing_path&&safeUrl(r.url));
 if(!rs.some(r=>r.id===piLearningCompareIds[0]))piLearningCompareIds[0]=(rs.find(r=>regularRelease(r)&&r.servicing_path==="Standard"&&r.product==="Windows 11")||piLearnRecommended(rs))?.id||"";
 if(!rs.some(r=>r.id===piLearningCompareIds[1])||piLearningCompareIds[0]===piLearningCompareIds[1]){
  const a=rs.find(r=>r.id===piLearningCompareIds[0]);
  const same=rs.filter(r=>r.id!==a?.id&&r.product===a?.product&&r.version===a?.version&&regularRelease(r));
  const different=same.filter(r=>r.servicing_path!==a?.servicing_path);
  piLearningCompareIds[1]=(different.find(r=>r.released_at===a?.released_at)||different[0]||same.find(r=>r.kb!==a?.kb)||same[0]||rs.find(r=>r.id!==a?.id&&regularRelease(r))||rs.find(r=>r.id!==a?.id))?.id||"";
 }
 const grid=add(p,"div","pi-learn-compare-selectors");
 const choose=[];
 for(let i=0;i<2;i++){
  const box=add(grid,"div","pi-learn-mini");add(box,"h3","",["Record A","Record B"][i]);
  const q=piLearnLabel(box,"Search "+["A","B"][i],"search",piLearningCompareSearch[i],"KB, build, CVE, title or product");
  q.maxLength=200;const l=add(box,"label","pi-learn-label","Published record "+["A","B"][i]);const select=add(l,"select","pi-learn-input");
  const count=add(box,"p","pi-learn-sub");count.setAttribute("aria-live","polite");
  function options(){
   clear(select);const list=rs.filter(r=>piLearnRecordSearch(r,piLearningCompareSearch[i]));
   const placeholder=add(select,"option","",list.length?"Choose a record":"No matching records");placeholder.value="";
   for(const r of list){const o=add(select,"option","",[txt(r.released_at||r.updated_at||"Undated"),txt(r.product),txt(r.version),txt(r.channel),txt(r.kb||r.build),txt(r.title)].filter(Boolean).join(" · "));o.value=r.id;}
   select.disabled=!list.length;
   if(!list.some(r=>r.id===piLearningCompareIds[i]))piLearningCompareIds[i]="";
   select.value=piLearningCompareIds[i];count.textContent=list.length+" matching record"+(list.length===1?"":"s");
  }
  choose.push(options);q.addEventListener("input",()=>{piLearningCompareSearch[i]=q.value;options();draw();});
  select.addEventListener("change",()=>{piLearningCompareIds[i]=select.value;draw();});
 }
 const result=add(p,"div","pi-learn-compare-result");
 const get=i=>rs.find(r=>r.id===piLearningCompareIds[i]);
 function draw(){
  clear(result);const a=get(0),b=get(1);if(!a||!b){piLearnFeedback(result,"Choose a record in each column to compare.");return;}
  if(a.id===b.id){piLearnFeedback(result,"You selected the same record in both columns. Choose two distinct records.");return;}
  const fields=[["Product",r=>r.product],["Version",r=>r.version],["Channel",r=>r.channel],["KB",r=>r.kb],["Build",r=>r.build],["Release date",r=>r.released_at?dateOnly(r.released_at):""],["Source update date",r=>r.updated_at?dateOnly(r.updated_at):""],["Servicing path",r=>r.servicing_path],["Update type",r=>r.update_type||r.category],["Status",r=>r.status],["Restart",r=>r.restart],["Severity",r=>r.severity],["Resolution KB",r=>r.resolution_kb]];
  const wrap=add(result,"div","matrix-wrap pi-learn-compare-wrap");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Evidence comparison");
  const tab=add(wrap,"table","matrix-table pi-learn-compare-table");const head=add(add(tab,"thead",""),"tr","");for(const label of ["Evidence field","Record A","Record B"]){const th=add(head,"th","",label);th.scope="col";}
  const tbody=add(tab,"tbody","");const titleRow=add(tbody,"tr","");const titleHead=add(titleRow,"th","","Title");titleHead.scope="row";
  for(const r of [a,b]){const td=add(titleRow,"td","");add(td,"strong","",txt(r.title));const source=sourceMap().get(r.source_id);if(source?.status!=="ok"||r.observed_in_latest===false||r.source_status==="failed")add(td,"p","pi-learn-sub","Retained or not verified this run");link(td,"Official source",r.url,"pi-learn-link");}
  for(const [label,read] of fields){const tr=add(tbody,"tr","");const th=add(tr,"th","",label);th.scope="row";const values=[a,b].map(r=>txt(read(r)));const distinct=values.every(Boolean)&&values[0]!==values[1];for(const v of values)add(tr,"td",distinct?"pi-learn-diff":"",v||"Not reported");}
  const cveRow=add(tbody,"tr","");const ch=add(cveRow,"th","","Referenced CVEs");ch.scope="row";for(const r of [a,b]){const td=add(cveRow,"td","");const cves=[...new Set(piLearnArray(r.cves).filter(x=>typeof x==="string"&&/^CVE-\d{4}-\d{4,}$/i.test(x)))].sort();if(!cves.length){add(td,"span","","Not reported");continue;}const d=add(td,"details","pi-learn-disclosure");add(d,"summary","",cves.length+" listed — view");for(const id of cves)link(d,id,"https://msrc.microsoft.com/update-guide/vulnerability/"+id,"pi-learn-link");}
  const checks=add(result,"article","pi-learn-mini");add(checks,"h3","","What to learn from this comparison");
  const list=add(checks,"ul","");add(list,"li","","Highlighted fields differ where both records report values. Missing data is unknown, not a match or a difference.");
  if(a.released_at&&b.released_at&&Date.parse(a.released_at)!==Date.parse(b.released_at))add(list,"li","","Earlier reported release: "+(Date.parse(a.released_at)<Date.parse(b.released_at)?"Record A":"Record B")+". Release chronology does not establish supersedence, required order, or applicability.");
  else add(list,"li","","The release dates match or are unavailable. That does not establish equivalent content.");
  add(list,"li","","A KB or build value does not independently identify all applicable packages. Match product, edition, architecture, servicing branch/channel, and source-defined prerequisites.");
  add(list,"li","","A CVE list describes captured references, not a complete machine vulnerability assessment. Verify details in each Microsoft source before concluding that one update covers the other's fixes.");
  const actions=add(result,"div","pi-learn-actions");piLearnButton(actions,"Explain record A",()=>piLearnRecord(a.id));piLearnButton(actions,"Explain record B",()=>piLearnRecord(b.id));piLearnButton(actions,"Study related concepts",()=>piLearningOpen("glossary"));
 }
 choose.forEach(fn=>fn());draw();
}
function piLearnCheckContent(parent,v){
 if(v===undefined||v===null||v==="")return;
 const d=add(parent,"details","pi-learn-disclosure");add(d,"summary","","Check your understanding");
 if(typeof v==="string"){add(d,"p","",v);return;}
 if(piLearnObj(v)){add(d,"p","",txt(v.question||v.prompt)||"Check the concept against the example.");const a=v.answer||v.explanation;if(a){const ans=add(d,"details","pi-learn-disclosure");add(ans,"summary","","Reveal explanation");add(ans,"p","",txt(a));}}
}
function piLearnGlossary(root){
 const all=piLearnArray(piLearnContent().concepts),storage=piLearningStore();const p=piLearnSection(root,"Technical glossary","Read a concept, connect it to a practical example, then mark it studied. Source links preserve your place here.");
 const f=add(p,"div","pi-learn-form-grid");
 const q=piLearnLabel(f,"Search concepts","search",piLearningGlossaryQuery,"e.g. KB, reboot, .NET, servicing");q.maxLength=200;
 const lab=add(f,"label","pi-learn-label","Product or topic"),sel=add(lab,"select","pi-learn-input");
 const first=add(sel,"option","","All topics");first.value="";
 for(const pr of [...new Set(all.map(c=>txt(c.product)).filter(Boolean))].sort()){const o=add(sel,"option","",pr);o.value=pr;}sel.value=piLearningGlossaryProduct;
 const count=add(p,"p","pi-learn-sub");count.setAttribute("aria-live","polite");const list=add(p,"div","pi-learn-concepts");
 function draw(){
  clear(list);const term=piLearningGlossaryQuery.trim().toLowerCase();const matches=all.filter(c=>(!piLearningGlossaryProduct||c.product===piLearningGlossaryProduct)&&(!term||[c.title,c.definition,c.explanation,c.example,c.product].map(txt).join(" ").toLowerCase().includes(term)));
  count.textContent=matches.length+" concept"+(matches.length===1?"":"s")+" · "+all.filter(c=>piLearnOwn(storage.concepts,c.id)).length+" studied";
  if(!matches.length){empty(list,"No matching concepts","Try another term or select all topics.");return;}
  for(const c of matches){const d=add(list,"details","pi-learn-concept");d.dataset.conceptId=c.id;const sum=add(d,"summary","");add(sum,"strong","",c.title);add(sum,"small","",txt(c.product)+(piLearnOwn(storage.concepts,c.id)?" · Studied":""));const body=add(d,"div","pi-learn-concept-body");
   add(body,"p","pi-learn-definition",txt(c.definition));if(c.explanation){add(body,"h3","","How it works");add(body,"p","",txt(c.explanation));}if(c.example){add(body,"h3","","Example");add(body,"p","",txt(c.example));}
   piLearnCheckContent(body,c.check);piLearnSources(body,c.source);const b=piLearnButton(body,piLearnOwn(storage.concepts,c.id)?"Studied ✓ (undo)":"Mark studied",()=>{if(piLearnOwn(storage.concepts,c.id))delete storage.concepts[c.id];else storage.concepts[c.id]=piLearnTime();piLearningSave();b.textContent=piLearnOwn(storage.concepts,c.id)?"Studied ✓ (undo)":"Mark studied";sum.querySelector("small").textContent=txt(c.product)+(piLearnOwn(storage.concepts,c.id)?" · Studied":"");count.textContent=matches.length+" concepts · "+all.filter(x=>piLearnOwn(storage.concepts,x.id)).length+" studied";piLearnUpdateProgress();});
  }
 }
 q.addEventListener("input",()=>{piLearningGlossaryQuery=q.value;draw();});sel.addEventListener("change",()=>{piLearningGlossaryProduct=sel.value;draw();});draw();
}
function piLearnCaseText(parent,value){if(Array.isArray(value)){const ul=add(parent,"ul","");for(const v of value)add(ul,"li","",typeof v==="string"?v:txt(v.text||v.label||v.evidence));}else if(piLearnObj(value)){for(const [k,v] of Object.entries(value)){add(parent,"h4","",k);add(parent,"p","",txt(v));}}else add(parent,"p","",txt(value));}
function piLearnQuestionIndex(q){
 if(Number.isInteger(q.answer))return q.answer;
 if(typeof q.answer==="string"){const exact=piLearnArray(q.choices).findIndex(x=>txt(x)===q.answer);if(exact>=0)return exact;if(/^[A-D]$/i.test(q.answer))return q.answer.toUpperCase().charCodeAt(0)-65;}
 return -1;
}
function piLearnCases(root){
 const cases=piLearnArray(piLearnContent().cases),storage=piLearningStore();const p=piLearnSection(root,"Historical and practice cases","Study the scenario and evidence first, then answer the questions. Simulated facts are marked as practice.");
 if(!cases.length){empty(p,"No cases yet","Case studies will appear when the learning content is loaded.");return;}
 const l=add(p,"label","pi-learn-label","Case study");const s=add(l,"select","pi-learn-input");for(const c of cases){const o=add(s,"option","",c.title+" · "+txt(c.product));o.value=c.id;}if(!cases.some(c=>c.id===piLearningCaseId))piLearningCaseId=cases[0].id;s.value=piLearningCaseId;
 const holder=add(p,"div","pi-learn-case");
 function draw(){
  clear(holder);const c=cases.find(x=>x.id===piLearningCaseId);if(!c)return;
  add(holder,"h3","pi-learn-record-title",c.title);add(holder,"p","pi-learn-sub",txt(c.product));if(storage.cases[c.id])pill(holder,"Latest saved score: "+storage.cases[c.id].score+" / "+storage.cases[c.id].total,"info");
  for(const [label,value] of [["Scenario",c.scenario],["Evidence",c.evidence],["Analysis and reasoning",c.analysis]]){if(!value)continue;const sec=add(holder,"div","pi-learn-case-section");add(sec,"h3","",label);piLearnCaseText(sec,value);}piLearnSources(holder,c.sources);
  const qs=piLearnArray(c.questions).filter(q=>piLearnArray(q.choices).length>=2&&piLearnQuestionIndex(q)>=0&&piLearnQuestionIndex(q)<q.choices.length);if(!qs.length)return;
  const quiz=add(holder,"form","pi-learn-case-quiz");add(quiz,"h3","","Case assessment");const responses=new Map();
  const fields=qs.map((q,i)=>{const fs=add(quiz,"fieldset","pi-learn-question");add(fs,"legend","",(i+1)+". "+txt(q.question));q.choices.forEach((x,j)=>{const label=add(fs,"label","pi-learn-choice");const input=add(label,"input");input.type="radio";input.name="pi-case-"+i;input.value=String(j);input.required=true;input.addEventListener("change",()=>responses.set(i,j));add(label,"span","",x);});const result=add(fs,"p","pi-learn-feedback");result.hidden=true;return {fs,result};});
  const button=add(quiz,"button","button primary","Check answers");button.type="submit";const output=add(quiz,"p","pi-learn-feedback");output.hidden=true;output.setAttribute("role","status");output.tabIndex=-1;
  quiz.addEventListener("submit",event=>{
   event.preventDefault();if(responses.size!==qs.length){output.hidden=false;output.textContent="Answer every question first.";output.focus();return;}
   let score=0;qs.forEach((q,i)=>{const answer=piLearnQuestionIndex(q),ok=responses.get(i)===answer;score+=Number(ok);const f=fields[i];f.result.hidden=false;f.result.className="pi-learn-feedback "+(ok?"good":"bad");f.result.textContent=(ok?"Correct. ":"Not quite. Correct answer: "+txt(q.choices[answer])+". ")+txt(q.explanation);for(const x of f.fs.querySelectorAll("input"))x.disabled=true;});button.disabled=true;
   storage.cases[c.id]={score,total:qs.length,completed:piLearnTime()};const saved=piLearningSave();
   output.hidden=false;output.className="pi-learn-feedback info";output.textContent="Score: "+score+" / "+qs.length+(saved?" · saved in this browser.":" · browser storage unavailable; score not persisted.");piLearnUpdateProgress();piLearnButton(quiz,"Retry case",()=>{draw();holder.querySelector("fieldset input")?.focus();});output.focus();
  });
 }
 s.addEventListener("change",()=>{piLearningCaseId=s.value;draw();});draw();
}
function piLearnDownload(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function piLearnNotebook(root){
 const storage=piLearningStore();const p=piLearnSection(root,"Study notebook","Your notes stay in this browser. They are not uploaded to GitHub, the daily briefing or ChatGPT. Avoid passwords, tenant identifiers and work-only information. Clearing browser data can remove notes; export a backup.");
 const edit=add(p,"form","pi-learn-note-form");add(edit,"h3","","Write a study note");
 const draft=piLearningEditor||{id:"",title:"",body:"",recordId:""};const title=piLearnLabel(edit,"Title","text",draft.title||"","e.g. Why hotpatch and standard builds differ");title.maxLength=180;title.required=true;
 const body=piLearnLabel(edit,"Your note","textarea",draft.body||"","What did I learn? What do I still need to investigate?");body.maxLength=10000;body.required=true;body.rows=7;
 function saveDraft(){piLearningEditor={id:draft.id||"",title:title.value,body:body.value,recordId:draft.recordId||""};}title.addEventListener("input",saveDraft);body.addEventListener("input",saveDraft);
 if(draft.recordId){const record=records().find(r=>r.id===draft.recordId);add(edit,"p","pi-learn-sub",record?"Related record: "+record.title:"Related historical record ID: "+draft.recordId);}
 const actions=add(edit,"div","pi-learn-actions");const save=add(actions,"button","button primary",draft.id?"Update note":"Save note");save.type="submit";piLearnButton(actions,"Clear editor",()=>{piLearningEditor=null;piRenderLearning(piLearningActiveRoot);piLearningActiveRoot?.querySelector(".pi-learn-note-form input")?.focus();});
 const status=add(edit,"p","pi-learn-feedback");status.setAttribute("role","status");status.hidden=true;
 edit.addEventListener("submit",e=>{
  e.preventDefault();const t=title.value.trim(),b=body.value.trim();if(!t||!b){status.hidden=false;status.textContent="Enter a title and note.";return;}
  const idx=storage.notes.findIndex(n=>n.id===draft.id);
  if(idx<0&&storage.notes.length>=200){status.hidden=false;status.textContent="Notebook limit reached (200 notes). Export a backup and remove a note.";return;}
  const n={id:idx<0?piLearnId():draft.id,title:t,body:b,updated:piLearnTime(),recordId:draft.recordId||""};
  if(idx>=0)storage.notes[idx]=n;else storage.notes.unshift(n);piLearningEditor=null;const saved=piLearningSave();piRenderLearning(piLearningActiveRoot);const live=piLearningActiveRoot?.querySelector(".pi-learn-notebook-status");if(live){live.textContent=saved?"Note saved in this browser.":"Saved for this session only; export a backup before reloading.";live.focus();}
 });
 const utility=add(p,"div","pi-learn-actions pi-learn-notebook-tools");
 piLearnButton(utility,"Export notebook JSON",()=>piLearnDownload({version:1,format:"patch-intelligence-notes",notes:storage.notes},"patch-intelligence-notes.json"));
 const importLabel=add(utility,"label","pi-learn-label","Import notebook JSON");const file=add(importLabel,"input","pi-learn-input");file.type="file";file.accept=".json,application/json";
 const result=add(p,"p","pi-learn-notebook-status");result.setAttribute("role","status");result.tabIndex=-1;
 file.addEventListener("change",async()=>{
  const f=file.files?.[0];if(!f)return;if(f.size>2500000){result.textContent="Import exceeds the notebook size limit.";return;}
  try{const obj=JSON.parse(await f.text());if(!piLearnObj(obj)||obj.version!==1||obj.format!=="patch-intelligence-notes"||!Array.isArray(obj.notes))throw Error("Unsupported note format");
   const cleaned=piLearnSafeNotes(obj.notes);if(!cleaned.length&&obj.notes.length)throw Error("No valid notes in file");const have=new Set(storage.notes.map(n=>n.id));const fresh=cleaned.filter(n=>!have.has(n.id));let allowed=Math.max(0,200-storage.notes.length);const added=fresh.slice(0,allowed);storage.notes.push(...added);const saved=piLearningSave();piRenderLearning(piLearningActiveRoot);const live=piLearningActiveRoot?.querySelector(".pi-learn-notebook-status");if(live){live.textContent="Imported "+added.length+" note(s); existing notes kept. "+(fresh.length>added.length?"Some notes exceeded capacity. ":"")+(saved?"":"Not persisted; export before leaving.");live.focus();}
  }catch(e){result.textContent="Import failed. Use a valid Patch Intelligence notebook JSON backup.";}finally{file.value="";}
 });
 add(p,"h3","pi-learn-notes-title","My notes ("+storage.notes.length+")");const list=add(p,"div","pi-learn-notes");
 if(!storage.notes.length){empty(list,"No study notes yet","Save a concept question or conclusion after your next lesson.");return;}
 for(const n of storage.notes.slice().sort((a,b)=>b.updated.localeCompare(a.updated))){
  const card=add(list,"article","pi-learn-mini");add(card,"h3","",n.title);add(card,"small","pi-learn-sub","Saved "+piLearnDate(n.updated));add(card,"p","pi-learn-note-body",n.body);
  const row=add(card,"div","pi-learn-actions");if(n.recordId&&records().some(r=>r.id===n.recordId))piLearnButton(row,"Open related record",()=>piLearnRecord(n.recordId),"button small");piLearnButton(row,"Edit",()=>{piLearningEditor={...n};piRenderLearning(piLearningActiveRoot);piLearningActiveRoot?.querySelector(".pi-learn-note-form input")?.focus();},"button small");
  const del=piLearnButton(row,"Delete note",()=>{del.hidden=true;confirm.hidden=false;confirm.focus();},"button small");const confirm=piLearnButton(row,"Confirm delete",()=>{storage.notes=storage.notes.filter(v=>v.id!==n.id);if(piLearningEditor?.id===n.id)piLearningEditor=null;piLearningSave();piRenderLearning(piLearningActiveRoot);const live=piLearningActiveRoot?.querySelector(".pi-learn-notebook-status");if(live){live.textContent="Note removed.";live.focus();}},"button small");confirm.hidden=true;
 }
}
function piLearnPrompt(r,question){
 const fields=[
 "I am studying Microsoft servicing independently. Act as an expert tutor. Explain concepts, not just KB numbers. Distinguish official source facts from assumptions and say when information is missing.",
 ...(r?["Selected public source record:", "Title: "+txt(r.title),"Product: "+txt(r.product),"Version / channel: "+(txt(r.version)||"Not reported")+" / "+(txt(r.channel)||"Not reported"),"KB/build: "+(txt(r.kb)||"Not reported")+" / "+(txt(r.build)||"Not reported"),"Release/source update date: "+(txt(r.released_at)||"Not reported")+" / "+(txt(r.updated_at)||"Not reported"),"Type/path: "+(txt(r.update_type||r.category)||"Not reported")+" / "+(txt(r.servicing_path)||"Not reported"),"Restart field: "+(txt(r.restart)||"Not reported"),"Source status: "+(txt(r.status)||"Not reported"),"Captured summary: "+(txt(r.summary)||"Not reported"),"Official source: "+(safeUrl(r.url)||"Not available"),"Snapshot date: "+(state.snapshot?.date||"Not available"),"These are captured public-source observations; confirm exact applicability, prerequisites, restart and supersedence in official documentation. Do not treat a baseline as a new overnight release."]:[]),
 "Teach what happened, why it matters, what configurations could be affected, how the relevant update mechanism works, enterprise evaluation and verification considerations, and related official Microsoft documentation. Finish with a question that checks my understanding.",
 ...(question.trim()?["My question: "+question.trim()]:[])
 ];return fields.join("\n");
}
function piLearnAsk(root){
 const p=piLearnSection(root,"Ask AI","Build a source-grounded question to use in ChatGPT. This static site does not contain a live chat model or paid API. The prompt is generated locally and nothing is automatically sent.");
 const rs=piLearnRecords(),r=rs.find(x=>x.id===piLearningRecordId)||null;const l=add(p,"label","pi-learn-label","Include public evidence (optional)");const sel=add(l,"select","pi-learn-input");const none=add(sel,"option","","No selected record — ask a general question");none.value="";
 for(const rec of rs){const o=add(sel,"option","",txt(rec.title));o.value=rec.id;}sel.value=r?.id||"";
 const question=piLearnLabel(p,"Your question (optional)","textarea",piLearningDraft,"Why did Microsoft release this package separately?");question.rows=4;question.maxLength=1500;
 const prompt=piLearnLabel(p,"Review prompt before copying","textarea","","");prompt.readOnly=true;prompt.rows=14;
 function generate(){piLearningDraft=question.value;prompt.value=piLearnPrompt(rs.find(x=>x.id===sel.value)||null,piLearningDraft);}
 sel.addEventListener("change",()=>{piLearningRecordId=sel.value;generate();});question.addEventListener("input",generate);generate();
 const actions=add(p,"div","pi-learn-actions");const status=add(p,"p","pi-learn-feedback");status.setAttribute("role","status");status.hidden=true;
 piLearnButton(actions,"Copy study prompt",async()=>{status.hidden=false;try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(prompt.value);status.textContent="Copied. Open ChatGPT and paste the prompt yourself.";}catch(e){prompt.focus();prompt.select();status.textContent="Clipboard access unavailable. Use Ctrl+C or your device’s Copy command.";}},"button primary");
 const chat=add(actions,"a","button","Open ChatGPT ↗");chat.href="https://chatgpt.com/";chat.target="_blank";chat.rel="noopener noreferrer";
 add(p,"p","pi-learn-sub","Only the public record and text you deliberately enter appear in the preview; notebook contents are not included. Review the prompt and never include employer-sensitive details.");
}
function piLearnUpdateProgress(){
 const root=piLearningActiveRoot;if(!root)return;const storage=piLearningStore(),content=piLearnContent();
 const values={concepts:piLearnArray(content.concepts).filter(c=>piLearnOwn(storage.concepts,c.id)).length+" / "+piLearnArray(content.concepts).length,cases:piLearnArray(content.cases).filter(c=>piLearnOwn(storage.cases,c.id)).length+" / "+piLearnArray(content.cases).length,assessments:Object.keys(storage.assessments).length,notes:storage.notes.length};
 for(const [key,value] of Object.entries(values)){const n=root.querySelector('[data-study-count="'+key+'"]');if(n)n.textContent=String(value);}
}
function piRenderLearning(root){
 if(!root)return;piLearningActiveRoot=root;clear(root);const storage=piLearningStore();
 const intro=add(root,"div","pi-learn-intro");add(intro,"p","eyebrow","ENTERPRISE INTELLIGENCE · PERSONAL LEARNING");add(intro,"h2","","Learn from today’s Microsoft servicing evidence");add(intro,"p","","Read → understand → apply → assess. All exercises are independent practice; no employer environment is connected.");
 const stats=add(root,"div","pi-learn-progress");for(const [key,label] of [["concepts","Concepts studied"],["cases","Cases attempted"],["assessments","Checks completed"],["notes","Study notes"]]){const box=add(stats,"div","stat pi-learn-stat");add(box,"p","",label);const value=add(box,"strong","","—");value.dataset.studyCount=key;}
 piLearnUpdateProgress();if(piLearningStorageIssue)piLearnStorageWarning();
 const nav=add(root,"div","pi-learn-nav");nav.setAttribute("role","group");nav.setAttribute("aria-label","Learning center sections");
 for(const [tab,label] of PI_LEARN_TABS){const b=piLearnButton(nav,label,()=>piLearningOpen(tab),"button pi-learn-tab"+(piLearningTab===tab?" active":""));b.setAttribute("aria-pressed",String(piLearningTab===tab));}
 const content=add(root,"div","pi-learn-content");piLearnHeading(content,piLearningTab);
 if(piLearningTab==="lesson")piLearnLesson(content);
 else if(piLearningTab==="compare")piLearnCompare(content);
 else if(piLearningTab==="glossary")piLearnGlossary(content);
 else if(piLearningTab==="cases")piLearnCases(content);
 else if(piLearningTab==="notebook")piLearnNotebook(content);
 else if(piLearningTab==="ask")piLearnAsk(content);
 else if(piLearningTab==="assess"){
  if(typeof piRenderAssessments==="function")piRenderAssessments(content,{snapshot:state.snapshot,records:records(),month:state.snapshot?.date?.slice(0,7)||state.month||"",storage,save:()=>{const okay=piLearningSave();piLearnUpdateProgress();return okay;},concepts:piLearnArray(piLearnContent().concepts)});
  else empty(content,"Checks awaiting content","The learning content will appear when the assessment module loads.");
 }
}
