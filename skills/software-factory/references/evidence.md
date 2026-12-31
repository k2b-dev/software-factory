# Evidence guide

Evidence shows that a change does what the issue asks for. Every change needs it. Passing
tests alone are not evidence for a change that people can see or measure.

## Who does what

| Defined by | Content |
| --- | --- |
| This skill | Every change has evidence, which kind it needs, and that it ends up in the issue |
| The repository | How to start and operate the app and how to record evidence, in its [verification skill](#verification-skill) |
| The brief | The acceptance criteria that the evidence has to show, and target values if there are any |
| Builder | Produces the evidence and describes it in the pull request |
| Reviewer | Tries out each acceptance criterion, records what a person can see, and states the result |
| Run | Publishes the evidence and adds it to the issue when the change has landed. Without a review, it refers to the pull request |

## Which evidence

| Change | Evidence |
| --- | --- |
| Something visible | A short video of the steps a user takes. A picture is enough if only the appearance changed |
| Bug | The same steps before the change, with the bug, and after the change, without it |
| Performance | Measurements before and after the change, see below |
| Interface, command or background job | The call and its real output, including one error case |
| Data or migration | Counts and samples before and after, taken from a copy |
| Internal change without visible effect | Existing tests that pass unchanged, and the statement that nothing visible changes |

A change can need several kinds. If one cannot be produced, state the reason and what was
checked instead.

## Rules

- Use the real app and the way a user would take. Do not set the result directly in the
  database or through test functions.
- Show the action and the result. Check effects that are not on the screen, such as a
  saved record or a sent message.
- Address every acceptance criterion. Name what was not checked.
- Evidence belongs to the change that lands. If a correction alters what the evidence shows,
  record that part again. The rest stays valid, and the issue receives all of it.
- Use invented data. Never show customer data, secrets or internal addresses.
- Keep a video under one minute and show only what matters for the change.

## Measurements

- Run both versions on the same machine with the same realistic data and the settings
  used in production.
- Alternate between both versions, at least five runs each. State the median, the range
  and the number of runs. If the difference is smaller than the range, report that there
  is no measurable difference.
- Confirm that the measured work really took place and returned correct results.
- State what limits the speed, for example the database, and how much the user notices in
  the complete process.

Example: "Opening the order list takes 0.4 s instead of 1.9 s (median of 7 runs each,
range 0.4 to 0.5 s, 20,000 orders). The remaining time is spent in the database."

## Where it is stored

The issue receives a comment with each acceptance criterion, its result, and the pictures.
For a bug, the comment starts with the cause and the test or check that catches it next
time. Do not keep a separate collection of past bugs: search the issues instead.
A video also appears as a moving picture, because GitHub does not play videos from a
repository. The pull request contains the same information before landing, because the
approval is based on it.

The files are stored in the repository itself, under a Git reference for each pull request
(`refs/evidence/pr-<number>-<commit>`). Everyone who can read the repository can see them,
without access to other systems. The reference is not a branch, so the files do not appear in
a clone. In a public repository the evidence is public too.

To remove a file for good, for example because it shows real data, delete its reference with
`git push origin :refs/evidence/pr-<number>-<commit>` and ask GitHub support to clear the
cached file.

## Verification skill

Each repository with an app has a skill that explains how to operate it and record
evidence. Without it, every agent has to find this out again. Copy
[`assets/verify-app.md`](../assets/verify-app.md) to `verify-<app>/SKILL.md` in the
repository's folder for skills, fill it in, and link it in `AGENTS.md`.

- Follow the finished skill once from start to clean-up. Do not use it before this has
  worked.
- A builder who changes how a feature is reached or operated updates the skill in the
  same pull request.
- Have an agent try out all listed features regularly, for example once a week. Outdated
  instructions are corrected, and problems in the app are reported as bugs.
