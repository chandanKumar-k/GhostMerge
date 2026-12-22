"""Small static call graph, real branch diffs and a review-only patch for the examples."""
import ast
import difflib
from pathlib import Path


def diff(a,b,path):
    return "".join(difflib.unified_diff(a.splitlines(True),b.splitlines(True),
                fromfile="a/"+path,tofile="b/"+path,n=3))


def functions(root):
    index={}
    for file in sorted(root.rglob("*.py")):
        path=file.relative_to(root)
        mod=".".join(path.with_suffix("").parts)
        try:
            src=file.read_text(encoding="utf8")
            tree=ast.parse(src)
        except (SyntaxError, UnicodeError):
            continue
        aliases={}
        for node in tree.body:
            if isinstance(node,ast.ImportFrom) and node.module and not node.level:
                for item in node.names:
                    aliases[item.asname or item.name]=node.module+"."+item.name
            if isinstance(node,ast.Import):
                for item in node.names:
                    aliases[item.asname or item.name]=item.name
        for node in tree.body:
            if not isinstance(node,ast.FunctionDef):
                continue
            calls=set()
            for call in ast.walk(node):
                if not isinstance(call,ast.Call):
                    continue
                if isinstance(call.func,ast.Name):
                    name=call.func.id
                    calls.add(aliases.get(name,mod+"."+name))
                elif isinstance(call.func,ast.Attribute) and isinstance(call.func.value,ast.Name):
                    name=call.func.value.id
                    calls.add(aliases.get(name,name)+"."+call.func.attr)
            index[mod+"."+node.name]=dict(path=path.as_posix(),line=node.lineno,
                text=ast.get_source_segment(src,node) or "",tree=ast.dump(node),calls=sorted(calls))
    return index


def inspect_changes(paths,target,language='python'):
    indexes={k:functions(paths[k]) for k in ("base","left","right","merged")} if language=="python" else {"merged":{}}
    root=target.replace(":",".")
    graph=[]
    todo=[root]
    seen=set()
    while todo and len(graph)<100:
        name=todo.pop(0)
        if name in seen or name not in indexes["merged"]:
            continue
        seen.add(name)
        info=indexes["merged"][name]
        calls=[v for v in info["calls"] if v in indexes["merged"]]
        sides=[side for side in ("left","right") if
          indexes[side].get(name,{}).get("tree")!=indexes["base"].get(name,{}).get("tree")]
        graph.append({"name":name,"file":info["path"],"line":info["line"],"changed":sides,
                      "calls":calls,"code":info["text"][:4000]})
        todo.extend(calls)
    patches={}
    for label in ("left","right"):
        a,b=paths["base"],paths[label]
        files=sorted({f.relative_to(p) for p in (a,b) for f in p.rglob("*") if f.is_file()})
        changes=[]
        for path in files:
            old,new=[(p/path).read_text(encoding="utf8",errors="replace") if
                     (p/path).exists() else "" for p in (a,b)]
            if old!=new:
                changes.append(diff(old,new,path.as_posix()))
            if sum(map(len,changes))>24000:
                break
        patches[label]="".join(changes)[:24000]
    return graph,patches


def prepare_demo_fix(folder,c):
    """Wrap the final return of the known demo target. Never edit users' files."""
    path=Path(folder)/"service.py"
    src=path.read_text(encoding="utf8")
    node=next(n for n in ast.walk(ast.parse(src)) if isinstance(n,ast.Return))
    expression=ast.get_source_segment(src,node.value)
    replacement=expression
    if "min" in c:
        replacement=f"max({c['min']}, {replacement})"
    if "max" in c:
        replacement=f"min({c['max']}, {replacement})"
    updated=src.replace("return "+expression, "return "+replacement,1)
    path.write_text(updated,encoding="utf8",newline="\n")
    return diff(src,updated,"service.py")
