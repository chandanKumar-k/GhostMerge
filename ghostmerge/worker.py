"""Child-process entry point. Runs only in the chosen local or Docker runner."""
import contextlib
import importlib
import json
import math
import os
import sys


def main():
    request = json.loads(sys.stdin.buffer.read())
    sys.path.insert(0,os.path.abspath(sys.argv[1]))
    module, func = request["target"].split(":")
    results = []
    with open(os.devnull,"w") as sink, contextlib.redirect_stdout(sink):
        try:
            f = getattr(importlib.import_module(module),func)
            if not callable(f):
                raise TypeError("Target must be callable")
        except Exception as exc:
            return {"error":f"Import failed: {type(exc).__name__}: {exc}"[:300]}
        for case in request["cases"]:
            try:
                value = f(**case)
                if type(value) not in (float,int) or not math.isfinite(value) or abs(value)>10**15:
                    raise ValueError("Expected a finite numeric result within ±10^15")
                results.append({"value":value})
            except Exception as exc:
                results.append({"error":f"{type(exc).__name__}: {exc}"[:220]})
    return {"results":results}


if __name__=="__main__":
    sys.stdout.write(json.dumps(main(),allow_nan=False))
