# How the factory works with GitHub

T3 runs the agents. GitHub holds the issues, the pull requests and the queue, and
hands out the tests. Our runners fetch those tests. Nothing else connects the two:
the run calls `gh`, and GitHub starts `.github/workflows/tests.yml`.

"Workflow" means two things here. The **T3 workflow** (`factory.ts`) moves one build
order forward. The **GitHub workflow** (`tests.yml`) only tests and steers the queue.

## One change, step by step

| # | What happens | Who does it | Where to look |
| --- | --- | --- | --- |
| 1 | Reads `factory.json` from `main` and the issues | Run | `t3 workflow show <run>` |
| 2 | Branch, commits, one pull request to the target branch | Builder | `gh pr view <n>` |
| 3 | GitHub starts the job `quick`: check, affected tests, proof | Agent runner | `gh pr checks <n>` |
| 4 | Job `report` sets the commit status `gate` | Reserved runner | `gh pr checks <n>` |
| 5 | Review of exactly this commit, then a comment with the proof | Reviewer, run | the pull request |
| 6 | Approval, if critical | Project lead | `t3 workflow questions` |
| 7 | Puts exactly the reviewed commit into the queue | Run | `github.com/<repo>/queue/<branch>` |
| 8 | GitHub puts the change on top of the target branch and of everything ahead of it, on a temporary branch, and starts the job `plan` | GitHub | `gh run list --event merge_group` |
| 9 | `plan` decides: last of the train tests (`full`), all others wait for it | `scripts/train.ts` | log of the job `plan` |
| 10 | `report` sets `gate` for the whole train; green lands as one commit per pull request | `scripts/train.ts`, GitHub | `gh pr view <n> --json state,mergedAt` |

`gate` is the only status GitHub requires. Only `scripts/train.ts` sets it. Never set
it by hand, and never re-create a pull request to get rid of a red one.

## What each role does on GitHub

**Contact**
- Creates and edits issues of its area: `gh issue create`, `gh issue edit`. Writes the
  client's decisions into the issue with the date.

**Project lead**
- Makes issues ready, joins duplicates, and links issues that belong together.
- Approves a critical change after reading the diff:
  `t3 workflow signal '{"choice":"Land"}' --run <run> --wait approve-<round>`.
  `Do not land` stops the run.

**Dispatcher**
- Reads `gh issue list` and `gh pr list` before starting new work.
- Starts, resumes and cancels runs with `t3 workflow`. Cancelling a run does not close
  its pull request: close it with `gh pr close` and say why.

**Builder**
- Names every issue in the pull request text as `Closes #<n>`.
- Pushes only to the own branch. Ends the turn after the push; the run waits for the
  tests and wakes the builder when something is red.
- Brings in the target branch with `git fetch origin && git merge origin/<target>`,
  never with a force push while the pull request is in the queue.

**Reviewer**
- Checks out the commit named in the brief. Returns findings to the run, not as
  comments on GitHub.

**Line lead**
- Finds the notes with `gh issue list --label catch-up` and closes each with the
  answer as a comment.
- Lets the pull request that brings `main` into the line land through the queue of the
  line, which keeps the merge commit.

Nobody uses `gh pr merge`. GitHub would accept it, but it skips review and approval.
Only the run queues a pull request.

## When something is red or stuck

| You see | It means | Do |
| --- | --- | --- |
| `quick` red | Check, affected tests or proof failed | Builder: `gh run view <id> --log-failed` |
| Pull request left the queue | It broke the train, or it conflicts with what landed before | Builder is woken: find the run with `gh run list --event merge_group`, bring in the target branch, fix |
| `gate`: "The queue steering crashed" | The steering script failed, not the change | Dispatcher: read the job `plan` or `report`, file an issue |
| Red train, and new runs of type `workflow_dispatch` | Every pull request of the train is tested on its own to find the culprit | Wait; the queue sorts itself |
| Pull request of a line leaves the queue at once | A catch-up note is open | Line lead: answer the note |
| Jobs stay "queued" | No runner with that label is free or online | Dispatcher: look at the runners before starting more |
| In the queue for more than 20 minutes | GitHub gives up waiting for `gate` and removes it | Dispatcher: read the last `merge_group` run |

A red `merge_group` run is not always about the pull request it is named after: the
last one in the train tests for all. Read which file failed before you change code.

## Issues and lines

- `Closes #<n>` works only when the change reaches `main`. After landing on a line the
  issue stays open and gets the state "on the line".
- The run creates one catch-up note per branch `line/*` when a hotfix landed on `main`.
  The title ends with `on line/<name>`; the block depends on that title, so do not
  rename it.
