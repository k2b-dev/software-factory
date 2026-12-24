# Software Factory

This repository describes a process for developing software with several AI agents at
the same time. It defines the roles of people and agents, the steps from a request to
a deployed change, and the checks that every change has to pass. The rules are
packaged as a skill, a set of text files that coding agents can load. Templates for
GitHub and T3 Code are included.

> **Status:** The process has been tested in a small trial repository. It has not yet
> been used for a larger product, and details may still change.

## Purpose

When several agents work on the same repository, their work has to be coordinated.
Changes can conflict with each other, each change has to be tested and reviewed, and
someone has to decide in which order the work is done. Without defined
responsibilities, these questions are passed on to the person in charge of the product.

The software factory assigns this coordination to agents and automated checks. People
decide what is developed and when it is deployed to users.

## Principles

Current AI agents can plan and complete most development tasks on their own. The
process therefore prescribes only a few steps. Agents choose how to solve a task, how
much research it needs, and which tasks to combine.

The following rules apply to every change:

- It is added to the main branch only after the tests have passed.
- It is reviewed by an agent that did not write it.
- If it affects a critical part of the software, such as payments or permissions, it
  needs additional approval.
- It is deployed only with the consent of the product lead.

All other rules are written instructions, which can be adapted to each project. A rule
is enforced by a program only if agents have violated it before or if a single
violation could cause serious damage.

## Roles

```mermaid
%%{init: {"flowchart": {"subGraphTitleMargin": {"top": 6, "bottom": 14}}}}%%
flowchart TD
    subgraph OPT["Optional: additional clients"]
        C1(["<b>Client</b><br/>e.g. office"])
        C2(["<b>Client</b><br/>e.g. online shop"])
        K1["<b>Contact</b>"]
        K2["<b>Contact</b>"]
        C1 <--> K1
        C2 <--> K2
    end
    PL(["<b>Product lead</b>"])
    P["<b>Project lead</b>"]
    D["<b>Dispatcher</b>"]
    L["<b>Line lead</b>"]
    B["<b>Builder</b>"]
    R["<b>Reviewer</b>"]

    K1 <--> P
    K2 <--> P
    PL <--> P
    P --> D
    P --> L
    D --> B
    L --> B
    B <--> R

    classDef default fill:transparent,stroke:#8b949e,stroke-width:1px
    classDef person fill:transparent,stroke:#2f81f7,stroke-width:2px
    class PL,C1,C2 person
    style OPT fill:transparent,stroke:#8b949e,stroke-dasharray:5 5
    linkStyle default stroke:#8b949e,stroke-width:1px
```

Blue outlines mark people. All other roles are held by agents.

| Role | Responsibility |
| --- | --- |
| **Product lead** | Decides on the direction of the product and on every deployment |
| **Client** (optional) | Submits requests for one area of the product |
| **Contact** (optional) | Communicates with one client and records their requests as issues |
| **Project lead** | Checks all requests for conflicts, prepares issues for development, approves critical changes |
| **Dispatcher** | Decides when issues are worked on and which are combined |
| **Line lead** | Coordinates a large change that is developed separately over a longer period |
| **Builder** | Implements a change and tests it |
| **Reviewer** | Examines the change and reports problems |

In a small project, the product lead communicates directly with the project lead, and
the optional roles are not needed. If several people submit requests, each of them is
responsible for one area and has their own contact.

Clients can make decisions that affect only their own area. The product lead decides
on everything that affects other areas, on major or critical changes, and on
conflicting requests.

## From request to deployment

```mermaid
flowchart LR
    I[Issue] --> B[Build] --> R[Review] --> Q[Full test] --> M[Main branch] --> V[Deployment]
    R -.->|problems found| B
    Q -.->|test failed| B

    classDef default fill:transparent,stroke:#8b949e,stroke-width:1px
    linkStyle default stroke:#8b949e,stroke-width:1px
```

1. **Issue:** An agent clarifies the request with the client and records it as an issue
   on GitHub. The project lead marks the issue as ready once it contains all the
   information needed for development.
2. **Build:** A builder implements the change in a separate copy of the code, runs the
   relevant tests, and opens a pull request. A short video can show the result.
3. **Review:** A second agent examines the pull request and comments on problems
   directly in the code. The builder responds to each comment and corrects the change
   where necessary.
4. **Full test:** Approved pull requests enter a queue. Several of them are tested
   together to save time. If the test fails, the pull request that caused the failure
   is removed and returned to its builder.
5. **Main branch:** Pull requests that pass the full test are added to the main branch.
6. **Deployment:** The product lead decides when the new version is made available to
   users.

Urgent bug fixes follow the same steps with a shorter test and priority in the queue.

## Issues

Bugs and feature requests are submitted as GitHub issues, using one of two forms:
**Report a bug** or **Request a feature**. In a public repository, this is also open to
people outside the project.

Development does not start automatically when an issue is submitted. An agent first
checks whether the problem is already known, whether it can be reproduced, and whether
information is missing. The client responsible for the area or the product lead then
decides whether the issue is accepted. If it is declined, the reason is recorded in the
issue. The [issue guide](skills/software-factory/references/issues.md) describes this
process in detail.

## Components

| Component | Function |
| --- | --- |
| [T3 Code](https://github.com/pingdotgg/t3code) | Runs the agents and controls the steps from build to merge |
| GitHub | Stores issues and pull requests and manages the queue |
| Test machines | Run the tests. Private repositories can use their own machines, public repositories should use the ones provided by GitHub |
| This skill | Contains the rules and definitions for the agents |

## Installation

The following are required:

- T3 Code with Workflows enabled (Settings → Labs)
- a repository in a GitHub organization that supports merge queues; for private
  repositories, this requires GitHub Enterprise Cloud
- automated tests with reliable results, because a test that fails at random delays all
  pull requests in the queue

Install the skill:

```sh
bunx skills add k2b-dev/software-factory -g
```

Then ask an agent to set up the software factory in your repository. The agent follows
the [setup guide](skills/software-factory/references/setup.md). The templates use
[Bun](https://bun.sh) and Claude models, which can be replaced in the files.

## Documentation

- [Skill](skills/software-factory/SKILL.md): rules for all roles
- [Glossary](skills/software-factory/GLOSSARY.md): definitions in English, with German
  equivalents
- [GitHub guide](skills/software-factory/references/github.md): the process on GitHub
  and solutions to common problems
- [Issue guide](skills/software-factory/references/issues.md): writing, checking and
  preparing issues
- [Setup guide](skills/software-factory/references/setup.md): new repositories and
  migration from an existing process

## Limitations

- The checks prevent mistakes. They do not stop an agent that has full access to the
  GitHub account and deliberately bypasses the queue.
- T3 Workflows are an experimental feature and may change.
- The agents require a paid model subscription, and parallel work increases usage.

## Acknowledgements

The format of the glossary is based on
[Matt Pocock's skills](https://github.com/mattpocock/skills).

Licensed under the [MIT License](LICENSE).
