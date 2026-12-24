<!-- Section for the AGENTS.md of the repository. Adapt the parts in CAPITALS. -->

## Software factory

This repository uses the `software-factory` skill. It defines roles, terms and the way from
issue to deployment. Rules in this file take precedence.

- **Roles:** product lead: NAME. Project lead: THREAD. Dispatcher: THREAD. Areas and their
  clients: AREA, CLIENT, CONTACT.
- **While building:** `CHECK COMMAND` and `AFFECTED TESTS COMMAND`. The full test runs only in
  the merge queue.
- **Evidence:** follow [verify-APP](PATH/verify-APP/SKILL.md). `EVIDENCE COMMAND` records it.
- **Critical changes:** paths in `factory.json`, and DOMAIN EXAMPLES such as prices or
  permissions.
- **Deployment:** COMMAND OR GUIDE, and how to return to the previous version.
