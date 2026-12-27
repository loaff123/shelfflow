import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { solve, parse, report, sheet, register } from "./solve.mjs";
const input = readFileSync("examples/annex.csv", "utf8");
const job = parse(input);
const out = report(input, 24);
test("annex full result and two alternatives", () => {
  assert.equal(out.plan.moved, 1205);
  assert.equal(out.first.moved, 1365);
  assert.equal(out.near.moved, 1805);
  assert.deepEqual(out, JSON.parse(readFileSync("evidence/annex.json")));
});
test("growth threshold", () => {
  assert(solve(job, 44).feasible);
  const stop = solve(job, 45);
  assert.equal(stop.maxMonths, 44);
  assert(!stop.feasible);
  assert(stop.blocked < job.runs.length);
  assert.throws(() => sheet(job, stop));
});
test("direct batches applied at the correct edge", () => {
  let physical = job.shelves.map((_, i) =>
    job.runs.filter((r) => r.home === i),
  );
  for (let t of out.plan.moves) {
    const { from, to, start, end } = t;
    const batch = job.runs.slice(start, end);
    let picked = physical[from].splice(
      from < to ? physical[from].length - batch.length : 0,
      batch.length,
    );
    assert.deepEqual(picked, batch);
    physical[to][from < to ? "unshift" : "push"](...batch);
    assert.equal(
      job.shelves[to].width - physical[to].reduce((s, r) => s + r.mm, 0),
      t.freeAfter,
    );
  }
  assert.deepEqual(physical.flat(), job.runs);
  assert.deepEqual(
    physical.flatMap((a, i) => a.map(() => i)),
    out.plan.dest,
  );
});
test("CSV worksheets", () => {
  assert(sheet(job, out.plan).includes("5,A4,B1,prepend,QB 52,QB 64,400,150"));
  assert(register(job, out.plan).includes("QA 36,A2,A1,200,14,24,2736"));
});
test("distance breaks width ties", () => {
  let j = parse("shelf,a,2,0\nrun,v,2,0\nshelf,b,2,2\nshelf,c,2,2");
  assert.deepEqual(solve(j, 240).dest, [1]);
});
test("exact fractional growth at the boundary", () => {
  let j = parse("shelf,a,12,12\nrun,x,5,2\nrun,y,6,1");
  assert.equal(solve(j, 4).maxMonths, 4);
  assert(!solve(j, 5).feasible);
});
test("empty shelf can be skipped when the next series is too wide", () => {
  const j = parse("shelf,x,12,4\nrun,X,12,0\nshelf,y,12,12");
  assert.deepEqual(solve(j, 0).dest, [1]);
});
test("aggregate width alone cannot certify a fit", () => {
  const j = parse("shelf,x,12,6\nrun,X,7,0\nshelf,y,12,6");
  assert.equal(solve(j, 0).maxMonths, -1);
});
test("overfill, out-of-order, duplicate, bad encoding and spreadsheet input", () => {
  for (const s of [
    "run,v,3,0\n",
    "shelf,a,3,4",
    "run,a,4,0",
    "run,a,-1,0",
    "run,a,3,1.1",
    "run,a,3,1,",
    "run,=A2,3,0",
    "shelf,X,2,2",
    "run,a,1,1\nrun,a,1,1",
    "run,<x>,1,2",
    "run,a,3,�",
  ]) {
    assert.throws(() => parse("shelf,X,3,3\n" + s + "\nrun,Z,1,1"), s);
  }
  assert.throws(() => parse("run,a,3,0\nshelf,x,3,3"));
  assert.throws(() => solve({ ...job, runs: [...job.runs].reverse() }, 0));
});
test("strict bounds", () => {
  for (let x of [null, 1.5, NaN, -1, 241, "2"])
    assert.throws(() => solve(job, x));
  assert.throws(() => parse(" ".repeat(1000001)));
  assert.throws(() => solve(job, 12, "other"));
});
test("CLI visibly rejects a falsified measurement", () => {
  const r = spawnSync(process.execPath, [
    "cli.mjs",
    "verify",
    "examples/annex.csv",
    "evidence/damaged.json",
  ]);
  assert.equal(r.status, 1);
  assert.match(r.stderr.toString(), /report mismatch/);
});
test("BOM, CRLF and non-Latin labels", () => {
  assert.equal(
    parse("\uFEFFshelf,甲,20,10\r\nrun,技术,5,0").runs[0].id,
    "技术",
  );
});
test("editor and CLI agree on CRLF, CR and BOM", () => {
  for (let sep of ["\r\n", "\r"])
    assert.deepEqual(report("\uFEFF" + input.replaceAll("\n", sep), 24), out);
});
test("reject excessive bytes and ambiguous whitespace", () => {
  assert.throws(() => parse(input + "　".repeat(340000)));
  assert.throws(() => parse(input + "run,QC  96,50,1"));
});
test("minimum move layout expires before the absolute horizon", () => {
  assert.equal(out.plan.layoutMonths, 30);
  assert.deepEqual(out.plan.tight, [2]);
  assert.equal(solve(job, 31).moved, 1815);
});
import { expansion } from "./expansion.mjs";
import { releaseNeeded, relax, toCSV } from "./solve.mjs";
test("Oregon totals with simulated indivisible runs", () => {
  const j = parse(expansion());
  assert.equal(
    j.runs.reduce((s, r) => s + r.mm, 0),
    86360,
  );
  assert.equal(solve(j, 0).blocked, 1650);
  assert.equal(releaseNeeded(j, 0), 34);
  assert(!solve(relax(j, 33), 0).feasible);
  const p = solve(relax(j, 34), 0);
  assert.equal(p.moved, 25856);
  assert.equal(p.moves.length, 102);
  assert.equal(toCSV(relax(j, 34)), expansion(610));
});
test("no relaxation reopens a withdrawn shelf or exceeds physical width", () => {
  const j = parse("shelf,x,10,0\nrun,R,10,0\nshelf,y,9,2");
  assert.equal(releaseNeeded(j, 0), null);
  assert.deepEqual(
    relax(j, 9999).shelves.map((s) => s.limit),
    [0, 9],
  );
  assert.equal(releaseNeeded(job, 24), 0);
});
