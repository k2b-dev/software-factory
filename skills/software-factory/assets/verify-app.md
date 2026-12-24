---
name: verify-APP
description: Start and operate APP like a user and record evidence. Use before you report a change as done, to reproduce a bug, and to review a pull request.
---

<!-- Template. Replace APP, fill in every section with tested commands, and delete this comment. -->

# Verify APP

## Start

- Command, port, and how to tell that the app is ready to use.
- How to load test data and which test users exist. Never use production data.
- Whether several instances can run at the same time and which ports and folders they need.

## Check the instance

One command that shows that the right version is running and usable. Run it before you
start and whenever something is unexpected.

## Operate

- How to control the app: the existing browser script, command or request.
- Names and labels to find elements by. Avoid coordinates.
- Steps that need extra time or have side effects.

## Record evidence

- **Video and pictures:** command, where to describe the steps, and where the files are saved.
- **Bug:** how to run the version before the change with the same data.
- **Measurements:** command, data set, and the values that are normal today.

## Clean up

Commands that stop only what you started. Recorded evidence is kept.

## Features

Start with the three to five most important features. Move longer entries to separate files.

| Feature | How to reach it | Steps | Result that proves it works | Special cases |
| --- | --- | --- | --- | --- |
| | | | | |
