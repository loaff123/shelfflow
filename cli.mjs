import { readFileSync, statSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { report } from "./solve.mjs";
function read(path, max) {
  if (!statSync(path).isFile() || statSync(path).size > max)
    throw Error("file size");
  return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path));
}
try {
  const [op, path, arg, ...rest] = process.argv.slice(2);
  if (rest.length) throw Error("too many arguments");
  if (op === "verify" && path && arg) {
    const actual = JSON.parse(read(arg, 10000000));
    if (
      !isDeepStrictEqual(
        actual,
        report(read(path, 1000000), actual.plan.months),
      )
    )
      throw Error("report mismatch");
    console.log("Verified month", actual.plan.months);
  } else if (
    (op === "demo" && !path) ||
    (op === "solve" && path && /^\d{1,3}$/.test(arg))
  ) {
    const demo = op === "demo";
    console.log(
      JSON.stringify(
        report(
          read(
            demo ? new URL("./examples/annex.csv", import.meta.url) : path,
            1000000,
          ),
          demo ? 24 : +arg,
        ),
        null,
        2,
      ),
    );
  } else
    throw Error(
      "node cli.mjs demo | solve job.csv months | verify job.csv report.json",
    );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
