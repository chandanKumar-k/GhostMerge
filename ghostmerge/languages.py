"""Dependency-free adapters for numeric JavaScript and Java methods."""
from pathlib import Path
import base64
import os
import json
import shutil
import subprocess
import tempfile
from .gitops import ProjectError

EXTENSIONS={"python":(b".py",),"javascript":(b".js",b".cjs",b".mjs"),"java":(b".java",)}


def child_env():
    # Avoid inheriting credentials, custom classpaths or language-specific startup flags.
    return {k:v for k,v in os.environ.items() if k.upper() in
            ("SYSTEMROOT","WINDIR","LANG","LC_ALL","TEMP","TMP","TMPDIR","PATH","JAVA_HOME")}


def invoke(args,folder,payload=None,timeout=30):
    try:
        proc=subprocess.run(args,input=payload if payload is not None else b"",
                            stdout=subprocess.PIPE,stderr=subprocess.PIPE,
                            cwd=str(folder),env=child_env(),timeout=timeout)
    except (OSError,subprocess.TimeoutExpired) as exc:
        raise ProjectError("Language worker failed to start or timed out: "+str(exc)) from exc
    if proc.returncode:
        raise ProjectError("Language worker failed: "+proc.stderr.decode("utf8","replace")[-1000:])
    return proc.stdout


def javascript(folder,target,cases,params):
    node=shutil.which("node")
    if not node:
        raise ProjectError("JavaScript requires Node.js 18+ on PATH. Restart VS Code after installing it.")
    script=Path(__file__).resolve().with_name("js_worker.cjs")
    data=json.dumps(dict(target=target,cases=cases,parameters=params)).encode()
    try:
        response=json.loads(invoke([node,str(script),str(folder.resolve())],folder,data))
    except (UnicodeError,json.JSONDecodeError) as exc:
        raise ProjectError("Unexpected data on JavaScript stdout") from exc
    if "error" in response:
        raise ProjectError(response["error"])
    return response.get("results")


def literal(value):
    """Emit typed data. User-supplied strings never become Java syntax."""
    if value is None:
        return "null"
    if type(value) is bool:
        return str(value).lower()
    if isinstance(value,str):
        data=base64.b64encode(value.encode("utf8")).decode("ascii")
        return 'new String(java.util.Base64.getDecoder().decode("'+data+'"),java.nio.charset.StandardCharsets.UTF_8)'
    if type(value) is int:
        return str(value)+("L" if not -2147483648<=value<=2147483647 else "")
    return repr(value)


def driver(target,params,cases):
    method=target.replace(":",".")
    functions=[]
    calls=[]
    for i,item in enumerate(cases):
        args=",".join(literal(item[k]) for k in params)
        functions.append(
            "static void c%d(){try{ emit(%s(%s)); }catch(Exception e){fail(e.toString());}}"%
            (i,method,args))
        calls.append("c%d();"%i)
    return """public class GMTrialRunner {
    static final java.io.PrintStream OUT=System.out;
    static void emit(Number n){
        if(n==null || !Double.isFinite(n.doubleValue()) || Math.abs(n.doubleValue())>1e15)
            fail("Expected a finite number within +/- 10^15");
        else OUT.println("V"+n.doubleValue());
    }
    static void fail(String s){
        OUT.println("E"+java.util.Base64.getEncoder().encodeToString(
            s.substring(0,Math.min(s.length(),220)).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }
    public static void main(String[] args){
        System.setOut(new java.io.PrintStream(java.io.OutputStream.nullOutputStream()));
        """+"\n".join(calls)+"\n}\n"+"\n".join(functions)+"\n}\n"


def java(folder,target,cases,params):
    java_bin=shutil.which("java")
    if not java_bin:
        raise ProjectError("Java requires JDK 17+ on PATH. Restart VS Code after installing it.")
    compiler=shutil.which("javac")
    command=([compiler] if compiler else [java_bin,"-m","jdk.compiler/com.sun.tools.javac.Main"])
    with tempfile.TemporaryDirectory(prefix="gm-java-") as out:
        bridge=Path(out)/"GMTrialRunner.java"
        bridge.write_text(driver(target,params,cases),encoding="utf8")
        invoke(command+["-encoding","UTF-8","-proc:none","-d",out,"-classpath",out,
                        "-sourcepath",str(folder.resolve()),str(bridge)],folder)
        stdout=invoke([java_bin,"-Xmx160m","-cp",out,"GMTrialRunner"],folder)
    results=[]
    for line in stdout.splitlines():
        if line.startswith(b"V"):
            value=float(line[1:])
            results.append({"value":int(value) if value.is_integer() else value})
        elif line.startswith(b"E"):
            results.append({"error":base64.b64decode(line[1:]).decode("utf8","replace")})
        else:
            raise ProjectError("Unexpected data on Java stdout")
    return results


def run_foreign(folder,target,cases,runner,language,params):
    if not cases:
        return []
    if runner!="local":
        raise ProjectError("JavaScript and Java support trusted local execution only.")
    fn={"java":java,"javascript":javascript}[language]
    out=fn(folder,target,cases,params)
    if not isinstance(out,list) or len(out)!=len(cases):
        raise ProjectError("Unexpected number of worker results")
    return out
