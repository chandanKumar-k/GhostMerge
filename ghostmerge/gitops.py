"""Read immutable Git objects. The merge is created in a disposable object store."""
import os
import re
import subprocess
from pathlib import Path
from contextlib import contextmanager
from tempfile import TemporaryDirectory


class ProjectError(ValueError):
    pass


def git(path, *args, binary=False, stdin=None):
    env = {k:v for k,v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull,
               GIT_TERMINAL_PROMPT="0", GIT_OPTIONAL_LOCKS="0", LC_ALL="C")
    try:
        p = subprocess.run(["git", "-C",str(path),"-c","core.autocrlf=false",
            "-c","commit.gpgsign=false","-c","user.name=GhostMerge Demo",
            "-c","user.email=demo@example.invalid", *args], env=env, input=stdin,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=150 if args[0]=="fetch" else 35)
    except FileNotFoundError:
        raise ProjectError("Install Git and reopen the terminal.") from None
    if p.returncode:
        if args[0]=="merge-base" and p.returncode==1:
            raise ProjectError("No common ancestor was found. Check the selected refs and history depth.")
        detail = (p.stderr or p.stdout).decode("utf8","replace").strip()[:600]
        if args[0]=="merge-tree" and p.returncode==1:
            # A conflicted --write-tree result starts with a tree ID. Setup
            # errors can use the same exit status without producing a tree.
            first=p.stdout.split(b"\n",1)[0].strip()
            if re.fullmatch(rb"(?:[0-9a-f]{40}|[0-9a-f]{64})",first):
                raise ProjectError("Git found a merge conflict. Resolve it first. "+detail)
            raise ProjectError("Git could not prepare the trial merge. "+detail)
        raise ProjectError(f"git {args[0]}: {detail}")
    return p.stdout if binary else p.stdout.decode("utf8").strip()


def resolve(repo, ref):
    if not isinstance(ref,str) or not ref or ref.startswith("-") or not re.fullmatch(r"[\w./@-]+",ref):
        raise ProjectError("Use a branch name, tag, or commit ID.")
    return git(repo,"rev-parse","--verify","--end-of-options",ref+"^{commit}")


@contextmanager
def revisions(repo, left, right, fix=None):
    repo = Path(repo).resolve()
    a,b = resolve(repo,left),resolve(repo,right)
    bases = git(repo,"merge-base","--all",a,b).splitlines()
    if len(bases)!=1:
        raise ProjectError("A single common ancestor is required.")
    objects = git(repo,"rev-parse","--path-format=absolute","--git-path","objects")
    fmt = git(repo,"rev-parse","--show-object-format")
    with TemporaryDirectory(prefix="gm-objects-") as directory:
        temp = Path(directory)
        git(temp,"init","--bare","-q","--object-format="+fmt)
        # An extra CR becomes part of the path when Git reads its alternates file.
        (temp/"objects/info/alternates").write_text(Path(objects).as_posix()+"\n",encoding="utf8",newline="\n")
        version = tuple(map(int,re.search(r"(\d+)\.(\d+)",git(temp,"--version")).groups()))
        if version >= (2,38):
            merged = git(temp,"merge-tree","--write-tree",a,b).splitlines()[0]
        else:
            # Older Git can combine independent files without checking out a worktree.
            git(temp,"read-tree","-i","-m",bases[0],a,b)
            if git(temp,"ls-files","--unmerged"):
                raise ProjectError("Overlapping file changes require Git 2.38 or newer.")
            merged = git(temp,"write-tree")
        ids = {"base":bases[0],"left":a,"right":b,"merged":merged}
        if fix:
            ids["fixed"] = resolve(repo,fix)
        yield temp,ids


def snapshot(store, tree, folder, language='python'):
    """Extract regular language files only, ignoring links and submodules."""
    from .languages import EXTENSIONS
    folder.mkdir()
    listing = git(store,"ls-tree","-rzl",tree,binary=True)
    files = []
    seen = set()
    size = 0
    for entry in listing.split(b"\0"):
        if not entry:
            continue
        meta, raw = entry.split(b"\t",1)
        mode,kind,oid,length = meta.split()
        if mode not in (b"100644",b"100755"):
            continue
        if not (raw.endswith(EXTENSIONS[language]) or
                (language=="javascript" and raw.split(b"/")[-1]==b"package.json")):
            continue
        name = raw.decode("utf8")
        if any(p in ("",".","..") for p in name.split("/")) or "\\" in name or ":" in name:
            raise ProjectError("Unsupported filename: "+name)
        if name.casefold() in seen:
            raise ProjectError("Two Python paths differ only by case.")
        seen.add(name.casefold())
        size += int(length)
        if size>12_000_000 or len(files)>=1500:
            raise ProjectError("Up to 1500 files and 12 MB of source per version are supported.")
        files.append((name,oid))
    if not files:
        raise ProjectError(f"No {language} files found in this revision.")
    blobs = git(store,"cat-file","--batch",binary=True,stdin=b"".join(o+b"\n" for _,o in files))
    pos=0
    for name,oid in files:
        end = blobs.index(b"\n",pos)
        obj,kind,length=blobs[pos:end].split()
        if obj!=oid or kind!=b"blob":
            raise ProjectError("Invalid Git object")
        pos=end+1
        target = folder/name
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(blobs[pos:pos+int(length)])
        pos+=int(length)+1
