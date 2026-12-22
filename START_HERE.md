# GhostMerge · First run in VS Code

**Start with the built-in checkout example.** It is ready to run offline. No API, account, extension subscription, pip install, GPU, Node.js, Java or Docker is needed for this first run.

## Windows

1. In File Explorer, right-click the downloaded ZIP and choose **Extract All**. Open the extracted folder.
2. Open VS Code. Choose **File → Open Folder** and select the folder containing `start.py`, `project.json` and `.vscode`.
3. Select **Terminal → New Terminal**. Run these commands separately.

```powershell
python --version
git --version
python doctor.py
```

Use Python 3.10 or newer and a recent Git, preferably 2.38+. If `python` opens the Microsoft Store, try `py -3 doctor.py`. If Python or Git is missing, install [Python](https://www.python.org/downloads/windows/) or [Git for Windows](https://git-scm.com/downloads/win), then restart VS Code.

4. **Easiest launch** is `python start.py` in the same terminal. Keep that terminal open. A browser tab opens with the local dashboard. If it does not, open the exact `http://127.0.0.1:...` address printed in the terminal.
5. For debugging, install the recommended Microsoft **Python** and **Python Debugger** extensions. Open `start.py` and select **Run and Debug → GhostMerge | Start dashboard**. Press **F5**. The first run may ask for your Python interpreter. Select the same Python 3.10+ you checked in step 3.
6. Stop the app with **Ctrl+C** in its terminal, or **Shift+F5** when debugging. Run only one copy at a time.

You can also launch the dashboard with **Ctrl+Shift+B** using the built-in build task. The Windows task uses `python`. If your machine only has the `py` launcher, use `py -3 start.py` instead. On Linux and macOS use `python3` in the terminal.

## Your first two minutes

- Start on **checkout-service**. A ₹100 order costs ₹40 with the sale or ₹50 with a coupon. Together they produce −₹10.
- Click **Code changes**. The edits are in different files. Git can combine the text even though the business rule fails.
- Click **AI lab**. Set the test budget to 5. The model finds 5 failing inputs, and the original order finds 1. These five cases expose one underlying mistake.
- Return to **Overview**. Click **Find boundary**. Select **122 fails** and **123 passes** to inspect each bill. The formula rounds the discount down to a whole rupee.
- Click **Run tests** to restore the original 64 inputs. Select **Review fix**. The patch repairs 5 cases and preserves the other 59.
- Choose **shipping-service** from the top menu to see a clean example.

## Talk to Ask Ghost

Click **Ask Ghost** beside the report heading. When you scroll down, the same button appears in the bottom corner. Type your question and press **Enter**, or pick a suggested question. **Shift+Enter** adds a line.

- On **Overview**, try “Why did case #4 fail?” and then “What if I disable the coupon?” Use the reply button to see the matching test.
- In **AI lab**, set the budget to 5 and ask “Why did both methods get 5/5?” Then ask “Tell me more” to see which case numbers each method picked.
- In **Fix verification**, ask “Why does it still show five failures after the fix?”
- Use **Find boundary** on the live checkout example. Then ask “Why does 122 fail and 123 pass?”

**Esc** closes the panel. **Clear** erases the conversation. Refreshing, changing projects or completing a new run also clears it. The assistant uses English and reads the current report. It cannot change your code. If it misunderstands, try a suggested question or include a case number.

## Learn the implementation

Open `WALKTHROUGH.md` for the project explanation, `README.md` for your own branches and GitHub imports, or `research/metrics.json` for the machine-learning results. In VS Code, use **Ctrl+Shift+V** to preview a Markdown file.

**If something fails**, run `python doctor.py`. To ignore custom repository settings, launch `python start.py --examples-only`. The included `GhostMerge-Demo.html` works as an offline report even without Python or Git. To generate new inputs or run a new merge, use the live app.
