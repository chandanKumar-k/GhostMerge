from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from ghostmerge.engine import analyse,run_demo,expand
from ghostmerge.gitops import git,ProjectError
from ghostmerge.rank import score
from ghostmerge.demos import create
from ghostmerge.report import render
from ghostmerge.__main__ import cli


class Scenarios(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.checkout=run_demo()
        cls.quota=run_demo("quota")
        cls.shipping=run_demo("shipping")

    def test_four_versions_and_fifth_fix(self):
        r=self.checkout
        row=next(x for x in r["rows"] if x["args"]==dict(subtotal=100,member=True,coupon=True))
        self.assertEqual([row[k]["value"] for k in ("base","left","right","merged","fixed")],[100,40,50,-10,0])
        self.assertEqual(r["counts"]["conflict"],5)
        self.assertTrue(r["verification"]["verified"])
        self.assertEqual(r["verification"]["preserved"],59)
        self.assertEqual(len(set(r["ids"].values())),4)

    def test_ast(self):
        self.assertEqual(self.checkout["graph"][0]["calls"],["coupons.voucher","sales.sale"])
        self.assertIn("+    return 50",self.checkout["diffs"]["right"])

    def test_upper(self):
        self.assertEqual(self.quota["counts"]["conflict"],3)
        self.assertEqual(self.quota["rows"][0]["merged"]["value"],115)
        self.assertEqual(self.quota["verification"]["repaired"],3)

    def test_no_conflict(self):
        self.assertEqual(self.shipping["verdict"],"clear")
        self.assertEqual(self.shipping["counts"]["pass"],40)
        self.assertIsNone(self.shipping["verification"])

    def test_prior_failure(self):
        r=run_demo(custom=dict(subtotal=30,member=True,coupon=True))
        row=next(x for x in r["rows"] if x["args"]["subtotal"]==30)
        self.assertEqual(row["status"],"prior")
        self.assertNotIn("merged",row)
        self.assertEqual(row["failed"],["right"])

    def test_ranking_and_budget(self):
        r=run_demo(budget=1)
        self.assertEqual(r["tested"],1)
        self.assertEqual(r["counts"]["conflict"],1)
        self.assertEqual(r["counts"]["untested"],63)
        self.assertEqual(run_demo("shipping",budget=1)["verdict"],"incomplete")

    def test_probe(self):
        r=run_demo(explore=True)
        self.assertEqual(r["generated"],12)
        self.assertEqual(len({json.dumps(row["args"],sort_keys=True) for row in r["rows"]}),76)
        self.assertGreater(r["counts"]["conflict"],5)

    def test_controls(self):
        self.assertGreater(score(100,40,50,{"min":0}),score(100,100,100,{"min":0}))
        self.assertEqual(score(100,40,50,{"min":0}),score(100,50,40,{"min":0}))
        with self.assertRaises(ProjectError):
            run_demo("not-a-sample")

    def test_report_escapes_snippets(self):
        html=render([{**self.checkout,"project":"</script><script>fake"}])
        self.assertNotIn("</script><script>fake",html)
        self.assertIn("function overview",html)
        self.assertNotIn("/*DATA*/",html)

    def test_grid(self):
        c={"target":"service:price","min":0,"grid":{"p":[100,100,200]}}
        self.assertEqual(expand(c),[{"p":100},{"p":200}])
        for data in ({},{**c,"min":False},{**c,"max":-1},{**c,"grid":{"p":[1]*2049}},{**c,"target":"bad"}):
            with self.assertRaises(ProjectError):
                expand(data)


class LocalRepository(unittest.TestCase):
    def setUp(self):
        self.d=tempfile.TemporaryDirectory()
        self.addCleanup(self.d.cleanup)
        self.repo,self.c,self.left,self.right=create(Path(self.d.name)/"space inside","checkout")

    def test_cli_and_no_edits(self):
        (self.repo/"service.py").write_text("# Uncommitted local work\n")
        before=git(self.repo,"status","--porcelain")
        out=self.repo.parent/"out.json"
        options=["check",str(self.repo),"--left",self.left,"--right",self.right,
                 "--contract",str(self.repo/"contract.json"),"--runner","local","--trust-local","--json",str(out)]
        with redirect_stdout(io.StringIO()):
            self.assertEqual(cli(options),1)
        self.assertEqual(json.loads(out.read_text())[0]["counts"]["conflict"],5)
        self.assertEqual(before,git(self.repo,"status","--porcelain"))
        self.assertEqual(git(self.repo,"branch","--show-current"),"main")
        self.assertEqual((self.repo/"service.py").read_text(),"# Uncommitted local work\n")

    def test_bad_fix_is_rejected(self):
        r=analyse(self.repo,self.left,self.right,self.c,"local",fix="main")
        self.assertFalse(r["verification"]["verified"])

    def test_text_conflict(self):
        git(self.repo,"switch","-qc","overlap")
        (self.repo/"sales.py").write_text("def sale(a,b):\n    return 42\n")
        git(self.repo,"commit","-qam","Overlap")
        with self.assertRaisesRegex(ProjectError,"conflict"):
            analyse(self.repo,self.left,"overlap",self.c,"local")

    def test_import_error_does_not_fake_a_result(self):
        with self.assertRaisesRegex(ProjectError,"Import failed"):
            analyse(self.repo,self.left,self.right,{**self.c,"target":"service:missing"},"local")

    def test_older_git(self):
        def compatibility(path,*args,**kw):
            return "git version 2.34.1" if args[0]=="--version" else git(path,*args,**kw)
        with patch("ghostmerge.gitops.git",side_effect=compatibility):
            r=analyse(self.repo,self.left,self.right,self.c,"local")
        self.assertEqual(r["counts"]["conflict"],5)

    def test_merged_exception(self):
        git(self.repo,"switch","-qc","crash",self.right)
        (self.repo/"service.py").write_text(
            "from sales import sale\nfrom coupons import voucher\n"
            "def total(subtotal, member, coupon):\n"
            "    if sale(subtotal, member) and voucher(subtotal, coupon):\n"
            "        raise ValueError('incompatible')\n    return subtotal\n")
        git(self.repo,"commit","-qam","Add constraint")
        r=analyse(self.repo,self.left,"crash",self.c,"local")
        self.assertEqual(r["counts"]["conflict"],16)
        self.assertIn("incompatible",r["rows"][0]["merged"]["error"])
