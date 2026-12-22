"""Self-contained HTML reports. No CDN, third-party fonts or analytics."""
from pathlib import Path
import json
from .demos import SCENARIOS

UI=Path(__file__).with_name("ui")


def render(reports,live=False):
    model=json.loads((UI/"intent.json").read_text(encoding="utf8"))
    payload={"chatModel":model,"reports":reports,"live":live,"examples":{name:{
        k:s[k] for k in ("title","summary","rule","repo")} for name,s in SCENARIOS.items()}}
    # Escape embedded data so even code snippets with HTML remain inert.
    data=json.dumps(payload,ensure_ascii=True,allow_nan=False).replace("<",r"\u003c").replace(">",r"\u003e")
    def read(f):
        return (UI/f).read_text(encoding="utf8")
    return (read("index.html").replace("/*STYLE*/",read("style.css")+"\n"+read("chat.css"))
            .replace("/*APP*/","\n".join(read(f) for f in ("lab.js","answers.js","app.js","chat.js"))).replace("/*DATA*/",data))


def save(path,reports):
    Path(path).write_text(render(reports),encoding="utf8")
