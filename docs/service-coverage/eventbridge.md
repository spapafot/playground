# EventBridge

Playground covers event buses, Send events, and rules with the create and edit wizard (event patterns or schedules, with SQS, SNS, Lambda and event bus targets). It also covers EventBridge Scheduler: schedules and schedule groups.

Column values are explained in the [coverage index](../service-coverage.md).

| Console area                                          | Kind    | Playground   | Emulator   | Notes                                                                                                                  |
| ----------------------------------------------------- | ------- | ------------ | ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| Dashboard                                             | Nav     | Missing      | -          | -                                                                                                                      |
| Custom event buses                                    | Nav     | Built        | Works      | Playground "Event buses" lists default and custom buses in one table                                                   |
| Default event bus                                     | Nav     | Partial      | Works      | No nav link of its own. Opened from the "default" row                                                                  |
| Rules                                                 | Nav     | Built        | Works      | Event bus selector kept in the URL, status filter                                                                      |
| Archives                                              | Nav     | Missing      | Unverified | -                                                                                                                      |
| Replays                                               | Page    | Missing      | Unverified | -                                                                                                                      |
| Pipes                                                 | Nav     | Missing      | Unverified | A separate API                                                                                                         |
| Scheduler > Schedules                                 | Nav     | Built        | Works      | List with a schedule group filter. ECS placement and capacity provider settings have no field                          |
| Scheduler > Schedule groups                           | Nav     | Built        | Works      | List, create, details with schedules and tags, delete                                                                  |
| Create and edit schedule                              | Action  | Built        | Works      | One-time, rate and cron schedules, time zone, flexible window, 8 target types and any other API. No next trigger dates |
| Schedule settings                                     | Setting | Built        | Works      | State, deletion after completion, retry policy, dead-letter queue, KMS key, new or existing role                       |
| Schedule details: Enable, Disable, Delete             | Action  | Built        | Works      | -                                                                                                                      |
| Scheduled rules (legacy)                              | Nav     | Partial      | Works      | Schedule rules appear in Rules as "Scheduled Standard". No page of their own                                           |
| Partner event sources                                 | Nav     | Out of scope | Unverified | Needs SaaS partners                                                                                                    |
| API destinations                                      | Nav     | Missing      | Unverified | Outbound HTTP targets                                                                                                  |
| Connections                                           | Nav     | Missing      | Unverified | Needed by API destinations                                                                                             |
| Schemas (Schema registry)                             | Nav     | Missing      | Unverified | A separate API                                                                                                         |
| Global endpoints                                      | Nav     | Out of scope | Unverified | Needs a second region. The emulator has one region                                                                     |
| Learn, Quick starts                                   | Nav     | Out of scope | -          | Console content pages                                                                                                  |
| Sandbox                                               | Nav     | Partial      | Works      | Test pattern in Create rule step 2 (TestEventPattern). No standalone page                                              |
| Documentation, Free virtual workshops                 | Nav     | Out of scope | -          | External links                                                                                                         |
| Event buses list                                      | Page    | Built        | Works      | Name, ARN (copy), Description. Filter "Find event buses"                                                               |
| Create event bus                                      | Action  | Partial      | Works      | Name, description, tags. No KMS, dead-letter queue or logging settings                                                 |
| Delete event bus                                      | Action  | Built        | Works      | Typed "delete". Blocked for default and for buses with rules                                                           |
| Send events                                           | Action  | Built        | Works      | Up to 10 entries and a results table. One PutEvents call                                                               |
| Bus detail: Details                                   | Page    | Built        | Works      | Name, ARN, Description                                                                                                 |
| Bus detail: Rules                                     | Tab     | Built        | Works      | "Create rule" preselects the bus                                                                                       |
| Bus detail: Resource-based policy                     | Tab     | Partial      | Unverified | Read-only JSON                                                                                                         |
| Bus detail: Tags                                      | Tab     | Built        | Works      | Manage tags modal                                                                                                      |
| Rules list                                            | Page    | Built        | Works      | Name, Status, Type, Event bus, ARN, Description                                                                        |
| Enable / Disable                                      | Action  | Built        | Works      | One toggle for every selected rule                                                                                     |
| Edit                                                  | Action  | Built        | Works      | Needs exactly one rule selected                                                                                        |
| Delete rules                                          | Action  | Built        | Works      | Removes targets, then DeleteRule. Typed "delete"                                                                       |
| CloudFormation Template                               | Action  | Out of scope | -          | Console-only export                                                                                                    |
| Wizard step 1: Define rule detail                     | Page    | Built        | Works      | Schedule tile only on the default bus                                                                                  |
| Wizard step 2: Build event pattern                    | Page    | Partial      | Works      | JSON editor only. No form-based builder or AWS sample events                                                           |
| Test pattern                                          | Action  | Built        | Works      | The API fills in missing envelope fields                                                                               |
| Wizard step 2: Define schedule                        | Page    | Built        | Works      | Rate and cron builders. No next trigger dates                                                                          |
| Wizard step 3: Select targets                         | Page    | Partial      | Works      | 4 target types, up to 5 targets. Adds the queue, topic or function policy automatically                                |
| Lambda target                                         | Setting | Built        | Works      | Function picker. Adds the invoke permission the emulator needs for delivery                                            |
| Input transformer, retry policy, DLQ, execution roles | Setting | Missing      | Unverified | -                                                                                                                      |
| Wizard steps 4-5: Tags, Review                        | Page    | Built        | Works      | Review has an Edit button for each step                                                                                |
| Rule detail: Event pattern / Schedule                 | Tab     | Built        | Works      | Read-only JSON or schedule expression                                                                                  |
| Rule detail: Targets                                  | Tab     | Built        | Works      | Edit opens the wizard at step 3                                                                                        |
| Rule detail: Tags                                     | Tab     | Built        | Works      | Manage tags modal                                                                                                      |
| Edit rule                                             | Action  | Built        | Works      | PutRule replaces the whole rule. Target and tag changes are diffed                                                     |
| Rule detail: Delete, Enable/Disable                   | Action  | Built        | Works      | Same modals as the list                                                                                                |
