import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from contextlib import redirect_stdout
import json
import io
import shutil

from ghostmerge.engine import analyse,expand,run_demo
from ghostmerge.gitops import ProjectError,git,resolve
from ghostmerge.projects import (load_workspace,run_workspace,checkout_example,
                                 fetch_github,github_ref,fetch_refs)
from ghostmerge.__main__ import cli
from ghostmerge.report import render
from research.evaluate import self_check

ROOT=Path(__file__).resolve().parents[1]


class BranchWorkflow(unittest.TestCase):
    def setUp(self):
        self.temp=TemporaryDirectory(prefix="Student Files ")
        self.addCleanup(self.temp.cleanup)
        self.path=Path(self.temp.name)

    def sample(self,lang):
        repo=checkout_example(self.path,lang)
        contract=json.loads((repo/"contract.json").read_text(encoding="utf8"))
        return repo,contract

    def validate_language(self,lang):
        repo,contract=self.sample(lang)
        result=analyse(repo,"sale","coupon",contract,"local",fix="candidate")
        self.assertEqual(result["counts"]["conflict"],5)
        self.assertEqual(result["rows"][0]["merged"]["value"],-10)
        self.assertEqual(result["verification"]["repaired"],5)
        self.assertTrue(result["verification"]["verified"])
        self.assertTrue(result["verification"]["patch"])
        self.assertEqual(result["language"],lang)
        self.assertTrue(result["diffs"]["left"])
        self.assertEqual(git(repo,"status","--porcelain"),"")

    def test_sample_python(self):
        self.validate_language("python")

    @unittest.skipUnless(shutil.which("node"),"optional Node.js")
    def test_sample_node(self):
        self.validate_language("javascript")

    @unittest.skipUnless(shutil.which("java"),"optional JDK")
    def test_sample_java(self):
        self.validate_language("java")

    def test_workspace_and_pins(self):
        repo,_=self.sample("python")
        config=dict(enabled=True,repository=repo.name,left="sale",right="coupon",fix="candidate",
                    runner="local",trustLocal=True,contract=repo.name+"/contract.json",explore="subtotal")
        path=self.path/"project.json"
        path.write_text(json.dumps(config))
        ws=load_workspace(path)
        git(repo,"branch","-f","sale","main")
        r=run_workspace(ws,search=True)
        self.assertEqual(r["ids"]["left"],ws["pinned"]["left"])
        self.assertNotEqual(r["ids"]["left"],resolve(repo,"sale"))
        self.assertTrue(r["workspace"])
        self.assertEqual(r["boundaries"][0]["fail"],122)
        self.assertEqual(r["boundaries"][0]["passed"],123)
        self.assertIn("Find boundary",render([r],live=True))

    def test_workspace_trust(self):
        settings=self.path/"project.json"
        settings.write_text('{"enabled":false}')
        self.assertIsNone(load_workspace(settings))
        settings.write_text(json.dumps(dict(enabled=True,repository="x",left="sale",right="coupon",
                            contract=str(ROOT/"examples/checkout.json"),trustLocal=False)))
        with self.assertRaisesRegex(ProjectError,"trustLocal"):
            load_workspace(settings)

    def test_github_remote_transport(self):
        repo,contract=self.sample("python")
        git(repo,"update-ref","refs/pull/17/head",resolve(repo,"sale"))
        dest=self.path/"pr-clone"
        def mirror(temp,remote,refs):
            self.assertEqual(remote,"https://github.com/example/demo.git")
            fetch_refs(temp,str(repo),refs)
        with patch("ghostmerge.projects.fetch_refs",side_effect=mirror):
            ids=fetch_github("example/demo",dest,"pr/17","coupon","candidate")
        self.assertEqual(ids["branch-a"],resolve(repo,"sale"))
        self.assertEqual(git(dest,"rev-parse","--is-bare-repository"),"true")
        self.assertTrue(analyse(dest,"branch-a","branch-b",contract,"local",fix="candidate")["verification"]["verified"])

    def test_reject_unknown_urls(self):
        for invalid in ("https://other.test/a","bad/../x","-option"):
            with self.assertRaises(ProjectError):
                fetch_github(invalid,self.path/"repo","main","sale")
        with self.assertRaises(ProjectError):
            github_ref("--all")

    def test_wrong_arguments(self):
        c={"target":"a:b","min":0,"grid":{"a":[10]},"language":"javascript","parameters":["b"]}
        with self.assertRaisesRegex(ProjectError,"parameters"):
            expand(c)

    def test_advanced_search(self):
        r=run_demo(search="subtotal")
        self.assertEqual(r["rounds"],2)
        self.assertEqual(r["boundaries"][0]["passed"],123)
        self.assertEqual(r["tested"],76)
        self.assertEqual(r["verification"]["repaired"],15)
        self.assertTrue(r["verification"]["verified"])
        with self.assertRaises(ProjectError):
            run_demo(search="member")

    def test_self_check(self):
        r=self_check()
        self.assertEqual(r["counts"]["conflict"],6)
        self.assertIn("2048",r["rows"][0]["merged"]["error"])

    def test_cli_practice(self):
        with redirect_stdout(io.StringIO()):
            self.assertEqual(cli(["practice","python","--destination",str(self.path)]),0)

    def test_vscode_files(self):
        configurations=json.loads((ROOT/".vscode/launch.json").read_text())["configurations"]
        for config in configurations:
            self.assertEqual(config["type"],"debugpy")
            self.assertTrue((ROOT/config["program"].split("/",1)[1]).is_file())
        tasks=json.loads((ROOT/".vscode/tasks.json").read_text())["tasks"]
        self.assertEqual(len([t for t in tasks if t.get("group",{}).get("isDefault")]),1)
