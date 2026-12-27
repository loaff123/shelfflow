// Ordered sections. A run is indivisible. Distances count shelf transitions.
function check(ok, field) {
  if (!ok) throw new RangeError(field);
}
function integer(v, min, max) {
  return Number.isInteger(v) && v >= min && v <= max;
}
function label(id, seen, field) {
  check(
    typeof id === "string" &&
      /^[\p{L}\p{N}][\p{L}\p{N} ._:/-]{0,23}$/u.test(id) &&
      id === id.trim() &&
      !id.includes("  ") &&
      !seen.has(id),
    field,
  );
  seen.add(id);
}
export function validate({ shelves, runs }, months) {
  check(integer(months, 0, 240), "months");
  check(Array.isArray(shelves) && integer(shelves.length, 1, 1000), "shelves");
  check(Array.isArray(runs) && integer(runs.length, 1, 10000), "runs");
  const names = new Set(),
    used = new Int32Array(shelves.length);
  for (const [i, { id, width, limit }] of shelves.entries()) {
    label(id, names, "shelf " + (i + 1));
    check(integer(width, 1, 100000) && integer(limit, 0, width), "width " + id);
  }
  names.clear();
  let last = 0;
  for (const [i, { id, mm, annual, home }] of runs.entries()) {
    label(id, names, "run " + (i + 1));
    check(
      integer(mm, 1, 100000) &&
        integer(annual, 0, 100000) &&
        integer(home, last, shelves.length - 1),
      "run " + id,
    );
    last = home;
    used[home] += mm;
    check(used[home] <= shelves[home].width, "overfill " + shelves[home].id);
  }
}
export function parse(input) {
  check(
    typeof input === "string" &&
      input.length <= 1000000 &&
      new TextEncoder().encode(input).length <= 1000000,
    "size",
  );
  let shelves = [],
    runs = [];
  for (let [i, line] of input
    .replace(/^\uFEFF/, "")
    .split(/\r\n?|\n/)
    .entries()) {
    if (!line.trim()) continue;
    let [type, id, x, y, extra] = line.split(",").map((s) => s.trim());
    check(
      extra === undefined &&
        ["shelf", "run"].includes(type) &&
        /^\d{1,6}$/.test(x) &&
        /^\d{1,6}$/.test(y),
      "row " + (i + 1),
    );
    if (type === "shelf") shelves.push({ id, width: +x, limit: +y });
    else runs.push({ id, home: shelves.length - 1, mm: +x, annual: +y });
  }
  validate({ shelves, runs }, 0);
  return { shelves, runs };
}
function fill({ shelves, runs }, months, record = false) {
  let i = 0,
    dest = record ? [] : null,
    ends = [];
  for (let j = 0; j < shelves.length; j++) {
    let free = shelves[j].limit * 12;
    while (i < runs.length) {
      const cost = runs[i].mm * 12 + runs[i].annual * months;
      if (cost > free) break;
      free -= cost;
      if (record) dest.push(j);
      i++;
    }
    if (record) ends.push(i);
  }
  return { feasible: i === runs.length, dest, ends };
}
// For each possible prefix endpoint, minimise over a sliding interval of
// predecessor endpoints. The incremental cost separates into two prefixes.
function optimum({ shelves, runs }, months) {
  const size = runs.length + 1;
  const back = new Uint16Array(shelves.length * size);
  const span = new Float64Array(size),
    queue = new Uint16Array(size);
  let m = new Float64Array(size).fill(Infinity),
    d = new Float64Array(size);
  m[0] = 0;
  for (let i = 1; i < size; i++)
    span[i] = span[i - 1] + 12 * runs[i - 1].mm + months * runs[i - 1].annual;
  const a = new Float64Array(size),
    b = new Float64Array(size);
  for (let j = 0; j < shelves.length; j++) {
    let head = 0,
      tail = 0,
      x = 0,
      y = 0,
      cap = 12 * shelves[j].limit;
    for (let i = 0; i < size; i++) {
      if (i) {
        let { home, mm } = runs[i - 1];
        if (home !== j) {
          x += mm;
          y += mm * Math.abs(home - j);
        }
      }
      while (head < tail && span[i] - span[queue[head]] > cap) head++;
      if (m[i] !== Infinity) {
        a[i] = m[i] - x;
        b[i] = d[i] - y;
        while (head < tail) {
          const k = queue[tail - 1];
          if (a[k] < a[i] || (a[k] === a[i] && b[k] < b[i])) break;
          tail--;
        }
        queue[tail++] = i;
      }
      if (head < tail) {
        const k = queue[head];
        back[j * size + i] = k;
        m[i] = a[k] + x;
        d[i] = b[k] + y;
      } else m[i] = Infinity;
    }
  }
  const dest = Array(runs.length);
  let end = runs.length;
  for (let j = shelves.length - 1; j >= 0; j--) {
    const start = back[j * size + end];
    dest.fill(j, start, end);
    end = start;
  }
  return dest;
}
function issue({ shelves, runs }, dest) {
  const left = [],
    right = [],
    loads = shelves.map(() => 0);
  let distance = 0,
    moved = 0;
  for (let i = 0; i < runs.length; i++) {
    const { home: from, mm } = runs[i],
      to = dest[i];
    loads[from] += mm;
    if (from === to) continue;
    distance += mm * Math.abs(from - to);
    moved += mm;
    const list = to < from ? left : right,
      last = list.at(-1);
    if (last && last.from === from && last.to === to && last.end === i) {
      last.end++;
      last.mm += mm;
    } else list.push({ from, to, start: i, end: i + 1, mm });
  }
  const moves = left.concat(right.reverse());
  for (let t of moves) {
    loads[t.from] -= t.mm;
    loads[t.to] += t.mm;
    check(loads[t.to] <= shelves[t.to].width && loads[t.from] >= 0, "transfer");
    t.freeAfter = shelves[t.to].width - loads[t.to];
  }
  const annual = shelves.map(() => 0);
  dest.forEach((j, i) => (annual[j] += runs[i].annual));
  const life = shelves.map((s, j) =>
    annual[j] ? Math.floor((12 * (s.limit - loads[j])) / annual[j]) : Infinity,
  );
  const layoutMonths = Math.min(240, ...life);
  const tight =
    layoutMonths === 240
      ? []
      : life.flatMap((m, i) => (m === layoutMonths ? [i] : []));
  return { dest, moved, distance, moves, layoutMonths, tight };
}
// A local baseline preserves each original boundary if the remaining
// suffix still fits. Scan backwards for the earliest admissible boundary.
function near({ shelves, runs }, months) {
  const cost = runs.map((r) => r.mm * 12 + r.annual * months);
  const need = [],
    dest = [];
  let i = runs.length;
  for (let j = shelves.length - 1; j >= 0; j--) {
    need[j] = i;
    let free = shelves[j].limit * 12;
    while (i && cost[i - 1] <= free) free -= cost[--i];
  }
  i = 0;
  for (let j = 0; j < shelves.length; j++) {
    let free = shelves[j].limit * 12;
    while (
      i < runs.length &&
      (i < need[j] || runs[i].home <= j) &&
      cost[i] <= free
    ) {
      free -= cost[i++];
      dest.push(j);
    }
  }
  check(i === runs.length, "suffix");
  return dest;
}
export function solve(job, months, strategy = "optimal") {
  validate(job, months);
  check(["optimal", "first", "near"].includes(strategy), "strategy");
  let lo = -1,
    hi = 241;
  while (lo + 1 < hi) {
    const k = (lo + hi) >> 1;
    if (fill(job, k).feasible) lo = k;
    else hi = k;
  }
  let { feasible, dest, ends } = fill(job, months, true);
  const result = { months, maxMonths: lo, feasible };
  if (!feasible) return { ...result, ends, blocked: dest.length };
  return {
    ...result,
    ...issue(
      job,
      strategy === "first"
        ? dest
        : strategy === "near"
          ? near(job, months)
          : optimum(job, months),
    ),
  };
}
export function report(input, months) {
  const job = parse(input);
  return {
    format: "ShelfFlow/1",
    releaseMM: releaseNeeded(job, months),
    input: input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"),
    plan: solve(job, months),
    first: solve(job, months, "first"),
    near: solve(job, months, "near"),
  };
}
// IDs use the restricted CSV alphabet checked above.
export function sheet({ shelves, runs }, plan) {
  check(plan.feasible, "infeasible");
  const rows = [
    "batch,from,to,insert,first_run,last_run,move_mm,physical_free_after_mm",
  ];
  plan.moves.forEach(({ from, to, start, end, mm, freeAfter }, i) =>
    rows.push(
      [
        i + 1,
        shelves[from].id,
        shelves[to].id,
        from < to ? "prepend" : "append",
        runs[start].id,
        runs[end - 1].id,
        mm,
        freeAfter,
      ].join(","),
    ),
  );
  return rows.join("\r\n") + "\r\n";
}
export function register({ shelves, runs }, plan) {
  check(plan.feasible, "infeasible");
  return (
    [
      "run,current,target,mm,annual_mm,months,projected_twelfths_mm",
      ...runs.map(({ id, home, mm, annual }, i) =>
        [
          id,
          shelves[home].id,
          shelves[plan.dest[i]].id,
          mm,
          annual,
          plan.months,
          mm * 12 + annual * plan.months,
        ].join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
// Counterfactual only. Retired shelves stay retired. Increasing all allowed
// limits by the same cap gives a monotone test for a per-shelf relaxation.
export function relax(job, amount) {
  check(integer(amount, 0, 100000), "relaxation");
  return {
    ...job,
    shelves: job.shelves.map((s) => ({
      ...s,
      limit: s.limit ? Math.min(s.width, s.limit + amount) : 0,
    })),
  };
}
export function releaseNeeded(job, months) {
  validate(job, months);
  let lo = -1,
    hi = 100001;
  while (lo + 1 < hi) {
    let d = (lo + hi) >> 1;
    if (fill(relax(job, d), months).feasible) hi = d;
    else lo = d;
  }
  return hi === 100001 ? null : hi;
}
export function toCSV({ shelves, runs }) {
  const lines = [];
  let i = 0;
  shelves.forEach(({ id, width, limit }, j) => {
    lines.push(["shelf", id, width, limit].join(","));
    while (i < runs.length && runs[i].home === j) {
      const r = runs[i++];
      lines.push(["run", r.id, r.mm, r.annual].join(","));
    }
  });
  return lines.join("\n") + "\n";
}
