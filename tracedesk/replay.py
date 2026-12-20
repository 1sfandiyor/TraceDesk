"""Score a local JSON Lines fixture with the exported model, without dependencies."""
import json
import sys

from .engine import load_model, score


def replay(lines, out):
    model = load_model()
    ids = set()
    for i, line in enumerate(lines, 1):
        try:
            if len(line) > 16384:
                raise ValueError("Session too large")
            result = score(json.loads(line), model)
            if result["id"] in ids:
                raise ValueError("Repeated session id")
            ids.add(result["id"])
            print(json.dumps(result), file=out)
        except (ValueError, RecursionError, OverflowError) as exc:
            raise ValueError(f"Rejected record on line {i}") from exc


if __name__ == "__main__":
    try:
        replay(sys.stdin, sys.stdout)
    except ValueError as exc:
        sys.exit(str(exc))
