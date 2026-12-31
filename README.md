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
- It is reviewed by an agent that did not write it. A repository can exempt changes that
  contain only documentation and tests.
- Evidence in the issue shows that it does what was requested.
- If it affects a critical part of the software, such as payments or permissions, it
  needs additional approval.
- It is deployed only with the consent of the product lead.

All other rules are written instructions, which can be adapted to each project. A rule
is enforced by a program only if agents have violated it before or if a single
violation could cause serious damage.

## Roles and process

The diagram shows the steps from a request to its deployment and who is responsible
for each step.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 340, "nodeSpacing": 40, "rankSpacing": 38, "subGraphTitleMargin": {"top": 4, "bottom": 10}}}}%%
flowchart TD
    subgraph OPT["Optional: additional clients"]
        C(["<b>Client</b><br/>requests a change in one area"])
        K["<b>Contact</b><br/>clarifies the request with the client"]
        C <--> K
    end
    PL(["1. Request<br/><b>Product lead</b><br/>decides what is developed"])
    P["2. Issue<br/><b>Project lead</b><br/>checks requests and prepares issues"]
    D["3. Planning<br/><b>Dispatcher</b><br/>decides when an issue is developed"]
    B["4. Build<br/><b>Builder</b><br/>implements the change"]
    R["5. Review<br/><b>Reviewer</b><br/>examines the change"]
    Q["6. Full test<br/><b>Merge queue</b><br/>tests several changes together"]
    M[("<b>Main branch</b><br/>contains all accepted changes")]
    G(["7. Deployment<br/><b>Product lead</b> decides,<br/><b>project lead</b> carries it out"])

    subgraph LINE[" "]
        L["Planning<br/><b>Line lead</b><br/>divides a large change into smaller ones"]
        X["Build, review and full test<br/><b>Builder, reviewer, merge queue</b><br/>repeated for each smaller change"]
        LB[("<b>Line</b><br/>separate branch for the large change")]
        L --> X --> LB
    end

    K <--> P
    PL <--> P
    P -->|most changes| D --> B --> R --> Q --> M --> G
    R -.->|problems found| B
    Q -.->|test failed| B
    P -->|large changes| L
    LB -->|when complete| Q

    classDef default fill:transparent,stroke:#8b949e,stroke-width:1px
    classDef person fill:transparent,stroke:#2f81f7,stroke-width:2px
    classDef auto fill:transparent,stroke:#3fb950,stroke-width:2px
    classDef group fill:transparent,stroke:#8b949e,stroke-dasharray:4 4
    class PL,C,G person
    class Q auto
    class OPT,LINE group
    linkStyle default stroke:#8b949e,stroke-width:1px
```

Blue outlines mark people, grey boxes mark agents, and the green box marks an automated
step. Cylinders are branches of the code.

1. **Request:** In a small project, the product lead communicates directly with the
   project lead. If several people submit requests, each of them is a client with their
   own area and their own contact. Clients can make decisions that affect only their
   area. The product lead decides on everything else, including major or critical
   changes and conflicting requests.
2. **Issue:** The request is recorded as an issue on GitHub. The project lead compares
   it with other requests and marks it as ready once it contains all the information
   needed for development. The dispatcher does this for issues where it is already
   settled that the change is wanted, such as a bug that breaks a written rule.
3. **Planning:** The dispatcher decides when an issue is developed and which issues are
   combined. A large change that cannot be added to the main branch step by step, such
   as a new user interface, is assigned to a line lead instead.
4. **Build:** A builder implements the change in a separate copy of the code, runs the
   relevant tests, records evidence, and opens a pull request.
5. **Review:** The reviewer is a different agent than the builder, tries out the change,
   and comments on problems directly in the code. The builder responds to each comment and corrects the
   change where necessary, and the reviewer checks the corrections. Critical changes also
   need the approval of a third agent, which asks the project lead whenever a question is
   open.
6. **Full test:** Pull requests enter a queue in which several of them are tested
   together to save time. If the test fails, the pull request that caused the failure
   is removed and returned to its builder. The others are added to the main branch.
7. **Deployment:** The product lead decides when the new version is made available to
   users. The project lead then carries out the deployment.

Urgent bug fixes follow the same steps with a shorter test and priority in the queue.

### Large changes

A large change is developed on a separate branch, called a line. The line lead divides
it into smaller changes. Each of them is built, reviewed and tested in the same way as
any other change, but is added to the line instead of the main branch. The line lead
regularly transfers changes from the main branch to the line, so that both remain
compatible. When the large change is complete, the line is tested again and added to
the main branch.

## Evidence

Every change is documented with evidence that people can check without reading code. The
kind of evidence depends on the change:

- a video or a picture for visible changes
- the same steps before and after the change for bugs
- measurements of both versions for performance improvements
- real output for interfaces and background jobs

After the change has been added to the main branch, the evidence is attached to the
issue together with the result for each requirement. The factory defines which evidence
is needed. Each repository describes in its own verification skill how to operate the
software and record the evidence. The
[evidence guide](skills/software-factory/references/evidence.md) contains the details and
a template.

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
- [Evidence guide](skills/software-factory/references/evidence.md): showing that a change
  works
- [Setup guide](skills/software-factory/references/setup.md): new repositories and
  migration from an existing process

## Limitations

- The checks prevent mistakes. They do not stop an agent that has full access to the
  GitHub account and deliberately bypasses the queue.
- T3 Workflows are an experimental feature and may change.
- The agents require a paid model subscription, and parallel work increases usage.

## Acknowledgements

The format of the glossary is based on
[Matt Pocock's skills](https://github.com/mattpocock/skills). The verification skill and
several review rules are based on ideas from
[pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan.

Licensed under the [MIT License](LICENSE).
