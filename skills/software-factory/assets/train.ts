// One full test per train, and one full train per target branch. GitHub starts a run for every pull request in the queue,
// each on top of the ones before it. Only the last one tests ("lead") and reports the required status "gate" for all of
// them. Whatever arrives while a train is running waits without tests; when the train is done, its report starts the next
// one for the last entry that waits. If a train is red, every earlier one is tested on its own, so only the pull request
// that breaks something leaves the queue. A hotfix (branch hotfix/…) tests on its own, at once, and only what it affects.
//   plan                    decides lead or ride, after a short wait for more pull requests
//   report <result>         sets "gate", a green lead also for everything it carried, and then does what next does
//   next                    starts what waits without a run; also every ten minutes, in case a run died without a report
//   check                   reads the queue; the quick test runs it, so a broken script is found before it steers
import { $ } from "bun";
import { appendFile } from "node:fs/promises";

const env = (name: string) => process.env[name] ?? "";
const repo = env("GITHUB_REPOSITORY");
const branch = env("BASE_REF").replace("refs/heads/", "");
const sha = env("TEST_SHA") || env("GITHUB_SHA");
const collectSeconds = Number(env("COLLECT_SECONDS") || 45);

const github = env("GITHUB_API_URL") || "https://api.github.com";
const api = async <T>(path: string, body?: unknown): Promise<T> => {
  // Only reading is repeated: a crash of the job "plan" counts as red.
  for (let attempt = body ? 3 : 1; ; attempt++) {
    const response = await fetch(`${github}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${env("TOKEN")}`, accept: "application/vnd.github+json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.ok) return (response.status === 200 || response.status === 201 ? await response.json() : undefined) as T;
    if (response.status < 500 || attempt >= 3) throw new Error(`${path}: ${response.status} ${await response.text()}`);
    await Bun.sleep(attempt * 2000);
  }
};

type Entry = { position: number; headCommit: { oid: string } | null; pullRequest: { id: string; number: number; headRefName: string } };
type Queue = { errors?: unknown; data: { repository: { mergeQueue: { entries: { nodes: Entry[] } } | null } } };

const queue = async (): Promise<Entry[]> => {
  const [owner, name] = repo.split("/");
  const result = await api<Queue>("graphql", {
    query: `query($owner:String!,$name:String!,$branch:String!){repository(owner:$owner,name:$name){mergeQueue(branch:$branch){
      entries(first:100){nodes{position headCommit{oid} pullRequest{id number headRefName}}}}}}`,
    variables: { owner, name, branch },
  });
  if (result.errors) throw new Error(JSON.stringify(result.errors));
  return (result.data.repository.mergeQueue?.entries.nodes ?? []).filter((entry) => entry.headCommit);
};

const fetchQueue = () =>
  $`git fetch -q origin ${"+refs/heads/gh-readonly-queue/*:refs/remotes/queue/*"} ${`+refs/heads/${branch}:refs/remotes/origin/${branch}`}`.quiet();
const contains = async (whole: string, part: string) =>
  whole !== part && (await $`git merge-base --is-ancestor ${part} ${whole}`.quiet().nothrow()).exitCode === 0;

/** Whether the commit of an entry is still built on what is in front of it. Holds for the merge methods squash and merge. */
const isCurrent = async (commit: string, before: string | undefined) => {
  const base = (await $`git rev-parse -q --verify ${`${commit}^1`}`.quiet().nothrow()).stdout.toString().trim();
  if (before) return base === before;
  return base !== "" && (await $`git merge-base --is-ancestor ${base} ${`origin/${branch}`}`.quiet().nothrow()).exitCode === 0;
};

const setStatus = (commit: string, context: string, state: "success" | "failure", description: string) =>
  api(`repos/${repo}/statuses/${commit}`, {
    context,
    state,
    description,
    target_url: `https://github.com/${repo}/actions/runs/${env("GITHUB_RUN_ID")}`,
  });

const setGate = (commit: string, green: boolean, description: string) =>
  setStatus(commit, "gate", green ? "success" : "failure", description);

type Status = { context: string; state: string };
const statusesOf = async (commit: string) =>
  (await api<{ statuses: Status[] }>(`repos/${repo}/commits/${commit}/status?per_page=100`)).statuses;

type Run = { id: number; event: string; status: string; head_branch: string; head_sha: string; display_title: string };
type Job = { name: string; status: string; conclusion: string | null };
type LiveRun = { id: number; sha: string; reports: boolean; state: NonNullable<Queued["run"]> };

/** Every unfinished run for a commit of this queue, except the one that asks. */
const liveRuns = async (): Promise<LiveRun[]> => {
  const lists = await Promise.all(["merge_group", "workflow_dispatch"].map((event) =>
    api<{ workflow_runs: Run[] }>(`repos/${repo}/actions/workflows/tests.yml/runs?event=${event}&per_page=100`)));
  const live = lists.flatMap((list) => list.workflow_runs).flatMap((run) => {
    if (run.status === "completed" || String(run.id) === env("GITHUB_RUN_ID")) return [];
    if (run.event === "merge_group") return run.head_branch.startsWith(`gh-readonly-queue/${branch}/pr-`) ? [{ ...run, sha: run.head_sha }] : [];
    // A run started for a waiting entry is named after it in tests.yml ("run-name").
    const started = /^Train ([0-9a-f]{40})$/.exec(run.display_title)?.[1];
    return started && run.head_branch === branch ? [{ ...run, sha: started }] : [];
  });
  return Promise.all(live.map(async ({ id, sha, event }) => {
    const { jobs } = await api<{ jobs: Job[] }>(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`);
    return { id, sha, reports: jobs.some((job) => job.name === "report"), state: runState(event === "workflow_dispatch", jobs) };
  }));
};

/** The job "full" appears once "plan" has decided: skipped for an entry that rides, otherwise "full (…)" per packet. */
export const runState = (started: boolean, jobs: readonly Job[]): NonNullable<Queued["run"]> => {
  const full = jobs.find((job) => job.name === "full" || job.name.startsWith("full ("));
  if (started || (full && full.conclusion !== "skipped")) return "testing";
  return full || jobs.every((job) => job.name !== "plan" || job.status === "queued") ? "waiting" : "deciding";
};

/** The queue in its order, and the runs whose entry has left it. */
const readState = async () => {
  // Runs first: an entry is in the queue before its run exists, so a run without an entry has really lost it.
  const runs = await liveRuns();
  const raw = (await queue()).sort((a, b) => a.position - b.position);
  await fetchQueue();
  const entries = await Promise.all(raw.map(async ({ headCommit, pullRequest }, index): Promise<Queued & Pick<Entry, "pullRequest">> => {
    const sha = headCommit!.oid;
    const statuses = await statusesOf(sha);
    const gate = statuses.find((status) => status.context === "gate")?.state;
    const states = runs.filter((run) => run.sha === sha).map((run) => run.state);
    const carries: string[] = [];
    for (const other of raw) if (await contains(sha, other.headCommit!.oid)) carries.push(other.headCommit!.oid);
    return {
      pullRequest, number: pullRequest.number, sha, carries, hotfix: pullRequest.headRefName.startsWith("hotfix/"),
      gate: gate === "success" || gate === "failure" ? gate : undefined,
      red: statuses.some((status) => status.context === "train" && status.state === "failure"),
      run: (["testing", "deciding", "waiting"] as const).find((state) => states.includes(state)),
      stale: !(await isCurrent(sha, raw[index - 1]?.headCommit!.oid)),
    };
  }));
  return { entries, lost: runs.filter((run) => run.state === "testing" && !run.reports && !raw.some((entry) => entry.headCommit!.oid === run.sha)) };
};

/** A full test nobody waits for any more would take runners away from the train. */
const cancelLost = async (lost: readonly LiveRun[]) => {
  for (const { id, sha: commit } of lost) {
    console.log(`Run ${id} tests ${commit.slice(0, 9)}, which is no longer in the queue, and is cancelled.`);
    await api(`repos/${repo}/actions/runs/${id}/cancel`, {}).catch((error) => console.log(`::warning::${error}`));
  }
};

const dequeue = async (id: string) => {
  const { errors } = await api<{ errors?: unknown }>("graphql", {
    query: "mutation($id:ID!){dequeuePullRequest(input:{id:$id}){mergeQueueEntry{position}}}",
    variables: { id },
  });
  // Two results at the same moment both take it out; the second one finds nothing to do.
  if (errors && (await queue()).some((entry) => entry.pullRequest.id === id)) throw new Error(JSON.stringify(errors));
};

// A line lands on main only when every hotfix of main was dealt with there. The check of the pull request itself is not
// enough: its commit may already carry a green "gate" from landing on the line.
const openNotes = async (head: string) => {
  if (branch !== "main" || !head.startsWith("line/")) return "";
  const notes = await api<{ number: number; title: string }[]>(`repos/${repo}/issues?state=open&labels=catch-up&per_page=100`);
  const open = notes.filter((note) => note.title.endsWith(`on ${head}`));
  return open.length > 0 ? `open catch-up notes: ${open.map((note) => `#${note.number}`).join(", ")}` : "";
};

// A pull request lands only with the status "review" on exactly this commit, critical paths also need "approval". The
// workflow sets both. This script and the list of critical paths come from main, so that a change cannot loosen its own
// check by accident. It is no protection against intent: every account that may write statuses can set them.
const missingStatus = async (number: number) => {
  const { critical } = JSON.parse(await $`git show origin/main:factory.json`.text()) as { critical: string[] };
  const touched: string[] = [];
  for (let page = 1; ; page++) {
    const files = await api<{ filename: string; previous_filename?: string }[]>(`repos/${repo}/pulls/${number}/files?per_page=100&page=${page}`);
    for (const file of files) for (const name of [file.filename, file.previous_filename])
      if (name && critical.some((pattern) => new Bun.Glob(pattern).match(name))) touched.push(name);
    if (files.length < 100) break;
  }
  const { head } = await api<{ head: { sha: string } }>(`repos/${repo}/pulls/${number}`);
  const statuses = await statusesOf(head.sha);
  const missing = ["review", ...(touched.length > 0 ? ["approval"] : [])]
    .filter((name) => !statuses.some((status) => status.context === name && status.state === "success"));
  return missing.length > 0 ? `no ${missing.join(" and ")}${touched.length > 0 ? `, critical: ${touched.slice(0, 5).join(", ")}` : ""}` : "";
};

// Takes out what must not land and ends the job. Asked twice: before the tests to save time, and before anything turns
// green, because a check that crashed the first time must not count as passed.
const guard = async (entries: readonly Pick<Entry, "pullRequest">[]) => {
  const blocked = [];
  for (const { pullRequest } of entries) {
    const reason = (await openNotes(pullRequest.headRefName)) || (await missingStatus(pullRequest.number));
    if (reason) blocked.push({ ...pullRequest, reason });
  }
  for (const { id } of blocked) await dequeue(id);
  if (blocked.length > 0) throw new Error(blocked.map(({ number, reason }) => `#${number} may not land: ${reason}`).join("; "));
};

/**
 * An entry of the queue as the decision sees it. `carries` names the commits of the earlier entries it contains, `red` a
 * train that failed and is being searched, `run` an unfinished run of tests.yml for exactly this commit, `stale` a commit
 * that still contains somebody who left the queue: GitHub is about to build it anew.
 */
export type Queued = {
  number: number; sha: string; hotfix: boolean; carries: string[]; gate?: "success" | "failure"; red: boolean;
  run?: "testing" | "deciding" | "waiting"; stale?: boolean;
};
export type Decision = { role: "lead" | "ride" | "retry"; why: string };

const isOpen = (entry: Queued) => !entry.gate && !entry.red;
/** Hotfixes have their own runners, so they do not wait for a train. One that jumps ahead still makes a running train start again. */
const running = (entries: readonly Queued[]) => entries.filter((entry) => isOpen(entry) && !entry.hotfix && entry.run === "testing");

/** What the run for `sha` does. `started` says that `next` started it, so later entries already count on it. */
export const decide = (entries: readonly Queued[], sha: string, started = false): Decision => {
  const me = entries.find((entry) => entry.sha === sha);
  if (!me || !isOpen(me)) return { role: "ride", why: "Has its result or left the queue: nothing to test." };
  if (started && me.run === "testing") return { role: "ride", why: "Another run already tests exactly this commit." };
  if (me.hotfix) return { role: "lead", why: "Hotfix: tests at once." };
  const trains = running(entries);
  // A started run gives way only to a train in front of it. If it also gave way to one behind it, both could stop.
  const carrier = started ? undefined : trains.find((train) => train.sha === sha || train.carries.includes(sha));
  if (carrier) return { role: "ride", why: `Rides with #${carrier.number}, which is running.` };
  const red = entries.find((entry) => entry.red);
  if (red?.carries.includes(sha)) return { role: "lead", why: `The train of #${red.number} is red: tested on its own.` };
  if (red) return { role: "ride", why: `Waits without tests until it is clear who breaks the train of #${red.number}.` };
  const ahead = started ? trains.find((train) => me.carries.includes(train.sha)) : trains[0];
  if (ahead) return { role: "ride", why: `Waits without tests for the train of #${ahead.number} and goes with the next one.` };
  if (started) return { role: "lead", why: "Waited until now: tests for all before it." };
  const later = entries.findLast((entry) => isOpen(entry) && entry.carries.includes(sha));
  if (later) return { role: "ride", why: `Rides with #${later.number}.` };
  // An earlier run may have read the queue before this entry was in it and be about to lead.
  const undecided = entries.find((entry) => entry.sha !== sha && !entry.hotfix && isOpen(entry) && entry.run === "deciding");
  if (undecided) return { role: "retry", why: `#${undecided.number} is still deciding.` };
  return { role: "lead", why: "Last of the train: tests for all." };
};

/** The entries without a run that need one now. */
export const startNext = (entries: readonly Queued[]): Queued[] => {
  const open = entries.filter(isOpen);
  const red = entries.find((entry) => entry.red);
  // An entry that is still deciding may lead: its run looked at the queue before the later ones were in it.
  const busy = running(entries).length > 0 || (!red && open.some((entry) => !entry.hotfix && entry.run === "deciding"));
  const due = (entry: Queued) => entry.hotfix || (!busy && (red ? red.carries.includes(entry.sha) : entry === open.at(-1)));
  return open.filter((entry) => !entry.run && due(entry));
};

/**
 * Who has to leave the queue: the first entry that is not green, once everything before it is. A train that is running
 * with it on board decides first, unless its own result comes from the search in a red train. Once a commit is stale, the
 * results from there on may belong to somebody who has left: two reports in the same second would otherwise also take out
 * an innocent entry.
 */
export const culprit = <T extends Queued>(entries: readonly T[]): T | undefined => {
  const at = entries.findIndex((entry) => entry.gate !== "success");
  const first = entries[at];
  if (!first || isOpen(first) || entries.slice(0, at + 1).some((entry) => entry.stale)) return undefined;
  const mayTurnGreen = !entries.some((entry) => entry.red) && running(entries).some((train) => train.carries.includes(first.sha));
  return mayTurnGreen ? undefined : first;
};

/** Whose result a finished run decides besides its own. In a red train everybody who has a test of their own decides alone. */
export const decidedWith = <T extends Queued>(entries: readonly T[], riders: readonly T[], sha: string): T[] => {
  const isSearch = entries.some((entry) => entry.red && entry.carries.includes(sha));
  return riders.filter((rider) => !isSearch || (isOpen(rider) && rider.run !== "testing"));
};

/** After a landing GitHub builds the next entries. They go with the next train if it waits a moment for them. */
const isBetweenTrains = (entries: readonly Queued[]) =>
  entries.some(isOpen) && !entries.some((entry) => entry.red) && running(entries).length === 0;

const plan = async () => {
  const started = env("GITHUB_EVENT_NAME") === "workflow_dispatch";
  const mine = (await queue()).filter((entry) => entry.headCommit!.oid === sha);
  await guard(mine);
  const isHotfix = mine.some((entry) => entry.pullRequest.headRefName.startsWith("hotfix/"));
  if (!isHotfix && !started) await Bun.sleep(collectSeconds * 1000);
  let { entries, lost } = await readState();
  let decision = decide(entries, sha, started);
  for (let attempt = 0; decision.role === "retry" && attempt < 12; attempt++) {
    await Bun.sleep(5000);
    ({ entries, lost } = await readState());
    decision = decide(entries, sha, started);
  }
  const role = decision.role === "ride" ? "ride" : "lead";
  console.log(decision.why);
  if (role === "lead" && !isHotfix) await cancelLost(lost);
  // The green of a hotfix also lands what is in front of it. Behind an ordinary change it therefore needs the full test.
  const carries = entries.find((entry) => entry.sha === sha)?.carries ?? [];
  const isShort = isHotfix && !entries.some((entry) => !entry.hotfix && carries.includes(entry.sha));
  await appendFile(env("GITHUB_OUTPUT"), `role=${role}\nplace=${isHotfix ? "hotfix" : "train"}\nscope=${isShort ? "affected" : "full"}\n`);
  await appendFile(env("GITHUB_STEP_SUMMARY"), `${decision.why}\n`);
};

const next = async () => {
  const { entries, lost } = await readState();
  // GitHub keeps a red pull request in the queue as long as a later one could still turn green, so it is taken out here.
  // Everything behind it is then built anew and gets new runs.
  const breaks = culprit(entries);
  if (breaks) {
    console.log(`#${breaks.number} breaks the train and leaves the queue.`);
    return dequeue(breaks.pullRequest.id);
  }
  const due = startNext(entries);
  if (due.length === 0) return console.log("Nothing waits without a run.");
  await cancelLost(lost);
  for (const entry of due) await api(`repos/${repo}/actions/workflows/tests.yml/dispatches`, { ref: branch, inputs: { sha: entry.sha } });
  console.log(`Started: ${due.map((entry) => `#${entry.number}`).join(", ")}`);
};

const setResults = async (green: boolean) => {
  const { entries } = await readState();
  const mine = entries.filter((entry) => entry.sha === sha);
  const riders: typeof entries = [];
  for (const entry of entries) if (await contains(sha, entry.sha)) riders.push(entry);
  if (green) await guard([...riders, ...mine]);

  const own = () => setGate(sha, green, green ? "Tests passed" : "Tests failed");
  // Whoever left the queue says nothing about the others, and may have landed with the green of somebody else.
  if (!green && mine.length === 0) return (await statusesOf(sha)).some((status) => status.context === "gate") ? undefined : own();
  const others = decidedWith(entries, riders, sha);
  if (green) for (const rider of others) await setGate(rider.sha, true, "Tested with the train");
  if (green || others.length === 0) return own();
  // Whoever broke it is not known yet. The last one stays open until everything before it has its own result.
  await setStatus(sha, "train", "failure", "Train red, each one is tested on its own");
  console.log("Red, everything before it is tested one by one.");
};

const report = async (result: string) => {
  const green = result === "success";
  if (env("GITHUB_EVENT_NAME") === "pull_request") return setGate(sha, green, green ? "Tests passed" : "Tests failed");
  try {
    await setResults(green);
  } finally {
    // The result stands. A crash here must not turn it red; the workflow "Queue" tries again within minutes.
    try {
      if (green && isBetweenTrains((await readState()).entries)) await Bun.sleep(collectSeconds * 1000);
      await next();
    } catch (error) {
      console.log(`::warning::The next train was not started: ${error}`);
    }
  }
};

if (import.meta.main) {
  const [mode, result = ""] = process.argv.slice(2);
  if (mode === "plan") await plan();
  else if (mode === "report") await report(result);
  else if (mode === "next") await next();
  else if (mode === "check") console.log(`Queue readable, ${(await readState()).entries.length} entries.`);
  else throw new Error("Usage: bun scripts/train.ts plan | report <result> | next | check");
}
