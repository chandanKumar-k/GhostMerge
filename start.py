"""Loopback dashboard. Only built-in cases and a pre-approved, pinned workspace run."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from subprocess import SubprocessError
import sys
import threading
import webbrowser
from ghostmerge.demos import SCENARIOS
from ghostmerge.engine import run_demo
from ghostmerge.report import render
from pathlib import Path
from ghostmerge.projects import load_workspace,run_workspace

busy=threading.Lock()


class DemoHandler(BaseHTTPRequestHandler):
    def reply(self,status,body,kind="application/json"):
        data=body.encode("utf8")
        self.send_response(status)
        self.send_header("Content-Type",kind+"; charset=utf-8")
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path=="/":
            return self.reply(200,self.server.page,"text/html")
        return self.reply(404,"{}")

    def do_POST(self):
        origin="http://127.0.0.1:"+str(self.server.server_port)
        if (self.path!="/run" or self.headers.get("Origin")!=origin or
            self.headers.get("Host")!=origin[7:] or self.headers.get("Content-Type")!="application/json"):
            return self.reply(403,"{}")
        if not busy.acquire(blocking=False):
            return self.reply(429,json.dumps({"error":"Already running. Retry in a moment."}))
        try:
            length=int(self.headers.get("Content-Length","0"))
            if not 0<length<1024:
                raise ValueError("Invalid request length")
            req=json.loads(self.rfile.read(length))
            if not isinstance(req,dict) or not isinstance(req.get("scenario"),str):
                raise ValueError("Invalid request")
            scenario=req["scenario"]
            edge=req.get("explore") is True
            search=req.get("search") is True
            if scenario=="__workspace__":
                result=run_workspace(getattr(self.server,"workspace",None),extra=edge,search=search)
            else:
                if scenario not in SCENARIOS:
                    raise ValueError("Unknown example.")
                result=run_demo(scenario,req.get("custom"),explore=edge,
                                search=SCENARIOS[scenario]["arg"] if search else None)
            return self.reply(200,json.dumps(result))
        except (ValueError,OSError,SubprocessError,OverflowError) as e:
            return self.reply(400,json.dumps({"error":str(e)}))
        finally:
            busy.release()


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--no-browser",action="store_true")
    p.add_argument("--port",type=int,default=0)
    p.add_argument("--settings",type=Path,default=Path(__file__).with_name("project.json"))
    p.add_argument("--examples-only",action="store_true")
    opts=p.parse_args()
    print("Preparing three Git examples and checking their results...",flush=True)
    try:
        reports=[run_demo(k) for k in SCENARIOS]
        workspace=load_workspace(opts.settings) if not opts.examples_only and opts.settings.exists() else None
        if workspace:
            print("Running your configured project on",workspace["pinned"],flush=True)
            reports.insert(0,run_workspace(workspace))
        page=render(reports,live=True)
    except (ValueError,OSError,SubprocessError) as err:
        sys.exit(f"{err}\nRun python doctor.py to check your setup. To skip project.json run python start.py --examples-only.")
    with ThreadingHTTPServer(("127.0.0.1",opts.port),DemoHandler) as server:
        server.page=page
        server.workspace=workspace
        url=f"http://127.0.0.1:{server.server_port}"
        print(f"Open {url} in your browser. Press Ctrl+C to stop.",flush=True)
        if not opts.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__=="__main__":
    main()
