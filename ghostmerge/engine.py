"""Counterfactual experiment on four snapshots; evidence determines the verdict."""
import json
import math
import re
import shutil
import time
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory
from collections import Counter

from . import demos
from .search import next_cases,boundaries
from .gitops import ProjectError,revisions,snapshot
from .rank import score,model
from .runner import execute as execute_python
from .languages import EXTENSIONS,run_foreign
from .source import inspect_changes,prepare_demo_fix

MAX_CASES=2048


def number(x):
    return type(x) in (int,float) and abs(x)<=10**15 and math.isfinite(x)


def expand(c):
    if not isinstance(c,dict) or not isinstance(c.get("target"),str) or not re.fullmatch(
            r"[a-zA-Z_]\w*(\.[a-zA-Z_]\w*)*:[a-zA-Z_]\w*",c["target"]):
        raise ProjectError("Use a target such as service:total.")
    if not set(c).issubset({"target","unit","grid","cases","min","max","language","parameters"}):
        raise ProjectError("Unexpected contract field. See the example contract.")
    if not isinstance(c.get("unit",""),str):
        raise ProjectError("unit must be a string")
    bounds=[c[k] for k in ("min","max") if k in c]
    if not bounds or not all(map(number,bounds)) or bounds[0]>bounds[-1]:
        raise ProjectError("Provide a valid numeric min or max.")
    grid=c.get("grid",{})
    cases=c.get("cases",[])
    if not isinstance(grid,dict) or not isinstance(cases,list) or any(
            not isinstance(v,list) or not v for v in grid.values()):
        raise ProjectError("grid needs non-empty lists. cases needs a list of keyword objects.")
    count=math.prod(map(len,grid.values())) if grid else 0
    if not 1<=count+len(cases)<=MAX_CASES:
        raise ProjectError("Choose 1 to 2048 inputs.")
    items=list(cases)
    if grid:
        items.extend(dict(zip(grid,p)) for p in product(*grid.values()))
    unique={}
    for item in items:
        if not isinstance(item,dict) or any(not isinstance(k,str) or not k.isidentifier() or
          not (v is None or type(v) in (str,bool) or number(v)) for k,v in item.items()):
            raise ProjectError("Inputs must be objects with scalar keyword arguments.")
        unique[json.dumps(item,sort_keys=True)]=item
    language=c.get("language","python")
    if not isinstance(language,str) or language not in EXTENSIONS:
        raise ProjectError("language must be python, javascript or java")
    params=c.get("parameters")
    if language!="python" or params is not None:
        if (not isinstance(params,list) or not all(isinstance(k,str) for k in params)
                or len(set(params))!=len(params) or any(set(x)!=set(params) for x in items)):
            raise ProjectError("List parameters in call order and match the exact input names.")
    return list(unique.values())


def execute(folder,target,cases,runner,c):
    if c.get("language","python")=="python":
        return execute_python(folder,target,cases,runner)
    return run_foreign(folder,target,cases,runner,c["language"],c["parameters"])


def passes(result,c):
    if "error" in result:
        return False
    v=result["value"]
    return ("min" not in c or v>=c["min"]) and ("max" not in c or v<=c["max"])


def observe(paths,target,contract,cases,runner,offset=0,generated=False):
    rows=[{"id":i+offset+1,"args":x,"score":None,"status":"untested","generated":generated}
          for i,x in enumerate(cases)]
    for key in ("base","left","right"):
        outputs=execute(paths[key],target,cases,runner,contract)
        for row,result in zip(rows,outputs):
            row[key]=result
    for row in rows:
        before=[row[k] for k in ("base","left","right")]
        if not all(passes(v,contract) for v in before):
            row["status"]="prior"
            continue
        row["score"]=score(*(v["value"] for v in before),contract)
    return rows


def propose(rows,grid,field,limit=12):
    """Generate new integer probes around high-ranked examples, before the trial merge runs."""
    if not field or field not in grid or not all(type(v)==int for v in grid[field]):
        raise ProjectError("Explore requires a named integer grid with valid intermediate values.")
    values=sorted(set(grid[field]))
    seen={json.dumps(row["args"],sort_keys=True) for row in rows}
    parents=sorted((row for row in rows if row["score"] is not None),key=lambda x:-x["score"])
    additions=[]
    for parent in parents:
        args=parent["args"]
        v=args.get(field)
        if type(v)!=int or v not in values:
            continue
        index=values.index(v)
        for neighbor in (index+1,index-1):
            if not 0<=neighbor<len(values):
                continue
            mid=(v+values[neighbor])//2
            if mid in values:
                continue
            case={**args,field:mid}
            key=json.dumps(case,sort_keys=True)
            if key in seen:
                continue
            if len(rows)+len(additions)>=MAX_CASES:
                return additions
            additions.append(case)
            seen.add(key)
            if len(additions)>=limit:
                return additions
    return additions


def analyse(repo,left,right,contract,runner="docker",budget=None,fix=None,*,demo=None,explore=None,search=None):
    start=time.monotonic()
    if search and (budget is not None or explore):
        raise ProjectError("Use --search independently from --budget and --explore.")
    cases=expand(contract)
    if budget is not None and not 1<=budget<=MAX_CASES:
        raise ProjectError("Budget must be 1–2048.")
    target=contract["target"]
    language=contract.get("language","python")
    with TemporaryDirectory(prefix="gm-revs-") as folder:
        paths={}
        with revisions(repo,left,right,fix) as (store,ids):
            for label,oid in ids.items():
                paths[label]=Path(folder)/label
                snapshot(store,oid,paths[label],language)
        graph,diffs=inspect_changes(paths,target,language)
        rows=observe(paths,target,contract,cases,runner)
        proposed=[]
        if explore:
            proposed=propose(rows,contract.get("grid",{}),explore)
            rows.extend(observe(paths,target,contract,proposed,runner,len(rows),generated=True))
        eligible=[r for r in rows if r["score"] is not None]
        # All ranking finishes before the first merged result is requested.
        eligible.sort(key=lambda row:-row["score"])
        chosen=eligible[:budget]
        batch=[r["args"] for r in chosen]
        for row,res in zip(chosen,execute(paths["merged"],target,batch,runner,contract)):
            row["merged"]=res
            row["status"]="pass" if passes(res,contract) else "conflict"
        rounds=0
        if search:
            grid=contract.get("grid",{})
            if not isinstance(search,str) or search not in grid or not all(type(v)==int for v in grid[search]):
                raise ProjectError("Choose an integer grid field to search.")
            # Refine observed transitions. Each new input still needs four real outcomes.
            for _ in range(4):
                samples=next_cases(rows,search,min(6,MAX_CASES-len(rows)))
                if not samples:
                    break
                rounds+=1
                more=observe(paths,target,contract,samples,runner,len(rows),generated=True)
                rows.extend(more)
                proposed.extend(samples)
                valid=sorted((r for r in more if r["score"] is not None),key=lambda r:-r["score"])
                args=[r["args"] for r in valid]
                for row,res in zip(valid,execute(paths["merged"],target,args,runner,contract)):
                    row["merged"]=res
                    row["status"]="pass" if passes(res,contract) else "conflict"
                chosen.extend(valid)
                batch.extend(args)
                if boundaries(rows,search):
                    break
        counts=Counter(row["status"] for row in rows)
        verdict="conflict" if counts["conflict"] else (
                "incomplete" if counts["prior"] or counts["untested"] else "clear")
        patch=None
        if demo and language=="python" and counts["conflict"] and not fix:
            paths["fixed"]=Path(folder)/"fixed"
            shutil.copytree(paths["merged"],paths["fixed"])
            patch=prepare_demo_fix(paths["fixed"],contract)
        elif fix:
            from .source import diff
            previous,current=paths["merged"],paths["fixed"]
            files=sorted({f.relative_to(root) for root in (previous,current)
                          for f in root.rglob("*") if f.is_file()})
            patches=[]
            for file in files:
                old,new=[(base/file).read_text(encoding="utf8",errors="replace")
                         if (base/file).exists() else "" for base in (previous,current)]
                if old!=new:
                    patches.append(diff(old,new,file.as_posix()))
            patch="".join(patches)[:24000]
        verification=None
        if "fixed" in paths and chosen:
            preserved=0
            repaired=0
            for row,res in zip(chosen,execute(paths["fixed"],target,batch,runner,contract)):
                row["fixed"]=res
                if row["status"]=="pass" and res==row["merged"]:
                    preserved+=1
                if row["status"]=="conflict" and passes(res,contract):
                    repaired+=1
            verification={"preserved":preserved, "repaired":repaired,"patch":patch,
               "ref":fix,"verified":preserved==counts["pass"] and repaired==counts["conflict"]}
    for row in rows:
        row["failed"]=[k for k in ("base","left","right","merged","fixed")
                       if k in row and not passes(row[k],contract)]
    rows.sort(key=lambda r:(["conflict","prior","pass","untested"].index(r["status"]),-(r["score"] or 0)))
    return dict(language=language,project=Path(repo).resolve().name,scenario=demo,refs=dict(left=left,right=right),ids=ids,
      search=search,rounds=rounds,boundaries=boundaries(rows,search) if search else [],
      contract=contract,rows=rows,counts={k:counts[k] for k in ["conflict","pass","untested","prior"]},
      graph=graph,diffs=diffs,verification=verification,verdict=verdict,runner=runner,
      candidates=len(rows),generated=len(proposed),tested=len(chosen),model_rows=model()["training_rows"],
      trees=len(model()["trees"]),seconds=round(time.monotonic()-start,2))


def run_demo(scenario="checkout",custom=None,budget=None,explore=False,search=None):
    if scenario not in demos.SCENARIOS:
        raise ProjectError("Unknown demo.")
    with TemporaryDirectory(prefix="gm-demo-") as folder:
        repo,c,left,right=demos.create(folder,scenario)
        if custom is not None:
            grid=c["grid"]
            if (not isinstance(custom,dict) or set(custom)!=set(grid) or
                any(type(custom[k])!=type(grid[k][0]) for k in grid)
                or not 0<=custom[next(iter(grid))]<=1_000_000):
                raise ProjectError("Use true/false switches and a whole number from 0 to 1,000,000.")
            c["cases"]=[custom]
        return analyse(repo,left,right,c,runner="local",budget=budget,demo=scenario,
                       explore=next(iter(c["grid"])) if explore else None,search=search)
