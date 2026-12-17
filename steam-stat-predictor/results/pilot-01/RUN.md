# Screenshot Oracle · pilot 01

**Status: `inconclusive` for visual lift.** Full benchmark and ONNX CPU parity completed. The visual model scored worse than the median and age-only baselines; the paired interval includes zero. Do not publish this model.

## Run

- Source: `972ea6bcc751756af46b19874646110267332e91`. Opened the [pinned notebook](https://colab.research.google.com/github/stevehalliwell/ai-toys/blob/972ea6bcc751756af46b19874646110267332e91/steam-stat-predictor/pilot.ipynb) in Google Colab and selected **Runtime → Run all**. Used the free hosted CPU runtime with Drive off.
- Python `3.13.18`, PyTorch `2.14.1+cpu`, torchvision `0.29.1+cpu`, ONNX `1.23.2`, ONNX Runtime `1.32.0`.
- Colab cell timers: 15 s for dependency setup; about 3 min for metadata, image fetches, training, evaluation, export and parity. Excludes runtime allocation.

```python
%pip -q install "onnx>=1.17,<2" "onnxruntime>=1.20,<2"
bundle = run_pilot("/content/screenshot-oracle-cache", "/content/screenshot-oracle-output", n_train=800, n_test=240)
```

## Benchmark

- Dataset revision: `6acd6844251afcc943146b3c8d482c9e571062fd`. Age filter: 365–730 days. Held-out release cutoff: `2025-09-17`.
- Eligible: 2,662. Retained: 800 of 800 training games and 240 of 240 held-out games.
- Bucket counts (`0–9`, `10–99`, `100–999`, `1,000+`): train `626 / 129 / 36 / 9`; held out `237 / 2 / 1 / 0`. Only three held-out games fell outside the lowest bucket, and the highest bucket was absent.

| Model | Accuracy | Mean absolute bucket error |
| --- | ---: | ---: |
| Visual | 97.50% | 0.02917 |
| Train-set median | 98.75% | 0.01667 |
| Train-set majority | 98.75% | 0.01667 |
| Age-only | 98.75% | 0.01667 |

Paired 95% bootstrap interval for age-only error minus visual error: `[-0.02917, 0.00000]` buckets. Positive values favor the visual model. This run does not show that screenshots improve predictions of snapshot review-count bands. It does not measure sales or launch outcomes.

## Export

ONNX export passed. ONNX Runtime CPU matched PyTorch on the synthetic fixture. Verified the downloaded bundle's member list and model SHA-256 against `report.json`. Browser parity and no-upload behavior were not tested. The model bundle is omitted because the benchmark did not show a gain.
