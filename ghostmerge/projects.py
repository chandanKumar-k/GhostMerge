"""Review a configured project and fetch optional public GitHub branch snapshots."""
from pathlib import Path
import json
import re
import tempfile
import shutil
from .gitops import ProjectError, git, resolve
from .engine import analyse,expand

ROOT = Path(__file__).resolve().parents[1]


def github_ref(name):
    match=re.fullmatch(r"pr/([1-9][0-9]*)",name)
    if match:
        return "refs/pull/"+match[1]+"/head"
    if (not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9._/-]*",name) or ".." in name
            or "//" in name or name.endswith("/") or name.endswith(".lock")):
        raise ProjectError("Use a GitHub branch name or pr/123")
    return "refs/heads/"+name


def fetch_refs(directory,remote,refs):
    """Fetch only the selected refs into a new bare repository. Never push or check out."""
    git(directory,"init","--bare","-q")
    specs=[f"+{github_ref(name)}:refs/heads/{local}" for local,name in refs.items()]
    git(directory,"fetch","--no-tags","--no-recurse-submodules","--quiet",remote,*specs)


def fetch_github(slug,directory,left,right,fix=None):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9_][A-Za-z0-9_.-]*",slug):
        raise ProjectError("Use a public GitHub owner/repository, without a URL.")
    directory=Path(directory).resolve()
    if directory.exists():
        raise ProjectError("Choose a new directory. Existing copies are never overwritten.")
    refs={"branch-a":left,"branch-b":right}
    if fix:
        refs["candidate"]=fix
    directory.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=directory.parent,prefix="gm-download-") as base:
        temp=Path(base)/"repo"
        temp.mkdir()
        fetch_refs(temp,"https://github.com/"+slug+".git",refs)
        temp.rename(directory)
    return {name:resolve(directory,name) for name in refs}


def load_workspace(path):
    """Resolve paths at the settings file and pin exact commits for one app session."""
    config=Path(path).resolve()
    settings=json.loads(config.read_text(encoding="utf-8-sig"))
    if not isinstance(settings,dict):
        raise ProjectError("project.json must contain one configuration object.")
    if settings.get("enabled") is not True:
        return None
    required=("repository","left","right","contract")
    if any(not isinstance(settings.get(k),str) or not settings[k] for k in required):
        raise ProjectError("Set repository, left, right and contract in project.json.")
    repo=(config.parent/settings["repository"]).resolve()
    contract=json.loads((config.parent/settings["contract"]).read_text(encoding="utf-8-sig"))
    expand(contract)
    if settings.get("explore") is not None:
        field=settings["explore"]
        if (not isinstance(field,str) or field not in contract.get("grid",{}) or
            not all(type(v) is int for v in contract["grid"][field])):
            raise ProjectError("Set explore to an integer grid field or null in project.json.")
    runner=settings.get("runner","local")
    if runner not in ("local","docker") or (runner=="local" and settings.get("trustLocal") is not True):
        raise ProjectError("Read both revisions before setting trustLocal to true in project.json.")
    if not repo.is_dir():
        raise ProjectError(f"Cannot find {repo}. Create the sample project or change repository.")
    names={k:settings[k] for k in ("left","right","fix") if settings.get(k)}
    pinned={k:resolve(repo,name) for k,name in names.items()}
    budget=settings.get("budget")
    if budget is not None and type(budget)!=int:
        raise ProjectError("budget must be a positive integer or null.")
    return dict(repo=repo,contract=contract,runner=runner,refs=names,pinned=pinned,
                budget=budget,explore=settings.get("explore"))


def run_workspace(ws,extra=False,search=False):
    if ws is None:
        raise ProjectError("No project is enabled. Open project.json in VS Code.")
    ids=ws["pinned"]
    report=analyse(ws["repo"],ids["left"],ids["right"],ws["contract"],ws["runner"],
        ws["budget"],ids.get("fix"),explore=ws["explore"] if extra else None,
        search=ws["explore"] if search else None)
    report["refs"]={k:ws["refs"][k] for k in ("left","right")}
    report["workspace"]=True
    report["allowExplore"]=bool(ws["explore"]) and ws["budget"] is None
    if report["verification"]:
        report["verification"]["ref"]=ws["refs"]["fix"]
    return report


def checkout_example(destination,language):
    """Create a complete three-branch practice repository with a separate candidate fix."""
    repo=Path(destination)/("checkout-"+language)
    repo.mkdir(parents=True,exist_ok=False)
    git(repo,"init","-q","-b","main")
    src=ROOT/"samples"/language
    shutil.copytree(src/"base",repo,dirs_exist_ok=True)
    shutil.copy(src/"contract.json",repo/"contract.json")
    git(repo,"add",".")
    git(repo,"commit","-qm","Add checkout and its output contract")
    for label,branch in (("left","sale"),("right","coupon")):
        git(repo,"switch","-qc",branch,"main")
        shutil.copytree(src/label,repo,dirs_exist_ok=True)
        git(repo,"add",".")
        git(repo,"commit","-qm","Enable "+branch)
    git(repo,"switch","-qc","candidate","sale")
    git(repo,"merge","--quiet","--no-ff","-m","Trial integration","coupon")
    shutil.copytree(src/"fix",repo,dirs_exist_ok=True)
    git(repo,"add",".")
    git(repo,"commit","-qm","Prevent negative prices")
    git(repo,"switch","-q","main")
    return repo
