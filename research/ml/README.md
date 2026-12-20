# Offline bump classifier study (disabled in the app)

Synthetic only. No labelled phone recordings from Indian roads exist in this repository, so this
pipeline cannot say whether a classifier detects real potholes. It exists so that the moment
labelled rides are collected (see docs/Pilot.md), the comparison can be rerun unchanged.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r research/ml/requirements.txt
python3 research/ml/train.py            # writes docs/results/ml-synthetic.json
```

* Data: 1 s windows of synthetic 50 Hz vertical acceleration with road noise, speed humps,
  potholes, phone handling knocks and kerb drops (`make_rides`). Labels: pothole or not.
* Split: grouped by ride (`GroupShuffleSplit`), so windows from one ride never sit in both train
  and test.
* Compared: the shipped rule (peak ≥ 3 m/s² and ≥ 4 × recent RMS), a Random Forest and XGBoost on
  eight hand-made features. Fixed seeds.
* The app does **not** load any model. A classifier would only be considered after it beats the
  rule on labelled real rides, grouped by rider and phone model.
