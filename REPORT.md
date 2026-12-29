# A rolling stress test for a timetable

## Scope and data

Transport for London describes [excess waiting time and a random-arrival assumption](https://bus.data.tfl.gov.uk/boroughreports/current-quarter.pdf#page=2) for high-frequency buses. Such a measure can flag irregular spacing or missing services. A schedule average alone does not say which rolling passenger window is most exposed or which trips to guarantee together.

This experiment asks a prospective question about a single stop. It uses the [NYC DOT St. George weekday AM schedule](https://www.nyc.gov/html/dot/html/ferrybus/siferryschedule.shtml) from 06:00 to 10:30, cross-checked with [NYC311 service intervals](https://portal.311.nyc.gov/article/?kanumber=KA-02299). Only departure times are transcribed. Check the 15 values with `python3 tests/source.py saved-schedule.html` using a saved copy of the DOT page. A changed table or layout needs review. The snapshot is an example, not travel guidance.

No boarding or disruption records enter the model. The 45-minute window, 06:00–09:00 arrival period, guaranteed anchors and loss budget of two are scenario choices. The uniform-arrival assumption may fit walk-up service better than a ferry with long scheduled gaps. The results are neither agency performance statistics nor estimates of observed rider impact. They identify combinations for further investigation.

## What changes when two trips can be guaranteed?

| Additional guarantees | Worst start | Cancelled in one worst case | Mean extra wait |
|---|---|---|---:|
| None | 06:00 | 06:20, 06:40 | 26 min 40 s |
| Top two from the original ranking, 06:20 and 06:40 | 08:15 | 08:45, 09:00 | 25 min |
| Re-rank after protecting 06:20, then protect 08:45 | 06:15 | 06:40, 07:00 | 22 min 13 s |
| Joint choice, 06:40 and 09:00 | 06:30 | 07:00, 07:15 | 18 min 20 s |

Durations are rounded to the nearest second. At the original peak, riders arriving over the first 20 minutes lose 40 minutes each, the next 20 lose 20 each and the last five lose nothing. Their mean scheduled wait of 10 min 50 s rises to 37 min 30 s. A 09:00 guarantee does nothing to the original peak on its own. It prevents a different combination from setting a high peak after the early sailing is protected. The sequential rule here breaks ties toward earlier departures. Starting with the other tied single choice can also recover the optimum.

## Algorithm

The numerical core in engine.mjs is shared by app.mjs and cli.mjs. Times are integer minutes. Let arrivals be uniform on [s,s+W] and assign each rider to the first available departure. Endpoint conventions do not affect the integral. For each original departure i after the first, the passengers who planned to board it occupy (tᵢ₋₁,tᵢ]. Let wᵢ be the length of that bin inside the window. If the next retained departure is j, these passengers incur extra area wᵢ(tⱼ−tᵢ). Area divided by W is the mean extra wait. The inspector also integrates scheduled wait using each bin midpoint.

**Fixed start.** From the first undecided departure i and r remaining losses, choose the first survivor j. Spend j−i losses, respecting guarantees, add the extra area for the skipped run and continue at j+1. The run cost grows by the cumulative skipped volume times the next headway. This recurrence enumerates every run decomposition without enumerating all loss sets. A backpointer recovers one maximizing set. Time O(n(k+1)²), space O(n(k+1)) per query.

**All starts.** Split the possible starts at each tᵢ and tᵢ−W. Within each piece every cancellation set gives an affine area. Their maximum is convex on that piece, so a global peak occurs at a split or domain endpoint. The whole curve needs more work. Take winning lines at both ends. Equal slopes imply equal lines. Otherwise query the dynamic program at their intersection. If they win there, no competitor can exceed the selected line on either side by linearity. If a third line is higher, split there and repeat with that winner. Each new winner has an intermediate slope. An explicit stack avoids recursion depth issues.

Each output segment stores minutes as endpoint fractions [numerator,denominator], integer slope m, intercept b and one valid loss set. The extra area at s is ms+b. The first ferry switch is at 4045/11 minutes, about 06:07:44. A whole-minute slider cannot represent every such change. In the [JSON output](evidence/ferry.json) neighbouring equal lines can use different witnesses.

**Arithmetic.** Absolute slopes are bounded by 2879 because the derivative is the difference of endpoint delays. Intersections therefore have denominators at most 5758 and numerators at most 2879 × 5758 within the domain. Scaled overlaps, areas, line evaluations and comparisons stay within exact integer range in JavaScript (even 4 × 2879² × 5758 is below 2⁵³). Unscaled slopes from integral endpoints divide exactly. The chart, decimal point inspector and means use floating point. Each optimizer instance stops after 20,000 queries with an error, without returning a partial curve.

**Guarantees.** To lower the maximum, a protection set must hit any one peak cancellation witness. Otherwise that same event is still possible. For one trip this limits new checks to at most k candidates. For two, branch on one such trip, recompute the peak and branch again on its witness. If nothing improves, any tested pair attaining the original value is optimal. A zero peak needs only arbitrary eligible fillers. Protecting a trip leaves an event's score unchanged when its witness did not cancel that trip. The event grid is valid for every protection choice. This avoids running the complete curve solver for every possible pair. It returns one optimum and does not enumerate tied optima.

## Evidence and failures

* [Rational oracle](evidence/oracle.json). Seed 43679, 211 schedules and 8,225 loss sets. Python recomputes boarding and evaluates every competitor at both endpoints and every internal schedule break of every reported segment. Affinity then covers the interiors. All 695 segments, 56 fractional switches, 900 single scores and 2,155 pair combinations passed.
* [Independent short horizons](evidence/pairs.json). Each interior minute from 1 through 6 can be absent, protected or optional. Endpoints 0 and 7 are fixed. Enumerate at least two optional departures, widths 1–6 and budgets from zero through the smaller of three and the optional count. A unit-bin boarding oracle checked 27,720 pairs in 9,912 cases. Earliest-tie sequential protection matched in 9,504 and missed in 408, including 101 with a unique best first guarantee. These frequencies describe the constructed suite only.
* [Benchmark](evidence/bench.json). Linux x64, Node 24.22.3, AMD EPYC 9V74, single process, seed 43801. On the three presets and 60 synthetic schedules all methods received the same times, permitted loss count and complete peak-event grid. Exact cancellation peaks matched exhaustive enumeration in all 63. Greedy added the most damaging next cancellation per event, taking the earliest tie. It missed three peaks, including 2201 vs 2216 minute². Sequential protection missed the joint optimum 16 times. Inputs, ties and misses are retained. A complete batch took median 8.74 ms for WaitCrest, 36.05 ms for brute force and 7.30 ms for greedy over seven alternating trials after warmup. Baselines solve only the cancellation peak. WaitCrest also computes the curve and protections. Greedy was faster here. These timings depend on code paths and runtime warmup.
* The 180-departure, six-loss stress case produced 260 segments and 178 individual protection scores plus a joint choice. Median 14.45 ms over nine trials, peak process RSS 45,880 KiB. Timings vary across reruns. The [full test log](evidence/tests.txt) includes another run.
* Review caught a CLI replay that defaulted to the peak, a file cap applied after reading and a score tolerance that could accept a losing scenario just beyond a fractional switch. Verification now regenerates the canonical result and event including its chosen tie. It can therefore reject a different mathematically valid tie. Eight tampered reports plus a near-switch mutation must fail. CLI replay checks internal agreement, not provenance.
* Chromium tests use the project subpath, widths 1280, 390 and 320, keyboard interactions, protected trips, a joint guarantee, both languages, input correction, license bytes, twelve downloads and nine axe scans. Physical devices, assistive technology and other browser engines were not tested.

## Distribution

The MIT license covers the code and original vector illustration. No vendor assets or external code run in the page. Numerical timetable facts are credited above. Playwright and playwright-core (Apache-2.0), axe-core (MPL-2.0) and optional macOS fsevents (MIT) are development dependencies only. Python verification uses the standard library.
