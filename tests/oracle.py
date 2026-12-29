"""Exhaustive continuous-time checks. Run from any directory with Python 3.10+."""
import json
import random
import subprocess
from collections import Counter
from fractions import Fraction
from itertools import combinations, pairwise
from pathlib import Path

SEED = 43679
ROOT = Path(__file__).resolve().parents[1]
BRIDGE = """
import { readFileSync } from 'node:fs';
import { analyze } from './engine.mjs';
import { ferry, uneven, night } from './examples.mjs';
const fixtures = [ferry, uneven, night];
const inputs = fixtures.concat(JSON.parse(readFileSync(0, 'utf8')));
const snapshot = JSON.stringify(fixtures);
const results = inputs.map(c => analyze(c));
console.log(JSON.stringify({fixtures: JSON.parse(snapshot), results}));
"""


def case(times, width, k, start=None, until=None, locked=()):
    return {"times": times, "width": width, "k": k, "locked": list(locked),
            "from": times[0] if start is None else start,
            "until": times[-1] if until is None else until}


def schedules():
    # This first pair of loss curves intersects at 3(2-x) = 4x.
    yield case([0, 2, 5, 9], 2, 1)
    yield case([0, 3, 6, 9, 12], 3, 1)  # multiple equal maxima
    yield case([0, 4, 10, 22, 29], 3, 2, 5, 9)  # two losses after closing
    yield case([0, 1, 2], 1, 6)
    yield case([0, 10, 20, 30], 29, 0)
    yield case([0, 10, 20, 30], 1, 3, locked=[30, 10, 20, 0])
    yield case([1439, 1440, 1441, 1460, 1461, 2879], 4, 6)
    yield case([0, 1, 2, 5, 11, 23, 47, 95, 191, 383, 767, 1535, 2879], 860, 6)
    rng = random.Random(SEED)
    for i in range(200):
        times = [rng.randrange(2000)]
        for _ in range(rng.randint(2, 10)):
            times.append(times[-1] + rng.randint(1, 40))
        start = rng.randint(times[0], times[-1] - 2)
        until = rng.randint(start + 2, times[-1])
        if i % 3 == 0:
            start, until = times[0], times[-1]
        width = rng.randint(1, until - start - 1)
        locked = rng.sample(times, rng.randint(0, len(times) // 3))
        yield case(times, width, i % 7, start, until, locked)


def delays(times, lost):
    """For each original arrival bin, board the first surviving departure."""
    active = [t for t in times if t not in lost]
    return [(a, b, next(t for t in active if t >= b) - b)
            for a, b in pairwise(times) if b in lost]


def area(bins, x, width):
    # Scale time to integer ticks at this particular rational x.
    p, q = x.numerator, x.denominator
    return Fraction(sum(delta * max(0, min(p + width*q, b*q) - max(p, a*q))
                        for a, b, delta in bins), q)


def knot(pair):
    assert len(pair) == 2 and all(type(v) is int for v in pair) and pair[1] > 0, pair
    return Fraction(*pair)


def witness(loss):
    assert all(type(t) is int for t in loss) and len(loss) == len(set(loss)), loss
    return tuple(sorted(loss))


def verify(c, result, counts):
    times, width = c["times"], c["width"]
    first, last = c["from"], c["until"] - width
    optional = [t for t in times[1:-1] if t not in c["locked"]]
    plans = {loss: delays(times, loss) for n in range(c["k"] + 1)
             for loss in combinations(optional, n)}
    events = {first, last} | {x for t in times for x in (t, t - width) if first < x < last}

    # A fixed cancellation set has an affine cost between successive events.
    # Its earliest maximum occurs at an event. A protection filters the sets.
    scores = {}
    def evaluate(x):
        if x not in scores:
            scores[x] = {loss: area(bins, x, width) for loss, bins in plans.items()}
        return scores[x]

    for x in events:
        evaluate(x)
    maxima = {loss: max(scores[x][loss] for x in events) for loss in plans}
    worst = max(maxima.values())
    earliest = min(x for x in events if max(scores[x].values()) == worst)
    peak = result["peak"]
    assert type(peak["start"]) is int and (peak["start"], peak["area"]) == (earliest, worst), peak
    assert scores[earliest][witness(peak["loss"])] == worst, peak
    guards = [{"time": t, "area": max(v for loss, v in maxima.items() if t not in loss)}
              for t in optional]
    assert result["guards"] == guards, (result["guards"], guards)

    pairs = {p:max(v for loss,v in maxima.items() if not set(p).intersection(loss))
             for p in combinations(optional,2)}
    counts['guard_pairs'] += len(pairs)
    if pairs:
        pair = result['pair']
        assert pairs[tuple(pair['times'])] == pair['area'] == min(pairs.values())
    else:
        assert result['pair'] is None

    # Split each reported piece at every intervening event. Equality with
    # its witness and domination of each competitor at both ends of each
    # subdivision imply both conditions everywhere by affine interpolation.
    end, previous = first, None
    switches = set()
    for segment in result["segments"]:
        lo, hi = knot(segment["lo"]), knot(segment["hi"])
        assert lo == end and lo < hi <= last, segment
        m, b = segment["m"], segment["b"]
        assert type(m) is int and type(b) is int, segment
        loss = witness(segment["loss"])
        for x in [lo, hi, *(e for e in events if lo < e < hi)]:
            values = evaluate(x)
            assert m*x + b == values[loss] == max(values.values()), (x, segment)
        if lo.denominator > 1 and previous != m:
            switches.add(lo)
        end, previous = hi, m
    assert end == last, end
    counts.update(schedules=1, loss_sets=len(plans), guards=len(guards),
                  segments=len(result["segments"]), fractional_switches=len(switches),
                  exact_area_evaluations=len(scores)*len(plans))
    return switches


def main():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    cases = list(schedules())
    batch = subprocess.run(["node", "--input-type=module", "-e", BRIDGE],
                           input=json.dumps(cases), text=True, stdout=subprocess.PIPE,
                           cwd=ROOT, check=True)
    data = json.loads(batch.stdout)
    # NYC DOT weekday St George AM departures from 06:00 through 10:30.
    assert data["fixtures"][0] == case([360, 380, 400, 420, 435, 450, 465, 480,
                                        495, 510, 525, 540, 570, 600, 630], 45, 2, 360, 540)
    counts = Counter()
    for i, (c, result) in enumerate(zip(data["fixtures"] + cases, data["results"], strict=True)):
        try:
            switches = verify(c, result, counts)
            if i == len(data["fixtures"]):
                assert Fraction(6, 7) in switches, switches
        except Exception as error:
            raise AssertionError(f"Case {i} failed: {json.dumps(c)}") from error
    print(json.dumps({"seed": SEED, **counts, "ferry_peak": data["results"][0]["peak"]}))


if __name__ == "__main__":
    main()
