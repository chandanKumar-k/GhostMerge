// Standard Node runtime, no packages. One module instance per batch.
const fs = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const req = JSON.parse(fs.readFileSync(0,"utf8"));
const send = data => process.stdout.write(JSON.stringify(data));
const describe = err => String(err).slice(0,220);
async function main() {
  const [target, name] = req.target.split(":");
  const base = path.resolve(process.argv[2],...target.split("."));
  const file = [".js",".cjs",".mjs"].map(ext=>base+ext).find(p=>fs.existsSync(p));
  if (!file) throw Error("Could not find "+target+" as .js, .cjs or .mjs");
  console.log=console.info=console.debug=()=>{};
  const module = await import(pathToFileURL(file).href);
  const fn = module[name] ?? module.default?.[name] ?? (name==="default"?module.default:undefined);
  if (typeof fn!=="function") throw Error("Cannot import function "+name);
  const results=[];
  for (const item of req.cases) {
    try {
      const value = await fn(...req.parameters.map(k=>item[k]));
      if(!Number.isFinite(value)||Math.abs(value)>1e15) throw Error("Expected finite number within +/- 10^15");
      results.push({value});
    } catch (err) {results.push({error:describe(err)})}
  }
  send({results});
}
main().catch(err=>send({error:"Import failed: "+describe(err)}));
