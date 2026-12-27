# ShelfFlow

[Open ShelfFlow](https://loaff123.github.io/shelfflow/) · [简体中文](#简体中文)

Removing shelf A4 from the example annex takes five direct transfers. The least disruptive layout for a two-year growth allowance moves 1,205 mm of books. It lasts 30 months. Planning for 31 months changes the assignment and raises the minimum to 1,815 mm.

ShelfFlow plans a shift within one ordered library section. It keeps each measured call-number run together, chooses shelf boundaries, and gives staff a sequence that preserves order and respects usable shelf widths after every batch. You can compare two simpler plans and inspect the first run left over when no arrangement fits.

## Try the annex

With Node 24, run the offline example without installing packages.

```sh
node cli.mjs demo
```

For the interactive version, run `python3 -m http.server 3000 --bind 127.0.0.1` in this directory and open <http://127.0.0.1:3000/>. Static hosting works under a project subpath. Processing stays in the browser. Refreshing restores the example. Export your CSV before leaving.

1. Choose **Before**, then **Next batch**. Move QA 36 from A2 to the end of A1. After that transfer A1 has 205 mm of physical space. The final map deducts 30 mm of set-aside space and 88 mm of growth, leaving 87 mm.
2. Set **Growth allowance** to 45 months and leave the field. QC 96 no longer fits in the ordered sequence. **Max 44 mo** shows the longest feasible alternative. The green panel reports how long the selected layout itself will last.
3. Under **Edit collection**, select **Load expansion example** and calculate. The average leaves 50 indivisible runs without a shelf. Review the proposed 34 mm increase before using it. Escape cancels the draft. Keep any mandatory clearance inside the physical width deduction so a proposal can never consume it.

## Measure and import

Use UTF-8 CSV without a header, quoting or thousands separators. Enter shelves in walk order and runs in catalogue order. IDs are labels. ShelfFlow never sorts them. Here is a complete two-shelf file.

```csv
shelf,A1,900,0
run,QA 36,200,14
shelf,A2,900,870
run,QA 48,180,10
```

- Each shelf row gives its ID, physical usable width in mm and final limit including growth. Zero withdraws it. An empty shelf needs only a shelf row. A new shelf must be available before moving starts.
- Each run row belongs to the preceding shelf. Supply ID, current width in mm and additional mm per year. Include expected returns when measuring. Account for uncertainty conservatively in the width or growth estimate.
- Use integers up to 100,000. Physical widths and current runs must be positive. IDs must be unique within each type, 1–24 Unicode letters or numbers with optional internal single spaces and `._:/-` punctuation, starting with a letter or number. Import ID columns as text in spreadsheets. The editor accepts up to 1 MB, 1,000 shelves and 10,000 runs.

**Move sheet** gives each batch and insertion edge. Keep the batch in catalogue order. Print the page for an ordered checklist. **Run list CSV** gives each final destination and projected width in twelfths of a mm. **Plan JSON** includes your input, zero-based shelf indices, half-open run ranges and both baselines. Keep exported measurements private if needed.

```sh
node cli.mjs solve examples/annex.csv 24 > plan.json
node cli.mjs verify examples/annex.csv plan.json
# Verified month 24
```

Verification recomputes the report at its stated month. Check that month against the work order. A valid report can document infeasibility. Check `plan.feasible` before acting. Verification detects inconsistent data, without authenticating the sender.

## Reproduce

```sh
node --test test.mjs
node benchmark.mjs
python3 -I -B reference.py
```

Optional browser checks use Python 3.12 and Chromium on PATH. Use a new output directory.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -I -B browser.py ../screens
npm ci --prefix qa --ignore-scripts
.venv/bin/python -I -B a11y.py
python3 -I -B release.py --site ../shelfflow-site.zip
```

[Technical report](REPORT.md) · [Recorded runs](evidence/) · [MIT licence](LICENSE)

The examples are simulated. Movement measures spine length crossing shelves. It excludes on-shelf sliding, walking time and trolley capacity. Check clearances, shelf loads, access, handling and actual growth separately. All runs must be suitable for all active shelves. Fixed estimates cover 0–240 whole months.

## 简体中文

模拟分馆撤掉 A4 层板，按两年增长量排架，最少需跨层搬运 1,205 毫米的书，共 5 批。这套排法能用到第 30 个月。要求 31 个月时，最少要搬 1,815 毫米。允许重新排布时，最长预留期为 44 个月。

用 Node 24 执行 `node cli.mjs demo` 即可离线复现。网页可按上文命令启动静态服务，在右上角切换简体中文。点击原状，再逐批回放。橙色为已移入书段，斜线为预留增长，灰色为额外保留量。各行按本层宽度缩放。搬运时显示实际剩余，完成后显示扣除增长和保留量的余量。刷新会恢复样例，请先导出测量表。

按行走顺序输入层板，按实际索书号顺序填写书段。每行四列，使用无表头 UTF-8 CSV。上面的两层示例可直接复制。

- shelf 行依次为类型、编号、物理可用宽度、含增长的目标上限。上限为零表示撤架。新增空层必须在搬运开始前可用。不可挪用的安全间隙应先从物理宽度中扣除。
- run 行依次为类型、编号、当前宽度和年增长量，归属上一层。每段保持完整，宽度需考虑待还图书。各项长度用整数毫米，至多 100,000，物理宽度和当前书段宽度须为正。
- 同类编号唯一，以字母、汉字或数字开头，最多 24 个字符。可用单空格及 `._:/-`，禁止连续空格。导入电子表格时把编号设为文本。上限为 1 MB、1,000 层、10,000 段。

按搬运单依次操作，每批内部保持原顺序。prepend 表示放在开头，append 表示放在末尾。可打印搬运次序，也可下载每段去向及 JSON。复核命令见上文，另请核实月份与可行性。工具仅在浏览器内计算，导出文件含原始测量数据。

在编辑馆藏中载入 150 层扩架反例。按平均宽度安排时，最后 50 段无法放下。每层最多放宽 34 毫米才可行。草案需自行确认，按 Esc 可取消。模拟数据无法代替现场核验。计算假设每段能上任一在用层板，按 0–240 整月线性增长。优化目标为跨层搬动总宽，未计同层滑移、行走、推车、承重和高度限制。复现实验、技术报告与许可见上方链接。
