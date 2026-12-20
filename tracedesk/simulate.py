"""Generate independent fictional sessions. Never read customer logs."""
from datetime import datetime, timedelta, timezone
from random import Random
from math import exp

START = datetime(2026, 10, 17, tzinfo=timezone.utc)
PER_DAY = 500
DAYS = 60
SEED = 2417


def stamp(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def sessions(seed=SEED):
    rng = Random(seed)
    for day in range(DAYS):
        for i in range(PER_DAY):
            # The latent scenario affects observations, but is never given to the scorer.
            fraud = rng.random() < (.025 if day < 48 else .032)
            support = not fraud and rng.random() < .045
            subtle = fraud and rng.random() < .19
            if subtle:
                night, fail, new, reset, payee, shift, fast = .16,.28,.28,.07,.59,.60,.36
            elif fraud:
                night, fail, new, reset, payee, shift, fast = .32,.68,.77,.39,.86,1.40,.66
            elif support:
                night, fail, new, reset, payee, shift, fast = .07,.64,.69,.54,.24,.05,.20
            else:
                night, fail, new, reset, payee, shift, fast = .06,.14,.09,.018,.20,0,.16
            hour = rng.randrange(6) if rng.random() < night else rng.randrange(6,24)
            t = START + timedelta(days=day, hours=(hour-5)%24, seconds=rng.randrange(3600))
            usual = rng.randint(60,1300)*1000
            amount = max(1000, round(usual * exp(rng.gauss(shift,.78))/1000)*1000)
            velocity = sum(rng.random() < fast for _ in range(6))
            kinds = ["auth_failed"] * sum(rng.random() < fail for _ in range(5))
            if rng.random() < reset:
                kinds.append("password_reset")
            kinds.append("login_new" if rng.random() < new else "login_known")
            if rng.random() < payee:
                kinds.append("add_payee")
            offsets = sorted(rng.sample(range(1,900),len(kinds)), reverse=True)
            events = [{"at":stamp(t-timedelta(seconds=d)), "kind":k} for d,k in zip(offsets,kinds)]
            record = {"id":f"TD-{day*PER_DAY+i+1:05d}", "at":stamp(t), "amount":amount,
                      "usual":usual, "velocity":velocity, "events":events}
            yield day, record, int(fraud)
