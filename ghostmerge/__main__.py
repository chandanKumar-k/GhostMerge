"""Command-line entry point. See python -m ghostmerge --help."""
import argparse
import json
import sys
from pathlib import Path
from subprocess import SubprocessError
from . import demos
from .engine import run_demo,analyse
from .report import save
from .projects import fetch_github,checkout_example,load_workspace,run_workspace


def cli(argv=None):
    parser=argparse.ArgumentParser(prog="ghostmerge",description="Test how two branches interact using a numeric contract.")
    commands=parser.add_subparsers(dest="command",required=True)
    demo=commands.add_parser("demo",help="Run a built-in temporary Git history.")
    demo.add_argument("--scenario",choices=[*demos.SCENARIOS,"all"],default="checkout")
    demo.add_argument("--explore",action="store_true",help="Generate extra inputs near high-ranked cases")
    init=commands.add_parser("example",help="Create an editable demo Git repository in a new subfolder.")
    init.add_argument("destination",type=Path)
    init.add_argument("--scenario",choices=demos.SCENARIOS,default="checkout")
    check=commands.add_parser("check",help="Compare commits in a local, trusted Git repository.")
    check.add_argument("repo",type=Path)
    check.add_argument("--left",required=True)
    check.add_argument("--right",required=True)
    check.add_argument("--contract",type=Path,required=True)
    check.add_argument("--explore",metavar="INTEGER_FIELD",help="Probe intermediate integer values between grid points")
    check.add_argument("--fix-ref",help="Optional additional Git ref with a proposed fix")
    check.add_argument("--runner",choices=["local","docker"],default="docker")
    check.add_argument("--trust-local",action="store_true",help="Execute trusted code on this computer")
    practice=commands.add_parser("practice",help="Create a four-branch editable checkout project.")
    practice.add_argument("language",choices=["python","javascript","java"])
    practice.add_argument("--destination",type=Path,default=Path("practice"))
    gh=commands.add_parser("github",help="Fetch two public GitHub branches or PR heads for local review.")
    gh.add_argument("slug",help="owner/repository")
    gh.add_argument("destination",type=Path)
    gh.add_argument("--left",required=True)
    gh.add_argument("--right",required=True)
    gh.add_argument("--fix-ref")
    ws=commands.add_parser("workspace",help="Run the enabled project.json settings.")
    ws.add_argument("--settings",default=Path("project.json"),type=Path)
    ws.add_argument("--explore",action="store_true")
    for p in (demo,check):
        p.add_argument("--search",metavar="INTEGER_FIELD",help="Refine integer boundaries using model scores and observed outcomes")
    for p in (demo,check,ws):
        if p!=ws:
            p.add_argument("--budget",type=int,help="Maximum number of ranked inputs to run on the merged snapshot")
        p.add_argument("--report",type=Path,help="Write self-contained HTML")
        p.add_argument("--json",type=Path,help="Write JSON evidence")
    a=parser.parse_args(argv)
    try:
        if a.command=="practice":
            repo=checkout_example(a.destination,a.language)
            print("Created",repo,"with branches main, sale, coupon and candidate.")
            print(f"Compare with: python -m ghostmerge check {repo} --left sale --right coupon --fix-ref candidate --contract {repo}/contract.json --runner local --trust-local --report review.html")
            return 0
        if a.command=="github":
            ids=fetch_github(a.slug,a.destination,a.left,a.right,a.fix_ref)
            print("Fetched GitHub refs into",a.destination)
            print(json.dumps(ids,indent=2))
            print("Inspect these revisions before running any code. Nothing was executed or pushed.")
            return 0
        if a.command=="example":
            repo,_,left,right=demos.create(a.destination,a.scenario)
            print(f"Created {repo} with branches {left} and {right}")
            return 0
        if a.command=="workspace":
            reports=[run_workspace(load_workspace(a.settings),extra=a.explore)]
        elif a.command=="demo":
            names=demos.SCENARIOS if a.scenario=="all" else [a.scenario]
            reports=[run_demo(k,budget=a.budget,explore=a.explore,search=a.search) for k in names]
        else:
            if a.runner=="local" and not a.trust_local:
                parser.error("Local mode executes the selected commits. Only use --trust-local with your own trusted code.")
            contract=json.loads(a.contract.read_text(encoding="utf-8-sig"))
            reports=[analyse(a.repo,a.left,a.right,contract,a.runner,a.budget,a.fix_ref,explore=a.explore,search=a.search)]
        for r in reports:
            print(f"{r['project']} | {r['verdict'].upper()} | {r['tested']}/{r['candidates']} checked | "
                  f"{r['counts']['conflict']} merge-only failures | {r['counts']['prior']} prior failures")
            for row in r["rows"][:3]:
                if row["status"] in ("conflict","prior"):
                    print(json.dumps(row,ensure_ascii=True))
            if r["boundaries"]:
                print("Adjacent failure/pass:",json.dumps(r["boundaries"][:5]))
            if r["verification"]:
                print("Candidate passed checked cases:",r["verification"]["verified"])
        if a.report:
            save(a.report,reports)
            print("Report:",a.report)
        if a.json:
            a.json.write_text(json.dumps(reports,indent=2)+"\n",encoding="utf8")
        if a.command in ("check","workspace"):
            return {"clear":0,"conflict":1,"incomplete":3}[reports[0]["verdict"]]
        return 0
    except (ValueError,OSError,SubprocessError,OverflowError) as e:
        print(f"GhostMerge could not complete: {e}",file=sys.stderr)
        return 2


if __name__=="__main__":
    raise SystemExit(cli())
