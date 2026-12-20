# Trust boundaries and checks

TraceDesk is a synthetic, single-user exercise. It makes no network requests to a bank. The static demo runs its own copy of the exported linear model. It stores notes in the current browser origin, where other scripts on that origin could read them. The entire dataset and labels are inspectable. Do not enter sensitive information.

| Boundary | Failure | Control in this exercise | Residual risk |
|---|---|---|---|
| Session input | Malformed or future information changes the score | Strict fields, bounded integers, ordered 15-minute window, one login, no outcome field | The simulator cannot verify upstream provenance |
| Analyst notes | Text is interpreted as markup | HTML escaping and plain-text exports | Local users can read and edit browser storage |
| REST writes | A stale client overwrites a decision | SQLite transaction, per-case version and conflict response | A local user with database access can edit history |
| Service boundary | A site triggers a local change | Loopback instructions, host checks, same-origin JSON writes, size limits | No authentication, authorization or production-grade rate limiting |
| Model artifact | Untrusted serialized objects execute code | Coefficients and statistics stored as JSON | Integrity verification would be required across a real deployment pipeline |

Use only the public static demo or a loopback-bound local instance. SQLite stores review text in plain text. No telemetry, credentials, raw account data or payment processing are needed. The action log is append-only through the application API. It is not tamper-proof.
