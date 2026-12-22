// Optional Node smoke test of the HTML templates without a browser or npm packages.
// Run `node tests/report.cjs GhostMerge-Demo.html` from the project root.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const html = fs.readFileSync(process.argv[2] || "GhostMerge-Demo.html", "utf8");
const state = html.match(/<script id="state" type="application\/json">([\s\S]*?)<\/script>/)[1];
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const objects = {state:{textContent:state}};
const context = vm.createContext({document:{
    getElementById(id){return objects[id] ||= {style:{},showModal(){}};},
    querySelectorAll(){return [];}
}});
vm.runInContext(script,context);
assert.match(objects.main.innerHTML,/−₹10/);
assert.match(objects.main.innerHTML,/5 failing cases/);
for (let i=0;i<3;i++) {
   for(const tab of ["Overview","Test cases","Code changes","Fix verification","AI lab"]){
      vm.runInContext("idx="+i+"; tab="+JSON.stringify(tab)+"; render()", context);
      assert.ok(objects.main.innerHTML.length>1000);
      assert.ok(!objects.main.innerHTML.includes("undefined"));
      if (i===0 && tab==="Fix verification") assert.match(objects.main.innerHTML,/59 \/ 59/);
      if (tab==="AI lab") assert.match(objects.main.innerHTML,/Arithmetic rule/);
      if (tab==="Code changes") assert.match(objects.main.innerHTML,/service\.py/);
   }
}
vm.runInContext("explain()",context);
assert.match(objects.modal.innerHTML,/decision trees/);
vm.runInContext("idx=0;choose()",context);
assert.match(objects.modal.innerHTML,/subtotal/);
vm.runInContext("setup()",context);
assert.match(objects.modal.innerHTML,/project.json/);
console.log("All 15 report views, setup, help and input templates rendered.");
