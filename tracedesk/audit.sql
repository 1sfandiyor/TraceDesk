-- Only the most recent analyst action counts as the current disposition.
WITH ranked AS (
  SELECT id, status, at, ROW_NUMBER() OVER (PARTITION BY id ORDER BY version DESC) AS rn
  FROM actions
)
SELECT status, COUNT(*) AS reviewed_cases, MAX(at) AS most_recent_action_utc
FROM ranked
WHERE rn = 1
GROUP BY status
ORDER BY reviewed_cases DESC;
