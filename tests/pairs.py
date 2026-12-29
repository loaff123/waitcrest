"""Exhaustively compare joint and sequential protection on a seven-minute horizon."""
import json
import subprocess
from itertools import combinations, product
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BRIDGE = """
import {readFileSync} from 'node:fs';
import {analyze} from './engine.mjs';
const best = guards => guards.sort((a,b) => a.area-b.area || a.time-b.time)[0];
const results = JSON.parse(readFileSync(0,'utf8')).map(c => {
  const {pair, guards} = analyze(c);
  const first = best(guards);
  const next = analyze({...c, locked:[...c.locked,first.time]});
  return {pair,first,second:best(next.guards)};
});
console.log(JSON.stringify(results));
"""


def schedules():
    for states in product(("absent", "locked", "optional"), repeat=6):
        inside = [t for t, state in enumerate(states, 1) if state != "absent"]
        locked = [t for t, state in enumerate(states, 1) if state == "locked"]
        n = states.count("optional")
        if n < 2:
            continue
        for width in range(1, 7):
            for k in range(min(3, n) + 1):
                yield {"times": [0, *inside, 7], "from": 0, "until": 7,
                       "width": width, "k": k, "locked": locked}


def worst_area(times, loss, width):
    # On each open unit interval, all arrivals board the same departure.
    # The moving sum between adjacent integer starts is linear, so checking
    # integer starts also gives the continuous maximum for this loss set.
    excess = []
    for i in range(7):
        original = next(t for t in times if t > i)
        actual = next(t for t in times if t > i and t not in loss)
        excess.append(actual - original)
    return max(sum(excess[s:s + width]) for s in range(8 - width))


def compare(c, result):
    optional = [t for t in c["times"][1:-1] if t not in c["locked"]]
    scores = {loss: worst_area(c["times"], loss, c["width"])
              for size in range(c["k"] + 1) for loss in combinations(optional, size)}
    singles = {t: max(v for loss, v in scores.items() if t not in loss) for t in optional}
    pairs = {(x, y): max(v for loss, v in scores.items() if x not in loss and y not in loss)
             for x, y in combinations(optional, 2)}
    optimum = min(pairs.values())
    pair = result["pair"]
    assert pairs[tuple(pair["times"])] == pair["area"] == optimum, (c, result, pairs)

    # Break ties by earliest departure at both steps, just as in the UI.
    first_area, first = min((v, t) for t, v in singles.items())
    sequential, second = min((v, y if x == first else x)
                             for (x, y), v in pairs.items() if first in (x, y))
    assert result["first"] == {"area": first_area, "time": first}, (c, result, singles)
    assert result["second"] == {"area": sequential, "time": second}, (c, result, pairs)
    unique = list(singles.values()).count(first_area) == 1
    return len(pairs), sequential > optimum, unique


def main():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    cases = list(schedules())
    batch = subprocess.run(["node", "--input-type=module", "-e", BRIDGE],
                           input=json.dumps(cases), text=True, stdout=subprocess.PIPE,
                           cwd=ROOT, check=True)
    pairs = misses = unique_misses = 0
    for c, result in zip(cases, json.loads(batch.stdout), strict=True):
        count, missed, unique = compare(c, result)
        pairs += count
        misses += missed
        unique_misses += missed and unique
    counts = {"cases": len(cases), "pairs": pairs, "sequential_ties": len(cases) - misses,
              "sequential_misses": misses, "misses_with_unique_first": unique_misses}
    assert (len(cases), pairs, misses, unique_misses) == (9912, 27720, 408, 101), counts
    print(json.dumps(counts))


if __name__ == "__main__":
    main()
