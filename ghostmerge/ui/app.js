"use strict";
const $=id=>document.getElementById(id);
const app=JSON.parse($("state").textContent);
let labN=5,idx=0, tab="Overview", selected=0, filter="all", timer, loading=false;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const paths={
 repo:"M4 19V5q0-2 2-2h14v18H6a2 2 0 0 1 0-4h14M9 7h6",
 branch:"M6 3v12m3 3a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 9q0 8-9 9",
 merge:"M6 9v12M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M6 9q0 9 9 9",
 check:"M5 12l4 4L19 6",cross:"M6 6l12 12M18 6 6 18",
 list:"M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
 down:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
 code:"M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
 guide:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
 box:"M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z",
 play:"M6 4l13 8-13 8Z",arrow:"M4 12h16m-6-6 6 6-6 6",
 shield:"M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6",
 circle:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 8v5m0 3v.1",
 clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
 edit:"M4 7h16M4 17h16M8 4v6M16 14v6",
 spark:"M10 3l2.8 6L19 12l-6.2 2.7L10 21l-2.6-6.3L1 12l6.4-3zM20 2v5m-2.5-2.5h5",
};
const icon=(id,w=16)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="${id==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
const active=()=>app.reports[idx];
const c=()=>active().contract;
const num=n=>esc((n<0?"−":"")+(c().unit==="₹"?"₹":"")+Math.abs(n)+(c().unit&&c().unit!=="₹"?" "+c().unit:""));
const val=v=>v===undefined?"—":v.error?`<span title="${esc(v.error)}">Error</span>`:num(v.value);
const rule=()=>[c().min!=null?"≥ "+num(c().min):"",c().max!=null?"≤ "+num(c().max):""].filter(Boolean).join(" and ");
const paramText=o=>Object.entries(o).map(([k,v])=>esc(k)+"="+esc(JSON.stringify(v))).join(", ");
const colors={pass:"ok",conflict:"bad",prior:"warn",untested:"muted"};
const statuses={pass:"Passed",conflict:"Merge failure",prior:"Prior failure",untested:"Untested"};
const badge=(text,cls)=>`<span class="chip ${cls}">${icon(cls==="ok"?"check":"circle",14)}${text}</span>`;
const nav={"Overview":"box","Test cases":"list","Code changes":"code","Fix verification":"shield","AI lab":"spark"};
const label=r=>r.verdict==="conflict"?badge(r.counts.conflict+" failing "+(r.counts.conflict===1?"case":"cases"),"bad"):
  r.verdict==="clear"?badge("All cases passed","ok"):badge("Incomplete","warn");
function toast(msg){clearTimeout(timer);$("toast").textContent=msg;timer=setTimeout(()=>$("toast").textContent="",4000)}
function openModal(title,html){
 $("modal").innerHTML=`<div class="panelhead"><h2>${title}</h2><button aria-label="Close" onclick="$('dialog').close()">${icon("cross")}</button></div><div class="inner">${html}</div>`;
 $("dialog").showModal();
}
function explain(){
 let r=active();
 openModal("How GhostMerge works",`<h3>1 · Create a trial merge</h3><p>Git combines two branches in a temporary directory. They can edit different files and still break a shared rule. The original branches stay untouched.</p>
 <h3>2 · Define a rule</h3><p>The developer supplies valid inputs and a requirement for <code>${esc(c().target)}</code>. The result must be ${rule()}. This rule is called a contract.</p>
 <h3>3 · Predict which inputs to try first</h3><p>Run each input on the original and both branches. Set aside cases that already fail. A random forest of ${r.trees} decision trees ranks the rest by how the two changes interact near the limit.</p>
 <p>The model learned from ${r.model_rows.toLocaleString("en")} simulated examples. Explore edge cases uses this ranking to try integer midpoints near high-scoring inputs. The score determines test order and is not a calibrated probability. It never sees the merged result before ranking.</p>
 <h3>4 · Check the actual merge</h3><p>A merge failure requires three passes followed by one failure on the exact same input. A clean result covers only the inputs you tested.</p>
 <h3>5 · Test the proposed fix</h3><p>In the examples, a simple rule adds a lower or upper limit to the return value. Rerun the cases and check previously passing outputs for changes. The developer decides whether this is the correct policy.</p>
 <h3>6 · Ask about the report</h3><p>Choose Ask Ghost to explain a case, the suggested fix or the AI lab results. A local classifier recognizes questions and the answers use this report. Chat stays in the browser.</p>
 <button class="primary" onclick="$('dialog').close()">Explore results ${icon("arrow")}</button>`)
}
function render(){
 const r=active();
 $("project").innerHTML=icon("repo",18)+(app.reports.length>1?
 `<select aria-label="Choose repository" id="scenario">${app.reports.map((v,i)=>`<option value="${i}" ${idx===i?"selected":""}>${esc(v.project)}</option>`).join("")}</select>`:`<span>${esc(r.project)}</span>`);
 if($("scenario"))$("scenario").onchange=e=>{idx=Number(e.target.value);selected=0;filter="all";tab="Overview";render()};
 $("setup").innerHTML=icon("repo",16)+'<span class="hide">My project</span>';
 $("setup").title="Run your own project";$("setup").onclick=setup;
 $("guide").innerHTML=icon("guide",17)+'<span class="hide">How it works</span>';
 $("guide").title="How it works";$("guide").onclick=explain;
 $("export").innerHTML=icon("down")+'<span class="hide">Export JSON</span>';$("export").title="Export JSON";$("export").onclick=download;
 $("run").style.display=app.live?"":"none";
 $("run").innerHTML=icon("play",14)+(loading?"Running…":"Run tests");
 $("run").onclick=()=>rerun(null);$("run").disabled=loading;
 if($("scenario"))$("scenario").disabled=loading;
 $("main").innerHTML=`<div class="hero"><div><div class="title"><h1>Merge analysis</h1>${label(r)}</div>
 <div class="row meta"><span class="mono">${esc(r.language||"python")} · ${esc(c().target.replace(":", "."))}()</span><b>·</b><span>${r.tested} of ${r.candidates} inputs tested</span>${r.generated?`<span class="purple">+${r.generated} AI-guided inputs</span>`:""}<b>·</b><span>${r.seconds.toFixed(2)}s</span></div></div>
 <div class="actions"><button class="askButton" id="askGhost" aria-controls="ghostChat" aria-expanded="false">${icon("spark",16)} Ask Ghost</button> ${r.verification&&tab!=="Fix verification"?`<button class="border" data-tab="Fix verification">${icon("shield")} Review fix ${icon("arrow",14)}</button>`:""}</div></div>
 <nav class="tabs" aria-label="Report views">${Object.entries(nav).map(([title,i])=>`<button data-tab="${title}" class="${title===tab?"active":""}">${icon(i)}${title} ${title==="Test cases"?'<span class="count">'+r.candidates+'</span>':""}</button>`).join("")}</nav>
 <div id="view">${tab==="Overview"?overview(r):tab==="Test cases"?tests(r):tab==="Code changes"?changes(r):tab==="AI lab"?lab(r):fix(r)}</div>
 <div class="bottom"><span class="row">${icon("spark",14)} Random forest · ${r.trees} trees · Runs offline</span>
 <span>${app.live?"Local workspace":"Saved report"} &nbsp; / &nbsp; GhostMerge 1.1</span></div>`;
 $("askGhost").onclick=()=>globalThis.ghostPanel?.toggle();
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;filter="all";render()});
 if($("budget"))$("budget").oninput=e=>{
  labN=Number(e.target.value);
  $("budgetValue").textContent=String(labN);
  const temp=document.createElement("div");temp.innerHTML=lab(r);
  $("compare").innerHTML=temp.querySelector("#compare").innerHTML;
  globalThis.ghostPanel?.sync();
 };
 globalThis.ghostPanel?.sync();
 if($("filter"))$("filter").onchange=e=>{filter=e.target.value;render()};
}
function node(r,row,key,name,tone){
 const v=row[key],broken=row.failed.includes(key),flag=v?(broken?"bad":"ok"):"muted";
 return `<div class="node ${key} ${broken?'problem':key==='merged'&&v?'success':''}">
 ${key!=="base"?`<i class="pin before ${key==='merged'?flag:tone}"></i>`:""}
 <div class="nodehead ${broken?'bad':tone}">${icon(key==="merged"?"merge":"branch",16)}<span title="${esc(name)}">${esc(name)}</span><i class="mark ${flag}">${v?icon(broken?"cross":"check",16):""}</i></div>
 <div class="value ${key==="merged"||broken?flag:""}">${val(v)}</div>
 <div class="foot">${esc(r.ids[key].slice(0,7))} &nbsp;·&nbsp; ${key==="base"?"Base":key==="merged"?"Trial merge":key==="left"?"Branch A":"Branch B"}</div>
 ${key!=="merged"?`<i class="pin after ${tone}"></i>`:""}</div>`
}
function overview(r){
 const x=r.rows[selected], fail=x.status==="conflict", passed=x.status==="pass";
 const after=fail?"#fa828b":passed?"#68d6ae":"#666877";
 let story=fail?"The original code and each branch pass separately. Together, the changes violate the rule.":passed?"All four versions pass for this input. Check other inputs to see how these changes interact.":x.status==="prior"?"At least one earlier version failed. GhostMerge cannot attribute this failure to the merge.":"This input was outside your merge test budget.";
 let math="";
 if((fail||passed)&&r.scenario&&x.merged&&!x.merged.error){
    let b=x.base.value,l=x.left.value-b,d=x.right.value-b;
    let delta=z=>(z<0?" − ":" + ")+num(Math.abs(z));
    math=`<div class="expression">${num(b)}${delta(l)}${delta(d)} = <strong class="${colors[x.status]}">${val(x.merged)}</strong></div>`;
    if(fail)story=esc(app.examples[r.scenario].summary);
 }
 const details=x.failed.filter(k=>x[k]?.error).map(k=>`<p><code>${k}: ${esc(x[k].error)}</code></p>`).join("");
 return `${edges(r)}<section class="panel">
 <div class="panelhead"><div class="row"><h2>Execution trace</h2><button class="selected" onclick="choose()">Case #${String(x.id).padStart(3,"0")} &nbsp;⌄</button></div>
 <div class="row sm muted">Required result <span class="tag">${rule()}</span></div></div>
 <div class="stage"><div class="flow"><svg class="wires" viewBox="0 0 1000 252" preserveAspectRatio="none" aria-hidden="true">
 <path d="M200 126H279C319 126 308 55 355 55H440" stroke="#9e82ea" fill="none" stroke-width="2"/>
 <path d="M200 126H279C319 126 308 197 355 197H440" stroke="#629dd4" fill="none" stroke-width="2"/>
 <path d="M590 55H645C692 55 681 126 721 126H810M590 197H645C692 197 681 126 721 126" stroke="${after}" stroke-width="2" fill="none"/>
 </svg>
 ${node(r,x,"base","Common base","muted")}
 ${node(r,x,"left",r.refs.left,"purple")}
 ${node(r,x,"right",r.refs.right,"blue")}
 ${node(r,x,"merged","Merged result",fail?"bad":passed?"ok":"muted")}
 </div></div>
 <div class="panelbottom"><div class="choice"><span class="muted sm">Input</span>
 ${Object.entries(x.args).map(([k,v])=>`<span class="tag">${esc(k)}<span class="muted"> = </span><span class="purple">${esc(JSON.stringify(v))}</span></span>`).join("")}</div>
 <div class="row">${app.live&&(r.scenario||r.allowExplore)?`<button class="plain" onclick="rerun(null,false,true)">Find boundary</button><span class="sep"></span><button class="plain" onclick="rerun(null,true)">${icon("spark")} Explore edge cases</button><span class="sep"></span>`:""}<button class="plain" onclick="choose()">${icon("edit")} ${r.scenario?"Change input":"Choose case"}</button></div></div></section>
 <div class="cards"><section class="panel inner">
 <div class="row spaced"><h2>${fail?"Why it failed":passed?"Why it passed":"Why it was skipped"}</h2>
 <button class="plain" onclick="explain()">${x.score!=null?icon("spark")+" AI rank score "+x.score.toFixed(2):"View logic"}</button></div>
 <p>${story}</p>${math}${details}
 </section><section class="panel inner"><div class="row spaced"><h2>Test summary</h2><button class="plain" data-tab="Test cases">All cases ${icon("arrow",14)}</button></div>
 <div class="stat" style="margin-top:9px">${r.counts.pass}<span class="muted" style="font-size:15px;font-weight:400"> / ${r.candidates} passed</span></div>
 <div class="meter">${Object.entries({pass:"mint",conflict:"red",prior:"gold",untested:"dim"}).map(([k,col])=>r.counts[k]?`<i style="flex:${r.counts[k]};background:var(--${col})"></i>`:"").join("")}</div>
 <div class="metric">${Object.keys(statuses).map(k=>r.counts[k]?`<span><i class="dot ${colors[k]}"></i>${r.counts[k]} ${statuses[k].toLowerCase()}${k==="conflict"&&r.counts[k]>1?"s":""}</span>`:"").join("")}</div>
 </section></div>`;
}
function showRow(i){
 selected=i;tab="Overview";render();window.scrollTo(0,0);
}
function tests(r){
 const keys=["base","left","right","merged",...(r.verification?["fixed"]:[])];
 return `<section class="panel"><div class="panelhead"><h2>All inputs</h2>
 <select aria-label="Filter test cases" id="filter">${Object.entries({all:"All results",...statuses}).map(([k,n])=>`<option value="${k}" ${filter===k?"selected":""}>${n} (${k==="all"?r.rows.length:r.counts[k]})</option>`).join("")}</select></div>
 <div class="tablebox"><table><thead><tr><th>Case</th><th>Input</th><th>AI score</th><th>Base</th><th>A</th><th>B</th><th>Merge</th>${r.verification?"<th>Fix</th>":""}<th>Result</th></tr></thead>
 <tbody>${r.rows.map((row,i)=>filter==="all"||row.status===filter?`<tr onclick="showRow(${i})"><td><button class="plain">#${row.id}</button></td>
 <td>${paramText(row.args)} ${row.generated?'<span class="purple">✦ New</span>':""}</td><td>${row.score?.toFixed(3)??"—"}</td>
 ${keys.map(k=>`<td class="${row.failed.includes(k)?"bad":""}">${val(row[k])}</td>`).join("")}
 <td class="${colors[row.status]}">${statuses[row.status]}</td></tr>`:"").join("")}</tbody></table></div>
 <div class="panelbottom"><span class="muted sm">Select any case to inspect the four results. Scores determine test order. Rows are grouped by outcome.</span></div></section>`;
}
function diff(s){
 return '<pre>'+s.split("\n").map(line=>`<span class="${line.startsWith("+++")||line.startsWith("---")?"muted":line.startsWith("+")?"ins":line.startsWith("-")?"del":line.startsWith("@@")?"purple":""}">${esc(line)}</span>`).join("")+"</pre>"
}
function changes(r){
 return `<div class="stack">
 <div class="changes">${["left","right"].map((k,i)=>`<section class="panel"><div class="panelhead"><h2 class="${i?"blue":"purple"}">${icon("branch")} ${esc(r.refs[k])}</h2><span class="muted mono">${r.ids[k].slice(0,7)}</span></div>${diff(r.diffs[k]||"No source changes")}</section>`).join("")}</div>
 <section class="panel"><div class="panelhead"><h2>Call graph</h2><span class="muted sm">${r.language==="python"?"Static analysis of the merged Python code":"Call graph available for Python targets"}</span></div>
 ${r.graph.map(node=>`<div class="codehead"><strong class="mono">${esc(node.name)}()</strong><span class="muted sm">${esc(node.file)} · line ${node.line}</span>
 <span class="grow"></span>${node.changed.map(k=>`<span class="tag ${k==="left"?"purple":"blue"}">${esc(r.refs[k])}</span>`).join("")}
 </div><pre>${esc(node.code)}</pre>${node.calls.length?`<div class="inner mono sm">Calls &nbsp; ${node.calls.map(v=>`<span class="tag">${esc(v)}()</span>`).join(" ")}</div>`:""}`).join("")||'<p class="inner">Review the file diffs above. Direct Python calls appear here when resolvable.</p>'}</section></div>`
}
function fix(r){
 const v=r.verification;
 if(!v)return `<section class="panel inner"><h2>${r.verdict==="clear"?"No merge failures in this run":"No proposed fix tested"}</h2><p>${r.verdict==="clear"?"Every tested input met the contract.":"For your own project, use --fix-ref to check a candidate branch against the same inputs."}</p><button class="plain" data-tab="Test cases">Inspect inputs ${icon("arrow")}</button></section>`;
 return `<div class="stack"><section class="panel inner"><div class="row spaced"><h2>Candidate fix</h2>${v.verified?badge("Verified on tested inputs","ok"):badge("Needs work","bad")}</div>
 <p>${v.ref?"Testing a separate revision, "+esc(v.ref)+".":"A rule-based change limits the output to the allowed range in a temporary copy. Review the business rule before adopting it."} The original branches remain unchanged.</p>
 <div class="changes"><div class="info"><strong class="ok">${v.repaired} / ${r.counts.conflict}</strong> &nbsp; failing inputs repaired</div><div class="info"><strong class="purple">${v.preserved} / ${r.counts.pass}</strong> &nbsp; passing results preserved</div></div></section>
 ${v.patch?`<section class="panel"><div class="panelhead"><h2>Proposed change</h2><button class="plain" onclick="saveFile('candidate.diff',active().verification.patch,'text/plain')">${icon("down")} Save diff</button></div>${diff(v.patch)}</section>`:""}
 <section class="panel"><div class="panelhead"><h2>Previously failing cases</h2><button class="plain" data-tab="Test cases">All cases ${icon("arrow")}</button></div>
 <div class="tablebox"><table><thead><tr><th>Inputs</th><th>Before</th><th>After</th></tr></thead><tbody>${r.rows.filter(x=>x.status==="conflict").map(x=>`<tr><td>${paramText(x.args)}</td><td class="bad">${val(x.merged)}</td><td class="${x.failed.includes("fixed")?"bad":"ok"}">${val(x.fixed)}</td></tr>`).join("")}</tbody></table></div></section></div>`;
}
function choose(){
 let r=active(),x=r.rows[selected];
 if(!r.scenario){
  tab="Test cases";render();return;
 }
 openModal("Change input",`<p>${esc(app.examples[r.scenario].rule)}</p><form id="form" class="stack">
 ${Object.entries(x.args).map(([k,v],i)=>`<label for="in${i}"><code>${esc(k)}</code>${typeof v==="boolean"?`<input id="in${i}" type="checkbox" ${v?"checked":""}>`:app.live?`<input id="in${i}" type="number" min="0" max="1000000" step="1" required value="${v}">`:`<select id="in${i}">${[...new Set(r.rows.map(y=>y.args[k]))].sort((a,b)=>a-b).map(n=>`<option ${n===v?"selected":""}>${n}</option>`).join("")}</select>`}</label>`).join("")}
 <p class="sm">${app.live?"A new amount runs the local analysis again.":"This offline report lets you explore the inputs already tested."}</p><button type="submit" class="primary">Inspect result ${icon("arrow")}</button></form>`);
 $("form").onsubmit=e=>{
   e.preventDefault();
   const args={};
   Object.keys(x.args).forEach((k,i)=>{const el=$("in"+i);args[k]=el.type==="checkbox"?el.checked:Number(el.value)});
   const i=r.rows.findIndex(v=>Object.keys(args).every(k=>args[k]===v.args[k]));
   $("dialog").close();
   if(i>=0)showRow(i);else if(app.live)rerun(args);else toast("Input not recorded. Choose an existing case.");
 };
}
async function rerun(custom,explore=false,search=false){
 if(loading)return;
 loading=true;render();
 try{
   const resp=await fetch("/run",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({scenario:active().workspace?"__workspace__":active().scenario,custom,explore,search})});
   const result=await resp.json();
   if(!resp.ok)throw new Error(result.error||"Unable to run the tests.");
   app.reports[idx]=result;selected=custom?result.rows.findIndex(x=>Object.keys(custom).every(k=>x.args[k]===custom[k])):0;
   if(selected<0)selected=0;
   filter="all";tab="Overview";toast("Finished · "+result.tested+" inputs checked");
 }catch(err){toast(err.message)}finally{loading=false;render()}
}
function saveFile(filename,text,mime){
 const url=URL.createObjectURL(new Blob([text],{type:mime}));
 const a=document.createElement("a");a.download=filename;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function download(){saveFile("ghostmerge-report.json",JSON.stringify(active(),null,2),"application/json")}
render();
