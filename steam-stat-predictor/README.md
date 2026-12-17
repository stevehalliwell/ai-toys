# Steam Stat Predictor · under construction

First experiment: **Screenshot Oracle**. [Local-agent run and report-back instructions](RUN-PILOT.md). [Open the pilot notebook in Colab](https://colab.research.google.com/github/stevehalliwell/ai-toys/blob/main/steam-stat-predictor/pilot.ipynb).

The experiment uses a pinned [Steam dataset snapshot](https://huggingface.co/datasets/FronkonGames/steam-games-dataset), a narrow age band, a strict release-date split, one screenshot per AppID, and a frozen MobileNetV3-Small encoder. It compares a linear head with median, majority-class and age-only baselines. It excludes identical preprocessed images across splits; near-duplicate and franchise leakage, missing image bias and launch asset provenance still need checking. No training results are claimed on the public page.

On Colab, choose a free T4 if offered (CPU is also supported). Run the notebook top-to-bottom. It exports a report, model and known-answer fixture. Benchmark and native ONNX parity are separate from browser parity and no-upload verification; all are required before publishing predictions.

`pilot.py` runs the same pipeline as the pipeline cell in `pilot.ipynb`. Training inputs are not committed here. Do not redistribute the underlying screenshots or republish the dataset by assuming the metadata license covers storefront media.
