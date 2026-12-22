"""Batch execution with explicit trust boundaries."""
import json
from .languages import child_env
import subprocess
import sys
import uuid
from pathlib import Path
from .gitops import ProjectError

WORKER=Path(__file__).with_name("worker.py").resolve()


def execute(folder,target,cases,runner):
    if not cases:
        return []
    source = str(folder.resolve())
    name = "gm-"+uuid.uuid4().hex[:16]
    if runner=="docker":
        command=["docker","run","--rm","--pull=never","--name",name,"-i","--network=none",
          "--memory=256m","--cpus=1","--pids-limit=48","--read-only","--cap-drop=ALL",
          "--security-opt=no-new-privileges","--user=65534:65534","--tmpfs=/tmp:rw,noexec,size=16m",
          "--mount","type=bind,src="+source+",dst=/src,readonly",
          "--mount","type=bind,src="+str(WORKER)+",dst=/worker.py,readonly",
          "python:3.12-slim","python","-I","-B","-S","/worker.py","/src"]
    elif runner=="local":
        command=[sys.executable,"-I","-B","-S",str(WORKER),source]
    else:
        raise ProjectError("Unknown runner")
    env=None if runner=="docker" else child_env()
    try:
        p=subprocess.run(command,input=json.dumps(dict(target=target,cases=cases)).encode(),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=source,env=env,timeout=25)
    except FileNotFoundError:
        raise ProjectError("Runner unavailable. For Docker, install it and pull python:3.12-slim first.") from None
    except subprocess.TimeoutExpired:
        if runner=="docker":
            subprocess.run(["docker","rm","-f",name],capture_output=True,timeout=8)
        raise ProjectError("Worker exceeded the 25 second limit.") from None
    if p.returncode:
        raise ProjectError("Worker failed: "+p.stderr.decode("utf8","replace")[-500:])
    try:
        data=json.loads(p.stdout)
        if "error" in data:
            raise ProjectError(data["error"])
        results=data["results"]
        if len(results)!=len(cases):
            raise ProjectError("Unexpected result count")
        return results
    except (json.JSONDecodeError,KeyError,TypeError):
        raise ProjectError("Malformed worker output") from None
