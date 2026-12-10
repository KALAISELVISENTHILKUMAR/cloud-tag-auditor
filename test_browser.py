"""Check browser rule parity against the repository's Python file-input CLI."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent
NODE = shutil.which("node")
HEADER = "resource_id,environment,owner,cost_center\n"
COMMAND = (
    "const a=require('./docs/app.js'),fs=require('node:fs');"
    "try{const r=a.inspect(fs.readFileSync(0,'utf8'));"
    "console.log(JSON.stringify(r));process.exitCode=r.finding_count?1:0;}"
    "catch(e){console.error(e.message);process.exitCode=2;}"
)


@unittest.skipUnless(NODE, "Node.js is required for browser rule parity checks")
class BrowserParityTests(unittest.TestCase):
    def assert_parity(self, payload):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "input.csv"
            source.write_bytes(payload.encode("utf-8"))
            python = subprocess.run([sys.executable, str(ROOT / "audit.py"), str(source)],
                                    capture_output=True, cwd=ROOT, timeout=10)
            browser = subprocess.run([NODE, "-e", COMMAND], input=source.read_bytes(),
                                     capture_output=True, cwd=ROOT, timeout=10)
        self.assertEqual(browser.returncode, python.returncode, browser.stderr)
        if python.returncode != 2:
            actual = json.loads(browser.stdout)
            del actual["resource_count"]
            self.assertEqual(actual, json.loads(python.stdout))
        else:
            self.assertEqual(browser.stdout, b"")

    def test_valid_and_missing_tags_are_equal(self):
        for csv_text in ["\ufeff" + HEADER + "a,prod,team,CC1\n",
                         (ROOT / "demo.csv").read_text(encoding="utf-8"),
                         HEADER + "\n" + '"a,""b""",prod,,\u0085\n',
                         HEADER.replace("\n", "\r\n") + '"a\r\nb",prod,,CC1\r\n',
                         "owner,resource_id,cost_center,environment,extra\n,示例,,,ignored\n',
                         HEADER + "<img src=x onerror=alert(1)>,prod,,CC1\n"]:
            with self.subTest(csv=csv_text[:100]):
                self.assert_parity(csv_text)

    def test_rejected_in_both(self):
        for csv_text in ["", HEADER, HEADER + "a,dev,owner\n",
                         HEADER + 'a,"prod"bad,owner,CC\n',
                         HEADER + 'a,prod,"unfinished\n',
                         HEADER + "a,prod,,\n a ,prod,,\n",
                         "resource_id,resource_id,owner,cost_center\nx,x,,\n",
                         HEADER + "a,prod," + "z" * 131073 + ",CC1\n"]:
            with self.subTest(csv=csv_text[:100]):
                self.assert_parity(csv_text)


if __name__ == "__main__":
    unittest.main()
