# GhostMerge

**Two branches pass separately. Does the merge still work?**

GhostMerge checks whether a numeric rule fails only when two Git branches interact. It snapshots the common ancestor, each branch and the trial merge in temporary folders. A local random forest prioritizes risky test inputs. The verdict comes from actual execution.

[Start here in VS Code](START_HERE.md) · [Learn the algorithm](WALKTHROUGH.md) · [Recorded evaluation](research/scenarios.json)

## Run locally

```sh
python doctor.py
python start.py
```

Use Python 3.10+ and recent Git. Use `python3` on macOS/Linux if needed. The dashboard listens only on the loopback interface. It opens a local browser, prints the URL and requires no account, API key or external service. Close it with Ctrl+C. The examples and pre-trained model use only the Python standard library and Git.

Other entry points include `Start-Windows.bat`, F5 in VS Code with Python Debugger, the default VS Code build task, and the optional self-contained `notebooks/GhostMerge.ipynb` lesson. The static `GhostMerge-Demo.html` is a saved snapshot. The live app adds reruns, numeric input entry, boundary search and configured repositories.

## Ask Ghost

Open **Ask Ghost** in the report heading. Ask “Why did case #4 fail?”, “What if I disable the coupon?” or “What do the three bars mean?” The panel follows your selected report, case, tab and AI lab budget. It can link to a specific test, filter failures and explain verification. Both saved HTML reports and the live dashboard include the assistant.

The assistant runs entirely in the browser. A TF-IDF vectorizer and multinomial logistic regression model classify English questions into 22 topics using 440 hand-labelled examples. Explicit patterns handle case numbers, monetary values and dashboard terms. Answer functions read the report and perform calculations. The test-ranking forest and the chat classifier are separate models. The assistant has a limited vocabulary and can misunderstand questions. Check the linked case or the source diff before acting.

Chat needs no account, API key, model download or Python package. Messages stay in page memory and clear when you switch projects, finish a new run, refresh or click **Clear**. Export JSON contains the report with no chat history. The assistant has no command execution or file-editing capability.

To study the code, open `ghostmerge/ui/answers.js` for classification and answers, `ghostmerge/ui/chat.js` for the conversation and `research/train_chat.py` for training data. To retrain the optional classifier, install `research/requirements.txt`, run `python research/train_chat.py` and restart the app. Regenerate saved HTML reports to include new weights.

## What to expect

| Demo | Inputs | Merge-only failures | Previously passing results preserved after the suggested fix |
| --- | ---: | ---: | ---: |
| Checkout, ₹0 floor | 64 | 5 | 59 of 59 |
| Storage quota, 100 GB cap | 48 | 3 | 45 of 45 |
| Shipping, ₹0 floor | 40 | 0 | No patch required |

```sh
python -m ghostmerge demo --scenario all --report results.html --json evidence.json
python -m ghostmerge demo --scenario checkout --budget 5
python -m ghostmerge demo --scenario checkout --explore
python -m ghostmerge demo --scenario checkout --search subtotal --report search.html
```

`--budget` limits how many eligible inputs run on the merged snapshot. Every candidate still runs on the first three snapshots. `--explore` adds up to 12 integer midpoints near high-scoring inputs. `--search` uses a separate strategy. It refines intervals where the observed verdict changes, then considers model rankings. It evaluates up to six new points per round for at most four rounds and stops after finding an adjacent transition. It makes no guarantee of finding every transition. Only enable interpolation when the intermediate integers are valid.

## Run a real Git repository in VS Code

The practice command creates a new repository on disk with four branches. Its source is under `samples/`. Use a fresh destination each time.

```sh
python -m ghostmerge practice python
```

1. Inspect `practice/checkout-python`. The main branch is the common ancestor. Branches `sale` and `coupon` contain separate edits, and `candidate` contains a proposed repair.
2. Open `project.json`. For this bundled practice project, change `enabled` and `trustLocal` to `true`. Save it and restart the dashboard. Only trust code you have reviewed. Keep `enabled` false when a custom project is not in use.
3. The configured project now appears first. The two branch revisions are pinned until the next restart. Uncommitted edits are ignored. **Run tests** repeats the comparison on these pinned commits.
4. To test another repository, replace the folder, branch names and contract path in `project.json`. On Windows use paths like `C:/Users/Chandan/Documents/my-project`. The repository path and contract path are relative to the settings file, unless absolute. Change `fix` to `null` if no repair exists. Set `explore` to an integer grid field or `null` and `budget` to a positive number or `null`.

To keep your configuration separate, copy `project.json` to `project.local.json` and use `python start.py --settings project.local.json`. Keep personal paths and private source out of shared reports.

### Compare revisions from the terminal

The following command uses the practice repository, independent of `project.json`.

```sh
python -m ghostmerge check practice/checkout-python --left sale --right coupon --fix-ref candidate --contract samples/python/contract.json --runner local --trust-local --report review.html --json evidence.json
```

An exit code of 1 is expected for the practice example. The original merge fails even when the candidate passes. Open `review.html` to inspect the evidence. To reuse enabled settings directly, run `python -m ghostmerge workspace --report review.html`.

### JavaScript and Java

```sh
python -m ghostmerge practice javascript
python -m ghostmerge check practice/checkout-javascript --left sale --right coupon --contract samples/javascript/contract.json --fix-ref candidate --runner local --trust-local --report js.html
python -m ghostmerge practice java
python -m ghostmerge check practice/checkout-java --left sale --right coupon --contract samples/java/contract.json --fix-ref candidate --runner local --trust-local --report java.html
```

| Language | Requirements | Target convention |
| --- | --- | --- |
| Python | Python 3.10+ | `service:total` calls a top-level function with keyword arguments |
| JavaScript | Node.js 18+ | `service:total` loads a named function from `service.js`, `.cjs` or `.mjs`. Promises are supported |
| Java | JDK 17+ | `Service:total` invokes a public static method with the class path relative to repository root |

The Python analyzer includes a direct call graph built with the standard AST. All languages include branch diffs, test prioritization, branch comparisons, numeric checks and fix verification. JavaScript and Java require `parameters` in positional order. Java integer literals use int or long as needed and fractional literals use double. Follow the sample signatures. Java files must follow the class/package path from the repository root. These adapters are for self-contained functions with standard runtime libraries, without npm dependencies, build plugins or external data files.

## Import public GitHub branches or pull requests

```sh
python -m ghostmerge github OWNER/REPO .local/review --left pr/12 --right pr/19
```

Replace the owner, repo and PR numbers with two real, related changes. You can also use branch names and an optional `--fix-ref`. This read-only import fetches the requested histories to a new bare repository. No code is run during fetch. No push, token, webhook or paid service is involved. You need internet access and a publicly accessible repository for this optional command.

Inspect the commits, including the base and any fix, before using a local runner.

```sh
git -C .local/review log -5 --oneline branch-a
git -C .local/review diff branch-a...branch-b
git -C .local/review diff branch-b...branch-a
```

For an approved repository, use `.local/review` as the repository path, `branch-a` and `branch-b` as the two refs and `candidate` only if you fetched a repair. Write a contract for a function that actually exists in all revisions. For private projects, use an existing authorized local clone. Pair two independently changed branches. If one is simply an ancestor of the other, the merge adds no new interaction.

## Contract format

```json
{
  "language": "python",
  "target": "service:total",
  "min": 0,
  "unit": "₹",
  "grid": {
    "subtotal": [100, 120, 125, 200],
    "member": [false, true],
    "coupon": [false, true]
  }
}
```

- Use an inclusive `min`, `max` or both. Inputs may be numbers, strings, Booleans or null. The target must return a finite number with magnitude at most 10¹⁵. Python and JS results must be numbers, not Booleans.
- The grid generates every combination. You can supply `"cases": [{"subtotal":101,"member":true,"coupon":true}]` with or without a grid. Duplicate cases are removed. The maximum before deduplication is 2,048.
- A function exception or out-of-range result fails the rule. If any earlier version fails, that input is labeled **prior failure**. A missing import, invalid contract or Git text conflict stops the run.
- `--explore subtotal` enables integer probes on a custom contract. `--search subtotal` enables adaptive search instead. Do not combine search with a budget or explore.
- A fifth revision, supplied with `--fix-ref`, must repair failing inputs and preserve every passing output. Only the three built-in demonstrations generate automatic range-limiting patches. GhostMerge never applies a patch to the source repository.
- HTML reports contain snippets, diffs and results. JSON CLI output contains an array of reports. **Export JSON** in the dashboard saves the single selected result. Review the content before sharing.

| Check exit | Meaning |
| --- | --- |
| 0 | Every input passed on all four versions |
| 1 | At least one demonstrated merge-only failure |
| 2 | Git, environment, import or configuration error |
| 3 | Incomplete coverage due to a prior failure or budget, with no observed merge failure |

`demo` exits successfully on expected demonstration failures. `check` and `workspace` use the table above.

## Limits and safety

Use deterministic, stateless functions. Calls share a process within each batch. Only regular source files for the selected language are materialized, plus JavaScript package metadata. Snapshots are limited to 1,500 files and 12 MB. Cross-file imports relying on installed packages, hidden environment state, external services, UI interactions or other data files fall outside this format.

Local mode runs reviewed code with your operating-system permissions. A child process is not a security sandbox. The local app accepts only predefined demo inputs or the pinned configuration selected at startup. Do not serve it publicly. The optional Python Docker runner expects an existing Docker installation with a local `python:3.12-slim` image. It uses no container network, a read-only mount and restricted resources. The default for custom CLI checks is Docker unless `--runner local --trust-local` is explicitly selected. No container is required for trusted local projects.

## Verify and study

```sh
python -m unittest discover -s tests -v
python -m research.evaluate
node tests/report.cjs GhostMerge-Demo.html
node tests/chat.cjs GhostMerge-Demo.html
```

The two Node checks are optional. They exercise the JavaScript templates, question routing and conversation controls using a simulated DOM. Browser layout requires a separate visual check. The integration suite includes controlled Git histories, an offline mirror of GitHub-style pull request refs, a temporary copy of GhostMerge's own grid generator with a seeded regression, and the optional language runtimes. These are controlled cases, not a field study of production bugs. Details are in [VALIDATION.md](VALIDATION.md).

| File | Role |
| --- | --- |
| `start.py` | Local HTTP server and launcher |
| `ghostmerge/gitops.py` and `projects.py` | Git objects, snapshot pins and project settings |
| `ghostmerge/engine.py` | Experiments, classifications and repair checks |
| `ghostmerge/source.py` | Python AST and source comparisons |
| `ghostmerge/rank.py`, `forest.json` and `search.py` | Model inference and adaptive probing |
| `ghostmerge/runner.py`, `worker.py`, `languages.py` and `js_worker.cjs` | Execution adapters |
| `ghostmerge/ui/` and `report.py` | Dashboard and stand-alone report |
| `research/train.py` and `metrics.json` | Synthetic training and independent benchmark |
| `research/evaluate.py` | End-to-end scenario evaluation |

Retraining is optional. To reproduce the reference model, use a separate Python 3.12 environment with `python -m pip install -r research/requirements.txt` and run `python research/train.py`. It overwrites the model and benchmark file. The default dashboard ships with all trained weights. Its AI lab shows the reference benchmark alongside a replay of the current run.

## Related work

[Detecting Semantic Conflicts with Unit Tests](https://arxiv.org/abs/2310.02395) describes prior research. GhostMerge is a student-oriented implementation built around observable numeric contracts, model-guided test selection and executable comparisons.
