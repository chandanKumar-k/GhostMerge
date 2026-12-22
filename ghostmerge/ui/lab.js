// Compare the orderings on exactly the same observed cases in this report.
function pressure(row,contract=c()) {
  const b=row.base.value, delta=row.left.value+row.right.value-2*b;
  const ratios=[];
  if(contract.min!=null) ratios.push(-delta/Math.max(1, b-contract.min));
  if(contract.max!=null) ratios.push(delta/Math.max(1, contract.max-b));
  return Math.max(...ratios);
}
function replayOrders(r,budget){
 const valid=r.rows.filter(x=>["pass","conflict"].includes(x.status)).sort((a,b)=>a.id-b.id);
 const n=Math.min(budget,valid.length);
 const orders=[
   ["Input order",valid,"dim"],
   ["Random forest",[...valid].sort((a,b)=>b.score-a.score),"lav"],
   ["Arithmetic rule",[...valid].sort((a,b)=>pressure(b,r.contract)-pressure(a,r.contract)),"cyan"]
 ];
 return {n,valid,results:orders.map(([title,order,col])=>({
    title,col,
    hits:order.slice(0,n).filter(x=>x.status==="conflict").length,
    first:order.findIndex(x=>x.status==="conflict"),
    selected:order.slice(0,n)
 }))};
}

function lab(r){
 const {valid,n,results}=replayOrders(r,labN);
 if(!valid.length)return '<section class="panel inner"><h2>No comparable inputs</h2><p>Resolve prior failures and run the analysis again.</p></section>';
 const comparison=results.map(({title,col,hits,first})=>{
   return '<div class="labline"><div class="row spaced"><strong>'+title+'</strong><span class="mono">'+hits+' / '+n+' failures</span></div><div class="meter"><i style="width:'+(100*hits/n)+'%;background:var(--'+col+')"></i></div><div class="muted sm">'+(first===-1?'No failure observed':'First failure at test '+(first+1))+'</div></div>';
 }).join("");
 return '<section class="panel inner"><div class="row spaced"><h2>Which tests should run first?</h2><span class="chip purple">'+valid.length+' observed inputs</span></div><p>Compare three ways to choose a limited set of merge tests. Move the slider to change how many checks you can run. A higher count means more failing inputs were found within that limit.</p><label class="budget">Test budget <input aria-label="Test budget" type="range" id="budget" min="1" max="'+valid.length+'" value="'+n+'"><output id="budgetValue" class="mono">'+n+'</output></label><div id="compare">'+comparison+'</div></section>'+
 '<div class="cards"><section class="panel inner"><h2>How the model chooses</h2><p>The 19 decision trees use the base and branch results to rank inputs. The arithmetic rule adds both changes and compares the sum with the remaining room before the limit. Neither approach sees a new input’s merged result before scoring it.</p><p>This is a replay using evaluated inputs from this run. Generated inputs can depend on earlier outcomes. These numbers do not measure performance on unseen projects.</p></section>'+
 '<section class="panel inner"><h2>Independent synthetic evaluation</h2><p>With 5 tests per group for 200 groups, the model found 468 failing inputs, the arithmetic rule found 477, and input order found 154. Training used 24,000 simulated examples.</p><span class="tag">research/metrics.json</span></section></div>';
}
function setup(){
 openModal("Run your own project",'<h3>1 · Open the project in VS Code</h3><p>Open the folder containing <code>start.py</code>. In the integrated terminal, create the included practice history with this command.</p><div class="expression">python -m ghostmerge practice python</div>'+
 '<h3>2 · Configure the test</h3><p>Open <code>project.json</code>. For the practice repo, set <code>enabled</code> and <code>trustLocal</code> to <code>true</code>. For other repositories, set the path, branch names and contract first. Only run source you have reviewed and trust.</p>'+
 '<h3>3 · Restart</h3><p>Stop the current run and press F5. The configured repository appears first. Revisions are pinned until you restart. Changes are checked in temporary folders.</p>'+
 '<p>For a public GitHub branch or pull request see <code>README.md</code>. No code is published by GhostMerge.</p><button class="primary" onclick="document.getElementById(\'dialog\').close()">Got it</button>');
}
function findEdge(i,pass){
 const r=active(),edge=r.boundaries[i],value=pass?edge.passed:edge.fail;
 const at=r.rows.findIndex(row=>row.args[edge.field]===value&&Object.entries(edge.other).every(([k,v])=>row.args[k]===v));
 if(at>=0)showRow(at);
}
function edges(r){
 if(!r.search)return "";
 const description=r.boundaries.map((edge,i)=>'<div class="row spaced edge"><code>'+esc(edge.field)+' · '+paramText(edge.other)+'</code><div class="row"><button class="border bad" onclick="findEdge('+i+',false)">'+esc(edge.fail)+' fails</button><button class="border ok" onclick="findEdge('+i+',true)">'+esc(edge.passed)+' passes</button></div></div>').join("");
 return '<div class="panel inner edgePanel"><h2>Boundary search</h2><p>'+r.rounds+' rounds · '+r.generated+' new inputs. '+(description?'Select either value to inspect the transition.':'No adjacent pass and fail pair was found within the search budget.')+'</p>'+description+'</div>';
}
