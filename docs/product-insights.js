"use strict";

// Product research companion. No external requests or guessed patch relationships.
// The dated reference examples below are manually checked and are not collector records.
const piReferenceChecked = "December 19, 2026";
const piRefs = {
 lifecycle:"https://learn.microsoft.com/en-us/windows/release-health/supported-versions-windows-client",
 winRelease:"https://learn.microsoft.com/en-us/windows/deployment/update/release-cycle",
 winBuild:"https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information",
 win26:"https://learn.microsoft.com/en-us/windows/whats-new/whats-new-windows-11-version-26h2",
 hotpatch:"https://learn.microsoft.com/en-us/intune/device-updates/windows/configure-hotpatch",
 severity:"https://www.microsoft.com/en-us/msrc/security-update-severity-rating-system",
 exploitation:"https://www.microsoft.com/en-us/msrc/exploitability-index",
 msrc:"https://msrc.microsoft.com/update-guide",
 officeChannel:"https://learn.microsoft.com/en-us/microsoft-365-apps/updates/overview-update-channels",
 officeProcess:"https://learn.microsoft.com/en-us/microsoft-365-apps/updates/overview-update-process-microsoft-365-apps",
 officeHistory:"https://learn.microsoft.com/en-us/officeupdates/update-history-microsoft365-apps-by-date",
 officeSecurity:"https://learn.microsoft.com/en-us/officeupdates/microsoft365-apps-security-updates",
 officeLtsc:"https://learn.microsoft.com/en-us/office/ltsc/2024/update",
 office2024:"https://learn.microsoft.com/en-us/officeupdates/update-history-office-2024",
 office2021:"https://learn.microsoft.com/en-us/officeupdates/update-history-office-2021",
 dotnetPolicy:"https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core",
 dotnetInstalled:"https://learn.microsoft.com/en-gb/dotnet/core/install/how-to-detect-installed-versions?pivots=os-windows",
 frameworkVersions:"https://learn.microsoft.com/en-us/dotnet/framework/migration-guide/versions-and-dependencies",
 frameworkInstalled:"https://learn.microsoft.com/en-us/dotnet/framework/install/how-to-determine-which-versions-are-installed",
 frameworkKb:"https://learn.microsoft.com/en-us/dotnet/framework/install/how-to-determine-which-net-framework-updates-are-installed"
};
function piInsightNote(parent,note){return add(parent,"p","dashboard-note",note);}
function piInsightRefs(parent,refs){
 const box=add(parent,"div","academy-lesson-links");
 refs.forEach(([label,url])=>link(box,label,url,"tag"));
}
function piInsightRows(parent,label,columns,rows){
 const body=dashboardTable(parent,label,columns);
 for(const values of rows){
  const row=add(body,"tr");
  values.forEach((value,i)=>{
   const cell=i===0?dashboardRowHeader(row,""):add(row,"td");
   if(Array.isArray(value))link(cell,value[0],value[1]);else if(typeof value==="function")value(cell);else cell.textContent=txt(value)||"Not reported";
  });
 }
 return body;
}
function piInsightChecklist(parent,title,steps){
 const details=add(parent,"details","record-details");add(details,"summary","",title);
 const list=add(details,"ol");
 steps.forEach(step=>add(list,"li","",step));
}
function piInsightDate(r){return txt(r.released_at).slice(0,10);}
function piInsightMonth(snapshot){return txt(snapshot?.date).slice(0,7);}
function piInsightSource(parent,r,snapshot){
 link(parent,r.kb||"Microsoft source",r.url);
 const src=sourceMap(snapshot).get(r.source_id);
 if(!src||src.status!=="ok"||r.observed_in_latest===false||(r.source_status&&r.source_status!=="ok"))
  add(parent,"small","","Retained or unverified current evidence");
}
function piInsightSearch(parent,label,placeholder){
 const heading=add(add(parent,"div","filter-form"),"label","filter-label search");add(heading,"span","",label);
 const input=add(heading,"input");input.type="search";input.placeholder=placeholder;input.autocomplete="off";return input;
}
function piInsightWindows(parent,records,snapshot){
 const section=dashboardSection(parent,"Windows version, build & support lifecycle","The marketing version, edition, base build and update build are different identities. Verify the edition and servicing path before interpreting a monthly KB.");
 piInsightRows(section,"General Availability Channel lifecycle reference",["Windows version","Base build","Home / Pro family: end of updates","Enterprise / Education family: end of updates"],[
  ["24H2","26100","October 13, 2026","October 12, 2027"],
  ["25H2","26200","October 12, 2027","October 10, 2028"],
  ["26H2","26300","October 10, 2028","October 9, 2029"]
 ]);
 piInsightNote(section,"General Availability Channel reference checked "+piReferenceChecked+"; this table is not refreshed by the daily collector and is not historical snapshot data. LTSC editions may share a base build but have different lifecycles. Always confirm the edition, support exceptions and dates in the official listing.");
 piInsightRefs(section,[["Microsoft lifecycle & supported versions",piRefs.lifecycle],["Windows 11 release information",piRefs.winBuild],["26H2 feature and servicing information",piRefs.win26]]);
 const lookup=dashboardSection(parent,"Decode a Windows build","Enter a base build or full OS build from winver. A full build matches published records in the selected snapshot, not necessarily the actual installation state.");
 const input=piInsightSearch(lookup,"OS build","For example: 26100.10248");
 const result=add(lookup,"div");result.setAttribute("aria-live","polite");
 const render=()=>{
  clear(result);
  const v=input.value.trim();
  if(!v){piInsightNote(result,"The number before the decimal identifies a build family; the revision after it identifies a servicing build.");return;}
  const match=/^(26100|26200|26300)(?:\.\d+)?$/.exec(v);
  if(!match){piInsightNote(result,"Enter a numeric build for 24H2, 25H2 or 26H2. Other build families are not covered here.");return;}
  const version={"26100":"24H2","26200":"25H2","26300":"26H2"}[match[1]];
  add(result,"p","",version+" build family; edition, eligibility and servicing path must be independently confirmed.");
  if(!v.includes(".")){piInsightNote(result,"Enter the full revision after the decimal to match collected records.");return;}
  const matches=records.filter(r=>r.build===v&&r.product==="Windows 11"&&["Quality update","Hotpatch","Out-of-band"].includes(r.category)).sort((a,b)=>piInsightDate(a).localeCompare(piInsightDate(b)));
  if(!matches.length){piInsightNote(result,"No matching release records in the selected snapshot. This does not establish that the build is unsupported or missing.");return;}
  piInsightRows(result,"Matching Windows release builds",["Date","KB","Servicing path / type","Restart evidence"],matches.map(r=>[
   dateOnly(piInsightDate(r)),cell=>piInsightSource(cell,r,snapshot),[r.servicing_path,r.update_type||r.category].filter(Boolean).join(" · "),r.restart||"Not reported — check KB"
  ]));
  piInsightNote(result,"Multiple source records may describe the same update or different packages. Matching the revision does not establish supersedence or restart completion.");
 };
 input.addEventListener("input",render);render();
 const model=dashboardSection(parent,"Monthly Windows servicing model","Use the release cycle to interpret the chronological build table above. The exact deployment decision always belongs to the product-specific KB.");
 piInsightRows(model,"Windows update release cycle",["Release type","Typical schedule","What it means","Restart expectation"],[
  ["Monthly security (B)","Second Tuesday","Cumulative security and nonsecurity fixes","Normally required; check KB"],
  ["Optional nonsecurity preview","Fourth week, when published","Preview fixes before next cumulative security release","Check KB"],
  ["Out-of-band (OOB)","As needed","Unscheduled update addressing an urgent issue; scope can vary","Check specific KB"],
  ["Hotpatch baseline","Quarterly baseline cadence","Cumulative baseline for eligible hotpatch devices","Typically required; verify KB"],
  ["Hotpatch security","Between baselines","Security fixes for eligible devices; distinct servicing path","Normally not required; verify KB"],
  ["Feature update","Typically annual","Moves devices to another Windows version; enablement packages may apply","Check official prerequisites"]
 ]);
 piInsightRefs(model,[["Windows release cycle",piRefs.winRelease],["Intune Windows hotpatch configuration",piRefs.hotpatch]]);
 piInsightChecklist(model,"Study checklist: Can a device use the hotpatch path?",[
  "Identify the Windows version, servicing build and edition; confirm support lifecycle.",
  "Check Microsoft’s current hotpatch licensing, architecture and security prerequisites, including VBS requirements.",
  "Verify latest applicable baseline and hotpatch-enabled policy; check enrollment and eligibility.",
  "Confirm whether the KB applies to standard, hotpatch or standalone servicing. Do not replace one with another merely because its build appears higher.",
  "For manual Catalog deployment beginning with version 24H2, check checkpoint cumulative update prerequisites. Windows Update and WSUS handle applicable checkpoints automatically.",
  "Read the KB for restart and known issue guidance, and verify installation evidence separately."
 ]);
}
function piInsightOffice(parent,records,snapshot){
 const section=dashboardSection(parent,"Office release progression by channel","Compare release dates within the same channel and version. Microsoft 365 Apps channel builds are not interchangeable with Windows OS builds or Office LTSC packages.");
 const history=records.filter(r=>r.source_id==="office-history"&&r.category==="Office update");
 const month=piInsightMonth(snapshot);
 const groups=[...new Set(history.map(r=>r.channel||"Channel not reported"))].sort();
 const wrap=add(add(section,"div","filter-form"),"label","filter-label search");add(wrap,"span","","Filter channel");const select=add(wrap,"select");add(select,"option","","All channels").value="";
 groups.forEach(ch=>add(select,"option","",ch).value=ch);
 const result=add(section,"div");result.setAttribute("aria-live","polite");
 function render(){
  clear(result);
  const rows=history.filter(r=>piInsightDate(r).startsWith(month)&&(!select.value||select.value===(r.channel||"Channel not reported"))).sort((a,b)=>piInsightDate(a).localeCompare(piInsightDate(b))||txt(a.channel).localeCompare(txt(b.channel))||txt(a.version).localeCompare(txt(b.version)));
  if(!rows.length){piInsightNote(result,"No matching channel releases captured for this snapshot month.");return;}
  piInsightRows(result,"Office monthly channel history",["Released (oldest first)","Channel","Version","Build","Release notes"],rows.map(r=>[
   dateOnly(piInsightDate(r)),r.channel,r.version,r.build,cell=>piInsightSource(cell,r,snapshot)
  ]));
 }
 select.addEventListener("change",render);render();
 piInsightRefs(section,[["Microsoft 365 Apps update history",piRefs.officeHistory],["Channel model and servicing policies",piRefs.officeChannel],["How Office updates are delivered",piRefs.officeProcess]]);
 const evidence=dashboardSection(parent,"Office evidence map","A channel build, vulnerability notice and application fix are separate kinds of evidence. Do not assume every release fixes every known issue.");
 piInsightRows(evidence,"Office source types",["Evidence","What to establish","Official source"],[
  ["Channel release notes","Version, build, date, feature and fixed issue descriptions",["Channel history",piRefs.officeHistory]],
  ["Security update listing","Products and security releases, not all feature or bug fixes",["Microsoft 365 Apps security updates",piRefs.officeSecurity]],
  ["MSRC advisory","CVE, severity, affected product, applicable remediation",["Security Update Guide",piRefs.msrc]],
  ["Office app known issues","Symptoms, status, workaround or fix; confirm actual affected/fixed build",["Check release notes",piRefs.officeHistory]],
  ["Office LTSC and retail","Different servicing and build history; follow exact edition",["Office 2024 history",piRefs.office2024]]
 ]);
 piInsightNote(evidence,"Daily source checks include Office 2024 and 2021 retail/LTSC build histories and Microsoft 365 Apps channel-specific fixed issue notes. A matching build does not prove a fix applies to a different edition. Complete historical fix coverage is not guaranteed; consult the official sources.");
 piInsightOfficeHistories(parent,records,snapshot);
 piInsightRefs(evidence,[["Office LTSC 2024 servicing",piRefs.officeLtsc],["Office 2024 update history",piRefs.office2024],["Office 2021 update history",piRefs.office2021]]);
 piInsightChecklist(evidence,"Study checklist: Identify an Office update correctly",[
  "In the app's Account / About information, record the edition, selected channel, version and build.",
  "Separate Microsoft 365 Apps Click-to-Run update servicing from Windows cumulative OS updates and Office LTSC release histories.",
  "Locate the exact channel and version in the official release notes; compare builds only in their valid channel/version context.",
  "Read the security list and MSRC advisory for actual affected products and remediation.",
  "Read app-specific fixes and known issues; verify actual affected and fixed build if published, and follow restart or application-closure guidance."
 ]);
}
function piInsightDotnet(parent,records,snapshot){
 const section=dashboardSection(parent,".NET servicing: runtime, SDK and Framework","An OS build does not tell you which modern .NET runtimes or SDKs are installed. .NET Framework is a separate Windows component with its own cumulative updates.");
 piInsightRows(section,"Distinguish .NET components",["Component","What it does","How updates are tracked"],[
  ["Modern .NET runtime","Runs applications targeting compatible framework-dependent runtimes","Runtime release and active support branch; installation and app dependency matter"],
  ["Modern .NET SDK","Tools used to build applications; SDK versions differ from runtime versions","SDK release metadata; side-by-side versions can exist"],
  [".NET Framework","Windows component used by many older Windows applications","Applicable Windows/Framework cumulative KB and component version"]
 ]);
 const runtimes=records.filter(r=>r.source_id==="dotnet").sort((a,b)=>piInsightDate(a).localeCompare(piInsightDate(b))||txt(a.version).localeCompare(txt(b.version)));
 if(runtimes.length){
  add(section,"h4","","Captured runtime and SDK metadata");
  piInsightRows(section,"Captured .NET runtime and SDK versions",["Branch","Runtime","SDK (metadata)","Support phase","Security flag","Released"],runtimes.map(r=>[
   r.version,r.build,/\bSDK ([\d.]+(?:-[\w.-]+)?)/i.exec(txt(r.summary))?.[1]?.replace(/\.$/,"")||"Not reported",/support phase ([^.;]+)/i.exec(txt(r.summary))?.[1]||"Not reported",
   r.security===true?"Yes":r.security===false?"No":"Not reported",cell=>{add(cell,"div","",dateOnly(piInsightDate(r)));piInsightSource(cell,r,snapshot);}
  ]));
 }else piInsightNote(section,"No runtime records are captured in this snapshot.");
 piInsightNote(section,"The displayed SDK is reported by release metadata, not proof of the SDK installed or required by an application. Self-contained applications may bundle .NET and require an application-specific update.");
 piInsightRefs(section,[["Modern .NET support policy",piRefs.dotnetPolicy],["Detect installed SDKs and runtimes",piRefs.dotnetInstalled],[".NET Framework versions and dependencies",piRefs.frameworkVersions]]);
 piInsightFrameworkHistory(parent,records,snapshot);
 const fw=dashboardSection(parent,".NET Framework December KBs — study reference","A Framework advisory lists a vulnerability; a cumulative update KB describes the actual package. Compare the dated study examples with the separate automated package collection above.");
 piInsightNote(fw,"These December 8, 2026 examples were checked in Microsoft Support on "+piReferenceChecked+". They are static learning references, not daily-collected records, and may be newer than a historical snapshot.");
 piInsightRows(fw,"Framework cumulative update KB examples",["OS versions","Framework components","Microsoft package","Restart"],[
  ["Windows 11 24H2 / 25H2","3.5 and 4.8.1",["KB5137282","https://support.microsoft.com/en-us/servicing/dotnetframework/windows-11/25h2/december-8-2026-5137282"],"Required if affected files are in use"],
  ["Windows 11 26H2","3.5 and 4.8.1",["KB5137299","https://support.microsoft.com/en-us/servicing/dotnetframework/windows-11/26h2/december-8-2026-5137299"],"Required if affected files are in use"]
 ]);
 piInsightRefs(fw,[["Identify installed .NET Framework",piRefs.frameworkInstalled],["Identify installed Framework updates",piRefs.frameworkKb]]);
 piInsightChecklist(fw,"Study checklist: Verify runtime and Framework separately",[
  "Use dotnet --list-runtimes and dotnet --list-sdks to list modern .NET installations visible to that dotnet executable; architecture and bundled app runtimes may differ.",
  "Identify the application’s target framework and whether it is framework-dependent or self-contained.",
  "Use Microsoft's .NET Framework detection guidance (including the registry Release value for 4.5+) to identify the component. The component version is not a complete KB patch inventory.",
  "Check Windows update history and the applicable Framework KBs for installation evidence, then verify exact OS version and prerequisites.",
  "Compare each installed component with its applicable support policy and security advisory. Check KB-specific restart guidance rather than guessing from the Windows update schedule."
 ]);
}
function piInsightCves(parent,records,snapshot){
 const section=dashboardSection(parent,"CVE research & severity","Count distinct CVE identifiers in captured MSRC records, scoped by product and version. This is a research index, not a count of devices exposed or vulnerable.");
 const advisories=records.filter(r=>r.source_id==="msrc"&&r.category==="Security advisory");
 const visibleMonths=[...new Set(advisories.map(r=>piInsightDate(r).slice(0,7)).filter(m=>/^\d{4}-\d{2}$/.test(m)))].sort().reverse();
 const month=piInsightMonth(snapshot);
 if(month&&!visibleMonths.includes(month))visibleMonths.unshift(month);
 const chooser=add(add(section,"div","filter-form"),"label","filter-label");add(chooser,"span","","Advisory release month");
 const select=add(chooser,"select");visibleMonths.forEach(m=>add(select,"option","",monthName(m)).value=m);
 if(month)select.value=month;
 const summary=add(section,"div");summary.setAttribute("aria-live","polite");
 function render(){
  clear(summary);
  const current=advisories.filter(r=>piInsightDate(r).startsWith(select.value));
  const buckets=new Map(),levels=["Critical","Important","Moderate","Low","Other / not reported"];
  for(const r of current){
   const product=[r.product,r.version].filter(Boolean).join(" ");
   const severity=levels.includes(r.severity)?r.severity:levels[4];
   if(!buckets.has(product))buckets.set(product,{all:new Set(),per:new Map(),retained:false});
   const bucket=buckets.get(product);
   if(!bucket.per.has(severity))bucket.per.set(severity,new Set());
   for(const raw of array(r.cves)){
    const cve=txt(raw).trim().toUpperCase();
    if(!/^CVE-\d{4}-\d{4,}$/.test(cve))continue;
    bucket.per.get(severity).add(cve);bucket.all.add(cve);
   }
   if(r.observed_in_latest===false||(r.source_status&&r.source_status!=="ok")||sourceMap(snapshot).get(r.source_id)?.status!=="ok")bucket.retained=true;
  }
  if(!buckets.size){piInsightNote(summary,"No advisory records captured for this month. This is not an all-clear.");return;}
  piInsightRows(summary,"Distinct captured CVEs by severity and product",["Product / version",...levels,"Distinct total"],[...buckets.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([p,b])=>[
   cell=>{add(cell,"div","",p);if(b.retained)add(cell,"small","","Includes retained evidence");},
   ...levels.map(level=>String(b.per.get(level)?.size||0)),String(b.all.size)
  ]));
  piInsightNote(summary,"A CVE may appear under several products or severities; totals are deduplicated within each row and must not be added across rows. Zero means no captured matching identifier, not absence of security risk. Severity groups reflect Microsoft’s reported impact, not exploitation likelihood.");
 }
 select.addEventListener("change",render);render();
 const search=piInsightSearch(section,"Find a CVE in this product's captured advisories (all collected months)","CVE-2026-12345");
 const hits=add(section,"div");hits.setAttribute("aria-live","polite");
 search.addEventListener("input",()=>{
  clear(hits);const q=search.value.trim().toUpperCase();
  if(!q)return;
  if(!/^CVE-\d{4}-\d{4,}$/.test(q)){piInsightNote(hits,"Enter a complete CVE identifier.");return;}
  const found=advisories.filter(r=>array(r.cves).some(c=>txt(c).toUpperCase()===q)).sort((a,b)=>piInsightDate(a).localeCompare(piInsightDate(b)));
  if(found.length)piInsightRows(hits,"CVE matching advisory groups",["Product / version","Severity","Released","Last updated"],found.map(r=>[
   [r.product,r.version].filter(Boolean).join(" "),r.severity,dateOnly(piInsightDate(r)),cell=>{add(cell,"div","",dateOnly(txt(r.updated_at).slice(0,10)));piInsightSource(cell,r,snapshot);}
  ]));else piInsightNote(hits,"Not represented in this product's captured advisories. Verify with MSRC directly.");
  for(const r of found.filter(r=>r.detail_selection)){const d=add(hits,"details","record-details");add(d,"summary","","Individual details · "+r.product+" "+txt(r.version));piRenderCveDetail(d,r,snapshot);}
  link(hits,"Read "+q+" in Security Update Guide","https://msrc.microsoft.com/update-guide/vulnerability/"+q);
 });
 piInsightIndividualCves(parent,advisories,snapshot);
 piInsightRefs(section,[["Microsoft Security Update Guide",piRefs.msrc],["Microsoft severity ratings",piRefs.severity],["Microsoft Exploitability Index",piRefs.exploitation]]);
 piInsightChecklist(section,"Study checklist: Prioritize a vulnerability",[
  "Confirm the affected product, version and applicable component in MSRC; record the CVE and its current revision.",
  "Read severity, exploitation detection and exploitability separately. Selected individual details include Microsoft reported exploitation and exploitability when available; other CVEs remain searchable in the index.",
  "Find the applicable update KB or product release, mitigation, prerequisites and restart guidance. Do not infer remediation from a severity count.",
  "Only after comparing with actual inventory and installation evidence can an enterprise assess exposure or compliance."
 ]);
}
function piRenderProductInsights(parent,productId,records,snapshot){
 const rs=array(records);
 if(productId==="windows")piInsightWindows(parent,rs,snapshot);
 if(productId==="office")piInsightOffice(parent,rs,snapshot);
 if(productId==="dotnet")piInsightDotnet(parent,rs,snapshot);
 piInsightCves(parent,rs,snapshot);
}

// Additional source-specific product research. Empty/failed sources are never an all-clear.
function piInsightFeedStatus(parent,snapshot,ids){
 const map=sourceMap(snapshot),registered=ids.map(id=>map.get(id)).filter(Boolean);
 if(!registered.length){piInsightNote(parent,"This snapshot predates the expanded source collection. Daily automation will populate the new feed after a successful source check.");return;}
 const status=add(parent,"div","filter-form");for(const id of ids){const src=map.get(id);if(!src){pill(status,id+": not registered in this snapshot","caution");continue;}pill(status,src.name+": "+(src.status==="ok"?"checked":"check failed"),src.status==="ok"?"good":"caution");}
 if(registered.some(s=>s.status!=="ok"))piInsightNote(parent,"Some sources failed this run. Retained history may be older; a missing entry is not evidence that a release is absent.");
}
function piInsightOfficeHistories(parent,rs,snapshot){
 const section=dashboardSection(parent,"Office LTSC & retail release history","Automated edition-specific Microsoft build history. It does not imply present support, a security classification or installed state.");
 piInsightFeedStatus(section,snapshot,["office-2024","office-2021"]);
 const history=rs.filter(r=>["office-2024","office-2021"].includes(r.source_id)&&r.category==="Office update");
 const f=add(section,"div","filter-form"),edition=filterControl(f,"edition","Edition",[...new Set(history.map(r=>r.channel).filter(Boolean))].sort(),"",()=>draw());edition.setAttribute("aria-label","Office edition");
 const months=[...new Set(history.map(r=>piInsightDate(r).slice(0,7)).filter(Boolean))].sort().reverse(),month=filterControl(f,"month","Release month",months,months.includes(piInsightMonth(snapshot))?piInsightMonth(snapshot):months[0],()=>draw());month.setAttribute("aria-label","Office edition release month");
 const results=add(section,"div");results.setAttribute("aria-live","polite");let limit=40;
 function draw(){clear(results);const rows=history.filter(r=>(!edition.value||r.channel===edition.value)&&(!month.value||piInsightDate(r).startsWith(month.value))).sort((a,b)=>piInsightDate(a).localeCompare(piInsightDate(b))||txt(a.channel).localeCompare(txt(b.channel)));if(!rows.length){piInsightNote(results,"No matching edition releases captured. Verify the official history.");return;}piInsightRows(results,"Office perpetual edition history",["Released (oldest first)","Edition","Version","Build","Source"],rows.slice(0,limit).map(r=>[dateOnly(piInsightDate(r)),r.channel,r.version,r.build,c=>piInsightSource(c,r,snapshot)]));if(rows.length>limit){const b=add(results,"button","button","Show more edition builds ("+(rows.length-limit)+")");b.type="button";b.addEventListener("click",()=>{const previous=limit;limit+=40;draw();focusLocation(results.querySelectorAll("tbody>tr")[previous]?.firstElementChild||results.querySelector(".matrix-wrap"));notify(Math.min(limit,rows.length)+" edition builds shown.");});}}
 draw();piInsightRefs(section,[["Office 2024 history",piRefs.office2024],["Office 2021 history",piRefs.office2021],["Office support lifecycle", "https://learn.microsoft.com/en-us/lifecycle/products/"]]);
 const fix=dashboardSection(parent,"Office fixed issues in channel release notes","Specific fixes published by Microsoft for the exact channel/build. These are not open incident alerts or proof of a fix in Office LTSC or retail.");
 piInsightFeedStatus(fix,snapshot,["office-fixes-current","office-fixes-monthly","office-fixes-semiannual"]);
 const fixes=rs.filter(r=>r.category==="Office fixed issue"),filters=add(fix,"div","filter-form");const ch=filterControl(filters,"channel","Channel",[...new Set(fixes.map(r=>r.channel).filter(Boolean))].sort(),"",()=>drawFix());ch.setAttribute("aria-label","Fixed issue channel");const search=piInsightSearch(fix,"Search fixed issue notes","Application, build or symptom");const out=add(fix,"div");out.setAttribute("aria-live","polite");let max=25;
 function drawFix(){clear(out);const term=search.value.trim().toLowerCase(),rows=fixes.filter(r=>(!ch.value||r.channel===ch.value)&&(!term||[r.title,r.build,r.version,r.office_app,r.channel].map(txt).join(" ").toLowerCase().includes(term))).sort((a,b)=>piInsightDate(b).localeCompare(piInsightDate(a)));if(!rows.length){piInsightNote(out,"No matching specific fixed-issue notes captured. Generic release notes and uncollected entries are not represented.");return;}piInsightRows(out,"Office fixed issue source evidence",["Date","Channel / application","Build","Reported fix","Source"],rows.slice(0,max).map(r=>[dateOnly(piInsightDate(r)),[r.channel,r.office_app].filter(Boolean).join(" · "),r.build,r.title,c=>piInsightSource(c,r,snapshot)]));if(rows.length>max){const b=add(out,"button","button","Show more fixed issues");b.type="button";b.addEventListener("click",()=>{const previous=max;max+=25;drawFix();focusLocation(out.querySelectorAll("tbody>tr")[previous]?.firstElementChild||out.querySelector(".matrix-wrap"));notify(Math.min(max,rows.length)+" fixed issues shown.");});}}
 search.addEventListener("input",drawFix);drawFix();
}
function piInsightFrameworkHistory(parent,rs,snapshot){
 const section=dashboardSection(parent,"Automated .NET Framework cumulative package history","Microsoft Update Catalog package records by Windows version, with release dates verified by matching Microsoft Support KBs or Microsoft Learn release tables, and restart details where available. Catalog Last Updated is not the release date.");
 piInsightFeedStatus(section,snapshot,["framework-24h2","framework-25h2","framework-26h2"]);
 const rows=rs.filter(r=>r.category==="Framework cumulative update"&&r.product===".NET Framework"),f=add(section,"div","filter-form");
 const version=filterControl(f,"version","Windows version",[...new Set(rows.map(r=>r.version).filter(Boolean))].sort(),"",()=>draw());version.setAttribute("aria-label","Framework Windows version");
 const months=[...new Set(rows.map(r=>r.reported_month||piInsightDate(r).slice(0,7)).filter(Boolean))].sort().reverse(),month=filterControl(f,"month","Package month",months,months.includes(piInsightMonth(snapshot))?piInsightMonth(snapshot):months[0],()=>draw());month.setAttribute("aria-label","Framework package month");const result=add(section,"div");result.setAttribute("aria-live","polite");
 function draw(){clear(result);const data=rows.filter(r=>(!version.value||r.version===version.value)&&(!month.value||(r.reported_month||piInsightDate(r).slice(0,7))===month.value)).sort((a,b)=>(a.released_at||a.updated_at||"").localeCompare(b.released_at||b.updated_at||"")||txt(a.version).localeCompare(txt(b.version)));if(!data.length){piInsightNote(result,"No matching captured Framework packages. The absence of a row does not establish that no update exists.");return;}piInsightRows(result,"Framework cumulative package history",["Windows version","KB / package type","Components / architecture","Confirmed release date","Catalog last updated","Restart / evidence"],data.map(r=>[r.version,c=>{piInsightSource(c,r,snapshot);add(c,"small","",r.update_type);},[r.framework_versions,r.architecture].filter(Boolean).join(" · "),r.released_at?dateOnly(r.released_at):"Not confirmed",dateOnly(r.catalog_last_updated||r.updated_at),c=>{add(c,"div","",r.restart||"Check KB");add(c,"small","",r.detail_status||"Details not reported");dashboardRecordDetails(c,r,"Package & evidence");}]));}
 draw();piInsightRefs(section,[[".NET Framework official release notes", "https://learn.microsoft.com/en-us/dotnet/framework/release-notes/release-notes"],["Microsoft Update Catalog", "https://www.catalog.update.microsoft.com/"]]);
}
function piRenderCveDetail(parent,r,snapshot){
 add(parent,"h4","",r.title);piInsightNote(parent,[r.detail_selection,r.detail_document?"MSRC CVRF document "+r.detail_document:"",r.observed_in_latest===false||sourceMap(snapshot).get(r.source_id)?.status!=="ok"?"Retained or unverified this run":""].filter(Boolean).join(" · "));
 const ex=array(r.exploitation);if(ex.length)piInsightRows(parent,"Microsoft exploitation evidence",["Scope","Reported exploitation","Public disclosure","Latest release likelihood","Older release likelihood"],ex.map(x=>[[x.scope,txt(x.products)].filter(Boolean).join(" · "),x.exploited,x.publicly_disclosed,x.latest_software_release,x.older_software_release]));else piInsightNote(parent,"No exploitation status captured for this individual record; unknown is not No.");
 piInsightNote(parent,"Reported exploitation, public disclosure and exploitability likelihood are distinct. Do not infer any one from another or from severity/CVSS.");
 const products=array(r.affected_products);if(products.length){const d=add(parent,"details","record-details");add(d,"summary","","Microsoft listed products ("+products.length+")");piInsightRows(d,"Source product associations",["Product","Provider status codes (uninterpreted)"],products.map(x=>[x.name,txt(x.status_codes)]));}
 const scores=array(r.cvss_scores);if(scores.length){const d=add(parent,"details","record-details");add(d,"summary","","CVSS scores and vectors");piInsightRows(d,"Source CVSS scores",["Scope / products","Base score","Temporal score","Vector"],scores.map(x=>[[x.scope,txt(x.products)].filter(Boolean).join(" · "),x.base_score,x.temporal_score,x.vector]));}
 const rem=array(r.msrc_remediations);if(rem.length){const d=add(parent,"details","record-details");add(d,"summary","","Product-scoped remediation & references ("+rem.length+")");piInsightRows(d,"MSRC product remediation evidence",["Scope / products","Reference type","KB or description","Fixed build / provider text","Restart / type","Official link"],rem.map(x=>[[x.scope,txt(x.products)].filter(Boolean).join(" · "),x.type_code===2?"MSRC KB remediation":"MSRC reference type "+txt(x.type_code),x.kb||x.description,x.build||x.fixed_build_text|| (x.build_reference?"See linked reference":""),[x.restart,x.update_type].filter(Boolean).join(" · "),c=>{if(x.url)link(c,"MSRC reference",x.url);if(x.build_reference){add(c,"span",""," ");link(c,"Build reference",x.build_reference);}if(!x.url&&!x.build_reference)add(c,"span","","Not reported");}]));}
 const rev=array(r.revision_history);if(rev.length){const d=add(parent,"details","record-details");add(d,"summary","","Source revision history ("+rev.length+" of "+(r.revision_count||rev.length)+")");piInsightRows(d,"MSRC revision history",["Date","Revision","Source description"],rev.map(x=>[dateOnly(x.date),x.number,x.description]));}
 link(parent,"Read individual Microsoft advisory ↗",r.url,"button small");
}
function piInsightIndividualCves(parent,advisories,snapshot){
 const section=dashboardSection(parent,"Individual CVE intelligence","The daily MSRC collector preserves the scoped advisory index and selects up to 96 product-specific advisory detail records per collection, prioritizing reported exploitation, disclosure, severity and product coverage. Older details remain searchable but may be retained.");
 const rs=advisories.filter(r=>r.detail_selection).sort((a,b)=>Number(array(b.exploitation).some(x=>x.exploited==="Yes"))-Number(array(a.exploitation).some(x=>x.exploited==="Yes"))||txt(b.updated_at).localeCompare(txt(a.updated_at))||txt(a.title).localeCompare(txt(b.title)));
 if(!rs.length){piInsightNote(section,"No expanded individual details have been collected in this snapshot. Use the CVE index and individual Microsoft advisory links.");return;}
 const search=piInsightSearch(section,"Search individual advisory details","CVE, product, exploitation or KB");const label=add(section,"label","filter-label","Choose a captured detail");const select=add(label,"select");select.setAttribute("aria-label","Choose a captured CVE detail");const count=add(section,"p","dashboard-note");const result=add(section,"div");result.setAttribute("aria-live","polite");
 function draw(){clear(result);const r=rs.find(r=>r.id===select.value);if(r)piRenderCveDetail(result,r,snapshot);}
 function options(){const before=select.value;clear(select);const term=search.value.trim().toLowerCase();const found=rs.filter(r=>!term||[r.title,r.product,r.version,r.kb,r.severity,r.detail_selection,...array(r.exploitation).flatMap(x=>[x.exploited,x.latest_software_release,x.publicly_disclosed])].map(txt).join(" ").toLowerCase().includes(term));for(const r of found){const o=add(select,"option","",[r.cves?.[0],r.product,r.version,r.title].filter(Boolean).join(" · "));o.value=r.id;}select.disabled=!found.length;if(found.some(r=>r.id===before))select.value=before;count.textContent=found.length+" matching detailed records of "+rs.length+" retained in this product scope.";draw();}
 search.addEventListener("input",options);select.addEventListener("change",draw);options();
}
