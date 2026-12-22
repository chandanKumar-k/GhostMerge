# Validation notes

## Reproduce locally

Run these commands from the folder containing start.py.

    python doctor.py
    python -m unittest discover -s tests -v
    python -m research.evaluate
    node tests/report.cjs GhostMerge-Demo.html
    node tests/chat.cjs GhostMerge-Demo.html

The two Node commands are optional UI tests. JavaScript and Java integration tests need their own runtimes. The checkout example needs only Git and Python.

## Tested scope

The reference environment used Linux, Python 3.12.16, Git 2.56.1, Node.js 24 and OpenJDK 21. The suite exercises 31 tests, including a deliberately conflicting Git edit, a missing function, an exception, a previously failing input, branch pinning, all three language adapters, patch rejection, and temporary Git objects. UI template tests cover five tabs for three examples plus the setup, help and input dialogues. The GitHub import test uses the real Git fetch protocol with a local repository exposing a pull request ref. Tests run independently of a GitHub login.

| Experiment | Checked | Failing cases | Failing among first five in input order | Failing among first five after ranking |
| --- | ---: | ---: | ---: | ---: |
| Checkout | 64 | 5 | 1 | 5 |
| Storage | 48 | 3 | 0 | 3 |
| Shipping | 40 | 0 | 0 | 0 |
| GhostMerge grid expansion | 8 | 6 | 3 | 4 |

The grid experiment runs a copy of the actual GhostMerge input generator in a temporary Git repository. One change increases the number of sizes from 8 to 32, while another increases the number of plans in the same way. Each branch remains within the 2,048-input limit for one to eight regions. Together they exceed it at three regions. The test checks whether the integration catches the resulting exception. The regression is seeded deliberately. This does not establish effectiveness on arbitrary production repositories.

## Ask Ghost checks

The chat test evaluates the embedded script with a simulated DOM and no network API. It checks 39 questions, all 152 case lookups across the three demos, a custom exception, changed budgets, navigation, message rendering, clearing and project isolation. The assertions verify selected examples. They do not estimate conversational accuracy on new questions.

Run four additional checks by passing three generated reports to the same test. These commands work from the project root.

```sh
python -c "from ghostmerge.engine import run_demo; import json; from pathlib import Path; Path('boundary.json').write_text(json.dumps(run_demo(search='subtotal')))"
python -c "from ghostmerge.engine import run_demo; import json; from pathlib import Path; Path('prior.json').write_text(json.dumps(run_demo(custom=dict(subtotal=30,member=True,coupon=True))))"
python -c "from ghostmerge.engine import run_demo; import json; from pathlib import Path; Path('budget.json').write_text(json.dumps(run_demo(budget=3)))"
node tests/chat.cjs GhostMerge-Demo.html boundary.json prior.json budget.json
```

## Interpreting AI results

The forest has 19 trees trained on 24,000 generated examples. The separate synthetic evaluation uses 6,400 examples arranged into 200 groups with five merged tests per group. The forest selected 468 failures, the original order selected 154, and a simple combined-change heuristic selected 477. The two ranking methods each exposed failures in 103 groups. The forest has not demonstrated an advantage over that arithmetic baseline. See research/metrics.json and research/train.py.

The AI lab compares strategies only within the observed inputs for the selected report. An incomplete report or adaptive search changes that population. Selecting the same number of cases does not guarantee equal execution time.

## Environment limits

Windows, the graphical VS Code debugger, live GitHub access, a Docker daemon and browser rendering were unavailable for direct verification. The launcher, HTTP routes, saved report data and JavaScript rendering functions are independently testable without those services. No repository is published or modified by GitHub import.

## Windows line endings

The compatibility tests simulate Windows CRLF translation, check that the temporary Git alternates file contains only LF and verify that a missing object directory is reported separately from a genuine conflict.
