# How the factory works with GitHub

T3 runs the agents. GitHub holds the issues, the pull requests and the queue, and
hands out the tests. Our runners fetch those tests. Nothing else connects the two:
the run calls `gh`, and GitHub starts `.github/workflows/tests.yml`.

"Workflow" means two things here. The **T3 workflow** (`factory.ts`) moves one build
order forward. The **GitHub workflow** (`tests.yml`) only tests and steers the queue. A second
one (`queue.yml`) starts a waiting pull request that no run started, every ten minutes.

## One change, step by step

| # | What happens | Who does it | Where to look |
| --- | --- | --- | --- |
| 1 | Reads `factory.json` from `main` and the issues; stops if one is not `ready`, or if its newest brief is from an account without write access | Run | `t3 workflow show <run>` |
| 2 | Branch, commits, one pull request to the target branch | Builder | `gh pr view <n>` |
| 3 | GitHub starts the job `quick`: check, affected tests, evidence | Agent runner | `gh pr checks <n>` |
| 4 | Job `report` sets the commit status `gate` | Reserved runner | `gh pr checks <n>` |
| 5 | Review of exactly this commit: the first one covers the whole change, a later one only the correction, for a critical change always the whole. No review if only files listed under `noReview` changed. Findings appear as a review on the pull request and the builder answers them; without findings, the run closes its threads and adds a comment with the evidence | Reviewer, builder, run | the pull request |
| 6 | Approval, if critical | Approver; project lead if a question is open | Pull request, `t3 workflow questions` |
| 7 | Puts exactly the reviewed commit into the queue | Run | `github.com/<repo>/queue/<branch>` |
| 8 | GitHub puts the change on top of the target branch and of everything ahead of it, on a temporary branch, and starts the job `plan` | GitHub | `gh run list --event merge_group` |
| 9 | `plan` decides: the last of the train tests (`full`) for all of them. While a train of the same target branch is running, new arrivals wait without tests and go together with the next one. A hotfix tests at once | `scripts/train.ts` | log of the job `plan` |
| 10 | `report` sets `gate` for the whole train and starts the next one; green lands as one commit per pull request | `scripts/train.ts`, GitHub | `gh pr view <n> --json state,mergedAt` |

After landing, the run adds the evidence to every issue as a comment and creates new
issues for what the reviewer noticed but did not count as a finding.

`gate` is the only status GitHub requires. Only `scripts/train.ts` sets it. Never set
it by hand, and never re-create a pull request to get rid of a red one.

## What each role does on GitHub

**Contact**
- Creates and edits issues of its area: `gh issue create`, `gh issue edit`. Writes the
  client's decisions into the issue with the date.

**Project lead**
- Makes issues ready ([issues.md](issues.md)): brief, then `gh issue edit <n> --add-label ready`. Joins duplicates, and links issues that belong together.
- Answers the open question about a critical change from the reports of the reviewer and the
  approver, and looks up only the lines the question is about (SKILL.md, "Roles"):
  `t3 workflow signal '{"choice":"Land"}' --run <run> --wait approve-<round>`.
  `Do not land` stops the run.

**Dispatcher**
- Makes issues ready that need no decision, in the same way as the project lead.
- Reads `gh issue list` and `gh pr list` before starting new work.
- Answers the question of a run whose pull request left the queue without being the
  cause, once that cause is gone:
  `t3 workflow signal '{"choice":"Queue again"}' --run <run> --wait requeue-<round>`.
- Answers the same question for a pull request whose own check is red because of
  something else, once the fix for that is on the target branch:
  `t3 workflow signal '{"choice":"Check again"}' --run <run> --wait recheck-<round>`.
  The builder then merges the target branch, and the tests run again. The run asks
  the same when a conflict stays because the builder pushed nothing, for example to
  wait for another pull request. Answer once that one has landed.
- Holds a pull request back with `[skip ci]` in its newest commit message: the run waits
  without a limit, looks every ten minutes, and goes on once a push without it starts the tests.
- Answers the question of a run whose tests have not come back for 12 hours, after
  finding out why, for example because no runner is free:
  `t3 workflow signal '{"choice":"Check again"}' --run <run> --wait overdue-<round>-<look>`.
- Answers the question after four rounds (SKILL.md, "Not landed after four rounds"):
  `t3 workflow signal '{"choice":"One more round"}' --run <run> --wait stuck-<round>`.
- Answers the question of a run whose builder twice handed in an unfinished build or
  correction, after reading what is missing:
  `t3 workflow signal '{"choice":"Continue"}' --run <run> --wait unfinished-<more>`, or
  `unfinished-fix-<round>-<more>` for a correction.
- Leaves a run alone while GitHub refuses requests because of the rate limit: the step
  asks again every five minutes, for up to two hours.
- `<round>` is the number of the round that would come next. `t3 workflow questions`
  shows the full name of the question.
- Starts, resumes and cancels runs with `t3 workflow`. Cancelling a run does not close
  its pull request: close it with `gh pr close` and say why.

**Builder**
- Names every issue in the pull request text as `Closes #<n>`.
- Answers every finding in its thread: "Fixed in <commit>" with one sentence, or the
  reason why it is not a problem.
- Pushes only to the own branch. Ends the turn after the push; the run waits for the
  tests and wakes the builder when something is red.
- Waits for a test run it started by hand with `gh-wait <run id>`, never with a loop
  around `gh run view`.
- Brings in the target branch with `git fetch origin && git merge origin/<target>`,
  never with a force push while the pull request is in the queue.
- Never fetches with `--depth`. All worktrees share one repository, and a shallow fetch
  cuts off its history for every other agent. The same holds for the reviewer.

**Reviewer**
- Checks out the commit named in the brief. Returns findings to the run, which
  publishes them as one review at the lines they are about.
- From the second round on, reads the answers first, and unless the change is critical,
  reviews only what was changed since the last review. Repeats a finding only if the
  answer does not hold.

**Line lead**
- Finds the notes with `gh issue list --label catch-up` and closes each with the
  answer as a comment.
- Lets the pull request that brings `main` into the line land through the queue of the
  line, which keeps the merge commit.
- Starts the night test for the line, where the workflow has the input `night`:
  `gh workflow run tests.yml --ref line/<name> -f night=true`. GitHub runs a schedule only
  on the default branch.

Only the run queues a pull request, and nobody uses `gh pr merge`. The queue removes a
pull request without the status `review` on its last commit. If it touches a critical
path, it also needs the status `approval`. The run sets both. For a change without a review,
the text of the status `review` says so. A pull request that somebody opened by
hand lands through a build order with `pullRequest`: a builder takes it over, and the
review follows as usual.

**People** may comment on a pull request at any time. The run closes only the threads of
the reviewer; what a person wrote, that person closes. The approver reads open threads
before an approval.

Agents and people often share one GitHub account. GitHub then refuses a formal
"approve" on the own pull request, so reviews appear as comments and `gate` guards the
queue. A GitHub App for the agents makes visible who wrote what ([setup.md](setup.md), step 10).

## When something is red or stuck

| You see | It means | Do |
| --- | --- | --- |
| `quick` red | Check or affected tests failed | Builder: `gh run view <id> --log-failed`. If the change is not the cause, the builder pushes nothing and says why on the pull request; the run then asks the dispatcher. This does not count as one of the four rounds |
| Pull request conflicts with the target branch | Something else landed on the same lines | Wait; the run sends it back to the builder and has the result reviewed. If the builder pushes nothing and the conflict stays, the run asks the dispatcher. This does not count as one of the four rounds |
| Pull request left the queue | It broke the train, or it conflicts with what landed before | Builder is woken: find the run with `gh run list --event merge_group`, bring in the target branch, fix |
| `gate`: "The queue steering crashed" | The steering script failed, not the change | Dispatcher: read the job `plan` or `report`, file an issue |
| Pull request waits in the queue and no test runs for it | Another train of the same target branch is running | Wait; the next train takes it along. If nothing starts within about 20 minutes after that train, read the last run of the workflow "Queue" |
| New runs named "Train" and a commit | The next train, or after a red train the test of each pull request on its own to find the culprit | Wait; the queue sorts itself |
| Pull request of a line leaves the queue at once | A catch-up note is open | Line lead: answer the note |
| Jobs stay "queued" | No runner with that label is free or online | Dispatcher: look at the runners before starting more. If the runner is gone for good, end the run with `gh api -X POST repos/<repo>/actions/runs/<id>/force-cancel`; a normal cancel waits for the runner |
| Leaves the queue although nothing is red | Waiting for the running train and its own test took longer than the waiting time in the ruleset | Dispatcher: read the last `merge_group` run |

A red `merge_group` run is not always about the pull request it is named after: the
last one in the train tests for all. Read which file failed before you change code.

## Issues and lines

- `Closes #<n>` works only when the change reaches `main`. After landing on a line the
  issue stays open and gets the state "on the line".
- The run creates one catch-up note per branch `line/*` when a hotfix landed on `main`.
  The title ends with `on line/<name>`; the block depends on that title, so do not
  rename it.
