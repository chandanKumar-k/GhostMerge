// Ask Ghost: local question classification plus report-backed answers.
// The forest ranks inputs. This separate language model routes questions.
const GhostQA=(()=>{
  function normalize(text){
    return text.toLowerCase().replace(/[’']/g,"").replace(/\b(wt|wat|wht)\b/g,"what")
      .replace(/\b(y|whyy+)\b/g,"why").replace(/\b(u)\b/g,"you")
      .replace(/\b(rf)\b/g,"random forest").replace(/\b(ml)\b/g,"machine learning")
      .replace(/\b(arithmatic)\b/g,"arithmetic").replace(/\b(expln|explan|exlpain)\b/g,"explain")
      .replace(/\b(bro|pls|plz|please|kindly)\b/g," ").trim();
  }

  // Inference follows TfidfVectorizer + multinomial logistic regression in train_chat.py.
  function predict(text,model){
    const words=text.match(/[a-z]+/g)||[];
    const terms=words.concat(words.slice(1).map((w,i)=>words[i]+" "+w));
    const freq=new Map();
    for(const t of terms)if(Object.hasOwn(model.vocab,t))freq.set(t,(freq.get(t)||0)+1);
    const logits=model.bias.slice(), features=[];
    for(const [term,count] of freq) {
      const weights=model.vocab[term];
      features.push([weights,(1+Math.log(count))*weights[0]]);
    }
    const norm=Math.sqrt(features.reduce((s,f)=>s+f[1]*f[1],0))||1;
    for(const [w,v] of features) for(let i=0;i<logits.length;i++)logits[i]+=w[i+1]*v/norm;
    const best=Math.max(...logits);
    const support=1/logits.reduce((s,x)=>s+Math.exp(x-best),0);
    const useful=words.filter(t=>! /^(who|how|did|what|whats|whos|why|where|is|are|the|to|a|an|of|it|in|was|can|i|tell|me|you|about|do|does|and|my|on|which|from|with|when|this|that|give|explain|here|there|these|those|for|want|should|have|will|would|use|make|write|be|we|so|just|your|am|its|as|by)$/.test(t));
    const coverage=useful.filter(t=>freq.has(t)).length/Math.max(1,useful.length);
    return {topic:model.labels[logits.indexOf(best)],support,coverage};
  }

  const tabIntent={"Overview":"summary","AI lab":"lab","Code changes":"source","Test cases":"summary","Fix verification":"fix"};
  function classify(q,context){
    const {view,last}=context;
    const current=tabIntent[view]||"summary";
    if(/\b(internet|offline|private|privacy|api key|my data|free to use|cost money|stored|chat history|my messages)\b|is (this|it) free\b/.test(q)&&!q.includes("budget"))return "privacy";
    if(/\b(interview|interviewer|placement|recruiter|pitch|resume|viva)\b/.test(q))return "pitch";
    if(/\b(safe|deploy|production|guarantee|bug free)\b|\b(can|should|may) (i|we) (merge|release|approve)/.test(q))return "safety";
    if(/^(how (it works|does it work)|what does this do|how does this work)[?! .]*$/.test(q))return view==="AI lab"?"lab":"about";
    if(/\b(what (did (i|we) do|went) wrong|what do .*failing cases mean|why.*(five|5) fail|problem here)\b/.test(q))return "summary";
    if(/^(hi|hello|hey|help|what can i ask|who are you)[!?. ]*$/.test(q))return "help";
    if(/^(thanks?|thank you|ok|cool|got it|done)[!?. ]*$/.test(q))return "thanks";
    if(/^(can you |could you )?(explain( this| the results?| results?)?( in simple words)?|what is this|what does this mean|explain this (screen|page|tab)|summari[zs]e this|what am i looking at|what happened here|explain (it|me this)|what is the meaning of this|meaning)[?.! ]*$/.test(q))return current;
    if(/\b(summary|summari[zs]e|overall|overview|my results|what is the result|what happened$|all results|all cases passed)\b/.test(q))return "summary";
    if(/\b(how (long|fast)|seconds?|execution time|run time)\b/.test(q))return "time";
    if(/^(and |but )?(why|how|why so|how so|tell me more|more|go on|why is that|give me an example|explain more|explain again|explain simply|simpler|in simple words|what does that mean|can you explain more)[?.! ]*$/.test(q))return last?.topic||current;
    if(/\b(468|477|154|6400|24,?000|6,400)\b|synthetic|benchmark|unseen|evaluation/.test(q))return "benchmark";
    if(/\b(59\s*\/\s*59|repair\w*|preserv\w*|fix\w*|patch\w*|solution|corrected|resolved)\b/.test(q)&&!/\b(safe|production|deploy)\b/.test(q))return "fix";
    if(view==="Fix verification"&&/\b\d+\s*\/\s*\d+\b/.test(q))return "fix";
    if(/\b([0-9]+)\s*\/\s*([0-9]+)\b|ai lab|first failure|which (method|strategy|approach)|compare (the )?(bars|methods)|three bars/.test(q))return "lab";
    if(/\b(input order|first test)\b/.test(q)&&!/(compare|difference| vs |random forest|better|ai |arithmetic|more|than)/.test(q))return "order";
    if(/\b(input order|tied?|both methods|bars|ai vs|arithmetic.*(better|forest|beat|ai)|forest.*arithmetic|ai.*arithmetic)\b/.test(q))return "lab";
    if(/\b(budget|slider)\b/.test(q))return "budget";
    if(/\b(boundar\w*|cutoff|122 and 123|122 vs 123|122.*123|123.*122)\b/.test(q))return "boundary";
    if(/\b(edge cases?|extra inputs?|generate[ds]? inputs?|how.*(64|40|48) (cases|inputs|tests))\b/.test(q))return "extra";
    if(/\b(prior|untested|incomplete|skipped)\b/.test(q))return "prior";
    if(/\b(why|how).*(failing cases|tests fail|cases fail|inputs fail|out of \d+|all.*pass)|\bwhere is the bug\b/.test(q))return "summary";
    if(/\b(priorit(y|ies)|rank score)|\b0\.\d+/.test(q))return "model";
    if(/\b(branch [ab]|common base|trial merge|both branches)\b/.test(q)&&!q.includes("case"))return "branches";
    if(/#\s*\d+|[−-]\s*₹?\s*\d+|^(why|how) (did |does )?₹?\d+ (pass|fail)|^(and |at )?₹?\d+[?. ]*$/.test(q))return "case";
    if(/\b(why|how|explain)\b.*\b(negative|zero|minus|fail|failed|passing|pass|passed|red|green)\b/.test(q)&&!/\b(all|many|which|list|after|safe|budget|ai|git|branches|arithmetic|score)\b/.test(q))return "case";
    if(/\b(why|how) (is|did|do|was|are|were|does) (the )?(it|this|we|i|they|total|result|merged result|output|bill) (get |show |become |come |give )?[−-]?₹?\d+/.test(q)||/−₹|-\s*₹|\bcase\s*#?\d+/.test(q))return "case";
    if(/\b(failed|failing|broken)\b.*\b(tests|cases|inputs)\b/.test(q)&&!/\b(many|why)\b/.test(q))return "list";
    if(/\bscore\b|random forest|decision trees?|risk rank|model choose/.test(q)&&!/\b(vs|compare|arithmetic|perform|better|first|lab)\b/.test(q))return "model";
    if(/\b(what|how) (about|if).*(\d+|coupon|member)|^₹?\d+[?. ]*$/.test(q))return "case";
    if(/^(is that good|is this good|why higher|which one is better|why are they equal)\??$/.test(q)&&view==="AI lab")return "lab";
    const match=predict(q,context.model);
    if(match.coverage<.38||match.support<.145)return "unknown";
    return match.topic;
  }

  const caseName=x=>"Case #"+String(x.id).padStart(3,"0");
  const argsText=args=>Object.entries(args).map(([k,v])=>k+" = "+String(v).slice(0,72)).join(", ");
  function helpers(r){
    const c=r.contract;
    const fmt=v=>(v<0?"−":"")+(c.unit==="₹"?"₹":"")+Math.abs(v)+(c.unit&&c.unit!=="₹"?" "+c.unit:"");
    const val=v=>v==null?"not tested":v.error?"error ("+v.error.slice(0,175)+")":fmt(v.value);
    const rule=[c.min!=null?"at least "+fmt(c.min):"",c.max!=null?"at most "+fmt(c.max):""].filter(Boolean).join(" and ");
    return {fmt,val,rule};
  }
  function outcome(r,x){
    const {fmt,val,rule}=helpers(r);
    if(x.status==="untested")return caseName(x)+" passed on the three earlier versions. The merge budget left it untested. Increase the budget before drawing a conclusion.";
    if(x.status==="prior"){
      const names={base:"the original",left:"branch A",right:"branch B"};
      const bad=x.failed.filter(k=>names[k]).map(k=>names[k]+" returned "+val(x[k]));
      return `${caseName(x)} was set aside because ${bad.join(" and ")}. The result must be ${rule}. The issue existed before the merge, so this input cannot establish a merge-only failure.`;
    }
    const title=`${caseName(x)} ${x.status==="conflict"?"failed":"passed"}. The merged result was ${val(x.merged)}. The rule requires ${rule}.`;
    const b=x.base.value,l=x.left.value,d=x.right.value;
    if(r.scenario&&!x.merged.error && b+(l-b)+(d-b)===x.merged.value){
      const change=n=>(n<0?" − ":" + ")+fmt(Math.abs(n));
      const calc=fmt(b)+change(l-b)+change(d-b)+" = "+val(x.merged);
      const parts={checkout:["sale","coupon"],shipping:["member discount","pickup discount"],quota:["referral bonus","loyalty bonus"]}[r.scenario];
      const describe=(name,n)=>n===0?"the "+name+" had no effect":"the "+name+(n<0?" subtracted ":" added ")+fmt(Math.abs(n));
      const detail="Starting from "+fmt(b)+", "+describe(parts[0],l-b)+" and "+describe(parts[1],d-b)+".";
      const note=x.status==="conflict"?"Each change passed on its own. Together they crossed the limit.":
          (x.merged.value===r.contract.min||x.merged.value===r.contract.max)?"Landing exactly on the limit is allowed.":"The combined result stays in range.";
      return [title,calc,detail+" "+note].join("\n\n");
    }
    return [title,`Base ${val(x.base)}  ·  A ${val(x.left)}  ·  B ${val(x.right)}`,
        x.status==="conflict"?"Only the trial merge failed on these arguments. Compare both diffs to investigate the cause.":"All four versions met the rule on this input."].join("\n\n");
  }

  function summary(r){
    const t=r.counts, word=t.conflict===1?"input failed":"inputs failed";
    let line=`${r.tested} of ${r.candidates} inputs reached the merged code. ${t.pass} passed and ${t.conflict} ${word} only after the two branches were combined.`;
    if(t.prior)line+=` ${t.prior} already failed earlier.`;
    if(t.untested)line+=` The budget left ${t.untested} untested.`;
    if(!t.conflict)return line+"\n\n"+(r.verdict==="clear"?"Every checked result met the rule. Other inputs may behave differently.":"Coverage is incomplete. Check the excluded inputs before drawing a conclusion.");
    const first=r.rows.find(x=>x.status==="conflict");
    let reason=t.conflict>1?"Several failing inputs can expose the same bug.":"Each change passed individually.";
    if(r.scenario==="checkout"&&r.rows.filter(x=>x.status==="conflict").every(x=>x.args.member&&x.args.coupon)){
      reason="Every failure here combined the member sale with the coupon. The two discounts together exceeded the bill.";
    }
    return line+"\n\n"+reason+"\n\n"+outcome(r,first).split("\n\n").slice(0,2).join("\n");
  }

  function chooseRow(q,r,selected,last){
    const id=q.match(/(?:\bcase(?: number)?\s*#?\s*|#\s*)(\d+)\b/);
    if(id)return r.rows.find(x=>x.id===Number(id[1]));
    const follow=/^(and |but )?(why|how|why so|tell me more|more|explain more|how so|why is that|what about|and |what if|simpler|in simple words)/.test(q);
    const base=follow&&last?.rowId!=null?r.rows.find(x=>x.id===last.rowId)||r.rows[selected]:r.rows[selected];
    if(!r.scenario)return /\b(about|at|if|for|input|when) ₹?\d+|^\d+/.test(q)?undefined:base;
    const key=Object.keys(r.contract.grid)[0];
    const price=q.match(/(?:\b(?:and|at|about|if|for|subtotal|amount|price|input|storage|standard|value|when)(?:\s+(?:the|it|i|we|is|was|to|equal|equals|put|try|enter|a|order|price|input|amount|subtotal|have))*\s*[:=]?\s*₹?|^(?:why (?:did |does )?)?₹?)(\d+)(?:\s*gb)?\b/);
    if(/\d+\.\d+|\d+,\d+/.test(q)||(!price&&/^(what (about|if)|and |at ).*\d+/.test(q)))return undefined;
    const flags=Object.keys(base.args).filter(k=>typeof base.args[k]==="boolean");
    const args={...base.args};
    if(price)args[key]=Number(price[1]);
    const synonyms={member:"member(?:ship)?|sale",coupon:"coupon|voucher",invited:"invite[d]?|referral",loyal:"loyal(?:ty)?",collect:"collect|pickup"};
    for(const k of flags){
      const token="(?:"+(synonyms[k]||k)+")";
      if(new RegExp("\\b(?:without|disable|no|remove|turn off) (?:the )?"+token+"\\b|\\b"+token+"(?: is| =|:)? (?:off|false)\\b").test(q))args[k]=false;
      if(new RegExp("\\b(?:with|enable|turn on) (?:the )?"+token+"\\b|\\b"+token+"(?: is| =|:)? (?:on|true)\\b").test(q))args[k]=true;
    }
    return r.rows.find(x=>Object.keys(args).every(k=>x.args[k]===args[k]));
  }

  function labText(r,n){
    const compare=replayOrders(r,n);
    if(!compare.n)return "There are no observed merge outcomes to compare. Check for prior failures first.";
    const [order,model,math]=compare.results;
    const line=o=>o.title+"  ·  "+o.hits+"/"+compare.n+(o.first<0||o.first>=compare.n?"":"  ·  first failure at test "+(o.first+1));
    const comparison=model.hits===math.hits?"The model and arithmetic rule tied.":model.hits>math.hits?"The model found more failing inputs than the arithmetic rule.":"The arithmetic rule found more failing inputs than the model.";
    const common=new Set(model.selected.filter(x=>x.status==="conflict").map(x=>x.id));
    const shared=math.selected.filter(x=>common.has(x.id)).length;
    let why="";
    if(!r.counts.conflict)why=" No ordering can find a failing case in this set.";
    else if(compare.n===compare.valid.length)why=" With the full budget, all three methods eventually run the same tests.";
    else if(model.hits&&model.hits===math.hits&&shared===model.hits)why=` Both picked the same ${shared===1?"failing case":shared+" failing cases"}.`+
      (r.scenario==="checkout"?" Both prioritize bills where the combined discounts threaten the ₹0 minimum.":"");
    return `With a budget of ${compare.n}, each method picks ${compare.n} of the ${compare.valid.length} recorded tests. A higher count means it found more failures early.\n\n${[order,model,math].map(line).join("\n")}\n\n${comparison}${why} This replay measures which tests were picked first. It does not measure model accuracy.`;
  }

  function reply(question,ctx,force){
    const {report:r,view,budget,selected,last}=ctx;
    const q=normalize(question).slice(0,600);
    const topic=force||classify(q,ctx);
    const {fmt,val,rule}=helpers(r);
    const t=r.counts,v=r.verification,live=ctx.live;
    const pack=(text,link=null,row=null,extra={})=>({topic,text,link,rowId:row?.id??null,...extra});
    const selectedRow=r.rows[selected];
    const failure=r.rows.find(x=>x.status==="conflict");
    const row=chooseRow(q,r,selected,last);
    const focus=/\bcase(?: number)?\s*#?\s*\d+|#\d+/.test(q)&&row?row:last?.topic==="case"&&last.rowId&&/^(and |but |what about |how |can |does |did |fix it)/.test(q)?
       r.rows.find(a=>a.id===last.rowId)||selectedRow:selectedRow;
    const repeated=last?.topic===topic;
    switch(topic){
      case "time":return pack(`The analysis took ${r.seconds.toFixed(2)} seconds in this run. This includes local setup, code inspection and executing the checks. It is not the time for one test.`);
      case "summary":
        if(repeated&&/^(why|how|more|tell|give|explain more)/.test(q))return pack(outcome(r,failure||focus),"Overview",failure||focus);
        return pack(summary(r),"Test cases");
      case "case":{
        if(!r.scenario&&row==null&&!/case|#/.test(q))return pack("For a custom repository, I can look up a case by its number. Choose it in Test cases, then ask me to explain that case.","Test cases");
        if(!row)return pack("I don’t have a recorded result for that case or input combination. "+(live&&r.scenario?"Use Change input to run it, then ask me again.":"Pick a recorded case in Test cases or run a new analysis."),"Test cases");
        const head=`${argsText(row.args)}`;
        if(repeated&&row.id===last.rowId&&/^(why|how|more|tell|explain more|simpler)/.test(q)&&row.merged){
          const more=r.scenario==="checkout"?"The sale takes 60% of the original subtotal, rounded down to a whole rupee, when membership is active. The coupon subtracts ₹50 when enabled. Each calculation uses the original order.":"Compare the two branch outputs with the base. Git combines edits to files, while GhostMerge tests the resulting behaviour.";
          return pack(`${caseName(row)} started at ${val(row.base)}. Branch A returned ${val(row.left)} and branch B returned ${val(row.right)}. The merge returned ${val(row.merged)}.\n\n${more}`,"Overview",row);
        }
        return pack(outcome(r,row)+"\n\n"+head,"Overview",row);
      }
      case "list":{
        const failed=r.rows.filter(x=>x.status==="conflict").sort((a,b)=>a.id-b.id);
        if(!failed.length)return pack("This report has no merge-only failures. "+(t.prior||t.untested?"Some inputs were skipped.":"All tested results met the rule."),"Test cases");
        const lines=failed.slice(0,8).map(x=>`#${x.id}  ·  ${argsText(x.args).slice(0,105)} → ${val(x.merged)}`);
        return pack(`${failed.length} failing inputs in this run. Here ${failed.length===1?"is the case":"are the first "+lines.length} by case number.\n\n${lines.join("\n")}`,"Test cases",null,{filter:"conflict"});
      }
      case "contract":return pack(`The contract says ${r.contract.target} must return a number that is ${rule}. The limit itself is allowed. An exception also fails the check.\n\nGhostMerge compares each input across the original, both branches and the trial merge.`,"Overview",focus);
      case "branches":return pack(`The common base is the version both developers started from. For ${caseName(focus)}, it returned ${val(focus.base)}.\n\nA · ${r.refs.left} → ${val(focus.left)}\nB · ${r.refs.right} → ${val(focus.right)}\nTrial merge → ${val(focus.merged)}\n\nGit can combine independent edits cleanly even when the two changes together break a rule. That’s called a semantic conflict.`,"Code changes");
      case "fix":{
        if(!v)return pack(t.conflict?"No candidate revision was tested. Inspect the failing case, prepare a fix on a separate branch and test it with --fix-ref.":"There is no candidate fix in this report. No merge-only failure was observed in the tested inputs.","Test cases");
        if(repeated&&/^(why|how|more|tell me more|simpler)[?. ]*$/.test(q)&&failure?.fixed){
          const ruleCheck=r.scenario==="checkout"?"Clamping a negative bill to ₹0 prevents a negative charge. Your product policy might require disallowing stacked discounts instead.":"A candidate can satisfy the numeric bounds while still giving a result that a product owner would reject.";
          return pack(`For ${caseName(failure)}, the original merge returned ${val(failure.merged)} and the candidate returned ${val(failure.fixed)}. The rule requires ${rule}.\n\n${ruleCheck}`,"Fix verification");
        }
        const change=v.ref?`The tested candidate was ${v.ref}.`:`The demo limits the output to ${rule}. The change is applied only to a temporary copy.`;
        const example=focus.status==="conflict"?focus:failure;
        const before=example&&example.fixed?`\n\n${caseName(example)} went from ${val(example.merged)} to ${val(example.fixed)}.`:"";
        const review=v.verified?"The candidate passed the checked cases. Review the business rule before using it.":"The candidate still needs work. Check the changed outputs in Test cases.";
        return pack(`${v.repaired} of ${t.conflict} failing inputs were repaired. ${v.preserved} of ${t.pass} earlier passing results stayed exactly the same.\n\n${change} The heading still describes the original merge. Neither branch was edited.${before} ${review}`,"Fix verification");
      }
      case "order":{
        const first=replayOrders(r,budget).results[0], row=first.selected[0];
        if(!row)return pack("No merged inputs were observed, so we cannot compare their order.","Test cases");
        return pack("Input order follows the original case numbers, starting with "+caseName(row)+". It ignores the risk scores. The Test cases table groups failures at the top, so its display order may look different.\n\n"+(first.first<0?"No recorded merge input failed.":"The first failure in input order appears at test "+(first.first+1)+".")+" The random forest tries high-risk cases first.","AI lab");
      }
      case "lab":{
        if(repeated&&/^(why|how|more|tell me more|simpler|give me an example)[?. ]*$/.test(q)){
          const replay=replayOrders(r,budget);
          if(replay.n){
            const paths=replay.results.map(method=>method.title+" → "+method.selected.slice(0,5).map(x=>"#"+x.id+(x.status==="conflict"?" ✕":" ✓")).join("  "));
            return pack("Here are the first "+Math.min(5,replay.n)+" checks in each order. A ✕ marks a failing input and a ✓ marks a passing one.\n\n"+paths.join("\n\n")+"\n\nThe model prioritizes risky inputs. Only the actual merge test tells us whether they fail.","AI lab");
          }
        }
        return pack(labText(r,budget),"AI lab");
      }
      case "budget":{
        const limit=q.match(/(?:budget(?: of| is| to| =)?|slider(?: to)?|first)\s*(\d+)/);
        if(limit&&(+limit[1]<1||+limit[1]>r.tested))return pack(`This report has ${r.tested} recorded merge results. `+(r.tested?`Choose a budget from 1 to ${r.tested}.`:"There’s no budget to replay."),"AI lab");
        const n=limit?Number(limit[1]):budget;
        return pack("The test budget is a count of merge checks. It costs ₹0. Moving the slider replays recorded outcomes without running your code again.\n\n"+labText(r,n),"AI lab");
      }
      case "model":{
        const evidence=focus.score==null?"This input was already failing, so it received no ranking score.":`${caseName(focus)} scored ${focus.score.toFixed(3)}. That score sets priority. It is not a probability.`;
        return pack(`The random forest combines ${r.trees} decision trees trained on ${r.model_rows.toLocaleString("en")} simulated examples. It looks at the two changes, their direction and the room left before the limit. It ranks inputs before seeing their merged outputs.\n\n${evidence} A real execution decides if the merge fails.`,"AI lab");
      }
      case "arithmetic":{
        const sample=focus.score==null?"":`\n\nFor ${caseName(focus)}, it starts at ${val(focus.base)} and combines the two changes to estimate ${fmt(focus.left.value+focus.right.value-focus.base.value)}. The executed merge returned ${val(focus.merged)}.`;
        return pack("The arithmetic rule assumes the two changes add together. It ranks inputs by how far their combined effect moves toward the allowed limit. It can miss interactions that don’t add up that way."+sample,"AI lab");
      }
      case "benchmark":return pack("The reference benchmark uses 6,400 separate simulated inputs in 200 groups. Each method gets five checks per group, or 1,000 checks total.\n\nInput order found 154 failures. The random forest found 468. The arithmetic rule found 477, nine more than the model.\n\nThose are counts of failing inputs selected, not prediction accuracy. They don’t establish how the model performs on a new repository.","AI lab");
      case "boundary":{
        const edge=r.boundaries?.[0];
        if(!edge)return pack((r.search?"No adjacent pass and fail were found within this search budget.":"This report has no recorded boundary search.")+" The search tries nearby whole numbers while holding the other inputs fixed. "+(live&&(r.scenario||r.allowExplore)?"Open Overview and choose Find boundary to run a search.":"Use --search with an integer grid field for a new analysis."),"Overview");
        const near=value=>r.rows.find(x=>x.args[edge.field]===value&&Object.entries(edge.other).every(([k,v])=>x.args[k]===v));
        const a=near(edge.fail),b=near(edge.passed);
        const text=`Changing only ${edge.field} flips the result.\n\n${edge.fail} → ${val(a.merged)} · fails\n${edge.passed} → ${val(b.merged)} · passes\n\n${argsText(edge.other)}\nThe result must be ${rule}.`;
        return pack(text+(r.scenario==="checkout"?" The 60% sale rounds down to a whole rupee when enabled.":""),"Overview",a);
      }
      case "extra":{
        const grid=r.contract.grid||{},size=Object.values(grid).map(v=>v.length);
        const intro=size.length?`The grid has ${size.map((n,i)=>n+" "+Object.keys(grid)[i]+" values").join(", ")}. That gives ${size.join(" × ")} = ${size.reduce((a,n)=>a*n,1)} combinations before extra inputs and duplicate removal.`:"The contract supplies explicit inputs.";
        return pack(`${intro}\n\nExplore edge cases tries integer midpoints near highly ranked inputs. Find boundary also looks for a change from pass to fail. This run added ${r.generated} generated inputs.`,"Test cases");
      }
      case "prior":return pack(`${t.prior} inputs failed before the merge. ${t.untested} eligible inputs were left out by the merge budget. A dash means that version wasn’t run on that input.\n\nA prior failure cannot be blamed on combining the two branches. Inspect the original and each branch first.`,"Test cases");
      case "source":{
        if(r.language!=="python")return pack("The target is "+r.contract.target+". Check the changes for "+r.refs.left+" and "+r.refs.right+". Red lines show removals and green lines show additions. The call graph is available for Python targets.","Code changes");
        const names=r.graph.filter(n=>n.changed.length).slice(0,6).map(n=>`${n.file}, line ${n.line} · ${n.name}`);
        return pack(`The target is ${r.contract.target}. Red lines were removed and green lines were added. ${names.length?"Changed functions reachable from the target include\n\n"+names.join("\n"):"Review both source diffs for changes."}\n\nThe Python call graph traces direct function calls using the abstract syntax tree. Dynamic calls can be missed.`,"Code changes");
      }
      case "safety":return pack((t.conflict?`The original merge still has ${t.conflict} failing inputs. Review a separate fix first.`:r.verdict==="incomplete"?"Coverage is incomplete, so check the skipped cases first.":"Every tested input passed the stated rule.")+" A passing report only covers the supplied inputs and bounds. Check the intended behaviour and run the project’s other tests before merging.","Test cases");
      case "steps":return pack(t.conflict?"Open a failing case and compare both branch values with the original. Then read Code changes. "+(v?"Open Fix verification to see which outputs the candidate changed.":"Prepare a separate repair and test that revision."):"Inspect the required result and the input grid. Try values near the limit, then check the outcomes under Test cases.",t.conflict?"Overview":"Test cases",failure||null);
      case "pitch":return pack(`“GhostMerge tests the same inputs on a common Git ancestor, two branches and a trial merge. Its random forest ranks risky inputs. In this run, ${t.conflict} of ${r.tested} tested inputs failed only after combining the branches.${v?` We also checked a candidate that repaired ${v.repaired} failures and preserved ${v.preserved} passing outputs.`:""}”`,"Test cases");
      case "about":return pack("GhostMerge checks whether combining two Git branches breaks a rule even though each branch passes separately. It ranks inputs with a small ML model, then runs the code to verify the result. "+summary(r),"Overview");
      case "project":return pack("Use the My project button for the VS Code setup. The app supports Python functions, JavaScript exports and Java static methods with numeric outputs. Start with a trusted local repo. Set its branches and contract in project.json, then restart the app. Use the GitHub import instructions in README.md for public branches.");
      case "privacy":return pack("Ask Ghost works locally in your browser. It uses a small classifier to recognize questions and reads the current report to answer. It has no external chat service or paid API. Messages stay in this page’s memory and clear on refresh. I can open report views but cannot edit your files.");
      case "help":return pack("I can explain your actual run, show why a case passed or failed, compare the three AI lab methods, and check what a fix preserved. Try “Explain this screen” or “What happened in case #4?”");
      case "thanks":return pack("You’re welcome. Select another case or ask me to explain the next tab.");
      default:return pack("I’m built for GhostMerge results. I couldn’t match that question to this report. Try “Why did this case fail?”, “What does the score mean?” or “Explain this screen”.");
    }
  }
  return {reply,predict,normalize,classify};
})();
