// The aggregate counts are from the Oregon worked example (see REPORT.md).
// The interleaving, individual widths and unsplittable groups are invented.
export function expansion(limit = 576) {
  const lines = [];
  let i = 0;
  for (let j = 0; j < 150; j++) {
    lines.push("shelf,S" + String(j + 1).padStart(3, "0") + ",889," + limit);
    if (j % 3 !== 2)
      for (let k = 0; k < 17; k++) {
        i++;
        lines.push(
          "run,R" + String(i).padStart(4, "0") + "," + (i % 5 ? 51 : 50) + ",0",
        );
      }
  }
  return lines.join("\n") + "\n";
}
