# TraceDesk model card

## Question

How many simulated fraudulent requests can a reviewer find without flooding the queue with false alarms? The unit of prediction is one payment at request time. No settlement results, future events, identifiers or outcomes enter the model.

## Experiment

The simulator draws a hidden outcome, then generates overlapping scenarios including benign account recovery and subtle fraud. It creates 500 independent requests per UTC day for 60 days with seed 2417. The nominal positive rate changes from 2.5% to 3.2% for the test period. There is no user identity across sessions. This is a controlled distribution shift, with no claim that it models the population of a real bank.

- The first 36 days train the standardizer and logistic regression on 18,000 examples.
- The next 12 days select the highest F1 on 6,000 examples from 99 cutoffs, breaking ties toward the higher cutoff. The selected cutoff is 0.44, with validation F1 of 0.826.
- The final 12 days (4–15 December 2026 UTC) are a separate test set. The lab slider is a retrospective sensitivity analysis and does not rewrite the selected cutoff.
- A fixed baseline flags a request if any one of AUTH-01, ID-02 or PAY-03 fires. It was not optimized for the model's alert volume.

## Seven inputs

Failed sign-in count, new-device indicator, password reset, new recipient, log(1 + amount / reference amount), preceding payments in the last hour, and a midnight to 06:00 UTC+5 indicator. The reference amount and previous-hour count are simulated historical inputs. Authentication and recipient events must be in chronological order in the preceding 15 minutes.

The exported JSON stores a centered intercept, training means and weights rescaled to the input space. For each feature, its signed log-odds contribution is (value − mean) × weight. Add all contributions to the intercept and apply the logistic function. These are model terms with correlated inputs. They do not establish causality or calibrated real-world probabilities.

## Test results

| Policy | Reviews | True alerts | False alerts | Missed | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Any baseline rule | 330 | 135 | 195 | 46 | 40.9% | 74.6% | 52.8% |
| ML at 0.20 | 200 | 147 | 53 | 34 | 73.5% | 81.2% | 77.2% |
| **ML at 0.44** | **159** | **142** | **17** | **39** | **89.3%** | **78.5%** | **83.5%** |
| ML at 0.70 | 134 | 128 | 6 | 53 | 95.5% | 70.7% | 81.7% |

Average precision is 0.851 and ROC AUC is 0.967. A classifier clearing every request would reach 97.0% accuracy but find zero of the 181 simulated fraud cases. This is why accuracy alone would mislead.

The model catches 14 positive sessions missed by rules, while the rules catch 7 missed by the model. Both miss 32. Lowering the ML cutoff from 0.44 to 0.20 adds 41 reviews to find five more positive cases. A real review team would choose an operating point using staffing limits and the costs of each error.

## Reproduce the overlap audit

Run from the project root using Python 3.12.

```python
from collections import Counter
from tracedesk.engine import load_model, score
from tracedesk.simulate import sessions

model = load_model()
positive_cases = Counter()
for day, session, truth in sessions():
    if day >= 48 and truth:
        result = score(session, model)
        positive_cases[bool(result["signals"]), result["review"]] += 1
print(positive_cases)  # keys are (rule hit, model hit)
```

## Boundaries

The data generator controls the same signals that the model learns. This makes the exercise easier than real detection. A single seed and short synthetic time horizon cannot establish generalization, subgroup fairness, or performance under adaptive behavior. Before any real use, a team would need consented and governed historical data, delayed-label handling, grouped time splits, independent validation, calibration, drift monitoring and an analyst appeal process. No production use is intended.
