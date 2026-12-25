# Terms of the software factory

One term per thing, in English and German. Roles are defined in
[SKILL.md](SKILL.md#roles). A repository adds its business terms in its own
glossary and does not redefine these.

## People

**Area** (Bereich):
The part of the product one **client** speaks for. Every issue belongs to one area.
_Avoid_: module, department, domain

**Request** (Anforderung):
What a **client** asks for, before it is an **issue**.
_Avoid_: wish, requirement, ticket

## Work

**Issue** (Issue):
One feature request or bug, described by what a person notices. The issue list is the only
list of work.
_Avoid_: ticket, task, card, Aufgabe

**Bug** (Fehler):
Something does not work as expected.
_Avoid_: defect, incident

**Brief** (Baubeschreibung):
The part of an **issue** that says what a person can do afterwards and how to check it.
The project lead writes it, or the dispatcher or line lead if nothing has to be decided.
The original text stays untouched.
_Avoid_: spec, concept, plan

**Ready** (baureif):
An **issue** whose **brief** is complete, so that a stranger could build it.
_Avoid_: approved, triaged, freigegeben

**Build order** (Bauauftrag):
The dispatcher's instruction for one **run**: one or more **issues**, the target and
how thorough.
_Avoid_: order alone, Auftrag alone, job, package

**Run** (Lauf):
One execution of a **build order**, from start to landed or stopped. Tests are not
runs.
_Avoid_: session, task, Testlauf

**Pull request** (Pull Request):
The one proposed change of a **run**.
_Avoid_: merge request, patch, branch as a name for the change

**Critical change** (kritische Änderung):
A change that needs **approval**, because it touches a path listed in `factory.json`
or because someone calls it critical. Everyone may raise a change to critical, only
the project lead may lower it.
_Avoid_: sensitive, risky, special case

**Finding** (Befund):
One real problem a reviewer found and has shown, written on the **pull request**.
_Avoid_: remark, nitpick, comment

**Evidence** (Nachweis):
What shows that a change does what its **issue** asks for: a video, a picture,
measurements, or real output. It ends up in the issue.
_Avoid_: proof, demo, Beweis

**Verification skill** (Prüf-Skill):
The instructions of one repository for operating its app and recording **evidence**.
_Avoid_: test guide, manual

## Tests

**Affected tests** (betroffene Tests):
The tests that reach the changed files. Builders and pull requests run these.
_Avoid_: quick tests, small run

**Full test** (Volltest):
Every test that guards landing. Runs once per **train**; a **hotfix** runs only its
**affected tests** instead.
_Avoid_: complete run, day test

**Night test** (Nachttest):
The **full test** plus the long tests, on the state that may be deployed.
_Avoid_: nightly, long run

**Runner** (Runner):
A place on a test machine that fetches jobs from the git host. It holds no agent and
makes no decision.
_Avoid_: place, test place, server, worker, Testplatz

**Reserved runner** (reservierter Runner):
A **runner** that only takes hotfix tests and the short jobs that steer the **queue**.
_Avoid_: hotfix server

## Landing

**Queue** (Schlange):
The ordered list of approved **pull requests** for one target branch.
_Avoid_: backlog, waiting list of tests

**Train** (Zug):
The **pull requests** of a **queue** that share one **full test**.
_Avoid_: batch, bundle, Sammelzug

**Land** (landen):
To reach the target branch through the **queue**. Landed is not live.
_Avoid_: merge (only for the git command that joins branches), ship, release, push

**Deploy** (Deploy):
To bring a landed state to its users.
_Avoid_: release, rollout, landing

**Way back** (Rückweg):
The tested way to the state before a **deploy**.
_Avoid_: rollback plan, plan B

## Long work

**Line** (Linie):
A long-lived branch `line/<name>` with its own **queue**, for a change that cannot
live beside the old code.
_Avoid_: feature branch, epic, version branch

**Switch** (Schalter):
A setting that keeps new code on `main` off for users, with an end date.
_Avoid_: flag, toggle, feature flag

**Hotfix** (Hotfix):
The smallest fix for a bug that is live and urgent, on a branch `hotfix/<name>`.
_Avoid_: quick fix, urgent task; not every urgent request is a hotfix

**Catch-up note** (Nachzieh-Zettel):
A marked entry in the issue list that keeps a **line** from landing until a **hotfix**
was dealt with there. It is not a request and has no state besides open and closed.
_Avoid_: backport, follow-up

## Consent

**Decision** (Entscheidung):
The answer of the **client** of the **area**, or of the product lead, to a business
question. Kept in the issue with its date.
_Avoid_: feedback, assumption

**Approval** (Freigabe):
The consent that a **critical change** may land, given by the approver, or by the project
lead if a question is open. Counts for exactly one commit.
_Avoid_: go, sign-off, OK

**Go** (Go):
The product lead's consent to one **deploy**. Counts for exactly one state.
_Avoid_: approval, green light

## Where something stands

An issue moves through these states and no others:

**new** (neu) → **ready** (baureif) → **building** (im Bau) → **in review** (im Review) →
**in the queue** (in der Schlange) → **landed** (gelandet) → **live** (live).
Work on a line has one more state before landed: **on the line** (auf der Linie). It
counts as landed when the line lands on `main`.
A run that cannot go on is **paused** (angehalten), and its issue keeps its state.
