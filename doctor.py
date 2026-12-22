"""Quick local preflight. This script never installs software."""
import sys
import subprocess
from pathlib import Path
import shutil


def main():
    print("GhostMerge | Local setup\n")
    print("Python:",sys.version.split()[0],sys.executable)
    ok=sys.version_info>=(3,10)
    if not ok:
        print("Select Python 3.10 or later in VS Code.")
    for program,flag in (("git","--version"),("node","--version"),("java","-version"),("docker","--version")):
        path=shutil.which(program)
        if not path:
            print(program, "missing. Install Git and restart VS Code." if program=="git" else "not installed (optional)")
            if program=="git":
                ok=False
        else:
            p=subprocess.run([path,flag],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=10)
            print(program,":",p.stdout.strip().splitlines()[0])
    if not ok:
        return 2
    from ghostmerge.engine import run_demo
    try:
        r=run_demo()
    except Exception as e:
        print("Could not run the checkout example:",e)
        return 2
    if r["tested"]!=64 or r["counts"]["conflict"]!=5 or not r["verification"]["verified"]:
        print("The expected example output has changed. Check the sample data.")
        return 1
    print("\nREADY. Checkout found five failing inputs and verified the patch.")
    print("Run python start.py or select GhostMerge | Start dashboard and press F5.")
    return 0


if __name__=="__main__":
    raise SystemExit(main())
