// One place that decides which tests run.
//   affected [base]   tests that reach a file changed since base (default origin/main)
//   packets <n> [base]  prints the full test, or only the tests affected since base, as n packets of similar length (JSON)
//   full              every test
//   files <file …>    the named files
import { $ } from "bun";
import { dirname, join, normalize } from "node:path";
import durations from "../tests/durations.json";

const allTests = (await Array.fromAsync(new Bun.Glob("tests/**/*.test.ts").scan("."))).sort();
const seconds = (file: string) => (durations as Record<string, number>)[file] ?? 1;

const reaches = async (file: string, seen = new Set<string>()): Promise<Set<string>> => {
  if (seen.has(file) || !(await Bun.file(file).exists())) return seen;
  seen.add(file);
  if (!file.endsWith(".ts")) return seen;
  const source = await Bun.file(file).text();
  const local = [...source.matchAll(/(?:from|import|URL\()\s*"(\.[^"]+)"/g)].map((match) => match[1]!);
  for (const path of local) await reaches(normalize(join(dirname(file), path)), seen);
  return seen;
};

const affected = async (base: string) => {
  const committed = await $`git diff --name-only ${base}...HEAD`.text();
  const local = await $`git status --porcelain --untracked-files=all`.text();
  const changed = new Set([...committed.split("\n"), ...local.split("\n").map((line) => line.slice(3))].filter(Boolean));
  if (["package.json", "bun.lock", "tsconfig.json"].some((file) => changed.has(file))) return allTests;
  const hits = [];
  for (const file of allTests) if ([...(await reaches(file))].some((path) => changed.has(path))) hits.push(file);
  return hits;
};

const packets = (count: number, tests: string[]) => {
  const bins = Array.from({ length: count }, () => ({ seconds: 0, files: [] as string[] }));
  for (const file of [...tests].sort((a, b) => seconds(b) - seconds(a))) {
    const smallest = bins.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    smallest.files.push(file);
    smallest.seconds += seconds(file);
  }
  const filled = bins.filter((bin) => bin.files.length > 0).map((bin) => bin.files.join(" "));
  return filled.length > 0 ? filled : [""]; // a job list must not be empty
};

const run = async (files: string[]) => {
  if (files.length === 0) return console.log("No test affected.");
  console.log(`Tests (${files.length}): ${files.join(", ")}`);
  process.exitCode = (await $`bun test ${files}`.nothrow()).exitCode;
};

const [mode, ...rest] = process.argv.slice(2);
if (mode === "affected") await run(await affected(rest[0] ?? "origin/main"));
else if (mode === "packets") console.log(JSON.stringify(packets(Number(rest[0] ?? 2), rest[1] ? await affected(rest[1]) : allTests)));
else if (mode === "full") await run(allTests);
else if (mode === "files") await run(rest);
else throw new Error("Usage: bun scripts/tests.ts affected [base] | packets <n> [base] | full | files <file …>");
