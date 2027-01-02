# Set up the factory

## What lives where

| Place | Holds |
| --- | --- |
| This skill | Rules and terms for every repository, templates in `assets/` |
| `~/.t3/workflows/factory.ts` | The run itself; one copy per machine, template `assets/factory.ts` |
| The repository | `factory.json`, `AGENTS.md`, `.github/workflows/tests.yml`, `scripts/train.ts`, `scripts/tests.ts` |
| The git host | Queue, required status, runners |

T3 Code takes a new version of the workflow file only when no run needs the old one. To
use it at once, keep the old file next to it, for example as `factory-v11.ts`, and delete
that file when its last run has ended. New runs start with the highest version.

Three builders work at the same time in each repository. Set another number for one
repository in `PLACES` at the top of the workflow file, for example when its test machines
have room for more. Count what the machine that holds the worktrees can carry as well.

Files in the repository are copies on purpose: the git host reads them there, and a
change to them is reviewed like code. Extract a shared package only when several
repositories really maintain the same script.

## New repository

1. **Tests first.** The full test must be reliable and split into packets of about
   10 minutes. A flaky test stops every train, so fix or remove it before this step.
2. Copy `assets/tests.yml`, `assets/queue.yml`, `assets/train.ts`, `assets/tests.ts` and
   `assets/factory.json`. Adapt `tests.ts` to the way the repository finds affected
   tests. `train.ts` needs no change as long as the jobs in `tests.yml` keep their names:
   it reads from the jobs `plan`, `full` and `report` whether a train is running.
3. List the critical paths in `factory.json`. Always include `factory.json`,
   `AGENTS.md`, `.github/**` and the scripts that decide what is tested.
   Optionally add a list `noReview` with the paths of documentation and tests: a change
   that contains nothing else lands without a review. Leave out texts that agents follow
   and texts that users see in the app. A weakened test on this list lands unseen too.
   The list takes effect only with a file
   `~/.config/software-factory/private-words/<owner>-<name>.txt` on the machine that runs the
   factory. It holds one regular expression per line, for example names of people, customers
   and servers. The run searches the added lines, the text of the pull request and the
   commit messages. After a hit, or without the file, the change is reviewed as usual, and
   nothing public mentions the hit. Never put this file into a repository. The step
   `critical-<round>` of the run shows what was found.
   Set `"language": "de"` if people read German; the default is English.
4. Write the short factory part of `AGENTS.md` from `assets/AGENTS.section.md`:
   commands for check and affected tests, who holds which seat, how a deploy works. Link
   to this skill, do not repeat it.
5. Write the verification skill from `assets/verify-app.md` and follow it once
   ([evidence.md](evidence.md#verification-skill)).
6. Copy `assets/ISSUE_TEMPLATE/` to `.github/ISSUE_TEMPLATE/`, fill in the links in
   `config.yml`, and create the labels from the [issue guide](issues.md#labels). Translate the
   forms into the language of the people who file issues, but keep the label names.
7. Register runners (below), then create the ruleset for `main`:
   - required status `gate`, set only by `scripts/train.ts`;
   - merge queue with "Only merge non-failing pull requests" off, so that one full
     test can count for the whole train. A pull request may wait for the running train
     before its own test starts, so set the waiting time to at least three full tests;
   - no direct push, no force push, no deletion.
8. For each line: a ruleset for `line/<name>` with the same queue, but merge method
   **merge commit**. Create the labels `catch-up` for catch-up notes and `live` for deployed hotfixes. Before the first
   train, start the night test for the line ([github.md](github.md), "Line lead").
   A run into a line reads `factory.json` from `main` and from the line. Critical paths
   that the line adds count too, and without the file on the line the run stops.
9. Register the folder as a project in T3 and turn on Workflows in Settings → Labs.
10. Recommended: a GitHub App for the agents, so that everyone sees what an agent wrote
    and what a person wrote. Put a command `gh-agent` in the PATH that calls `gh` with a
    token of the App and fails without one, and set `"gh": "gh-agent"` in `factory.json`.
    With a second App for another organization, name its command `gh-agent-<name>`.
    The project lead then writes the briefs with `gh-agent` too. The App needs write
    access to contents, issues, pull requests and commit statuses, and read access to
    checks and actions.

    `gh-agent` does not change how `git push` signs in: git keeps using the account of the
    person. Set the account in the clone that the worktrees of the agents belong to. Then
    it holds for every worktree and for no other repository:

    ```sh
    for url in https://github.com/OWNER/REPO.git https://github.com/OWNER/REPO; do
      git config --local --add "credential.$url.helper" ""
      git config --local --add "credential.$url.helper" '!gh-agent auth git-credential'
    done
    printf 'protocol=https\nhost=github.com\npath=OWNER/REPO.git\n\n' |
      git credential fill | grep ^username
    ```

    The last command must print `x-access-token`. The empty value removes the helpers from
    the global settings, so a push without a token fails and does not use the person's
    account. A person who pushes from this clone also pushes as the App.
11. Put `assets/gh-wait` in the PATH of the machine on which the agents work. All agents of
    one account share the hourly limit of the git host, and loops that ask for the state of
    a test run use it up quickly. An unchanged answer to `gh-wait` does not count.
12. Prove it with small changes before real work: two pull requests in one train, a
    train that breaks only when combined, a hotfix, a blocked line, an approval.

## Runners

- Runner software of the git host, as a service under its own user, with limits for
  CPU and memory. No agent runs there.
- Register once per organization, not per repository. Private repositories only: in
  a public one, a stranger's pull request could run code on the machine. Public
  repositories use the runners of the git host.
- Labels: `agent` for the tests of pull requests, `train` for full tests, `hotfix` for
  reserved runners. Give every normal runner `train` and only a part of them `agent`.
- The git host knows no priorities. Without a reserved runner, a hotfix waits behind
  a red train.
- Runners of one machine may share test services. Give them a common folder for locks and
  their own `/tmp`, so that they do not meet files of other users.
- Every job starts clean and leaves nothing behind.

## What the git host does not do by itself

Learned in the trial; `train.ts` handles all of it:

- It starts one full test per pull request in the queue. Only the last one may test,
  and it reports for the train.
- It also starts tests for pull requests that arrive while a train is running. Several
  full tests then compete for the same runners and all of them get slower. Later
  arrivals wait, and the report of the running train starts the next one.
- When a pull request leaves the queue, it builds the ones behind it anew only some
  seconds later. Until then their old results belong to somebody else. `train.ts`
  recognizes this by the first parent of a commit, which works for the merge methods
  squash and merge, not for rebase.
- It keeps a red pull request in the queue as long as a later one could turn green.
- A commit keeps its status on every branch. The head of a line is already green, so
  the block by catch-up notes must run inside the queue.
- It closes issues only when a change reaches the default branch. On a line they stay
  open with the state "on the line".

## Replace an older way of working

Run both side by side first: the new way tests real changes and lands nothing.
Then switch in one step, never rule by rule:

1. **Collect** every old rule: `AGENTS.md`, skills, scripts, notes, state folders,
   scheduled tasks, and what running threads were told.
2. **Decide** each one: taken over, rewritten, or dropped, with one reason. Business
   rules are never dropped silently. Drop the text of a rule that a test or a check
   already enforces. Turn a rule into a check where this is possible with little effort.
   Keep as text what requires judgment.
3. **One pull request** removes the old text and adds the new. No transition rules,
   no "until now", no link to the old files.
4. **New seats.** Project lead, contacts and dispatcher start in new threads with the new files and
   a list of open work. They do not read the old threads.
5. **Hand over.** The old seats finish or hand over what is running, then their
   threads are archived and the old programs switched off. Old files go to an
   archive outside the reach of agents.
6. **Check.** A fresh agent searches for old terms, paths and rules, and answers
   five everyday questions using only the new files.
