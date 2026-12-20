# Research modules (experimental, not used by the app)

Every file here is opt-in. Nothing in the live app, the relay server or the warning path imports
these modules; `tests/research.test.mjs` checks their behaviour and `scripts/research.mjs` compares
them with the shipped estimators on synthetic data (`docs/results/research.json`).
A module moves into production only if it beats the shipped method on a locked comparison **and**
a recorded or field check, which none of them has had.

| File | Method | Question it is meant to answer |
| --- | --- | --- |
| kalman.ts | Constant-velocity Kalman filter on along-route position | Smoother direction and speed than the windowed trend? |
| hmm.ts | Three-state hidden Markov model (forward, stopped, back), forward filtering | Fewer wrong-direction flips under noise? |
| beta.ts | Time-discounted Beta posterior | How sure are we that a reported hazard is still there? |
| changepoint.ts | Poisson CUSUM and Page–Hinkley | Did the report rate on a segment change (new hazard, repair)? |
| survival.ts | Kaplan–Meier with right censoring | How long do reported hazards persist? |
| signal.ts | Haar wavelet denoising, MAD baseline, biquad band-pass | Cleaner bump detection from phone motion? |
| rate.ts | Exposure-normalised rate with gamma–Poisson smoothing | Rank segments fairly when traffic counts differ |

The Random Forest / XGBoost pipeline lives in `research/ml/` (Python, offline only).
