"""Reproduce three examples and a regression seeded into a copy of GhostMerge itself."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from ghostmerge.gitops import git
from ghostmerge.engine import run_demo,analyse

ROOT=Path(__file__).resolve().parents[1]


def self_check():
    """Exercise the real expand() cap with two independent grid-size increases."""
    with TemporaryDirectory(prefix="gm-eval-") as tmp:
        path=Path(tmp)/"grid-capacity"
        path.mkdir()
        git(path,"init","-b","main","-q")
        package=path/"ghostmerge"
        package.mkdir()
        for p in (ROOT/"ghostmerge").glob("*.py"):
            (package/p.name).write_bytes(p.read_bytes())
        (path/"sizes.py").write_text("SIZES = 8\n",encoding="utf8")
        (path/"plans.py").write_text("PLANS = 8\n",encoding="utf8")
        wrapper='''from ghostmerge.engine import expand
from sizes import SIZES
from plans import PLANS

def count(regions):
    grid={"size":list(range(SIZES)), "plan":list(range(PLANS)), "region":list(range(regions))}
    return len(expand({"target":"example:quote", "min":0, "grid":grid}))
'''
        (path/"adapter.py").write_text(wrapper,encoding="utf8")
        git(path,"add",".")
        git(path,"commit","-qm","Baseline grid capacity")
        for module in ("sizes","plans"):
            git(path,"switch","-qc","more-"+module,"main")
            (path/(module+".py")).write_text(module.upper()+" = 32\n",encoding="utf8")
            git(path,"commit","-qam","Expand "+module)
        contract={"target":"adapter:count","min":1,"max":2048,"grid":{"regions":[1,2,3,4,5,6,7,8]}}
        return analyse(path,"more-sizes","more-plans",contract,"local")


def evaluate():
    reports=[run_demo(s) for s in ("checkout","quota","shipping")]+[self_check()]
    summary=[]
    for r in reports:
        rows=sorted((x for x in r["rows"] if x["status"] in ("conflict","pass")),key=lambda x:x["id"])
        hits=lambda items:sum(x["status"]=="conflict" for x in items[:5])
        summary.append(dict(repository=r["project"],tested=r["tested"],
            failures=r["counts"]["conflict"],prior=r["counts"]["prior"],first_five=hits(rows),
            ranked_five=hits(sorted(rows,key=lambda x:-x["score"]))))
    return summary


if __name__=="__main__":
    print(json.dumps(evaluate(),indent=2))
