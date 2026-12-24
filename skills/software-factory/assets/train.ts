// One full test per train. GitHub starts a run for every pull request in the queue, each on top of the ones before it.
// Only the last one tests ("lead") and reports the required status "gate" for all of them. If it is red, every earlier
// one is tested on its own, so only the pull request that breaks something leaves the queue. A hotfix (branch hotfix/…)
// tests on its own and only what it affects.
//   plan                    decides lead or ride, after a short wait for more pull requests
//   report <result>         sets "gate"; a green lead also for everything it carried
//   check                   reads the queue; the quick test runs it, so a broken script is found before it steers
import { $ } from "bun";
import { appendFile } from "node:fs/promises";

const env = (name: string) => process.env[name] ?? "";
const repo = env("GITHUB_REPOSITORY");
const branch = env("BASE_REF").replace("refs/heads/", "");
const sha = env("TEST_SHA") || env("GITHUB_SHA");

const api = async <T>(path: string, body?: unknown): Promise<T> => {
  const response = await fetch(`https://api.github.com/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${env("TOKEN")}`, accept: "application/vnd.github+json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
  return (response.status === 204 ? undefined : await response.json()) as T;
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

const contains = async (whole: string, part: string) =>
  whole !== part && (await $`git merge-base --is-ancestor ${part} ${whole}`.quiet().nothrow()).exitCode === 0;

const setStatus = (commit: string, context: string, state: "success" | "failure", description: string) =>
  api(`repos/${repo}/statuses/${commit}`, {
    context,
    state,
    description,
    target_url: `https://github.com/${repo}/actions/runs/${env("GITHUB_RUN_ID")}`,
  });

const setGate = (commit: string, green: boolean, description: string) =>
  setStatus(commit, "gate", green ? "success" : "failure", description);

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
  const { statuses } = await api<{ statuses: { context: string; state: string }[] }>(`repos/${repo}/commits/${head.sha}/status?per_page=100`);
  const missing = ["review", ...(touched.length > 0 ? ["approval"] : [])]
    .filter((name) => !statuses.some((status) => status.context === name && status.state === "success"));
  return missing.length > 0 ? `no ${missing.join(" and ")}${touched.length > 0 ? `, critical: ${touched.slice(0, 5).join(", ")}` : ""}` : "";
};

// Takes out what must not land and ends the job. Asked twice: before the tests to save time, and before anything turns
// green, because a check that crashed the first time must not count as passed.
const guard = async (entries: Entry[]) => {
  const blocked = [];
  for (const { pullRequest } of entries) {
    const reason = (await openNotes(pullRequest.headRefName)) || (await missingStatus(pullRequest.number));
    if (reason) blocked.push({ ...pullRequest, reason });
  }
  for (const { id } of blocked) await dequeue(id);
  if (blocked.length > 0) throw new Error(blocked.map(({ number, reason }) => `#${number} may not land: ${reason}`).join("; "));
};

const plan = async () => {
  let entries = await queue();
  await guard(entries.filter((entry) => entry.headCommit!.oid === sha));
  const isHotfix = entries.some((entry) => entry.headCommit!.oid === sha && entry.pullRequest.headRefName.startsWith("hotfix/"));
  if (!isHotfix) {
    await Bun.sleep(Number(env("COLLECT_SECONDS") || 45) * 1000);
    entries = await queue();
  }
  await $`git fetch -q origin ${"+refs/heads/gh-readonly-queue/*:refs/remotes/queue/*"}`.quiet();
  let later: Entry | undefined;
  if (!isHotfix) for (const entry of entries) if (await contains(entry.headCommit!.oid, sha)) later = entry;
  console.log(later ? `Rides with #${later.pullRequest.number}.` : "Last of the train: tests for all.");
  await appendFile(env("GITHUB_OUTPUT"), `role=${later ? "ride" : "lead"}\nplace=${isHotfix ? "hotfix" : "train"}\n`);
};

// GitHub keeps a red pull request in the queue as long as a later one could still turn green, so we take it out ourselves.
// The culprit is the first one that is not green, once everything before it is.
const removeCulprit = async (entries: Entry[]) => {
  for (const { headCommit, pullRequest } of entries.sort((a, b) => a.position - b.position)) {
    const { statuses } = await api<{ statuses: { context: string; state: string }[] }>(`repos/${repo}/commits/${headCommit!.oid}/status`);
    const gate = statuses.find((status) => status.context === "gate")?.state;
    if (gate === "success") continue;
    const wasLast = statuses.some((status) => status.context === "train");
    if (gate !== "failure" && !wasLast) return console.log(`#${pullRequest.number} is not finished yet.`);
    console.log(`#${pullRequest.number} breaks the train and leaves the queue.`);
    return dequeue(pullRequest.id);
  }
};

const report = async (result: string) => {
  const green = result === "success";
  const own = () => setGate(sha, green, green ? "Tests passed" : "Tests failed");
  if (env("GITHUB_EVENT_NAME") === "pull_request") return own();

  await $`git fetch -q origin ${"+refs/heads/gh-readonly-queue/*:refs/remotes/queue/*"}`.quiet();
  const entries = await queue();
  const mine = entries.filter((entry) => entry.headCommit!.oid === sha);

  const riders: Entry[] = [];
  for (const entry of entries) if (await contains(sha, entry.headCommit!.oid)) riders.push(entry);
  if (green) await guard([...riders, ...mine]);

  if (env("GITHUB_EVENT_NAME") === "merge_group") {
    if (green) for (const { headCommit } of riders) await setGate(headCommit!.oid, true, "Tested with the train");
    // Whoever was taken out before the tests says nothing about the others.
    if (green || riders.length === 0 || mine.length === 0) return own();
    // Whoever broke it is not known yet. The last one stays open until everything before it has its own result.
    await setStatus(sha, "train", "failure", "Train red, each one is tested on its own");
    for (const { headCommit } of riders)
      await api(`repos/${repo}/actions/workflows/tests.yml/dispatches`, { ref: branch, inputs: { sha: headCommit!.oid } });
    return console.log(`Red, tested one by one: ${riders.map((entry) => `#${entry.pullRequest.number}`).join(", ")}`);
  }

  await own();
  await removeCulprit(entries);
};

const [mode, result = ""] = process.argv.slice(2);
if (mode === "plan") await plan();
else if (mode === "report") await report(result);
else if (mode === "check") console.log(`Queue readable, ${(await queue()).length} entries.`);
else throw new Error("Usage: bun scripts/train.ts plan | report <result> | check");
