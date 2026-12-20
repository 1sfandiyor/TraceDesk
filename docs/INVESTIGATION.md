# Analyst handoff exercise

These are fictional cases. An escalation is a request for a second review. TraceDesk cannot contact a customer, restrict an account or change a payment.

## TD-30000 · Escalate for review

| Time on 15 Dec 2026 (UTC) | Observation |
|---|---|
| 16:29:47–16:39:05 | Five failed sign-ins in this session |
| 16:40:27 | Successful sign-in from a new device |
| 16:41:47 | The session added a recipient |
| 16:44:03 | A transfer of 6,127,000 UZS was requested, about 7.75 times the reference amount of 791,000 UZS |

**Assessment.** The identity change and the unusually large payment justify a second review. Three other payments in the prior hour add context. Two independent checks fired, AUTH-01 and PAY-03. The classifier shares inputs with these rules, so its high score is correlated evidence.

**Alternative.** A customer could have replaced a phone before a planned high-value purchase. The trace lacks reliable device ownership and customer confirmation.

**Next step.** In an authorized review environment, ask L2 to compare device enrollment, recipient history and verification records. Keep the original UTC times and session ID in the handoff. Do not treat the score as proof.

## TD-24236 · False positive review

At 01:50:11 UTC on 4 Dec, the payment request was 496,000 UZS against a 747,000 UZS reference. Three failed sign-ins preceded a password reset, new device and new recipient. Four recent payments raise the model score to 69.8/100. A legitimate account recovery is plausible. Ask for independent confirmation before closure.

The hidden simulator label is benign. Record the reason for the false alert separately from the original decision. Do not retroactively claim the analyst knew this outcome.

## TD-24332 · Missed case

A known device, a 403,000 UZS request against 473,000 UZS typical value, four failed sign-ins and a new payee produce a score of 31.4/100. None of the baseline rules fire. The session is absent from the default queue. A sample of below-threshold cases is essential for measuring misses. The offline audit in [the model card](MODEL.md) covers all 6,000 test rows.

## Handoff template

- Evidence and UTC sequence
- Triggered rules and model version
- Alternative explanation and missing evidence
- Disposition, follow-up check and handoff owner
- Subsequent outcome, if independently established
