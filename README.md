# Software Factory

A way to build software with AI agents in which people decide and agents do the
work. You say what you want. Agents turn it into finished, tested changes. Nothing
goes live without your go.

This repository holds the rules, the shared terms and the templates, packed as one
skill that any coding agent can read.

> **Status:** early. The complete way works in a small trial repository. We are now
> bringing it to larger products, so expect changes.

## Why

One agent can write code. Ten agents at once create new problems: two change the same
file, tests pile up, nobody knows what is finished, and the person in charge spends
the day answering questions.

The factory solves this with three ideas:

- **Everyone has one job.** Talking to people, planning, building, and reviewing are
  separate roles.
- **Programs guard, agents think.** An agent decides how to solve a problem. A program
  makes sure that untested work does not land.
- **People decide only what people should decide:** what is wanted, and what goes live.

## Much freedom, few fixed rules

Agents have become good enough that a strict, hard-coded process mostly gets in their
way. So the factory is a frame, not a script. It is **loose where agents are good and
strict where mistakes are expensive:**

| Agents decide | Fixed for everyone |
| --- | --- |
| How to solve a problem and how much to research first | Untested work does not land |
| What to build next, and what belongs together | Nobody reviews their own work |
| What a reviewer tries out | Critical changes need an approval |
| How to talk with each person | Nothing goes live without a go |

The rules are plain text that agents read, and you can change them the same way you
change code. We turn a rule into a program only after an agent has really broken it, or
if breaking it once would be too much.

## Who does what

```mermaid
flowchart TD
    PL(["<b>Product lead</b><br/>decides what the product becomes<br/>and what goes live"])
    C1(["<b>Client</b><br/>for example: office"])
    C2(["<b>Client</b><br/>for example: shop"])
    K1["<b>Contact</b><br/>understands the office"]
    K2["<b>Contact</b><br/>understands the shop"]
    P["<b>Project lead</b><br/>fits all wishes together"]
    D["<b>Dispatcher</b><br/>decides what is built when"]
    L["<b>Line lead</b><br/>leads one big topic"]
    B["<b>Builder</b><br/>makes the change"]
    R["<b>Reviewer</b><br/>tries it out"]

    C1 <-->|wishes, answers| K1
    C2 <-->|wishes, answers| K2
    K1 <--> P
    K2 <--> P
    PL <-->|direction, conflicts, go| P
    P -->|ready issues| D
    P -->|one big topic| L
    D -->|build order| B
    L -->|build order| B
    B <-->|change, findings| R

    classDef person stroke-width:3px
    class PL,C1,C2 person
```

Rounded boxes with a thick border are people, all others are agents.

- **One person is enough to start.** The product lead then talks to the project lead
  directly, without contacts.
- **More people join as clients.** Each has an area and their own contact, which speaks
  their language and tells them when a wish is ready, declined or live.
- **When two wishes conflict,** the project lead shows both sides with a
  recommendation. The product lead decides.

## How a wish becomes software

```mermaid
flowchart LR
    W([Wish]) --> I[Issue] --> O[Build order] --> B[Build and<br/>quick tests] --> R{Review}
    R -->|findings| B
    R -->|good| Q[Queue:<br/>full test]
    Q -->|red| B
    Q -->|green| L[Landed]
    L --> G{Your go}
    G --> V([Live])
```

1. **Wish:** You describe what you need. The agent asks until it is clear and writes it
   down as an issue.
2. **Build:** An agent makes the change in its own copy of the code and proves it with
   tests and a short video.
3. **Review:** A second agent, which did not write the change, tries to find problems.
   It writes them next to the code on GitHub, and the builder answers there. Changes to critical parts, such as money or permissions, need an extra approval.
4. **Queue:** Finished changes line up. Several share one full test, like cars of a
   train. If the train fails, only the change that caused it is taken out.
5. **Live:** The product lead gives the go. Until then, nothing reaches the users.

An urgent fix takes the same way, but with its own fast lane.

## Anyone can file an issue

You do not have to know the roles to take part. Colleagues, customers, and strangers on
GitHub all use the same two short forms: _Something does not work_ and _I have a wish_.

An issue is a message, not an order: filing one never starts any work. An agent checks
whether it is known, true, and clear, and asks if something is missing. Then the person
responsible for that area decides whether it is wanted. Only after that is it marked
`ready` and can be built. The answers stay in the issue, so everyone can see where it
stands.

## What runs where

| Part | Job |
| --- | --- |
| [T3 Code](https://github.com/pingdotgg/t3code) | Runs the agents and carries one build order from start to finish |
| GitHub | Holds issues and changes, and lands them through its merge queue |
| Your machines | Run the tests with GitHub's runner software. Public repositories should use GitHub's own runners |
| This skill | Tells every agent the rules and terms |

There is no extra server or database. If you drop the factory, your code, issues, and
history stay where they are.

## Get started

Install the skill for your agents:

```sh
bunx skills add k2b-dev/software-factory -g
```

Then ask an agent in your repository: "Set up the software factory here." It follows
the [setup guide](skills/software-factory/references/setup.md).

You need:

- T3 Code with Workflows turned on (Settings → Labs);
- a repository in a GitHub organization with merge queues. For private repositories,
  GitHub offers them only in the Enterprise plan;
- tests you can trust. A test that fails at random stops everyone.

The templates use [Bun](https://bun.sh) and Claude models. Both can be changed in the
files.

## Read more

| If you want to | Read |
| --- | --- |
| know the rules for every role | [The skill](skills/software-factory/SKILL.md) |
| look up a word | [Glossary](skills/software-factory/GLOSSARY.md), with the German terms |
| understand what happens on GitHub | [How it works with GitHub](skills/software-factory/references/github.md) |
| write good issues, or deal with those from outside | [Good issues](skills/software-factory/references/issues.md) |
| set it up or replace an older way of working | [Setup](skills/software-factory/references/setup.md) |

## Limits

- The factory prevents accidents, not sabotage. An agent with full access to your
  GitHub account could go around the queue.
- T3 Workflows are still an experimental feature and may change.
- Agents use a paid model subscription. More work in parallel uses it up faster.

## Thanks

The form of the glossary comes from [Matt Pocock's skills](https://github.com/mattpocock/skills).

[MIT License](LICENSE)
