"""Active search along one integer dimension, holding other inputs fixed."""
from collections import defaultdict
import json


def intervals(rows,field):
    groups=defaultdict(list)
    for row in rows:
        if row["status"] not in ("pass","conflict") or type(row["args"].get(field))!=int:
            continue
        group={k:v for k,v in row["args"].items() if k!=field}
        groups[json.dumps(group,sort_keys=True)].append(row)
    for group,points in groups.items():
        points.sort(key=lambda row:row["args"][field])
        for a,b in zip(points,points[1:]):
            yield json.loads(group),a,b,a["args"][field],b["args"][field]


def next_cases(rows,field,count):
    """First refine a change in verdict, then explore intervals with high ML scores."""
    candidates=[]
    seen={json.dumps(r["args"],sort_keys=True) for r in rows}
    for group,a,b,lo,hi in intervals(rows,field):
        if hi-lo<2:
            continue
        opposite=a["status"]!=b["status"]
        uncertainty=abs(a["score"]-b["score"])
        priority=(opposite,max(a["score"],b["score"]),uncertainty,hi-lo)
        candidate={**a["args"],field:(lo+hi)//2}
        key=json.dumps(candidate,sort_keys=True)
        if key not in seen:
            candidates.append((priority,candidate))
            seen.add(key)
    return [item for _,item in sorted(candidates,key=lambda x:x[0],reverse=True)[:count]]


def boundaries(rows,field):
    found=[]
    for group,a,b,lo,hi in intervals(rows,field):
        if hi-lo==1 and a["status"]!=b["status"]:
            found.append(dict(field=field,other=group,fail=lo if a["status"]=="conflict" else hi,
                              passed=hi if a["status"]=="conflict" else lo))
    return found
