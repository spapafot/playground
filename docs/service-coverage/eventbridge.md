# EventBridge

This file is the EventBridge part of the service coverage. Read this file when working on EventBridge. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when EventBridge changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Playground covers event buses (list, create, detail, delete, tags) and Send events. Rules cover the list, a 5-step create and edit wizard (event pattern or schedule, Test pattern, SQS, SNS, Lambda and bus targets), enable/disable and delete. Nothing outside the "Buses" nav section is built. Every screen except the rules table was built without a capture.

| Console area                                          | Kind    | Playground   | Emulator | Notes                                                                                                                        |
| ----------------------------------------------------- | ------- | ------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                                             | Nav     | Missing      | -        | Spec: left out                                                                                                               |
| Custom event buses                                    | Nav     | Built        | Works    | Playground "Event buses" lists default and custom buses in one table                                                         |
| Default event bus                                     | Nav     | Partial      | Works    | No nav link of its own. Opened from the "default" row                                                                        |
| Rules                                                 | Nav     | Built        | Works    | Event bus selector kept in the URL, status filter                                                                            |
| Archives                                              | Nav     | Missing      | Probe    | Not stubs (1.1a: all 57 ops implemented). Not probed                                                                         |
| Replays                                               | Page    | Missing      | Probe    | Not in the captured nav. StartReplay not probed                                                                              |
| Pipes                                                 | Nav     | Missing      | Probe    | Separate Pipes API, not in 1.1a                                                                                              |
| Scheduler > Schedules                                 | Nav     | Missing      | Probe    | Separate Scheduler API, not in 1.1a. List captured on a saved console page                                                   |
| Scheduler > Schedule groups                           | Nav     | Missing      | Probe    | Separate Scheduler API                                                                                                       |
| Scheduled rules (legacy)                              | Nav     | Partial      | Works    | Schedule rules appear in Rules as "Scheduled Standard". No page of their own                                                 |
| Partner event sources                                 | Nav     | Out of scope | Probe    | Needs SaaS partners                                                                                                          |
| API destinations                                      | Nav     | Missing      | Probe    | Outbound HTTP from the emulator not probed                                                                                   |
| Connections                                           | Nav     | Missing      | Probe    | Needed by API destinations                                                                                                   |
| Schemas (Schema registry)                             | Nav     | Missing      | Probe    | Separate Schemas API, not in 1.1a                                                                                            |
| Global endpoints                                      | Nav     | Out of scope | Probe    | Needs a second region. The emulator has one region                                                                           |
| Learn, Quick starts                                   | Nav     | Out of scope | -        | Console content pages                                                                                                        |
| Sandbox                                               | Nav     | Partial      | Works    | Test pattern in Create rule step 2 (TestEventPattern). No standalone page                                                    |
| Documentation, Free virtual workshops                 | Nav     | Out of scope | -        | External links                                                                                                               |
| Event buses list                                      | Page    | Built        | Works    | Name, ARN (copy), Description. Filter "Find event buses"                                                                     |
| Create event bus                                      | Action  | Partial      | Works    | Name, description, tags. No KMS, dead-letter queue or logging settings                                                       |
| Delete event bus                                      | Action  | Built        | Works    | Typed "delete". Blocked for default and for buses with rules                                                                 |
| Send events                                           | Action  | Built        | Works    | Up to 10 entries and a results table. One PutEvents call                                                                     |
| Bus detail: Details                                   | Page    | Built        | Works    | Name, ARN, Description                                                                                                       |
| Bus detail: Rules                                     | Tab     | Built        | Works    | "Create rule" preselects the bus                                                                                             |
| Bus detail: Resource-based policy                     | Tab     | Partial      | Probe    | Read-only JSON. Editing (PutPermission) not probed                                                                           |
| Bus detail: Tags                                      | Tab     | Built        | Works    | Manage tags modal                                                                                                            |
| Rules list                                            | Page    | Built        | Works    | Name, Status, Type, Event bus, ARN, Description                                                                              |
| Enable / Disable                                      | Action  | Built        | Works    | One toggle for every selected rule                                                                                           |
| Edit                                                  | Action  | Built        | Works    | Needs exactly one rule selected                                                                                              |
| Delete rules                                          | Action  | Built        | Works    | Removes targets, then DeleteRule. Typed "delete"                                                                             |
| CloudFormation Template                               | Action  | Out of scope | -        | Console-only export                                                                                                          |
| Wizard step 1: Define rule detail                     | Page    | Built        | Works    | Schedule tile only on the default bus                                                                                        |
| Wizard step 2: Build event pattern                    | Page    | Partial      | Works    | JSON editor only. No form-based builder or AWS sample events                                                                 |
| Test pattern                                          | Action  | Built        | Works    | The API fills in missing envelope fields                                                                                     |
| Wizard step 2: Define schedule                        | Page    | Built        | Works    | Rate and cron builders. No next trigger dates                                                                                |
| Wizard step 3: Select targets                         | Page    | Partial      | Works    | 4 target types, up to 5 targets. Adds the queue or topic policy automatically                                                |
| Lambda target                                         | Setting | Partial      | Works    | ARN input only. Text still says "Playground has no Lambda pages yet". Whether delivery needs a Lambda permission is unprobed |
| Input transformer, retry policy, DLQ, execution roles | Setting | Missing      | Probe    | Left out                                                                                                                     |
| Wizard steps 4-5: Tags, Review                        | Page    | Built        | Works    | Review has an Edit button for each step                                                                                      |
| Rule detail: Event pattern / Schedule                 | Tab     | Built        | Works    | Read-only JSON or schedule expression                                                                                        |
| Rule detail: Targets                                  | Tab     | Built        | Works    | Edit opens the wizard at step 3                                                                                              |
| Rule detail: Tags                                     | Tab     | Built        | Works    | Manage tags modal                                                                                                            |
| Edit rule                                             | Action  | Built        | Works    | PutRule replaces the whole rule. Target and tag changes are diffed                                                           |
| Rule detail: Delete, Enable/Disable                   | Action  | Built        | Works    | Same modals as the list                                                                                                      |

**Top improvements**

1. Lambda function picker for Lambda targets, and remove the outdated "no Lambda pages" text - Lambda shipped in Wave 3, and PutEvents delivers to Lambda (effort S, emulator: Works, permission need Probe)
2. Scheduler (Schedules, Schedule groups) - the console's current way to schedule work. The list is captured on a saved console page (effort M, emulator: Probe)
3. Archives and Replays - the ops are implemented per 1.1a (effort M, emulator: Probe)
4. Pipes (for example SQS source to Lambda or bus) - a common integration (effort L, emulator: Probe)
5. Target settings: input transformer, retry policy, dead-letter queue - the wizard currently sends the raw event only (effort M, emulator: Probe)
6. API destinations and Connections - HTTP targets for rules (effort M, emulator: Probe)
7. Edit the bus resource-based policy (PutPermission/RemovePermission) - the tab is read-only today (effort S, emulator: Probe)
