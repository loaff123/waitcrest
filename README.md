# WaitCrest

[Open the interactive timetable · 在线体验](https://loaff123.github.io/waitcrest/)

Protecting the 06:40 and 09:00 ferries cuts the worst simulated extra wait from **26 min 40 s to 18 min 20 s** in the example below. Protecting the two highest-ranked individual departures, 06:20 and 06:40, leaves a 25-minute peak.

WaitCrest helps a rider group or timetable planner test which departures matter most at a single stop. It plots the worst average extra wait for **every rolling start time** under a cancellation limit. Each section of the curve comes with a concrete set of lost trips. You can inspect which passengers are affected, guarantee a departure, or compare the best joint pair against your own choices.

The example uses 15 published [NYC DOT weekday departures](https://www.nyc.gov/html/dot/html/ferrybus/siferryschedule.shtml) from St. George. Rider arrivals, cancellations and guarantees are hypothetical. This is a sensitivity test. It does not estimate actual delays, cancellation likelihood or the cost of guaranteeing service.

### Run it

With Node 22.18+ in this directory, the offline example needs no install.

```sh
node cli.mjs ferry
```

Compare [the complete result](evidence/ferry.json). For an interactive local copy run `python3 -m http.server 8000 --bind 127.0.0.1` here and open [localhost](http://127.0.0.1:8000/). Calculations stay in the browser.

1. Start with the 06:00–06:45 arrival window. If 06:20 and 06:40 are lost, the next departure is 07:00. Expand **Show the calculation** to see which groups lose 40 and 20 minutes.
2. Move the slider with the arrow keys. Different starts may have different worst cancellations. Protect 06:20, then undo by selecting its chip. Try **Protect both** to guarantee 06:40 and 09:00 together. The peak shifts to 06:30.
3. Use **Edit scenario** for your own timetable. Enter increasing HH:MM departures, using 24:00 through 47:59 for the following day. Apply edits and export JSON to replay or verify the selected event.

```sh
node cli.mjs --verify waitcrest.json
node cli.mjs waitcrest.json
node cli.mjs night 1455
echo '{"times":[0,1,3,4,6],"from":0,"until":6,"width":1,"k":2,"locked":[]}' | node cli.mjs -
```

In the last example the best single guarantee is minute 3. Even with another guarantee the peak stays at 2 minutes. Protect minutes 1 and 4 together to get 1 minute.

### Contract

* Inputs are whole minutes since service midnight, 0–2879. Provide 3–180 distinct increasing departures in `times`. The first and last always run. Include a realistic tail after the arrival period, since late cancellations can affect earlier riders.
* The arrival period `from` through `until` lies within those anchors. Each window has positive `width` strictly shorter than the period. Up to `k` departures (0–6) may be cancelled. `locked` lists additional distinct guaranteed times. The program requires all fields.
* The CLI accepts a file, stdin via `-`, or `ferry`, `uneven`, `night`. The optional start is in minutes and may be fractional. The UI steps by one minute. Input files are capped at 8 MB. Invalid inputs and mismatches exit with code 2. Verification checks consistency by deterministic recomputation. It cannot authenticate a timetable.
* Divide `area` by `width` for minutes per rider. `result.peak` gives the earliest maximum. `result.guards` lists every one-trip alternative. `result.pair` gives one optimal pair or null if fewer than two trips are eligible. `segments` stores rational start boundaries and a worst cancellation set per piece. `event.parts` lists affected and unaffected arrival groups.

### Limitations and checks

Uniform arrivals, no capacity limits, no skipped boarding, and every surviving service on time. The same number of riders arrives per minute within a window. Riders who plan around a timetable may behave quite differently. The model assumes any eligible combination can be lost and any selected guarantee can be provided. It has no fleet or crew feasibility model. It stops if a search exceeds its work limit.

```sh
npm test
npm ci --ignore-scripts
BENCH=1 BROWSER=1 npm test
```

Core checks require Node and a POSIX shell. Full checks use Python 3.10+ standard library and Chromium at /usr/bin/chromium (override with CHROMIUM). Only browser tests need npm packages. See [acceptance criteria](ACCEPTANCE.md), [methods, evidence and counterexamples](REPORT.md) and [license](LICENSE).

## 简体中文

在纽约史泰登岛渡轮示例中，同时保障 06:40 和 09:00 两班，可把模拟的最坏人均额外等待从 **26 分 40 秒降至 18 分 20 秒**。如果直接选择单班排名最靠前的 06:20 和 06:40，峰值仍有 25 分钟。

WaitCrest 面向乘客团体和时刻表规划人员。它用一座车站或码头的时刻表，对每个滑动时段求最坏取消组合，显示各批乘客实际能搭上哪一班，并计算单班和双班保障方案。渡轮班次来自纽约市交通局，取消与客流均为模拟，不代表实际延误或发生概率。

**离线运行**需 Node 22.18 或更高版本。执行 `node cli.mjs ferry` 即可复算。网页可运行 `python3 -m http.server 8000 --bind 127.0.0.1` 后打开[本机页面](http://127.0.0.1:8000/)，点击“简体中文”。

1. 展开“查看计算过程”，核对 06:00–06:45 内各组乘客分别多等了多久。拖动滑块或按方向键检查其他时段。
2. 单独保障 06:20，再点已保障的班次撤销。尝试同时保障 06:40 和 09:00，观察峰值如何移到 06:30。
3. 在“编辑情景”中输入 3–180 个递增班次，次日用 24:00–47:59 表示。首末班保证运行，最多取消 6 班。窗口长度须为正整数且短于整个到达时段。注意在结束时间之后留足后续班次。
4. 导出后用 `node cli.mjs --verify waitcrest.json` 核验。命令行时间均为从服务日零点起算的分钟数。面积除以窗口长度即为人均额外等待分钟数。

假设乘客均匀到达、运力充足、未取消的班次准点运行。未考虑乘客按表出行、车辆与人员调度、保障成本或不同班次取消的相关性。图线覆盖连续时间，滑块按整分钟取值。上面的完整验证命令可重跑穷举对照和网页测试。代码采用 MIT 许可。
