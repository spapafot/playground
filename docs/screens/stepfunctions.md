# AWS Step Functions screen specs

AWS Step Functions: state machines, their executions, versions and aliases. Labels are verbatim from the real console unless marked "(convention)" or "(guide)", which stands for a label from the AWS guide. `docs/service-coverage/stepfunctions.md` records what is built and what is left out.

## Captures

Saved console pages of 2026-12-28: the list, the editor of a new and of an existing state machine (code and config), the page of a state machine with all its tabs, "Start execution", an execution that succeeded and one that failed, and "Delete state machine". They are private: they hold an account and the user. Never copy a value from them into the repo.

Built without a capture:

- The columns that "View execution counts" adds.
- The logging fields of the form while logging is on.
- The dialogs "Publish version", "Stop execution", "Redrive" and "Manage tags".
- "Create alias", "Edit alias", and the pages of an alias and of a version.
- The graphs of the "Monitoring" tab.
- The result of an Express execution, and what the "Executions" tab says for an Express state machine.
- The details of a redriven execution, and the statuses other than succeeded and failed.

## Shared chrome

- **Browser title:** "State machines", "Create state machine", the name of the state machine or "Execution: `<name>`", each followed by "| Step Functions | `<region>`".
- **Breadcrumbs:** "Step Functions" > "State machines" > "State machine: `<name>`"; below it "`<name>`" > "Execution: `<name>`".
- **Side nav:** "State machines" only. "Dashboard", "Execution inspector", "Activities" and the group "Developer resources" are left out.
- **Dates:** "Dec 1, 2026, 10:00:00 (UTC+02:00)", with milliseconds inside an execution. The columns "(local)" have no zone.
- **Durations:** "00:00:01.500", and "0" for no time at all.

## Playground routes

| Path                                                   | Page                                             |
| ------------------------------------------------------ | ------------------------------------------------ |
| `/stepfunctions`                                       | Redirects to the list                            |
| `/stepfunctions/state-machines`                        | State machines list                              |
| `/stepfunctions/create-state-machine`                  | Create, or "Copy to new" with `?copyFrom=<name>` |
| `/stepfunctions/state-machines/:name`                  | State machine page, with `?tab=`                 |
| `/stepfunctions/state-machines/:name/edit`             | Edit                                             |
| `/stepfunctions/state-machines/:name/executions/:name` | Execution page                                   |
| `/stepfunctions/state-machines/:name/versions/:number` | Version page                                     |
| `/stepfunctions/state-machines/:name/create-alias`     | Create alias                                     |
| `/stepfunctions/state-machines/:name/aliases/:alias`   | Alias page, and `/edit`                          |

The API is mounted at `/api/stepfunctions`. It takes names and makes the ARNs from the Region and the account of the emulator.

## State machines list

- **Header:** "State machines" with "(n)", the switch "View execution counts", refresh, "View details", "Edit", "Copy to new", "Delete" and the primary "Create state machine".
- **Filter:** the search "Search for state machines" and the select "Any type", "Standard", "Express".
- **Columns:** "Name" (link), "Type", "Creation date" (the newest first), "Status" ("Active", "Deleting").
- **View execution counts** adds "Running", "Succeeded", "Failed", "Timed out" and "Aborted" (convention). It reads the executions of every Standard state machine, so it is off at first. An Express state machine shows "-".
- **Selection:** one row.
- **Polling:** every 2 seconds while a state machine is being deleted.

## Create and edit

One page with a header bar: the name, for an existing state machine with a badge for its type, and the switch "Code" | "Config". The console's "Design" is left out. In the console the name in the header can be edited with a pencil; in Playground it is only in "Config".

- **Create:** "Cancel" and "Create". It starts with the name "MyStateMachine" and the console's blank definition, and leads to the page of the new state machine.
- **Edit:** "Exit", "Execute" and "Save". "Save" stays disabled until something changes, and "Execute" while something is not saved. After a save the page stays open.
- **Errors:** a save that is blocked opens the view with the problem.

### Code

- "Definition" (Info) with "Format" and "Copy". The console's "Undo", "Redo", "Commands" and "View docs" are left out; the keys for undo and redo work.
- The text stays as the user wrote it. Only "Format" changes its layout.
- **Check** (convention): below the editor, "Step Functions finds no problem" or the list of the findings, each with its line, its place as a JSON pointer, its code and its message. An error blocks the save when the definition is new or changed. A warning never does.
- **"What the emulator does not run"** (Playground's own): variables after a Wait state, task tokens inside a Map, and AWS SDK integrations that fail.

### Config

- **"Details":** "State machine name" ("State machine name cannot be changed after creation.", "Must be 1-80 characters. Can use alphanumeric characters, dashes, and underscores.") and "Type" (Info) with the tiles "Standard" and "Express". Both are disabled for an existing state machine.
- **"Permissions"** (Info): "Execution role", a select with "Create new role", the roles that Step Functions can assume, and "Enter a role ARN"; refresh and "View in IAM". An existing state machine opens with "Enter a role ARN" and the field "Role ARN" ("Must be a valid role ARN").
  - A new role: "An execution role will be created.", its name `StepFunctions-<state machine>-role-<9 characters>`, and "Review auto-generated permissions" with the table "Role permissions": "Service", "Action(s)", "Resources" (Playground's own), "Status". The console's "Documentation links" are left out.
  - The console says "with full permissions". Playground's role gets only the calls of the definition, for the resources that it names: functions, queues, topics, tables, event buses, state machines, buckets and secrets. It gets every resource (`*`) for a name that is only known at run time, for other services, and for what a distributed Map reads and writes. For a key named by its alias it gets every key of the account, because IAM takes no alias.
  - When IAM refuses the permissions, the new role is deleted again.
- **"Logging"** (Info): "Log level" ("Indicates which execution history events to log") with "OFF", "ALL", "ERROR", "FATAL". While it is on (guide): "CloudWatch log group", with `/aws/vendedlogs/states/<name>-Logs` at first, and "Include execution data". A new Express state machine starts with "ALL" and the execution data, as in the console.
- **"Additional configuration":** "Enable X-Ray tracing", "Publish version on creation", "Encrypt with customer managed key" (each with Info) and "Tags". An existing state machine has only tracing and encryption here. The console's sentences about charges are left out.
- **A taken name** is refused when the state machine is created. See "Emulator behaviour".
- **After a save** the page stays open. What the user typed while the save ran is a new change.
- **Copy to new:** the name with "-copy", and the definition, the type, the role, the logging, the tracing and the key of the other state machine. The tags are not copied.

## State machine page

- **Header:** the name, "Edit", "Actions" ("Copy to new", "Publish version", "View logs in CloudWatch", "Delete state machine") and "Start execution". "Create EventBridge rule" and "Export" to a template are left out.
- **"Details":** "Arn", "IAM role ARN", "Encryption"; "Type", "Status", "Creation date", "X-Ray tracing".
- **"Executions (n)":** refresh, "View details", "Stop execution", "Redrive", "Start execution"; the filter "Filter executions by property or value" and a select for the status; "Name", "Status", "Start Time (local)", "End Time (local)", "Duration" (Info), "Version", "Alias". The date range and the time zone are left out. It shows the newest 1,000 with "Load older executions" (Playground's own) and follows running ones every 2 seconds.
- **"Executions" of an Express state machine** (convention): there is no list, so the tab says so, with "Start execution" and a link to the log group.
- **"Monitoring"** (convention): graphs from the metrics `AWS/States`.
- **"Logging":** "Logging configuration" (Info) with the log level, the execution data and the log group.
- **"Definition":** the text with "Formatted" and copy.
- **"Aliases (n)"** and **"Versions (n)":** the captured columns and buttons. A version that an alias uses cannot be deleted, and the button says so.
- **"Tags (n)":** "Key", "Value", "Manage tags".

### Start execution

"Name" with a new UUID ("Must be 1-80 characters. Can use alphanumeric characters, dashes, or underscores."), "Input - optional" with "Format JSON", "Export" and "Import", "Start execution with latest revision" (or with the version or the alias), "Open in a new browser tab", "Cancel" and "Start execution".

For an Express state machine (built without a capture) the dialog waits for the end and shows the result: status, times, billed duration and memory, error and cause, output, and the link to the log group.

### Delete state machine

"Permanently delete state machine `<name>`? You can't undo this action.", the warning "All executions associated with this State machine will be deleted.", and "To confirm deletion, please type `<name>` in the text field."

## Execution page

- **Header:** "Execution: `<name>`" with copy, "Edit state machine", "New execution" (the same input with the latest revision) and "Actions": "Stop execution", "Redrive", "Export" (Playground writes a JSON file with the execution and all its events).
- **Tabs:**
  - "Details": "Execution status", "Execution type", "Execution ARN", "IAM role ARN", "State transitions" (Info; the start, the end and each state that was entered); "Start time", "End time", "Duration", "Alias", "Version", and for a redriven execution "Redrive count" (guide) and "Last redrive" (convention).
  - "Execution input and output": "State input" and "State output", each with "Formatted" and copy.
  - "Definition": the one that the execution runs, which an edit of the state machine does not change.
- **Failure:** "**`<error>`** in step: `<step>`. View step details", "Cause", "Redrive from failure", "Start new execution". "Diagnose with AWS assistant" is left out. The step is the innermost one that failed. An execution that was stopped or that timed out has none.
- **"Table view":** the console's "Graph view" is left out. "Filter by properties or search by keyword", one row for each time a state was entered, with "Name", "Type", "Status" ("In progress", "Succeeded", "Caught error", "Failed", "Canceled"), "Resource" (link), "Duration", "Timeline", "Started After".
- **Step details** next to it: "Choose a step to view its details.", then the name of the step and "Input/Output", "Variables", "Details", "Definition", "Events". "Test state" is left out.
- **"Events (n)":** a filter, "ID", "Type", "Step", "Resource", "Started After", "Timestamp". An arrow opens the details of an event as JSON, in a row of its own under the event. The console's "State view" shows the table of the states once more and is left out.
- **Polling:** every 2 seconds while the execution runs, and until its last event is there.
- **Long histories:** the page loads 500 events at a time. An alert says that the steps are from the first events only, with "Load more events" (Playground's own).

### Which event belongs to which state

`apps/web/src/services/stepfunctions/execution/state-runs.ts` puts the table of the states together. Only the events that enter and exit a state name it. The others go to the state that waits for such an event, and to the one that waits longest when several do. This is exact as long as the emulator writes the events of simultaneous states in the same order. When two tasks of a Parallel state change places, their calls can be shown at each other's state.

A Parallel or Map state that is tried again, whose error is caught or that is redriven leaves the states in it behind without an exit. They read "Failed" or "Canceled", and the next try has rows of its own. A state outside of them keeps its row when a redrive takes it up again.

## Left out

- The design view with its graph, the templates and the workflow generator.
- "Test state", activities, the execution inspector and the pages of a Map run.
- The dashboard, the date and time range filters, and the export to a template.
- "Create EventBridge rule": Playground's page for a rule cannot start with a target.

## Emulator behaviour

- **Permissions** of the execution role are checked when a task runs. Without them the execution fails at the state with the error of the service, for example `SQS.AmazonSQSException` with "is not authorized to perform". A role that does not exist is accepted at first and fails at run time.
- **Logging** needs `logs:CreateLogDelivery` or `logs:PutLogEvents` for the role as soon as the state machine is saved. A log group that does not exist is accepted, and then nothing is logged. The level "OFF" keeps a log group. The log stream of an Express execution is `states/<state machine>/<execution>`.
- **Encryption:** the role has to be allowed to use the key. An update of the encryption needs the definition with it; the API adds it. Other updates keep the encryption.
- **Validation** finds missing targets and wrong fields. It does not find an integration or a resource that does not exist. A place is a JSON pointer, or a line and a column for a text that is no JSON.
- **The definition** is kept exactly as it was sent.
- **Taken names:** a create with the name, the definition and the configuration of an existing state machine answers that one, without the new role and tags. A start with the name and the input of an execution that runs answers that one. The API looks first and refuses both.
- **Variables** that a state sets with `Assign` are lost after a Wait state. A JSONata output is empty then, and JSONPath fails with `States.Runtime`.
- **Task tokens** work at the top level and in a Parallel state. Inside a Map the task fails at once with `States.Runtime`.
- **AWS SDK integrations** work for Amazon S3, Systems Manager, SQS, SNS, DynamoDB, Step Functions, EventBridge, Secrets Manager, CloudWatch Logs, EC2, IAM, ECS and STS. `lambda:listFunctions` and every call to AWS KMS and API Gateway fail with `States.Runtime`.
- **Event chain:** `previousEventId` is the ID of the event before, also between the branches of a Parallel state and the iterations of a Map. Only the first event after a redrive points at the state that it takes up.
- **Parallel states:** the events of all branches come in rounds: first every branch enters its state, then every task is scheduled, then started, and so on. A retry of the Parallel state writes `ParallelStateStarted` again, without a failure before it, and enters the states in it again without an exit. A state that is canceled with the others gets an event such as `WaitStateAborted`, without its name.
- **Stopped executions** end with `ExecutionAborted`, without an event for the state that ran. The stop of an execution that has ended is accepted and changes nothing, so the API refuses it.
- **Timed out executions** have no error in their details. Only the event `ExecutionTimedOut` has `States.Timeout`.
- **Delete** while an execution runs: the state machine stays in the list as "Deleting" until the last execution has ended. Until then it cannot be started or changed, and its name is taken. After that the executions are gone too.
- **Versions:** publishing without a change answers with the version that is there already. The version that an alias uses cannot be deleted. The list of versions has no descriptions, so the API reads each version for them.
- **Aliases:** a name of digits only is refused, and the percentages have to add up to 100.
- **Express:** listing executions is refused. A synchronous execution works for a version too. Validation refuses `.waitForTaskToken`.
- **Redrive** works for executions that failed, timed out or were stopped. Steps that succeeded before do not run again. A Parallel or Map state that did not succeed starts again with all its branches or items.
- **Metrics** are written to `AWS/States` for each state machine.
- **Input** has a limit of 262,144 bytes.
