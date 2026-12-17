# Run Screenshot Oracle locally · pilot 01

**Assignment for Steve's local agent:** Run the pilot and send Dot the result via this repository. This is an experiment, not a request to build the browser predictor, change the Pages configuration, or rename the project. Leave the public page marked **Under Construction**.

## 1. Set up and run

From the root of an up-to-date checkout of `stevehalliwell/ai-toys`, use a new branch, `steam-oracle-pilot-01`. Use whatever Python 3.12+ installation already works on the machine; the commands below show PowerShell with the Python launcher. Keep dependencies, downloads and intermediate outputs outside the checkout. No Google sign-in, paid service, API key, or upload of screenshots is required.

```powershell
$work = Join-Path $env:LOCALAPPDATA 'steam-oracle-pilot-01'
New-Item -ItemType Directory -Force -Path $work | Out-Null
py -3.12 -m venv (Join-Path $work 'venv')
$python = Join-Path $work 'venv\Scripts\python.exe'
& $python -m pip install -r .\steam-stat-predictor\requirements-pilot.txt
& $python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
& $python .\steam-stat-predictor\pilot.py --cache (Join-Path $work 'cache') --out (Join-Path $work 'output')
```

Stop if an install fails; do not continue with a half-installed environment. Prefer an existing compatible CUDA build if already available. Otherwise the command above uses the CPU on Windows (up to four PyTorch threads). If choosing an NVIDIA wheel, use the [official PyTorch selector](https://pytorch.org/get-started/locally/) for the appropriate matching pair; do not change system drivers for this pilot. On macOS use a normal venv and matching `torch`/`torchvision` from the official installer; substitute platform paths. If Steve prefers to use Colab himself, the [same notebook](https://colab.research.google.com/github/stevehalliwell/ai-toys/blob/main/steam-stat-predictor/pilot.ipynb) runs under his own sign-in and can export the same result bundle.

The default run attempts **800 train and 240 test games**. It downloads one ~534 MB pinned metadata snapshot plus public screenshots and pretrained encoder weights. Completed image files are cached; rerun against the same cache on an interruption. A smaller run (for example, `--train 80 --test 40`) checks the plumbing but does **not** substitute for the result. If a default run cannot finish, record the exact stage/error; don't turn a smoke run into a success claim.

## 2. Inspect the result before committing

- Read `output/report.json`: check the dataset revision, date cutoff, actual counts and label coverage. Evaluate lower **mean absolute bucket error** against both the train-set median and age-only baselines. The paired 95% interval versus age-only should be above zero before calling any gain convincing. Also report accuracy; a better majority-class score alone doesn't prove the visual model helps.
- This predicts **snapshot review-count bands** from current store screenshots for games around 1–2 years old. It does not predict sales or launch outcomes. Do not change the sample or retune based on the held-out result to manufacture an improvement.
- The notebook/CLI writes the benchmark report before attempting ONNX export. After a clean export the report includes the model hash and PyTorch vs ONNX Runtime CPU parity on a synthetic fixture. If export or parity fails, report that separately. Browser parity and no-upload operation remain Dot's tasks.

## 3. Return the run through GitHub

Commit only these files to `steam-stat-predictor/results/pilot-01/`:

| File | What to put in it |
| --- | --- |
| `RUN.md` | Status: `complete`, `inconclusive`, or `blocked`. Include exact source commit, commands and sample sizes, Python/PyTorch/torchvision versions, CPU/GPU, elapsed time, counts retained, visual/median/age-only metrics and paired interval if available, and export/parity outcome. For a failure include the actionable error with secrets and local private paths omitted. |
| `report.json` | Copy the generated report verbatim if produced; never invent missing numbers. |
| `screenshot-oracle-pilot.zip` | Optional: include only if the model shows credible improvement and export/parity passed. The generated bundle contains the ONNX model, report and **synthetic** colour bars, not training images. Inspect the contents first. |

**Never commit** the metadata CSV, downloaded screenshots, cache, venv, notebook outputs, personal file paths or credentials. Review `git diff --cached --stat` before committing. Push the branch with `git push -u origin steam-oracle-pilot-01`. Don't merge it or deploy model files. Hand Dot the branch or commit link; it can review from there without access to your machine or Google account.
