"""Path and error handling regressions for the temporary Git repository."""
from pathlib import Path
from subprocess import CompletedProcess
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from ghostmerge.demos import create
from ghostmerge.gitops import git, revisions, ProjectError


class WindowsCompatibility(TestCase):
    def test_alternates_are_lf_even_with_windows_text_translation(self):
        original = Path.write_text

        def windows_write(path, data, *args, **kwargs):
            if path.name == "alternates" and kwargs.get("newline") is None:
                kwargs["newline"] = "\r\n"
            return original(path, data, *args, **kwargs)

        with TemporaryDirectory(prefix="Git path with spaces ") as tmp:
            repo, _, left, right = create(tmp, "checkout")
            with patch.object(Path, "write_text", windows_write):
                with revisions(repo, left, right) as (store, ids):
                    line = (store/"objects/info/alternates").read_bytes()
                    self.assertTrue(line.endswith(b"/objects\n"))
                    self.assertNotIn(b"\r", line)
                    self.assertEqual(git(store, "cat-file", "-t", ids["merged"]), "tree")
                    self.assertEqual(git(store, "cat-file", "-t", ids["left"]), "commit")

    def test_missing_object_store_is_not_a_merge_conflict(self):
        bad = CompletedProcess([],1,stdout=b"",
            stderr=b"error: object directory C:/Users/Kumar/.git/objects? does not exist")
        with patch("ghostmerge.gitops.subprocess.run",return_value=bad):
            with self.assertRaises(ProjectError) as error:
                git(".", "merge-tree", "--write-tree", "a", "b")
            self.assertNotIn("conflict", str(error.exception))
            self.assertIn("object directory", str(error.exception))
