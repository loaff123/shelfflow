import { expansion } from "./expansion.mjs";
import { parse, report, sheet, register, relax, toCSV } from "./solve.mjs";
const $ = (id) => document.getElementById(id);
const example = await (await fetch("./examples/annex.csv")).text();
let zh = false,
  input = example,
  job = parse(input),
  out = report(input, 24),
  plan = out.plan,
  step = plan.moves.length,
  selected = 0,
  start = 0;
const t = (en, cn) => (zh ? cn : en);
const fmt = (n) => n.toLocaleString("en-US");
const names = () => job.shelves.map((s) => s.id);
const span = (a, b) =>
  job.runs[a].id + (a + 1 === b ? "" : " – " + job.runs[b - 1].id);
const last = () => plan.feasible && step === plan.moves.length;
const maxLabel = () =>
  plan.maxMonths < 0
    ? "—"
    : plan.maxMonths + (plan.maxMonths === 240 ? "+" : "");
const free = (n) => Math.floor(n / 12);
const perPage = 10;
function map() {
  const final = last() && step >= 0;
  const locations = job.runs.map((r) => r.home);
  if (final) locations.splice(0, locations.length, ...plan.dest);
  else
    for (let m of (plan.moves || []).slice(0, Math.max(0, step)))
      locations.fill(m.to, m.start, m.end);
  const groups = job.shelves.map(() => []);
  locations.forEach((j, i) => groups[j].push(i));
  $("before").setAttribute("aria-pressed", step < 0);
  $("after").setAttribute("aria-pressed", final);
  $("after").disabled = !plan.feasible;
  $("legend").innerHTML =
    '<span><i class="stay"></i>' +
    t("In place", "原位") +
    '</span><span><i class="shift"></i>' +
    t("Relocated", "已移入") +
    "</span>" +
    (final
      ? '<span><i class="reserve"></i>' +
        t("Growth", "增长") +
        '</span><span><i class="dead"></i>' +
        t("Set aside", "保留") +
        "</span>"
      : "");
  $("frame").innerHTML =
    "<span>" +
    t("Shelf", "层板") +
    "</span><span>" +
    (final
      ? t("Planned · spare rounded down", "预留后 · 余量向下取整")
      : step > 0
        ? t("After batch ", "搬完第 ") + step + t("", " 批")
        : t("Current load", "现有藏书")) +
    "</span><span>" +
    t("Free mm", "余量 mm") +
    "</span>";
  const ids = names();
  const room = [];
  let html = "";
  for (let j = start; j < Math.min(start + perPage, groups.length); j++) {
    const { width, limit, id } = job.shelves[j],
      runs = groups[j];
    let used = 0,
      growth = 0;
    const pct = (mm) => (mm / width) * 100 + "%";
    let books = runs
      .map((i) => {
        const r = job.runs[i],
          changed = r.home !== j;
        used += r.mm;
        growth += r.annual * plan.months;
        return (
          '<i class="books ' +
          (changed ? "shift" : "stay") +
          '" style="width:' +
          pct(r.mm) +
          ";height:" +
          (87 + ((i * 7) % 14)) +
          '%" title="' +
          r.id +
          " · " +
          r.mm +
          ' mm">' +
          (r.mm / width > 0.125 && innerWidth > 570 && r.id.length < 9
            ? r.id
            : "") +
          "</i>"
        );
      })
      .join("");
    if (final) {
      if (!limit)
        books = '<span class="closed">' + t("WITHDRAWN", "撤架") + "</span>";
      else
        books +=
          '<i class="reserve" style="width:' +
          pct(growth / 12) +
          '"></i><i class="dead" style="margin-left:auto;width:' +
          pct(width - limit) +
          '"></i>';
    }
    room[j] = final ? free(12 * (limit - used) - growth) : width - used;
    html +=
      '<button class="row" data-i="' +
      j +
      '" aria-pressed="' +
      (selected === j) +
      '" aria-label="' +
      id +
      " · " +
      (runs.length ? span(runs[0], runs.at(-1) + 1) : t("Empty", "空")) +
      " · " +
      room[j] +
      ' mm"><span>' +
      id +
      '</span><span class="track">' +
      books +
      "</span><span>" +
      (final && !limit ? "—" : fmt(room[j])) +
      "</span></button>";
  }
  $("rows").innerHTML = html;
  $("pager").hidden = groups.length <= perPage;
  $("page").textContent =
    start +
    1 +
    "–" +
    Math.min(groups.length, start + perPage) +
    " / " +
    groups.length;
  $("prev").disabled = !start;
  $("next").disabled = start + perPage >= groups.length;
  const s = job.shelves[selected];
  $("detail").innerHTML =
    "<h3>" +
    s.id +
    " · " +
    t("Width ", "层板宽度 ") +
    s.width +
    " mm · " +
    t("Target limit ", "目标上限 ") +
    s.limit +
    " mm</h3><div>" +
    (groups[selected]
      .map((i) => {
        const r = job.runs[i];
        return (
          "<p>" +
          r.id +
          " · " +
          r.mm +
          " mm · +" +
          r.annual +
          t(" mm/year", " mm/年") +
          " · " +
          ids[r.home] +
          (plan.feasible ? " → " + ids[plan.dest[i]] : "") +
          "</p>"
        );
      })
      .join("") || t("Empty", "空")) +
    "</div>";
}
function go(i) {
  selected = i;
  start = Math.floor(i / perPage) * perPage;
  map();
}
$("rows").onclick = (e) => {
  const row = e.target.closest("button");
  if (row) {
    go(+row.dataset.i);
    $("rows")
      .querySelector("[aria-pressed=true]")
      .focus({ preventScroll: true });
  }
};
$("prev").onclick = () => go(start - perPage);
$("next").onclick = () => go(start + perPage);
function show(k, focus = false) {
  step = k;
  const count = plan.moves?.length ?? 0;
  const m = step > 0 ? plan.moves[k - 1] : null;
  if (m) go(m.to);
  else go(0);
  $("count").textContent = plan.feasible ? Math.max(0, k) + " / " + count : "—";
  $("current").textContent = m
    ? t("Insert at the ", "插到") +
      (m.from < m.to ? t("start", "开头") : t("end", "末尾")) +
      t(" of ", " · ") +
      job.shelves[m.to].id +
      t(". Physical space left ", " · 搬完该批后实际剩 ") +
      m.freeAfter +
      " mm."
    : "";
  $("stepper").hidden = !count;
  $("back").disabled = step < 1;
  $("step").textContent = last()
    ? t("Replay from start", "从头回放")
    : t("Next batch →", "下一批 →");
  for (let [i, b] of Array.from($("moves").children).entries()) {
    if (i === step - 1) {
      b.setAttribute("aria-current", "step");
      let box = $("moves");
      if (
        b.offsetTop - box.offsetTop < box.scrollTop ||
        b.offsetTop - box.offsetTop + b.offsetHeight >
          box.scrollTop + box.clientHeight
      )
        box.scrollTop = b.offsetTop - box.offsetTop - 4;
      if (focus) b.focus({ preventScroll: true });
    } else b.removeAttribute("aria-current");
  }
  if (k < 1) $("moves").scrollTop = 0;
}
function draw() {
  const { feasible: ok, moved, moves, maxMonths, months } = plan;
  $("months").value = $("slider").value = months;
  $("slider").setAttribute("aria-label", t("Growth in months", "预留月数"));
  $("max").disabled = maxMonths < 0;
  $("max").textContent =
    maxMonths < 0
      ? t("No fit", "无法放下")
      : t("Max ", "最长 ") + maxLabel() + t(" mo", " 个月");
  $("life").textContent = !ok
    ? t("No layout fits this target.", "没有排法能达到目标。")
    : plan.layoutMonths === 240
      ? t("This layout fits at least 240 months.", "本排法至少可用 240 个月。")
      : t("This layout fits ", "本排法可用 ") +
        plan.layoutMonths +
        t(" mo. First to exceed limit · ", " 个月。最先超限 · ") +
        job.shelves[plan.tight[0]].id +
        (plan.tight.length > 1 ? " +" + (plan.tight.length - 1) : "");
  $("origin").textContent =
    (input === example
      ? t("Annex · simulated", "分馆 · 模拟数据")
      : [expansion(), expansion(610)].includes(input)
        ? t("Expansion · simulated", "扩架 · 模拟数据")
        : t("Your section", "自定义馆藏")) +
    "  /  " +
    job.shelves.length +
    t(" shelves", " 层") +
    "  /  " +
    job.runs.length +
    t(" runs", " 段");
  const stats = [
    [
      t("Spine length to move", "搬运书脊总宽"),
      ok ? fmt(moved) + " mm" : t("No fit", "不可行"),
    ],
    [
      t("Saved vs fill-first¹", "比顺序填满少搬¹"),
      ok ? fmt(out.first.moved - moved) + " mm" : "—",
    ],
    [t("Direct batches", "直接搬运批数"), ok ? moves.length : "—"],
    [t("Best across layouts", "最长预留期"), maxLabel() + t(" mo", " 个月")],
  ];
  $("stats").innerHTML = stats
    .map(([name, v]) => "<div>" + name + "<b>" + v + "</b></div>")
    .join("");
  $("sheet").disabled = $("list").disabled = !ok;
  const ids = names();
  $("hint").textContent = !ok
    ? t(
        "Even the fullest ordered prefixes leave " +
          job.runs[plan.blocked].id +
          " unplaced. " +
          (maxMonths < 0
            ? "Add space or split a run in the input."
            : "Try the maximum below this target."),
        "按顺序尽量填满每层后，仍放不下 " +
          job.runs[plan.blocked].id +
          "。" +
          (maxMonths < 0
            ? "请增加空间或拆分输入书段。"
            : "可尝试上方的最长可行预留期。"),
      )
    : moves.length
      ? t(
          "Select a batch to see where it lands.",
          "选择一批，查看搬完后的层板状态。",
        )
      : t("Everything can stay in place.", "全部可保留原位。");
  $("proposal").hidden = ok || out.releaseMM === null;
  if (!ok) {
    if (out.releaseMM === null)
      $("hint").textContent += t(
        " Even full active widths cannot fit.",
        " 即使开放全部在用宽度也不够。",
      );
    else
      $("proposal").textContent =
        t("Review higher limits · up to +", "查看放宽上限草案 · 每层最多 +") +
        out.releaseMM +
        t(" mm per active shelf", " mm");
  }
  $("moves").innerHTML = (moves || [])
    .map(
      ({ from, to, start, end, mm }, i) =>
        '<button class="move" data-k="' +
        (i + 1) +
        '"><i>' +
        (i + 1) +
        "</i><span><b>" +
        mm +
        " mm</b>" +
        ids[from] +
        " → " +
        ids[to] +
        "<br><small>" +
        span(start, end) +
        '<span class="edge"> · ' +
        (from < to ? t("prepend", "放开头") : t("append", "放末尾")) +
        "</span>" +
        "</small></span></button>",
    )
    .join("");
  $("compare").innerHTML = ok
    ? "<div><h3>" +
      t("Handling comparison", "搬运对比") +
      "</h3><p>" +
      t(
        "¹ Fill each shelf in order until the next run no longer fits.",
        "¹ 逐层放到下一书段无法放入为止。",
      ) +
      "</p></div>" +
      [
        [t("Fill-first¹", "顺序填满¹"), out.first],
        [t("Keep boundaries", "尽量保留分界"), out.near],
        [t("Minimum", "最小搬运"), plan],
      ]
        .map(
          ([name, p]) =>
            "<div>" + name + "<strong>" + fmt(p.moved) + " mm</strong></div>",
        )
        .join("")
    : "<p>" +
      t(
        "Only the original collection is shown. No move sheet is available.",
        "仅显示原状，无法生成搬运单。",
      ) +
      "</p>";
  show(ok ? moves.length : -1);
}
$("moves").onclick = (e) => {
  let b = e.target.closest("button");
  if (b) show(+b.dataset.k, true);
};
$("before").onclick = () => show(-1);
$("after").onclick = () => show(plan.moves.length);
$("step").onclick = () => show(last() ? -1 : Math.max(0, step) + 1);
$("back").onclick = () => show(step <= 1 ? -1 : step - 1);
function compute(n) {
  out = report(input, n);
  plan = out.plan;
  draw();
}
$("months").onchange = () => {
  let n = $("months");
  if (n.value && n.validity.valid) compute(+n.value);
  else n.value = plan.months;
};
$("slider").oninput = (e) => ($("months").value = e.target.value);
$("slider").onchange = (e) => compute(+e.target.value);
$("max").onclick = () => compute(plan.maxMonths);
function download(name, text, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
$("sheet").onclick = () => download("moves.csv", sheet(job, plan));
$("list").onclick = () => download("runs.csv", register(job, plan));
$("export").onclick = () =>
  download("plan.json", JSON.stringify(out, null, 2), "application/json");
function error(msg) {
  $("apply").disabled = $("csv").disabled = true;
  $("message").textContent = msg;
}
let generation = 0;
function validate() {
  generation++;
  try {
    const j = parse($("text").value);
    $("message").textContent =
      j.shelves.length +
      t(" shelves, ", " 层，") +
      j.runs.length +
      t(" runs", " 段");
    $("apply").disabled = $("csv").disabled = false;
  } catch (e) {
    error(t("Check ", "检查输入 ") + e.message);
  }
}
$("text").oninput = validate;
$("edit").onclick = () => {
  $("warning").hidden = true;
  $("text").value = input;
  $("file").value = "";
  validate();
  $("editor").showModal();
};
$("reset").onclick = () => {
  $("warning").hidden = true;
  $("text").value = example;
  $("file").value = "";
  validate();
};
$("large").onclick = () => {
  $("warning").hidden = true;
  $("text").value = expansion();
  $("file").value = "";
  validate();
};
$("proposal").onclick = () => {
  $("warning").hidden = false;
  $("text").value = toCSV(relax(job, out.releaseMM));
  $("file").value = "";
  validate();
  $("editor").showModal();
};
$("csv").onclick = () => download("section.csv", $("text").value);
$("apply").onclick = () => {
  input = $("text").value;
  job = parse(input);
  compute(plan.months);
  $("editor").close();
};
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const stamp = ++generation;
  error(t("Reading…", "读取中…"));
  try {
    if (file.size > 1000000) throw Error();
    const data = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    if (stamp === generation) {
      $("warning").hidden = true;
      $("text").value = data;
      validate();
    }
  } catch {
    if (stamp === generation)
      error(t("Use UTF-8 CSV up to 1 MB.", "请使用不超过 1 MB 的 UTF-8 CSV。"));
  }
};
$("help").onclick = () => $("guide").showModal();
for (let el of document.querySelectorAll("[data-zh]"))
  el.dataset.en = el.textContent;
function language() {
  document.documentElement.lang = zh ? "zh-CN" : "en";
  document.title = t(
    "ShelfFlow · Library shift planner",
    "ShelfFlow · 图书馆移架计划",
  );
  $("lang").textContent = t("简体中文", "English");
  for (let el of document.querySelectorAll("[data-zh]"))
    el.textContent = zh ? el.dataset.zh : el.dataset.en;
  $("prev").ariaLabel = t("Previous shelves", "上一组层板");
  $("next").ariaLabel = t("Next shelves", "下一组层板");
  for (let b of document.querySelectorAll(".close"))
    b.ariaLabel = t("Close", "关闭");
  $("format").innerHTML = t(
    "shelf,ID,width,target limit (0 retires it)<br>run,ID,current width,growth per year<br>Use unique IDs of 1–24 characters with single spaces.",
    "shelf,编号,宽度,目标上限（0 表示撤架）<br>run,编号,当前宽度,年增长量<br>编号唯一，限 1–24 字符，勿用连续空格。",
  );
  $("copy").innerHTML = t(
    '<h2 id="guideTitle">Field guide</h2><p>The simulated annex retires A4. Compare 24 months with 45, then try the longest feasible allowance. Click a shelf for its runs and destinations. Under Edit collection, try the expansion example. Raising active limits by up to 34 mm makes it fit. Limits of zero always stay closed.</p><p>A run is a group that stays together. Enter unique short IDs, in catalogue order. Include loan returns in the current width. The target limit includes linear growth. Leave handling space by lowering that limit.</p><p>Move in batch order. Keep each batch in reading order. Prepend when moving forward to a later shelf, append when moving back. This keeps the collection in order after every batch.</p><p>Only cross-shelf width is minimised, with width × shelf steps as the tiebreaker. Bars scale to each shelf separately. Check height, load, safe handling and physical measurements on site.</p>',
    '<h2 id="guideTitle">使用指南</h2><p>模拟分馆要撤掉 A4。对比预留 24 与 45 个月，再试最长可行期。选择层板查看书段与去向。在编辑馆藏中试试扩架反例。在用层板各放宽最多 34 毫米后可行。撤架层板始终关闭。</p><p>每段书保持完整，按索书号顺序输入唯一短编号。当前宽度需计入外借待还图书。目标上限包括线性增长量，可调低上限留出操作空间。</p><p>请按批次搬运，每批保持原顺序。移向后方层板时放在开头，向前移时放到末尾。每批搬完后全区仍保持顺序。</p><p>先最小化跨层搬运宽度，再最小化宽度乘层数。各行独立缩放。现场另核对高度、承重、安全和实测尺寸。</p>',
  );
}
$("lang").onclick = () => {
  let remembered = step,
    here = selected;
  zh = !zh;
  language();
  draw();
  show(remembered);
  go(here);
};
language();
draw();
