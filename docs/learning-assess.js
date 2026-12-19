"use strict";

/* Open-book, deterministic personal-learning assessments. Answers are never sent
   over the network. Record-derived questions describe the selected snapshot, not
   endpoint inventory, installability, or a recommendation to deploy. */
const PI_ASSESS_REVISION = "2026-12-19-r2";
const PI_ASSESS_SOURCES = Object.freeze({
  windows: ["Windows update release cycle", "https://learn.microsoft.com/en-us/windows/deployment/update/release-cycle"],
  winHistory: ["Windows 11 release information", "https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information"],
  office: ["Microsoft 365 Apps update channels", "https://learn.microsoft.com/en-us/microsoft-365-apps/updates/overview-update-channels"],
  officeProcess: ["Microsoft 365 Apps update process", "https://learn.microsoft.com/en-us/microsoft-365-apps/updates/overview-update-process-microsoft-365-apps"],
  net: ["Check installed .NET runtime and SDK versions", "https://learn.microsoft.com/en-us/dotnet/core/install/how-to-detect-installed-versions"],
  framework: [".NET Framework versions and dependencies", "https://learn.microsoft.com/en-us/dotnet/framework/install/versions-and-dependencies"],
  frameworkDetection: ["Determine installed .NET Framework versions", "https://learn.microsoft.com/en-us/dotnet/framework/install/how-to-determine-which-versions-are-installed"],
  msrc: ["Microsoft Exploitability Index", "https://www.microsoft.com/en-us/msrc/exploitability-index"],
  guide: ["Security Update Guide", "https://msrc.microsoft.com/update-guide"],
  health: ["Windows release health", "https://learn.microsoft.com/en-us/windows/release-health/"]
});
const piAssessText = v => typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
const piAssessList = v => Array.isArray(v) ? v : [];
const piAssessDate = (r, field="released_at") => {
  const d=piAssessText(r?.[field]).slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+"T12:00:00Z"))?d:"";
};
function piAssessHash(value){
  let n=2166136261;
  for(const c of String(value)){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}
  return n>>>0;
}
function piAssessScopeRecord(r, month){
  return [piAssessDate(r),piAssessDate(r,"updated_at")].some(d=>d.startsWith(month+"-"))||
    /^\d{4}-\d{2}$/.test(piAssessText(r.reported_month))&&r.reported_month===month;
}
function piAssessMonthLabel(m){
  return /^\d{4}-\d{2}$/.test(m||"")?monthName(m):"Unknown month";
}
function piAssessRecords(context,scope){
  const rs=piAssessList(context.records).filter(r=>r&&typeof r==="object"&&piAssessText(r.id)&&safeUrl(r.url));
  return scope?rs.filter(r=>piAssessScopeRecord(r,scope)):rs;
}
function piAssessRank(rs, snapshot, daily){
  const sources=new Map(piAssessList(snapshot?.sources).map(s=>[s.id,s.status]));
  const rank=r=>[
    daily&&snapshot?.baseline!==true&&!!snapshot?.previous_generated_at&&/^(new|revised)$/.test(r.change||"")?1:0,
    sources.get(r.source_id)==="ok"&&(!r.source_status||r.source_status==="ok")&&r.observed_in_latest!==false?1:0
  ];
  return rs.slice().sort((a,b)=>rank(b)[0]-rank(a)[0]||rank(b)[1]-rank(a)[1]||
    (piAssessDate(b,"updated_at")||piAssessDate(b)).localeCompare(piAssessDate(a,"updated_at")||piAssessDate(a))||
    piAssessText(a.id).localeCompare(piAssessText(b.id)));
}
function piAssessRecordLine(r,snapshot){
  const values=[piAssessText(r.product),piAssessText(r.version),piAssessText(r.channel),piAssessText(r.servicing_path),piAssessText(r.category),piAssessText(r.kb),piAssessText(r.build)].filter(Boolean);
  const times=[piAssessDate(r)&&"release/origin date "+piAssessDate(r),piAssessDate(r,"updated_at")&&"source update date "+piAssessDate(r,"updated_at")].filter(Boolean);
  const src=piAssessList(snapshot?.sources).find(x=>x.id===r.source_id);
  const fresh=src?.status==="ok"&&(!r.source_status||r.source_status==="ok")&&r.observed_in_latest!==false;
  return values.join(" · ")+(times.length?" · "+times.join(" · "):" · No dated release in record")+
    (r.status?" · source-listed status: "+r.status:"")+(r.restart?" · restart fields: "+r.restart:"")+
    (!fresh?" · Retained or unverified this collection":"");
}
function piAssessQuestion(id, product, question, lesson, correct, wrong, explanation, refs=[], evidence=[]){
  const choices=[correct,...wrong.filter(x=>x!==correct)].filter((v,i,a)=>typeof v==="string"&&a.indexOf(v)===i);
  if(choices.length<3)return null;
  return {id,product,question,lesson,correct,choices:choices.slice(0,4),explanation,refs,evidence};
}
function piAssessConcepts(){
  const c=(id,product,q,teach,a,wrong,why,refs)=>piAssessQuestion("concept-"+id,product,q,teach,a,wrong,why,refs);
  const S=PI_ASSESS_SOURCES;
  return [
    c("baseline","Windows","A device follows an eligible hotpatch path. Which statement about restart planning is defensible?","Hotpatch separates security-only updates from planned cumulative baseline releases. The baseline requires a restart; later hotpatch releases are designed to avoid restarts, subject to the release and device prerequisites.","A baseline can require a restart; consult the specific release and eligibility conditions.",["All updates on a hotpatch-enrolled device are restart-free.","Hotpatch and standard updates always have identical build numbers.","A device with any monthly build is automatically eligible for hotpatch."],"The path and package type matter; check the actual release and device state.",[S.windows,S.winHistory]),
    c("oob","Windows","A hypothetical servicing team sees an out-of-band release. What is the best next step for a technical evaluation?","An out-of-band release is published outside the usual schedule to address a newly identified issue or vulnerability. Its content and applicability still depend on the release notes and target environment.","Read the release notes and determine why the package exists, applicability, and dependencies.",["Deploy solely because the date is later.","Assume a hotpatch OOB package applies to all standard devices.","Infer the issue severity from the build number alone."],"OOB is a timing/category description, not blanket applicability.",[S.windows,S.winHistory]),
    c("checkpoint","Windows","For a Windows 11 cumulative update, what must be considered when obtaining packages manually?","Beginning with 24H2, Windows may use checkpoints in its cumulative servicing model. Windows Update and WSUS handle previous checkpoints seamlessly; downloading from the Microsoft Update Catalog can require reviewing checkpoint guidance.","Verify applicable checkpoint prerequisites in Microsoft's Catalog guidance.",["A later date always proves no checkpoint dependency.","Manually apply all updates from every Windows version.","Use an Office CDN build to determine Windows checkpoint applicability."],"A date-order comparison does not prove the complete prerequisite chain.",[S.windows]),
    c("windows-scope","Windows","A colleague says a device has the 'latest Windows patch' because its build suffix matches another device. Is that evidence sufficient?","Windows release information distinguishes feature version, OS build and release tracks. A device build must be evaluated within its applicable release and servicing path.","No; establish the device version, edition, servicing path and relevant release.",["Yes; identical suffixes establish equivalent eligibility on every Windows version.","Yes; build suffix alone is an enterprise compliance report.","No; only the Office app version matters."],"A release record is not evidence of an endpoint's eligibility or installation.",[S.winHistory]),
    c("office-channel","Office","Two Office devices have different builds. Which comparison establishes whether the observed builds are expected?","Microsoft 365 Apps builds are distributed according to the configured servicing channel and versions. New features may follow different schedules by channel; an Office release is not a Windows OS build.","Compare each device's installed Office version/build and configured channel with its corresponding update history.",["Always compare the larger build number regardless of channel.","Compare only Windows winver output.","Assume both devices should install every separately numbered MSI KB."],"Microsoft 365 Apps uses channel-specific version information; confirm the actual inventory and supported versions.",[S.office,S.officeProcess]),
    c("office-delivery","Office","What is distinct about the Microsoft 365 Apps update process compared with traditional Windows OS servicing?","Microsoft packages Microsoft 365 Apps updates into an updated Office version made available through its CDN; the application update schedule depends on the configured Office channel.","Check the Office channel and application build, rather than assuming an individual Windows Update package.",["Every Microsoft 365 Apps security fix is a separate Windows Update KB.","The Windows OS build identifies the installed Office channel.","Every Office update uses hotpatch."],"Microsoft 365 Apps servicing differs from treating every Office fix as a separate Windows catalog package.",[S.officeProcess]),
    c("modern-dotnet"," .NET","You need to verify modern .NET runtimes required by a hypothetical app. Which command provides an appropriate starting point?","Installed modern .NET SDKs and shared runtimes are different inventories. A command-line report can show runtime entries; application requirements and architecture still need review.","dotnet --list-runtimes",["winver","dotnet --list-sdks alone","Office File > Account"],"Runtime inventory is not an SDK list or Windows build; use the correct host/architecture and application's requirements.",[S.net]),
    c("framework"," .NET","What is the best way to reason about .NET Framework 4.x and modern .NET on one machine?","Microsoft documents .NET Framework versions independently of modern .NET. Framework 4.x installation detection uses version-specific methods, including the Release registry value for 4.5 and later.","Assess .NET Framework servicing separately from modern .NET runtime servicing.",["The newest modern .NET SDK proves Framework is patched.","The Windows build alone inventories all modern .NET shared runtimes.","Only Office update history matters."],"An installed Framework version and a modern .NET runtime are separate signals.",[S.framework,S.frameworkDetection,S.net]),
    c("vuln","Security","An MSRC entry has a high severity rating. What else matters when prioritizing remediation?","MSRC publishes technical details and exploitability assessments. Severity is not itself a complete business-risk assessment; affected versions and exposure must be evaluated.","Check affected products, applicable remediation, exploitability and actual exposure.",["Assume every high-severity entry is confirmed exploited in the wild.","Apply one KB to every CVE in the monthly index.","Ignore the affected product and version."],"Severity and exploitation likelihood are distinct; tenant-specific impact requires additional evidence.",[S.msrc,S.guide]),
    c("issue","Release health","A historical public release-health record is marked mitigated. What can you conclude?","A release-health record is a Microsoft public status at the time observed. It does not measure your individual devices or guarantee how the status may change later.","Report Microsoft's observed status, and recheck the official page and actual environment before operational conclusions.",["All enterprise devices are proven fixed.","The issue never affected any device.","The status automatically confirms every future release is healthy."],"Mitigation, resolution and individual device outcomes must be distinguished.",[S.health]),
    c("evidence","Evidence","A source collection fails today. How should a personal intelligence briefing describe previously collected entries?","Previous records can be retained when a source cannot be checked. A failed check limits certainty about updates and changes; it is not proof of no releases.","Label retained evidence and the failed check; do not claim an all-clear.",["Declare no new vulnerabilities because the fetch failed.","Silently delete old known issues.","Treat retained records as independently verified today."],"Quality of evidence and recency matter. A failed source is an uncertainty, not a negative finding.",[S.health,S.guide]),
    c("chronology","Evidence","A chronological servicing table contains a blank for one path on a given date. How should you interpret it?","The table shows captured release records grouped by date and path. It is limited to stored sources; it does not itself determine supersedence or the need to install every row.","No matching release was captured in this snapshot; verify the official history if needed.",["Microsoft definitely released no update that day.","All earlier releases must be installed one at a time.","The empty cell proves a device is secure."],"Chronology represents observed evidence, not a complete installation sequence.",[S.winHistory,S.windows])
  ];
}
function piAssessWindows(rs,snapshot,version,preferredPath){
  const candidates=rs.filter(r=>r.product==="Windows 11"&&(!version||r.version===version)&&piAssessDate(r)&&r.build&&r.kb&&
    /^(Quality update|Hotpatch|Out-of-band)$/.test(r.category||"")&&r.servicing_path&&(!preferredPath||preferredPath==="standard"&&r.servicing_path==="Standard"||preferredPath==="hotpatch"&&/^Hotpatch/i.test(r.servicing_path)));
  for(const r of candidates){
    const earlier=candidates.filter(p=>p.version===r.version&&p.servicing_path===r.servicing_path&&
      piAssessDate(p)<piAssessDate(r)&&p.build!==r.build&&!/standalone/i.test(piAssessText(r.title)+piAssessText(p.title))).sort((a,b)=>piAssessDate(b).localeCompare(piAssessDate(a)))[0];
    if(!earlier)continue;
    return piAssessQuestion("win-"+r.id+"-"+earlier.id,"Windows "+r.version,
      "Which build is associated with the later release shown for Windows "+r.version+" on the same recorded servicing path?",
      "Compare the two captured release dates. Keep the Windows version and servicing path fixed; the chronology does not prove prerequisite order, supersedence or device applicability.",
      r.build, [earlier.build,...candidates.filter(x=>x.version===r.version&&x.build!==r.build&&x.build!==earlier.build).map(x=>x.build).slice(0,1),"Neither recorded build is identifiable."],
      "The later date is "+piAssessDate(r)+", associated with "+r.build+" ("+r.kb+"). The earlier record is "+earlier.build+" ("+earlier.kb+"). This is a source comparison, not a deployment decision.",
      [PI_ASSESS_SOURCES.winHistory],[earlier,r]);
  }
  const r=candidates[0];if(!r)return null;
  return piAssessQuestion("win-"+r.id,"Windows "+r.version,
    "Which KB/build pair does the captured record explicitly associate with Windows "+r.version+"?",
    "Read the entry's KB and build together. A release record describes a package, not a device's actual installation.",
    r.kb+" / "+r.build, ["A KB/build for a different feature version must be identical.","No KB or OS build is present in this record.","The Office app build determines this Windows KB."],
    "The record links "+r.kb+" to "+r.build+" for the stated Windows version. It does not establish global applicability.",[PI_ASSESS_SOURCES.winHistory],[r]);
}
function piAssessWindowsPathComparison(rs,version){
  const eligible=rs.filter(r=>r.product==="Windows 11"&&r.version===version&&r.build&&r.kb&&piAssessDate(r)&&/^(Quality update|Hotpatch|Out-of-band)$/.test(r.category||""));
  const base=eligible.filter(r=>r.servicing_path==="Standard"&&!/standalone/i.test(piAssessText(r.title))).sort((a,b)=>Number(eligible.some(x=>/standalone/i.test(piAssessText(x.title)+piAssessText(x.update_type))&&piAssessDate(x)===piAssessDate(b)))-Number(eligible.some(x=>/standalone/i.test(piAssessText(x.title)+piAssessText(x.update_type))&&piAssessDate(x)===piAssessDate(a)))||piAssessDate(b).localeCompare(piAssessDate(a)))[0];
  if(!base)return null;
  const hot=eligible.find(r=>/^Hotpatch/i.test(piAssessText(r.servicing_path))&&!/standalone/i.test(piAssessText(r.title)+piAssessText(r.update_type))&&piAssessDate(r)===piAssessDate(base)&&r.build!==base.build);
  if(!hot)return null;
  const companion=eligible.find(r=>/standalone/i.test(piAssessText(r.title)+piAssessText(r.update_type))&&piAssessDate(r)===piAssessDate(base));
  return piAssessQuestion("paths-"+base.id+"-"+hot.id+(companion?"-"+companion.id:""),"Windows "+version,
    companion?"A hotpatch-enrolled lab device shows build "+hot.build+". The same-day main hotpatch and standalone companion appear in this evidence. Is the build number sufficient to confirm both packages were installed?":"These releases share a Windows version and release date. What should an engineer infer from their different servicing paths?",
    "Standard and hotpatch tracks may have distinct KBs and builds even when released together. A standalone companion package is a separate record. Dates and build comparisons alone cannot determine eligibility, dependency or supersedence.",
    companion?"No. Check the specific KBs, package applicability, prerequisite and installation evidence for the enrolled device.":"Evaluate each package on its recorded servicing path; check release-specific applicability and prerequisites.",
    companion?["Yes; equal build numbers prove the standalone and main hotpatch KB are both installed.","No; install the later or numerically higher standard package without checking the service path.","Yes; seeing a main hotpatch build proves all separately documented same-day packages are unnecessary."]:["Choose the numerically highest build as the universal replacement across tracks.",
     "Treat all KBs published on the same date as interchangeable.",
     "Assume that equal dates prove every package must be installed on every device."],
    "The same-date standard entry is "+base.kb+" ("+base.build+"), and hotpatch is "+hot.kb+" ("+hot.build+"). "+(companion?"A standalone companion is also recorded as "+companion.kb+". ":"")+"These labels do not establish a universal installation sequence.",
    [PI_ASSESS_SOURCES.winHistory,PI_ASSESS_SOURCES.windows],[base,hot,...(companion?[companion]:[])]);
}
function piAssessOffice(rs,applied=false){
  const r=rs.find(r=>r.product==="Microsoft 365 Apps"&&r.category==="Office update"&&r.channel&&r.build&&r.version);
  if(!r)return null;
  const contrast=rs.find(x=>x.product===r.product&&x.category===r.category&&x.build&&x.build!==r.build&&x.channel&&x.version&&x.id!==r.id&&(x.channel!==r.channel||x.version!==r.version||piAssessDate(x)!==piAssessDate(r)));
  if(applied){
    const cross=rs.find(x=>x.product===r.product&&x.category===r.category&&x.channel&&x.channel!==r.channel&&x.version&&x.build&&x.build!==r.build&&piAssessDate(x)===piAssessDate(r))||contrast;
    return piAssessQuestion("office-application-"+r.id+(cross?"-"+cross.id:""),"Office",
      "A lab reports Office version "+r.version+" on "+r.channel+". "+(cross?"A release on "+cross.channel+" lists build "+cross.build+". ":"")+"Which method would establish whether the lab installation matches an expected release?",
      "Office channel and version jointly determine which release history to inspect. Multiple supported versions can coexist in a channel. The largest build across all channels is not a universal target, and a source record is not the installed build.",
      "Retrieve the installed Office build and configured channel; compare with that channel/version history and supported versions for the date.",
      ["Compare the highest available build across all channels and mark anything lower as behind.","Accept the reported version number alone; patch builds within a version are interchangeable.","Treat the latest dated Office record as a single mandated build regardless of configured channel and support status."],
      "The captured entry for "+r.channel+" version "+r.version+" lists build "+r.build+". "+(cross?"The comparison record uses "+cross.channel+" version "+cross.version+" build "+cross.build+". ":"")+"The device still needs its own channel, build and support evidence.",
      [PI_ASSESS_SOURCES.office,PI_ASSESS_SOURCES.officeProcess],[r,...(cross?[cross]:[])]);
  }
  return piAssessQuestion("office-"+r.id,"Office",
    "A hypothetical deployment review references "+r.channel+" version "+r.version+(piAssessDate(r)?" released "+piAssessDate(r):"")+". Which build does this selected entry show?",
    "An Office version and channel identify the servicing track. Read the recorded app build and compare with the device's actual application inventory, not its Windows OS build.",
    r.build, [contrast?.build||"There is no Office build.",...rs.filter(x=>x.product===r.product&&x.category===r.category&&x.build&&x.build!==r.build&&x.build!==contrast?.build).map(x=>x.build).slice(0,1),"The channel name alone is proof of the build."],
    "The selected entry lists "+r.build+" for "+r.channel+" version "+r.version+". Check the specific channel's supported releases before concluding a device is current.",[PI_ASSESS_SOURCES.office],[r,...(contrast?[contrast]:[])]);
}
function piAssessDotnet(rs,applied=false){
  const r=rs.find(r=>r.product===".NET"&&/update|release/i.test(r.category||"")&&r.version&&(/\d+\.\d+/.test(r.version)));
  if(!r)return null;
  const answer=r.build||r.version;
  const contrast=rs.find(x=>x.product===r.product&&x.category===r.category&&x.build&&x.build!==answer&&x.id!==r.id&&x.version!==r.version);
  if(applied){
    const framework=rs.find(x=>x.product===".NET Framework"&&piAssessList(x.cves).length);
    return piAssessQuestion("net-application-"+r.id+(framework?"-"+framework.id:""),".NET",
      "A hypothetical app needs a modern .NET "+r.version+" shared runtime and a separate legacy app needs .NET Framework 4.x. How would you assess both applications using the captured release evidence?",
      "A modern .NET patch belongs to a runtime line. Different major runtime lines are not automatically substitutes for application requirements. .NET Framework on Windows has separate version detection and update applicability. Neither release history proves what is installed.",
      "Inventory modern runtimes, compare the required line against its applicable release; inventory Framework separately and confirm product/OS-specific remediation.",
      ["Verify only that the newest .NET SDK is installed; it establishes both applications are patched.","Use the Windows cumulative update history as sufficient evidence of all modern runtime versions and Framework remediation.","Upgrade the modern application to the highest major runtime without checking compatibility; the Framework servicing record then becomes redundant."],
      "The modern .NET entry identifies "+answer+" in line "+r.version+". "+(framework?"The separate Framework advisory describes a different affected product. ":"")+"Check architecture, deployment model, application requirements and applicable Microsoft remediation before judging either application.",
      [PI_ASSESS_SOURCES.net,PI_ASSESS_SOURCES.framework,PI_ASSESS_SOURCES.frameworkDetection],[r,...(contrast?[contrast]:[]),...(framework?[framework]:[])]);
  }
  const other=r.build&&r.version!==r.build?"Only the abbreviated major/minor line "+r.version+"; ignore the recorded patch build.":"The Windows OS build.";
  return piAssessQuestion("net-"+r.id,".NET",
    "Which version/build is explicitly identified in the modern .NET "+r.version+" release record?",
    "Read the version/build as a release identifier. Modern .NET shared runtimes and .NET Framework have separate servicing evidence; determine actual versions and application requirements independently.",
    answer,[contrast?.build||other,other,"No modern .NET release identifier was captured."],
    "The captured identifier is "+answer+". It identifies the release, not which runtime is installed or in use on your machines.",[PI_ASSESS_SOURCES.net],[r,...(contrast?[contrast]:[])]);
}
function piAssessFramework(rs){
  const r=rs.find(r=>r.product===".NET Framework"&&piAssessList(r.cves).length);
  if(!r)return null;
  return piAssessQuestion("framework-"+r.id,".NET Framework",
    "This record identifies "+r.product+(r.version?" on source-listed Windows version "+r.version:"")+". How should the associated vulnerability be assessed?",
    "The Security Update Guide tracks vulnerabilities per product. A Framework vulnerability must be considered using the applicable OS and Framework version, separately from modern .NET runtime releases.",
    "Open the relevant CVE, confirm the affected Framework/Windows combination and applicable remediation.",
    ["Treat any modern .NET release as an automatic Framework fix.","Assume the Windows update date alone proves every Framework component is corrected.","Install every unrelated Office security release to resolve it."],
    "The captured product and advisory identify where to investigate; they do not inventory the installed Framework or establish which remediation is appropriate.",
    [PI_ASSESS_SOURCES.framework,PI_ASSESS_SOURCES.guide],[r]);
}
function piAssessAdvisory(rs){
  const r=rs.find(r=>r.category==="Security advisory"&&piAssessList(r.cves).length&&piAssessText(r.severity));if(!r)return null;
  return piAssessQuestion("cve-"+r.id,"Security",
    "What is the defensible interpretation of this captured "+r.severity+" Microsoft advisory record?",
    "MSRC lists CVE records and remediation information. A product/severity grouping may contain multiple vulnerabilities; its severity label is not proof of confirmed exploitation or a universal package.",
    "Check individual CVE guidance for affected versions, exploitability and applicable remediation.",
    ["Every listed CVE is confirmed exploited.","All CVEs share one interchangeable KB.","Severity alone demonstrates my enterprise has been compromised."],
    "Inspect the individual advisory details and assess your lab or hypothetical estate. The index is public source evidence, not device impact evidence.",
    [PI_ASSESS_SOURCES.guide,PI_ASSESS_SOURCES.msrc],[r]);
}
function piAssessIssue(rs){
  const r=rs.find(r=>/issue|safeguard|incident/i.test(r.category||"")&&r.status);
  if(!r)return null;
  return piAssessQuestion("issue-"+r.id,"Release health",
    "What should an analyst report about the selected known issue using only the available source observation?",
    "A public release-health entry has a source-listed status observed at collection time. It does not establish current status after collection or impact on a particular tenant.",
    "Microsoft's captured status is "+r.status+"; confirm current status and local impact separately.",
    ["All systems in every enterprise have the issue.","All systems are safe because the source recorded a status.","The issue's outcome can be inferred from the date alone."],
    "The selected record explicitly lists "+r.status+". Do not convert this into a local compliance, incident or current-release claim.",[PI_ASSESS_SOURCES.health],[r]);
}
function piAssessBuildQuestions(context,mode,month){
  const rs=piAssessRank(mode==="monthly"&&!month?[]:piAssessRecords(context,mode==="monthly"?month:""),context.snapshot,mode==="daily");
  const concepts=piAssessConcepts();
  const selection=[],addQ=q=>{if(q&&!selection.some(x=>x.id===q.id))selection.push(q);};
  if(mode==="daily"){
    // Rotate the preferred feature version by snapshot date. Falls back to any observed Windows release.
    const versions=["24H2","25H2","26H2"];
    const day=(context.snapshot?.date||"").slice(-2);
    const version=versions[Number(day||0)%versions.length]||versions[0];
    addQ(piAssessWindows(rs,context.snapshot,version)||piAssessWindows(rs,context.snapshot)||concepts[1]);
    addQ(piAssessOffice(rs)||concepts[4]);
    addQ(piAssessDotnet(rs)||piAssessFramework(rs)||concepts[7]);
    addQ(piAssessIssue(rs)||concepts[9]);
    addQ(piAssessAdvisory(rs)||concepts[8]);
  }else{
    addQ(piAssessWindows(rs,context.snapshot,"24H2","standard")||piAssessWindows(rs,context.snapshot,"24H2"));
    addQ(piAssessWindows(rs,context.snapshot,"25H2","hotpatch")||piAssessWindows(rs,context.snapshot,"25H2"));
    addQ(piAssessWindowsPathComparison(rs,"26H2")||piAssessWindows(rs,context.snapshot,"26H2"));
    addQ(piAssessOffice(rs,true)||concepts[4]);
    addQ(piAssessDotnet(rs,true)||concepts[6]);
    addQ(piAssessFramework(rs)||concepts[7]);
    addQ(piAssessIssue(rs)||concepts[9]);
    addQ(piAssessAdvisory(rs)||concepts[8]);
    // Always include questions that transfer beyond memorization of record values.
    addQ(concepts[0]);addQ(concepts[2]);
  }
  for(const q of concepts)addQ(q);
  return selection.slice(0,mode==="daily"?5:10);
}
function piAssessShuffled(q,seed){
  return q.choices.slice().sort((a,b)=>piAssessHash(seed+"|"+q.id+"|"+a)-piAssessHash(seed+"|"+q.id+"|"+b)||a.localeCompare(b));
}
function piAssessKey(mode,scope,snapshot,questions){
  const stamp=snapshot?.generated_at||"concepts-only";
  const digest=piAssessHash(questions.map(q=>q.id+"|"+q.correct).join("\n")).toString(16);
  return [PI_ASSESS_REVISION,mode,scope,stamp,digest].join("|");
}
function piAssessMonths(context){
  const values=new Set();
  const seed=context.month||context.snapshot?.date?.slice(0,7);
  [seed,context.snapshot?.date?.slice(0,7)].forEach(m=>{if(/^\d{4}-\d{2}$/.test(m||""))values.add(m);});
  piAssessList(context.records).forEach(r=>{
    [piAssessDate(r),piAssessDate(r,"updated_at"),piAssessText(r.reported_month)].forEach(d=>{
      const m=d.slice(0,7);if(/^\d{4}-\d{2}$/.test(m))values.add(m);
    });
  });
  return [...values].sort().reverse();
}
function piAssessEvidence(parent,q,context){
  const panel=add(parent,"details","pi-assessment-evidence record-details");panel.open=true;
  add(panel,"summary","","Study the evidence before answering");
  add(panel,"p","",q.lesson);
  if(q.evidence.length){
    add(panel,"p","muted","Captured source evidence; check the linked primary record for current details.");
    const list=add(panel,"ul","pi-assessment-records");
    q.evidence.forEach(r=>{
      const li=add(list,"li");link(li,piAssessText(r.title)||"Official record",r.url);
      add(li,"p","muted",piAssessRecordLine(r,context.snapshot));
    });
  }else add(panel,"p","muted","Conceptual practice — not a claim about this month's collected releases.");
  const docs=add(panel,"div","pi-assessment-references");
  q.refs.forEach(([label,url],i)=>{if(i)add(docs,"span",""," · ");link(docs,label,url);});
  return panel;
}
function piRenderAssessments(root, context){
  root.replaceChildren();
  const store=context.storage&&typeof context.storage==="object"?context.storage:{};
  if(!store.assessments||typeof store.assessments!=="object"||Array.isArray(store.assessments))store.assessments={};
  const months=piAssessMonths(context);
  let month=months.includes(context.month)?context.month:months[0]||"";
  let mode="daily";
  // Navigation state belongs to the rendered view, not a persistent personal profile.
  const section=add(root,"section","panel pi-assessment-section");
  add(section,"h2","","Open-book assessments");
  add(section,"p","dashboard-note","Study the source evidence, then answer. Daily checks use five questions; the monthly exam uses ten. Scores and best attempts are kept in this browser only.");
  const tabs=add(section,"div","pi-assessment-tabs product-dashboard-tabs");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Assessment type");
  const tabDaily=add(tabs,"button","button","Daily knowledge check"),tabMonthly=add(tabs,"button","button","Monthly knowledge exam");
  [tabDaily,tabMonthly].forEach(b=>b.type="button");
  const scope=add(section,"div","pi-assessment-scope");
  const content=add(section,"div","pi-assessment-content");
  function render(){
    tabDaily.setAttribute("aria-pressed",String(mode==="daily"));
    tabMonthly.setAttribute("aria-pressed",String(mode==="monthly"));
    tabDaily.classList.toggle("active",mode==="daily");
    tabMonthly.classList.toggle("active",mode==="monthly");
    scope.replaceChildren();content.replaceChildren();
    const snapshot=context.snapshot;
    const snapshotLabel=snapshot?.date?dateOnly(snapshot.date):"No stored snapshot";
    if(mode==="monthly"){
      const label=add(scope,"label","filter-label","Evidence month");
      const select=add(label,"select","");select.setAttribute("aria-label","Select assessment evidence month");
      if(!months.length){const option=add(select,"option","","No dated evidence available");option.value="";select.disabled=true;}
      else months.forEach(m=>{const option=add(select,"option","",piAssessMonthLabel(m));option.value=m;});
      select.value=month;
      select.addEventListener("change",()=>{month=select.value;render();scope.querySelector("select")?.focus();});
    }
    const scopeKey=mode==="daily"?(snapshot?.date||"concepts"):(month||"concepts");
    const title=mode==="daily"?"Daily check · "+snapshotLabel:"Monthly exam · "+(month?piAssessMonthLabel(month):"Concept practice");
    add(content,"h3","",title);
    add(content,"p","muted",mode==="monthly"?
      "Uses records whose release date, source-revision date or reported month matches the selected month, as retained in the "+snapshotLabel+" snapshot. This is not a reconstruction of everything Microsoft published that month.":
      "Uses retained evidence from the selected "+snapshotLabel+" snapshot, including older releases where appropriate. A newly observed record is not necessarily an overnight release.");
    const questions=piAssessBuildQuestions(context,mode,month);
    const evidenced=questions.filter(q=>q.evidence.length).length;
    if(!evidenced)add(content,"p","notice","No matching records are available for this assessment. You can still practice the concepts, but no factual claims about the selected period are tested.");
    else add(content,"p","muted",evidenced+" source-evidence "+(evidenced===1?"question":"questions")+" · "+(questions.length-evidenced)+" concept "+(questions.length-evidenced===1?"question":"questions"));
    if(snapshot&&coverage(snapshot).failed>0)add(content,"p","notice","Source coverage is partial. Questions describe retained source observations only.");
    if(snapshot&&(snapshot.baseline===true||!snapshot.previous_generated_at)&&mode==="daily")add(content,"p","muted","Initial discovery baseline: there is no earlier snapshot comparison to establish overnight changes.");
    const key=piAssessKey(mode,scopeKey,snapshot,questions);
    const previous=store.assessments[key];
    const result=add(content,"p","pi-assessment-result");result.setAttribute("role","status");result.setAttribute("aria-live","polite");result.tabIndex=-1;
    if(previous&&Number.isFinite(previous.score)&&previous.total===questions.length){
      result.textContent="Last score: "+previous.score+"/"+previous.total+" · Best: "+previous.best+"/"+previous.total+" · "+previous.attempts+" completed attempt"+(previous.attempts===1?"":"s")+".";
    }else result.textContent="No completed assessment for this evidence set yet.";
    const form=add(content,"form","pi-assessment-form");form.noValidate=true;
    const fields=[],feedback=[];
    const seed=key;
    questions.forEach((q,i)=>{
      const article=add(form,"article","pi-assessment-question");
      add(article,"p","eyebrow","Question "+(i+1)+" of "+questions.length+" · "+q.product.trim());
      piAssessEvidence(article,q,context);
      const field=add(article,"fieldset","pi-assessment-fieldset"),legend=add(field,"legend","",q.question);
      const choices=piAssessShuffled(q,seed),controls=[];
      choices.forEach((answer,j)=>{
        const l=add(field,"label","pi-assessment-option"),input=add(l,"input");
        input.type="radio";input.name="pi-question-"+i;input.value=String(j);
        add(l,"span","",answer);controls.push(input);
      });
      const fb=add(article,"div","pi-assessment-feedback");fb.hidden=true;
      feedback.push(fb);fields.push({q,choices,controls,field});
    });
    const actions=add(form,"div","pi-assessment-actions");
    const submit=add(actions,"button","button primary","Submit assessment");submit.type="submit";
    const retry=add(actions,"button","button","Try again");retry.type="button";retry.hidden=true;
    const formStatus=add(actions,"p","muted");formStatus.setAttribute("role","status");
    form.addEventListener("submit",event=>{
      event.preventDefault();
      if(submit.disabled)return;
      const picks=fields.map(f=>f.controls.findIndex(c=>c.checked));
      const missing=picks.indexOf(-1);
      if(missing!==-1){
        formStatus.textContent="Answer question "+(missing+1)+" before submitting.";
        fields[missing].controls[0].focus();
        return;
      }
      const answers={};let score=0;
      fields.forEach((f,i)=>{
        const pick=f.choices[picks[i]],correct=pick===f.q.correct;
        if(correct)score++;
        answers[f.q.id]=picks[i];
        const fb=feedback[i];fb.hidden=false;
        fb.classList.toggle("pi-assessment-correct",correct);fb.classList.toggle("pi-assessment-incorrect",!correct);
        pill(fb,correct?"Correct":"Review this concept",correct?"good":"caution");
        if(!correct)add(fb,"p","","Correct answer: "+f.q.correct);
        add(fb,"p","",f.q.explanation);
        f.field.disabled=true;
      });
      const old=store.assessments[key]||{},best=Math.max(score,Number.isFinite(old.best)?old.best:0);
      const attempts=Math.min(9999,(Number.isInteger(old.attempts)&&old.attempts>=0?old.attempts:0)+1);
      store.assessments[key]={mode,scope:scopeKey,snapshot:snapshot?.generated_at||"",total:questions.length,score,best,attempts,completed_at:new Date().toISOString(),answers};
      const all=Object.entries(store.assessments);
      if(all.length>240){all.sort((a,b)=>String(a[1]?.completed_at||"").localeCompare(String(b[1]?.completed_at||"")));all.slice(0,all.length-240).forEach(([k])=>delete store.assessments[k]);}
      let saved=true;
      try{if(typeof context.save==="function")saved=context.save()!==false;}catch(e){saved=false;}
      result.textContent="Score: "+score+"/"+questions.length+" ("+Math.round(score/questions.length*100)+"%) · Best: "+best+"/"+questions.length+" · Attempt "+attempts+". "+(saved?"Review the explanations and try again when ready.":"Progress could not be saved; your result is available in this session only.");
      formStatus.textContent="Assessment graded; review question-specific feedback above.";
      submit.disabled=true;retry.hidden=false;
      result.focus();
    });
    retry.addEventListener("click",()=>{render();content.querySelector("fieldset input")?.focus();});
  }
  tabDaily.addEventListener("click",()=>{if(mode!=="daily"){mode="daily";render();}});
  tabMonthly.addEventListener("click",()=>{if(mode!=="monthly"){mode="monthly";render();}});
  render();
}
