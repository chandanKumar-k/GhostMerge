// Run with Node.js, no npm packages. Exercise the script in a self-contained report.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const html=fs.readFileSync(process.argv[2]||"GhostMerge-Demo.html","utf8");
const state=html.match(/<script id="state" type="application\/json">([\s\S]*?)<\/script>/)[1];
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class Element {
  constructor(){this.children=[];this.style={};this.value="";this.textContent="";this.scrollHeight=38;this.offsetTop=10;}
  append(...elements){this.children.push(...elements)}
  replaceChildren(...elements){this.children=elements}
  get childElementCount(){return this.children.length}
  get innerText(){return this.textContent+this.children.map(c=>c.innerText).join("\n")}
  insertAdjacentHTML(_,str){this.icon=str}
  focus(){this.focused=true}
  setAttribute(name,value){this[name]=value}
}
const objects={state:{textContent:state}},events={};
const el=id=>objects[id]||=new Element();
const context=vm.createContext({document:{
  getElementById:el,querySelectorAll:()=>[],querySelector:()=>({outerHTML:"<svg/>"}),
  createElement:()=>new Element(),body:{classList:{toggle(){}}}
},window:{innerWidth:1440,scrollY:0,scrollTo(){},addEventListener(k,f){events[k]=f}}});
const run=s=>vm.runInContext(s,context);
run(script);
const ask=run('(q,opts={})=>GhostQA.reply(q,{report:app.reports[0],view:"Overview",budget:5,selected:0,live:false,model:app.chatModel,...opts})');
const [checkout,quota,shipping]=run('app.reports');
assert.equal(run('app.chatModel.labels.length'),22);
assert.equal(run('app.chatModel.examples'),440);
let checks=0;
function check(q,pattern,opts){
  const a=ask(q,opts);
  assert.match(a.text,pattern,q+" → "+a.text);
  assert.doesNotMatch(a.text,/undefined|NaN/);
  checks++;
  return a;
}
const sale=check("Bro why is it -10?",/₹100 − ₹60 − ₹50 = −₹10/);
check("why?",/60%/,{last:sale});
check("What if I disable the coupon?",/merged result was ₹40/,{last:sale});
check("What about ₹125?",/merged result was ₹0/,{last:sale});
check("Explain case #1",/Case #001 passed/);
check("What about 19438?",/don’t have a recorded/);
check("show case #9999",/don’t have a recorded/);
check("explain these results",/59 passed and 5 inputs failed/);
check("Why did 5 out of 64 fail?",/combined the member sale/);
check("What is this AI lab?",/Input order  ·  1\/5[\s\S]*Random forest  ·  5\/5[\s\S]*Arithmetic rule  ·  5\/5/);
const lab=check("Why did both methods get 5/5?",/picked the same 5 failing cases/);
check("Tell me more",/Input order → #1 ✓  #2 ✓  #3 ✓  #4 ✕/,{last:lab});
check("Explain this screen",/budget of 1,[\s\S]*0\/1/,{view:"AI lab",budget:1});
check("What if I change the budget to 64?",/5\/64/);
check("budget 1000",/from 1 to 64/);
check("What is input order?",/test 4/);
check("What's the arithmetic rule?",/estimate −₹10/);
check("Why are there 477?",/nine more/);
check("What do the scores mean?",/0.815/);
check("Explain the proposed fix",/5 of 5[\s\S]*59 of 59[\s\S]*−₹10 to ₹0/);
check("Can I merge after the fix?",/still has 5/);
check("which files changed?",/sales.py/);
check("how many combinations?",/16 × 2 × 2 = 64/);
check("Why did Git miss the problem?",/semantic conflict/);
check("what is the contract?",/at least ₹0/);
check("how do i explain this in an interview?",/5 of 64/);
check("does this need an internet connection?",/locally/);
check("what's the weather?",/couldn’t match/);
check("Find boundary",/no recorded boundary/);
check("Why is this red?",/115 GB/,{report:quota});
check("Explain the fix",/3 of 3[\s\S]*45 of 45/,{report:quota});
check("Explain case #4",/exactly on the limit/,{report:shipping});
check("Explain the result",/40 passed and 0/,{report:shipping});
check("What is the fix?",/no candidate/,{report:shipping});
check("can I merge?",/only covers/,{report:shipping});
check("how to use my own project?",/project.json/);
const copy=structuredClone(checkout);
copy.scenario=null;
copy.rows[0].merged={error:"ValueError: test <img>"};
check("why did this fail?",/ValueError: test <img>/,{report:copy});
copy.rows[0].status="prior";copy.rows[0].failed=["left"];copy.rows[0].left={value:-5};
delete copy.rows[0].merged;
check("Explain case #4",/branch A returned −₹5/,{report:copy});
copy.rows[0].status="untested";
check("Explain case #4",/budget left it untested/,{report:copy});
for(const report of [shipping,checkout,quota])for(const [selected,x] of report.rows.entries()){
  const answer=ask("explain case #"+x.id,{report,selected:0});
  assert.equal(answer.rowId,x.id);
  assert.match(answer.text,new RegExp(x.status==="pass"?"passed":"failed"));
  assert.equal(ask("why did this fail?",{report,selected}).rowId,x.id);
}
for(const f of process.argv.slice(3)){
  const report=JSON.parse(fs.readFileSync(f,"utf8"));
  if(report.search==="subtotal"){
    check("why 122 vs 123?",/122 → −₹1 · fails[\s\S]*123 → ₹0 · passes/,{report});
    check("What about 123?",/Case #\d+ passed/,{report});
  }
  if(report.counts.prior)check("What about 30?",/branch B returned −₹20/,{report});
  if(report.counts.untested)check("why was it skipped?",/61 eligible inputs/,{report});
}
assert.match(html,/id="ghostChat"/);
assert.match(el("main").innerHTML,/Ask Ghost/);
el("askGhost").onclick();
assert.equal(el("ghostChat").hidden,false);
assert.match(el("messages").innerText,/checkout-service/);
assert.equal(el("prompts").childElementCount,3);
el("prompts").children[0].onclick();
assert.match(el("messages").innerText,/₹100 − ₹60/);
const send=q=>{el("askText").value=q;el("askText").oninput();el("askForm").onsubmit({preventDefault(){}})};
send("which failed cases?");
let turn=el("messages").children.at(-1);
turn.children.at(-1).onclick();
assert.equal(run("filter"),"conflict");
assert.equal(run("tab"),"Test cases");
send("What happened in case #1?");
el("messages").children.at(-1).children.at(-1).onclick();
assert.equal(run("active().rows[selected].id"),1);
run('tab="AI lab";labN=3;render()');
el("askText").value="explain this";
el("askText").onkeydown({key:"Enter",preventDefault(){}});
assert.match(el("messages").innerText,/budget of 3/);
send("<img src=x onerror=bad()>");
assert.equal(el("messages").children.at(-2).children[1].textContent,"<img src=x onerror=bad()>");
el("scenario").onchange({target:{value:"2"}});
assert.match(el("messages").innerText,/shipping-service/);
assert.doesNotMatch(el("messages").innerText,/checkout-service/);
send("Did I pass?");
el("clearGhost").onclick();
assert.equal(el("messages").childElementCount,1);
events.keydown({key:"Escape",preventDefault(){}});
assert.equal(el("ghostChat").hidden,true);
context.window.scrollY=240;events.scroll();
assert.equal(el("askFloat").hidden,false);
el("askFloat").onclick();
assert.equal(el("ghostChat").hidden,false);
console.log("Passed "+checks+" chat questions, 152 case lookups, and conversation controls with a simulated DOM.");
