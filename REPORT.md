# ShelfFlow technical report

## Planning question

[Oregon's worksheet](https://pages.uoregon.edu/chappell/shift/spreadsheet.html) estimates average growth space. Its [measurement guide](https://pages.uoregon.edu/chappell/shift/measure.html) explains why nominal widths can mislead. A [Harvard Library Lab proposal](https://osc.hul.harvard.edu/liblab/sites/default/files/collection_shift_proposal_final.pdf) identifies growth, checked-out books and temporary space as planning issues. A [law library case study](https://journal.acrlla.org/index.php/codex/article/view/122) describes mapping a relocation after space loss. These sources motivate the task. No field data or existing implementation was used to score the solver.

Suppose the physical shelf order is fixed, a series cannot be broken, and growth varies between runs. What is the least material that must change shelves? Can it go directly to its destination? Which shelf runs out first? Averages do not determine those answers.

## Two reproducible cases

The fictional annex in [annex.csv](examples/annex.csv) closes A4. Its first transfer leaves 205 mm on A1. At 24 months A1 needs 88 mm for growth and keeps 30 mm aside. The remaining 87 mm is spare. A3 exhausts its target first, at month 31. B1 has a smaller spare allowance at month 24 but grows more slowly. Under the new layout at 44 months B1 is the limiting shelf. At 45 months the longest reachable prefix by shelf is 4, 7, 10, 10, 13, 16, 19, 22 out of 23 runs. Another 2 mm of permitted capacity per active shelf, capped at physical widths, would recover feasibility. That is a change of assumptions.

The expansion case reproduces only the worksheet's totals. 100 original shelves and 50 additions at 35 inches each give 150 × 889 mm. The 3,400 inches of books measure 86,360 mm. [The generator](expansion.mjs) inserts one empty shelf after each pair of original shelves, assigns 17 runs per original shelf and makes every fifth run 50 mm and the others 51 mm. These assumptions are synthetic. With zero growth, the rounded-up mean of 576 mm fits at most 11 runs per shelf. A cap of 609 still stops at run count 1,687. At 610 all 1,700 fit, moving 25,856 mm in 102 batches. This illustrates a limit of applying a mean as a hard cap. It does not describe the outcome of a historical move.

## Algorithm and guarantees

The browser and CLI share a dependency-free ES module. The model uses integer twelfths of a millimetre, so a run of width w and annual growth g at month t needs 12w + tg. An ordered layout partitions the run list into consecutive, possibly empty slices. Target limits apply after completion. The original and intermediate layouts need only respect physical widths. Numeric bounds keep prefix sums and weighted costs below 2^53.

**Reachability.** Take the longest fitting prefix on each shelf. By induction any alternative starts that shelf no further along. If it could finish later, removing its earlier items would give a longer fitting prefix at the greedy start. This proves exact feasibility even for unequal widths. Binary search over 0–240 finds the last feasible month, with −1 for no fit at month zero. Repeating with per-shelf limits min(width, limit + d) on active shelves gives the least possible maximum increase d, or null. This minimises the largest concession. It may concede more total space than necessary. The UI opens an editable proposal and waits for confirmation.

**Minimum handling.** For shelf j, let C(i) be the pair of prefix costs for putting the first i runs there. Count current width if the home differs, then width times absolute shelf-index change. Let D(i) be the best cost ending after i runs on earlier shelves, initially zero only at i = 0. For projected prefix length P, the next row is

```text
Dnew(i) = C(i) + min_lex { D(k) - C(k) | k ≤ i, P(i) - P(k) ≤ 12 limit[j] }
```

Every feasible last cut appears exactly once. The valid starts form a sliding interval. A later candidate with an equal or lower pair remains usable at least as long, so a monotone deque suffices. With n runs and s shelves, the optimisation costs O(ns) time and O(n) working memory plus s(n+1) unsigned 16-bit predecessor entries. Ties keep the latest equal start. Equal-cost layouts can have different lifetimes. The displayed layout lifetime uses its own tightest ratio of remaining capacity to annual growth, capped at 240.

**Transfer order.** Let H and T be the nondecreasing home and target vectors. Move earlier-bound runs in increasing run order and append them. A prefix is now at min(H,T) and the suffix at H. Move later-bound runs in reverse order and prepend them. A prefix is now at min(H,T) and a suffix at T. Both concatenations are ordered after each transfer. Group identical contiguous source and target pairs without reversing the books. If a shelf receives a run from later in the list, its own departures must go earlier by monotonicity of T, and have already left. The symmetric argument holds for arrivals from earlier runs. Hence all departures precede arrivals on each shelf. Loads never exceed the greater of initial and final physical loads. A source with no moves can still require books to slide. No shelf storage buffer is required under this model.

## Checks and measured results

| Gate | Evidence | Outcome |
|---|---|---|
| Strict annex improvement | [Full report](evidence/annex.json) | 1,205 vs 1,365 mm fill-first and 1,805 mm boundary heuristic |
| At least 1,200 exhaustive jobs | [Independent Python enumeration](evidence/reference.json), seed 20261227 | 2,048 cases, 96,113 layouts, 1,022 replayed batches, no mismatch |
| Invalid plan rejected | [Altered report](evidence/damaged.json) changes 205 to 206 | CLI verification exits 1 |
| At least 80 paired jobs | [Per-case records](evidence/benchmark.json) | 96 simulated, 20 infeasible, 60 wins and 16 ties in moved width against the boundary heuristic |
| Stress under 3 seconds and 256 MiB per method | 10,000 runs, 1,000 shelves, fresh Node processes | All passed |
| Browser and keyboard | [Subpath run](evidence/browser.txt) and [axe checks](evidence/axe.txt) | English and Chinese, widths 320, 390, 768 and 1366, downloads checked against CLI |

The Python oracle enumerates all nondecreasing assignments of up to eight runs on five shelves. It computes the last feasible month and smallest maximum concession analytically for each partition. It found 46 cases where the distance criterion mattered, seven with multiple optima and 370 of 861 infeasible cases recoverable by relaxing limits. It also checks order and capacity between moves. CLI verification uses the production solver. The independent oracle is a separate check.

The first comparison used only fill-first. It changed boundaries unnecessarily on loose jobs and lost every feasible case. A second baseline keeps original boundaries where possible. It scans backwards for the earliest cut that will accommodate the remaining suffix, then fills forward up to the original boundary subject to that requirement and current capacity. Both are linear scans with the same reachability and transfer checks. Seeds 501–596 give 40 shelves × 12 runs with 12–48 months, including spare capacity controls. Each method sees the same input once per case with the same time ceiling and alternating order. Across feasible jobs the respective totals were 2,433,197 mm, 185,205 mm and 108,515 mm for fill-first, boundary and exact. Results are sensitive to how many shelves initially have spare space.

On the separate stress job (seed 419), exact moved 19,049 mm vs 26,694 mm for the boundary heuristic, taking 193.197 ms vs 15.133 ms. Exact peak process RSS was 58,332 KiB. Timing covers one solver call including validation and planning on Linux, Node 24.22.3, AMD EPYC 9V74. RSS includes the runtime. Tests check the solution outside the timer. These single observations vary by machine. Browser rendering is synchronous and may pause on large sections.

## Review and limits

The review caught inconsistent newline handling between the browser and CLI, multi-byte pasted input exceeding the file limit, and visually indistinguishable repeated spaces. Regression tests cover all three. The reviewer also challenged an unnecessarily weak order guarantee, now covered by replay checks. The sample data and failure cases are retained. No measured reduction in staff hours, real-library adoption or live circulation behaviour is claimed.

The viewport checks exercise keyboard focus, dialogs, printable insertion edges, invalid input, import, relaxation, downloads, pagination, reload, errors and request scope. Axe 4.10.3 checked ten states across two widths using WCAG A/AA tags through 2.1. It flagged no violations but left some colour checks unresolved. Using sRGB relative luminance, white on the lightest green and rust spine stripes gives about 6.03 and 4.67 to one. Muted dialog text on ivory gives 6.07 to one. No screen reader, physical printer or device lab testing was performed.

## Release

The [allowlist](release.py) builds separate deterministic source and static archives. The CLI and site have no third-party runtime packages, external styles, fonts or tracking. Original code and example fixtures use MIT. Test-only packages are pinned. Playwright is Apache-2.0, pyee MIT, greenlet MIT and PSF-2.0, typing_extensions PSF-2.0, axe-core MPL-2.0. No dependencies or Chromium binaries are redistributed.
