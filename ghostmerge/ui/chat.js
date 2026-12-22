// Keep the conversation in the page. A new report replaces the entire thread.
if (typeof window!=="undefined") {
  globalThis.ghostPanel=(()=>{
    const panel=$("ghostChat"), log=$("messages"), input=$("askText"), floater=$("askFloat");
    let current, locationKey="", last=null, opened=false, count=0;
    const node=(tag,cls,text)=>{
      const el=document.createElement(tag);
      el.className=cls;
      if(text!=null)el.textContent=text;
      return el;
    };
    const resize=()=>{
      input.style.height="auto";
      input.style.height=Math.min(116,Math.max(38,input.scrollHeight))+"px";
      $("sendGhost").disabled=loading||!input.value.trim();
    };
    function showResult(answer){
      const index=active().rows.findIndex(x=>x.id===answer.rowId);
      if(window.innerWidth<1220)toggle(false,false);
      if(answer.link==="Overview"&&index>=0)showRow(index);
      else{
        tab=answer.link;filter=answer.filter||"all";render();window.scrollTo(0,0);
      }
      if(!opened)$("askGhost").focus({preventScroll:true});
    }
    function bubble(author,text,answer){
      const item=node("div","chatTurn "+author);
      item.append(node("div","chatWho",author==="you"?"You":"Ghost"));
      const body=node("div","chatBody",text);
      item.append(body);
      if(answer?.link){
        const label=answer.link==="Overview"&&answer.rowId!=null?"View case #"+answer.rowId:
          answer.filter==="conflict"?"View failing inputs":"Open "+answer.link;
        const jump=node("button","chatLink",label);
        jump.insertAdjacentHTML("beforeend",icon("arrow",14));
        jump.onclick=()=>showResult(answer);
        item.append(jump);
      }
      log.append(item);
      while(log.childElementCount>61)log.firstElementChild.remove();
      return item;
    }
    const context=()=>({report:active(),view:tab,budget:labN,selected,last,model:app.chatModel,live:app.live});
    function send(message,topic){
      if(loading||!message.trim())return;
      const text=message.trim().slice(0,600);
      const answer=GhostQA.reply(text,context(),topic);
      const start=bubble("you",text);
      bubble("ghost",answer.text,answer);
      count++;
      last=answer;
      input.value="";
      resize();
      suggest();
      input.focus({preventScroll:true});
      log.scrollTop=start.offsetTop-10;
    }
    function suggest(){
      const r=active(), row=r.rows[selected];
      const prompts={
        summary:"Summarize this run",case:"Explain case #"+row.id,
        list:"Which inputs failed?",contract:"What’s the rule?",branches:"Why did Git allow it?",
        fix:"Did the fix work?",lab:"Explain the bars",budget:"What’s the budget?",
        benchmark:"What do 468 and 477 mean?",model:"How does the AI rank tests?",
        arithmetic:"How does the arithmetic rule work?",boundary:"Where’s the cutoff?",
        extra:"How were inputs chosen?",source:"Which code changed?",steps:"What next?",
        prior:"Why were tests skipped?",safety:"Can I merge?"
      };
      const chosen={
        "Overview":["case",r.boundaries?.length?"boundary":r.verification?"fix":"contract","lab","safety"],
        "Test cases":[r.counts.conflict?"list":"summary",r.counts.prior||r.counts.untested?"prior":"extra","case","model"],
        "Code changes":["source","branches","case","contract"],
        "Fix verification":["fix","case","safety","steps"],
        "AI lab":["lab","budget","model","benchmark"]
      }[tab];
      const related={case:["branches","contract"],lab:["arithmetic","benchmark"],fix:["safety"],model:["arithmetic"],summary:["case"]};
      const picks=[...new Set([chosen[0],...(related[last?.topic]||[]),...chosen,"summary"])]
        .filter(k=>k!==last?.topic).slice(0,3);
      $("prompts").replaceChildren();
      for(const key of picks){
        const b=node("button","question",prompts[key]);
        b.disabled=loading;
        b.onclick=()=>send(prompts[key],key);
        $("prompts").append(b);
      }
    }
    function updateFloat(){
      floater.hidden=opened||window.scrollY<180;
    }
    function sync(){
      const r=active(), row=r.rows[selected];
      if(current!==r){
        current=r;count=0;last=null;locationKey="";log.replaceChildren();input.value="";
      }
      $("askGhost").setAttribute("aria-expanded",String(opened));
      floater.setAttribute("aria-expanded",String(opened));
      updateFloat();
      if(!opened)return;
      const n=Math.min(labN,r.tested);
      const key=tab==="AI lab"?tab+" · Budget "+n:tab+" · Case #"+row.id;
      if(key!==locationKey)last=null;
      locationKey=key;
      $("activeContext").textContent=loading?"Running tests…":r.project+" / "+key;
      input.disabled=loading;
      if(!count){
        log.replaceChildren();
        let welcome=`I’m reading your ${r.project} report. ${r.counts.pass} inputs passed and ${r.counts.conflict} failed only after merging.`;
        if(r.counts.prior||r.counts.untested)welcome+=` ${r.counts.prior+r.counts.untested} inputs didn’t reach the merge.`;
        const line={
          "Overview":`You’re looking at case #${row.id}. Ask me to walk through the numbers.`,
          "Test cases":"Ask about a case by number, or see how these inputs were chosen.",
          "Code changes":"I can explain which functions changed and how the branches interact.",
          "Fix verification":r.verification?"Let’s compare the candidate fix with the original merge.":"There’s no candidate fix recorded for this run.",
          "AI lab":n?`At budget ${n}, each bar shows how many failures a method found in its first ${n} checks.`:"There are no merge outcomes to compare."
        }[tab];
        bubble("ghost",welcome+"\n\n"+line);
      }
      suggest();resize();
    }
    function toggle(next=!opened,restore=true){
      opened=next;panel.hidden=!opened;
      document.body.classList.toggle("chatOpen",opened);
      sync();
      if(opened)input.focus({preventScroll:true});
      else if(restore)(floater.hidden?$("askGhost"):floater).focus({preventScroll:true});
    }
    $("ghostIcon").innerHTML=document.querySelector(".brand svg").outerHTML;
    floater.innerHTML=icon("spark")+" Ask Ghost";
    floater.onclick=()=>toggle(true);
    $("closeGhost").onclick=()=>toggle(false);
    $("clearGhost").onclick=()=>{current=null;sync();input.focus()};
    $("askForm").onsubmit=e=>{e.preventDefault();send(input.value)};
    input.oninput=resize;
    input.onkeydown=e=>{
      if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(input.value)}
    };
    window.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&opened&&!$("dialog").open){e.preventDefault();toggle(false)}
    });
    window.addEventListener("scroll",updateFloat,{passive:true});
    return {sync,toggle};
  })();
  globalThis.ghostPanel.sync();
}
