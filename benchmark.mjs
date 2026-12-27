import { solve } from "./solve.mjs";
import { cpus } from "node:os";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
function make(seed, count, per, stress = false) {
  let z = seed;
  function roll(n) {
    z = (Math.imul(z, 1664525) + 1013904223) >>> 0;
    return (z >>> 8) % n;
  }
  const shelves = [],
    runs = [];
  for (let j = 0; j < count; j++) {
    let load = 0;
    for (let i = 0; i < per; i++) {
      const mm = 30 + roll(90);
      load += mm;
      runs.push({ home: j, mm, annual: roll(9), id: "R" + runs.length });
    }
    const limit = stress
      ? j % 41 === 2
        ? 0
        : 1350
      : seed % 6 === 0
        ? load + per * 40
        : j === Math.floor(count / 2)
          ? 0
          : Math.floor(load * (1.08 + (seed % 5) * 0.13)) + roll(100);
    shelves.push({ id: "S" + j, limit, width: Math.max(limit, load) });
  }
  return { shelves, runs };
}
function run(job, months, method) {
  const start = performance.now();
  const p = solve(job, months, method);
  const ms = +(performance.now() - start).toFixed(3);
  assert(ms <= 3000);
  if (p.feasible) {
    let loads = job.shelves.map(() => 0),
      where = job.runs.map((r) => r.home);
    job.runs.forEach((r, i) => (loads[where[i]] += r.mm));
    let moved = 0,
      distance = 0;
    for (let t of p.moves) {
      let amount = 0;
      for (let i = t.start; i < t.end; i++) {
        assert.equal(where[i], t.from);
        assert.equal(where[i], job.runs[i].home);
        where[i] = t.to;
        amount += job.runs[i].mm;
      }
      assert.equal(amount, t.mm);
      moved += amount;
      distance += Math.abs(t.to - t.from) * amount;
      loads[t.from] -= amount;
      loads[t.to] += amount;
      assert.equal(t.freeAfter, job.shelves[t.to].width - loads[t.to]);
      assert(t.freeAfter >= 0);
    }
    assert.equal(p.moved, moved);
    assert.equal(p.distance, distance);
    assert.deepEqual(where, p.dest);
    let projected = loads.map((x) => 12 * x);
    job.runs.forEach((r, i) => {
      assert(!i || where[i - 1] <= where[i]);
      projected[where[i]] += r.annual * months;
    });
    projected.forEach((x, j) => assert(x <= 12 * job.shelves[j].limit));
  }
  return {
    moved: p.moved,
    distance: p.distance,
    ms,
    feasible: p.feasible,
    maxMonths: p.maxMonths,
  };
}
if (process.argv[2]) {
  const trial = run(make(419, 1000, 10, true), 24, process.argv[2]);
  assert(trial.feasible);
  const rssKiB = process.resourceUsage().maxRSS;
  assert(rssKiB < 262144);
  console.log(JSON.stringify({ ...trial, rssKiB }));
} else {
  const paired = [],
    stress = {},
    summary = {
      wins: 0,
      ties: 0,
      infeasible: 0,
      exactMM: 0,
      firstMM: 0,
      nearMM: 0,
      nearWins: 0,
      nearTies: 0,
    };
  for (let seed = 501; seed <= 596; seed++) {
    const job = make(seed, 40, 12),
      months = [12, 24, 36, 48][seed % 4];
    const row = { seed, months };
    for (let strategy of seed % 2
      ? ["first", "near", "optimal"]
      : ["optimal", "near", "first"])
      row[strategy] = run(job, months, strategy);
    const { first: a, optimal: b, near: c } = row;
    assert.equal(c.feasible, b.feasible);
    assert.equal(a.feasible, b.feasible);
    assert.equal(a.maxMonths, b.maxMonths);
    if (!a.feasible) summary.infeasible++;
    else {
      assert(
        b.moved < a.moved || (b.moved === a.moved && b.distance <= a.distance),
      );
      summary[b.moved < a.moved ? "wins" : "ties"]++;
      assert(
        b.moved < c.moved || (b.moved === c.moved && b.distance <= c.distance),
      );
      summary[b.moved < c.moved ? "nearWins" : "nearTies"]++;
      summary.nearMM += c.moved;
      summary.exactMM += b.moved;
      summary.firstMM += a.moved;
    }
    paired.push(row);
  }
  assert(summary.wins && summary.infeasible && summary.nearTies);
  for (let method of ["first", "near", "optimal"]) {
    stress[method] = JSON.parse(
      execFileSync(process.execPath, [fileURLToPath(import.meta.url), method], {
        encoding: "utf8",
        timeout: 6000,
      }),
    );
  }
  assert(stress.optimal.moved <= stress.first.moved);
  console.log(
    JSON.stringify(
      {
        node: process.version,
        cpu: cpus()[0].model,
        platform: process.platform,
        summary,
        stress,
        paired,
      },
      null,
      2,
    ),
  );
}
