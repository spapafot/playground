# EventBridge screen specs

Extracted on 2026-11-14 from two saved console pages: the EventBridge "Scheduled rules (legacy)" list and the EventBridge Scheduler "Schedules" list. Only the side nav and the rules list come from them, and those labels are verbatim. Every other screen is built from AWS console conventions and the Cloudscape patterns in `s3.md` and `sqs.md`, and is marked "Built without a capture". This file replaces re-reading the captures.

Not captured (build from console conventions): Event buses list, Create event bus, Event bus detail, Send events, the "Rules" page itself (the captured page is "Scheduled rules (legacy)", which uses the same table), the rules empty state, the "Any status" options, the event bus selector, every Create rule step, Rule detail, Edit rule, the delete modals.

## Shared chrome

- Browser titles captured: "Scheduled rules | Amazon EventBridge | <region>" and "Amazon EventBridge Scheduler | <region>". Playground uses `<page> | Amazon EventBridge | <region>` on every screen.
- Breadcrumb root "Amazon EventBridge" (link), then the page name. Captured: Amazon EventBridge > Scheduled rules; Amazon EventBridge > Schedules.
- Console side nav, verbatim, for reference (EventBridge app; all sections expandable and expanded; badges are small bold info-coloured popover triggers after the link): title link "Amazon EventBridge", divider, "Dashboard" | **Custom event buses**: "Custom event buses" (badge "New") | **Default event bus**: "Default event bus", "Rules", "Archives" | **Pipes**: "Pipes" | **Scheduler**: "Schedules", "Schedule groups", "Scheduled rules (legacy)" (badge "Updated", active in the capture) | **Integration**: "Partner event sources", "API destinations", "Connections" | **Schema registry**: "Schemas" | **Classic event routing**: "Global endpoints" | **Developer resources**: "Learn", "Sandbox", "Quick starts" | divider | "Documentation" (external), "Free virtual workshops" (external, badge "New").
- The Scheduler app's nav is the same except that the two bus sections are one top-level link "Event buses" (badge "New"). Its page has an info banner "You are using the new EventBridge Scheduler console. You can find your scheduled rules under Buses." Playground uses neither.
- Playground side nav: title "Amazon EventBridge", "Dashboard", divider, expandable sections (expanded) "Buses" with "Event buses", "Default event bus", "Rules" and "Archives", "Pipes" with "Pipes", "Scheduler" with "Schedules", "Schedule groups" and "Scheduled rules (legacy)", "Integration" with "API destinations" and "Connections", "Schema registry" with "Schemas", and "Developer resources" with "Sandbox". No badges. Bus pages make "Event buses" active (the default bus has its own link), rule pages make "Rules" active.
- Rule status is a StatusIndicator: success "Enabled", stopped "Disabled" (both captured).
- ARNs have an inline copy icon before the text (captured in the rules table).
- Missing values show "-". Delete confirmations follow the typed-confirmation pattern under "Delete confirmations".
- Every action that the emulator answers with 501 shows the "Not supported by the emulator" info alert from DESIGN.md section 7.
- Changes made elsewhere (convention, DESIGN.md "Saves and changes made elsewhere"), on every form of EventBridge:
  - A save changes only the fields that the user changed. The other ones keep the values that they have by then. A single value, such as a description, replaces the stored one.
  - A text, a list or a group of fields (an event pattern, the input of a target, its HTTP headers, the filters of a pipe) that changed on both sides is not replaced without asking: nothing is saved, the form keeps what was typed and a warning "<setting> changed since you opened this page" stands above the buttons. Fields that the user left alone then show their new values. A second save goes through.
  - Fields that make sense only together are such a group, and the next save stores it as the form shows it:
    - The target of a rule or a schedule: the resource with its execution role, input, parameters, retry policy and dead-letter queue. In a pipe: the target and the enrichment with their input templates and the execution role.
    - A schedule: the expression with its time zone, start and end date. The schedule of a rule.
    - A pipe source: the batch size with the batch window.
    - An API destination: the connection with the endpoint and the HTTP method. The authorization of a connection.
  - The warning names the stored values that the next save replaces, without secret values. For a rule it also names each target that was added, removed or replaced elsewhere. A rule with more than 5 targets by then says how many have to go.
  - Settings that Playground doesn't show stay as they are stored, such as the role of a rule or the ECS placement of a schedule.
  - An edit that takes several requests is undone when one of them fails.
  - Tags are saved one by one. "Manage tags" lists the tags of AWS services for reading only.
  - A save without a change sends nothing and goes back or closes the dialog.

## Dashboard

Built without a capture.

- Title "Dashboard | Amazon EventBridge | <region>". Container "Resources for <region>": the number of event buses, rules on the default event bus, pipes and schedules, each linked to its list.
- Container "Get started": one column each for event buses, pipes and schedules, with a sentence and the buttons "Create rule", "Create pipe" and "Create schedule".

## Event buses

Built without a capture.

- Title "Event buses | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Event buses.
- Full-page table, single selection, header "Event buses (<n>)". Actions in order: refresh icon button, "Delete", "Send events", primary "Create event bus".
  - "Delete" is disabled without a selection, and disabled for the "default" bus with the reason "The default event bus can't be deleted."
  - Built: also disabled while the selected bus has rules, with the reason "Delete the rules and archives of this event bus before you delete it." The emulator refuses to delete such a bus ("EventBus can't be deleted since it has rules."), and an archive adds a rule to its bus.
  - "Send events" is always enabled; it opens Send events with the selected bus (or "default") filled in.
- Text filter placeholder "Find event buses" (matches on name). Pagination and preferences on the right (page size 50, wrap lines on), as on the captured rules table.
- Columns, sortable, default sort Name ascending: Name (link to the bus detail) | ARN (copy) | Description. The "default" bus is always listed.
- Loading text "Loading event buses". The empty state cannot occur (the default bus always exists).
- API: `ListEventBuses`.

## Create event bus

Built without a capture.

- Title "Create event bus | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Event buses > Create event bus.
- Full-page form, h1 "Create event bus". Footer: link "Cancel", primary "Create event bus".

### Container "Event bus detail"

| Field                  | Control                                   | Default | Constraint text                                                                                                                   | Validation                                                                                                   |
| ---------------------- | ----------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Name                   | Input, placeholder "Enter event bus name" | empty   | "Event bus names can have 1 to 256 characters. Valid characters are a-z, A-Z, 0-9, periods (.), hyphens (-) and underscores (_)." | Required; `^[A-Za-z0-9._-]{1,256}$`; not "default"; an existing name shows the API error inline on the field |
| Description - optional | Textarea, 3 rows                          | empty   | "Maximum 512 characters."                                                                                                         | Up to 512 characters                                                                                         |

### Containers "Encryption", "Dead-letter queue" and "Logs"

- **Encryption.** "Customize encryption settings (advanced)" opens the KMS key field. The container says that the key's policy must allow `events.amazonaws.com` to use the key. Ticked without a key, the field says "Choose a key, or clear "Customize encryption settings (advanced)"." The same holds in every form with this checkbox.
- **Dead-letter queue.** "None" or "Select an Amazon SQS queue as a DLQ", then the queue. Playground adds a statement to the queue's access policy.
- **Logs.** Log level (Off, Error, Info, Trace), the CloudWatch log group (created when it doesn't exist, suggested name `/aws/vendedlogs/events/event-bus/<name>`) and "Include event detail".

### Container "Tags - optional"

- Same AttributeEditor as SQS Create queue: "Key" (placeholder "Enter key"), "Value - optional" (placeholder "Enter value"), "Remove", add button "Add new tag", info "You can add up to 50 tags."
- Validation: key 1 to 128 characters, value up to 256, keys unique, keys can't start with "aws:".

On success: go to the bus detail with a green flash "Event bus <name> was created successfully." API: `CreateEventBus`, `SetQueueAttributes` for the dead-letter queue, and the CloudWatch Logs delivery operations (`PutDeliverySource`, `PutDeliveryDestination`, `CreateDelivery`) for the log group.

## Edit event bus

Built without a capture. The same form with the name disabled and without tags, opened by "Edit" on the bus detail, also for the default bus. Primary "Save changes", then the bus detail with a green flash. A setting that is cleared is removed. When the bus or a log delivery is refused, the finished steps are undone. API: `UpdateEventBus` and the log delivery operations.

## Manage permissions

Built without a capture. Opened from the Resource-based policy tab. A JSON editor with the bus policy, the button "Load template" (every identity of the account may put events) and "Save changes". An empty policy is removed. A policy that changed elsewhere is shown below the warning as "Stored policy". API: `PutPermission` (Policy), `RemovePermission` (RemoveAllPermissions).

## Event bus detail

Built without a capture.

- Title "Event bus details | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Event buses > <bus name>.
- Header h1 = bus name. Actions in order, all normal: "Delete" (disabled for "default" and for a bus with rules, with the same reasons as the list), "Edit", "Send events".
- Container "Details": KeyValuePairs, 3 columns: "Name" (copy), "ARN" (copy), "Description", "AWS KMS key", "Dead-letter queue (DLQ)", "Log level", "CloudWatch log group", "Event detail in logs", "Created", "Last modified".
- Tabs in order:
  - **Rules**: table "Rules (<n>)" with the rules list's columns minus Event bus, no selection. Action: primary "Create rule" (opens the wizard with this bus selected). Empty state: bold "No rules", "There are no rules on this event bus.", button "Create rule". API: `ListRules` (EventBusName).
  - **Resource-based policy**: read-only JSON block with a copy button, pretty-printed at 2 spaces. Empty: "No policy to display." Action "Manage permissions". API: `DescribeEventBus` (Policy).
  - **Tags**: table "Tags (<n>)", columns Key | Value, no selection. Action "Manage tags" opens a modal with the tag AttributeEditor from Create event bus; footer "Cancel" / primary "Save changes". Empty: "No tags associated with this resource." API: `ListTagsForResource`, `TagResource`, `UntagResource`.
- A bus that no longer exists shows an error alert "Event bus <name> doesn't exist." with a link back to Event buses.

## Send events

Built without a capture.

- Title "Send events | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Event buses > Send events.
- Full-page form, h1 "Send events". Footer: link "Cancel", primary "Send".
- One Container per entry, header "Event entry <n>", header action "Remove" (hidden while there is one entry). Below the last entry: normal button "Add event entry", disabled at 10, with the info text "You can add up to 10 entries."

| Field                | Control                                                               | Default                                          | Constraint text                                         | Validation                                       |
| -------------------- | --------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------ |
| Event bus            | Select of all buses                                                   | the bus the page was opened from, else "default" | -                                                       | Required                                         |
| Event source         | Input, placeholder "my.application"                                   | empty                                            | "The source of the event. It can't start with "aws."."  | Required; up to 256 characters; no "aws." prefix |
| Detail type          | Input, placeholder "MyDetailType"                                     | empty                                            | "A free-form string that identifies the kind of event." | Required; up to 128 characters                   |
| Event detail         | Code editor, JSON, 10 lines                                           | `{}`                                             | "A JSON object with the event data."                    | Required; must parse as a JSON object            |
| Resources - optional | AttributeEditor, one column "Resource ARN", add button "Add resource" | none                                             | "ARNs of the resources the event concerns."             | Each value non-empty                             |

### Result

- Shown below the entries after "Send"; the form keeps its values so it can be sent again.
- Flash: green "<n> events sent." when `FailedEntryCount` is 0, red "<failed> of <n> events failed." otherwise.
- Container table "Results": Entry (1 to n) | Event bus | Event ID (copy) | Status (success "Sent" / error "Failed") | Error (`<ErrorCode>: <ErrorMessage>`, "-" when empty).
- API: `PutEvents` (one call, all entries).

## Rules

The table is captured (from "Scheduled rules (legacy)"); the bus selector, empty state and filter options are built without a capture.

- Title "Rules | Amazon EventBridge | <region>" (captured pattern: "Scheduled rules | Amazon EventBridge | <region>"). Breadcrumbs: Amazon EventBridge > Rules.
- Full-page table (variant full-page), multi selection (checkbox column, "Select all items"). Header h2 "Scheduled rules" + counter "(5)" in the capture; Playground "Rules (<n>)". No description and no Info link.
- Header actions, captured order: refresh icon button (label "Refresh"); "Delete" (disabled without selection); "Enable" (one button that enables or disables, disabled without selection); "Edit" (disabled without selection); dropdown "CloudFormation Template" (disabled without selection); primary "Create scheduled rule".
  - Playground: same order without "CloudFormation Template"; the primary is "Create rule".
  - Built: "Edit" needs exactly one selected rule. The toggle reads "Disable" when every selected rule is enabled, otherwise "Enable", and applies to all selected rules (`EnableRule` / `DisableRule` per rule).
- Filter row (captured): text filter placeholder "Find scheduled rules" (Playground "Find rules"), then a Select showing "Any status".
  - Built: Select options "Any status", "Enabled", "Disabled".
  - Built: a Select "Event bus" sits first in the filter row, listing all buses, default "default". The chosen bus is kept in the URL query.
- Pagination (one page in the capture) and preferences cog on the right: page size 50, wrap lines on, 6 visible columns.
- Columns, captured, all sortable and resizable, default sort Name ascending: Name (link to the rule detail) | Status | Type | Event bus | ARN (copy) | Description ("-" when empty).
  - Type is "Scheduled Standard" for schedule rules (captured) and "Standard" for event pattern rules (built).
- Empty state (built): bold "No rules", "There are no rules on this event bus.", button "Create rule".
- API: `ListRules` (EventBusName, paginated with NextToken).

## Scheduled rules

Built without a capture of its own actions. The rules table with the title "Scheduled rules", without the event bus selector and with the scheduled rules of the default event bus only. "Create rule" opens the wizard with "Schedule" chosen.

## Create rule

Built without a capture.

- Title "Create rule | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Rules > Create rule.
- Cloudscape Wizard with 5 steps. Navigation: link "Cancel", "Previous", "Next", and on the last step primary "Create rule". "Next" validates the current step.

### Step 1 - Define rule detail

Container "Rule detail".

| Field                                     | Control                              | Default                                     | Constraint text                                                                                                             | Validation                                                                     |
| ----------------------------------------- | ------------------------------------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Name                                      | Input, placeholder "Enter rule name" | empty                                       | "Rule names can have 1 to 64 characters. Valid characters are a-z, A-Z, 0-9, periods (.), hyphens (-) and underscores (_)." | Required; `^[A-Za-z0-9._-]{1,64}$`; unique on the bus (API error shown inline) |
| Description - optional                    | Textarea, 3 rows                     | empty                                       | "Maximum 512 characters."                                                                                                   | Up to 512 characters                                                           |
| Event bus                                 | Select of all buses                  | the bus from the Rules page, else "default" | -                                                                                                                           | Required                                                                       |
| Enable the rule on the selected event bus | Toggle                               | on                                          | -                                                                                                                           | -                                                                              |
| Rule type                                 | Tiles, 2 columns                     | "Rule with an event pattern"                | -                                                                                                                           | Required                                                                       |

- Tile "Rule with an event pattern": "A rule that runs when an event matches the defined event pattern."
- Tile "Schedule": "A rule that runs on a schedule." Disabled unless the bus is "default", with the extra line "Only available on the default event bus." Choosing another bus resets the tile to "Rule with an event pattern".

### Step 2 - Build event pattern (rule with an event pattern)

Built without a capture of the pattern form; the editors and Test pattern follow the console's conventions.

- Container "Sample event - optional", description "Choose an AWS event or enter your own to test it against the event pattern.": radio group "Sample event type" with "AWS events" and "Enter my own" (default), then the JSON code editor (14 lines).
  - "Enter my own" starts from an envelope. `id` and `time` are generated when the wizard opens; account and region come from the connection settings. The sample may be partial: the API fills in the envelope fields it leaves out before `TestEventPattern`, which rejects events without `id`, `account`, `source`, `time`, `region`, `resources`, `detail-type` and `detail`.
  - "AWS events" adds the select "Sample events" (filter "Find AWS event") of every schema in the registry of AWS events, labelled with the event name and its source. Choosing one writes into the editor an event with that source and detail type, whose detail has a placeholder value of the right type for each property of the schema ("string", 0, false).

```json
{
  "version": "0",
  "id": "<generated uuid>",
  "detail-type": "MyDetailType",
  "source": "my.application",
  "account": "<account id>",
  "time": "<now, ISO 8601 UTC>",
  "region": "<region>",
  "resources": [],
  "detail": {}
}
```

- Container "Creation method": radio group "Method" with "Use schema" ("Match properties of the events that a schema describes."), "Use pattern form" ("Match the events of an AWS service.") and "Custom pattern (JSON editor)" ("Write the event pattern in JSON.", the default). Switching back to a method rebuilds the pattern from its earlier choices.
- Container "Event pattern":
  - With a schema: selects "Schema registry" (every registry, the registry of AWS events included) and "Schema" (filter "Find schema"), then the attribute editor "Properties" (description "The pattern matches events whose property has the value. Several values of one property are alternatives."): rows of "Property" (the envelope fields `source`, `detail-type`, `account`, `region` and every leaf of the detail, with its type) and "Value", buttons "Add property" and "Remove". An AWS event schema starts with its source and detail type. Number and boolean properties are matched as numbers and booleans. Going on without a schema: "Choose a schema."
  - With the pattern form: selects "AWS service" (the sources of the AWS event schemas, filter "Find AWS service") and "Event type" ("All Events" or one event of the service, filter "Find event type"). The pattern is `{"source": [<service>]}`, plus `"detail-type": [<detail type>]` for one event; the detail type is read from the schema's title. Going on without a service: "Choose an AWS service."
  - With a schema or the pattern form, the code editor shows the pattern read-only, constraint "Made from your choices. Choose Custom pattern to edit it."
  - With the JSON editor: code editor, JSON, 10 lines, default `{ "source": ["my.application"] }` (pretty-printed). Constraint text: "The pattern must be a JSON object." Validation: required, parses as a non-empty JSON object, up to 4096 characters; the API validates the pattern syntax.
- Normal button "Test pattern" below the pattern editor, disabled while either editor holds invalid JSON. It calls `TestEventPattern` and shows an alert under the button:
  - success: "Sample event matched the event pattern."
  - error: "Sample event didn't match the event pattern."
  - error, header "Invalid event pattern" or "Invalid sample event": the API message.

### Step 2 - Define schedule (schedule rule)

- Container "Schedule pattern". FormField "Schedule pattern", radio:
  - "A schedule that runs at a regular rate, such as every 10 minutes." (selected)
  - "A fine-grained schedule that runs at a specific time, such as 8:00 a.m. PST on the first Monday of every month."
- Rate: FormField "Rate expression": number input (default 5, whole number from 1) + Select "minutes" / "hours" / "days". Builds `rate(<value> <unit>)`, with the singular unit when the value is 1 (`rate(1 minute)`).
- Cron: FormField "Cron expression": six inputs labelled "Minutes", "Hours", "Day of month", "Month", "Day of the week", "Year", defaults `0`, `12`, `*`, `*`, `?`, `*`. Builds `cron(<minutes> <hours> <day of month> <month> <day of week> <year>)`. Constraint text: "Exactly one of Day of month and Day of the week must be ?." Validation: all six non-empty, the "?" rule; the API validates the rest.
- Read-only line "Schedule expression" shows the built string. Next trigger dates are left out.

### Step 3 - Select target(s)

- One Container per target, header "Target <n>", header action "Remove" (hidden while there is one target). Below: normal button "Add another target", disabled at 5, info text "You can add up to 5 targets." At least one target is required.
- FormField "Target type", Select with a filter, required: "API Gateway", "CloudWatch log group", "CodeBuild project", "CodePipeline", "ECS task", "EventBridge event bus", "EventBridge API destination", "Data Firehose stream", "Glue workflow", "Kinesis data stream", "Lambda function", "SNS topic", "SQS queue", "Step Functions state machine", "Systems Manager Automation". A rule made elsewhere with another target shows it as "Other".
- Then the target itself, required. An Autosuggest offers the queues, topics, functions, event buses, API destinations, log groups and ECS clusters that Playground can list, with the ARN under the name, and takes a typed ARN. The other kinds take an ARN only, and the placeholder shows its form. The rule's own event bus is refused: "Choose another event bus than the one of this rule."
- Fields of one kind only:
  - FIFO queue (name ends in `.fifo`): "Message group ID", input, required, 1 to 128 characters, same constraint text as SQS Send message.
  - Kinesis data stream: "Partition key path - optional".
  - ECS task: "Task definition", "Count", "Launch type" ("Fargate", "EC2", or "Not set" for a target whose capacity provider strategy, or that of its cluster, applies; "External" only when the target has it; a launch type removes the strategy, and any but Fargate removes the platform version, because EventBridge refuses them together), "Subnets", "Security groups - optional", "Auto-assign public IP".
  - API Gateway and API destination: "Path parameters - optional" (comma-separated, one per `*` of the path; more values than `*` parts, or any value for a path without one, is an error), "Header parameters - optional" and "Query string parameters - optional" (name and value rows).
- **Execution role.** Event buses, API destinations, Step Functions, Kinesis, Firehose, ECS, CodeBuild, CodePipeline, Glue and Systems Manager need one. The others have a checkbox "Use execution role", off by default. The role is "Create and use a new service role" (name prefilled with `Amazon_EventBridge_Invoke_<4 characters>`) or "Use an existing service role". The new role trusts `events.amazonaws.com` and allows only this target. It is created when the rule is saved, before the rule.
- **Without a role** Playground does what the console does, because events for a target whose resource policy does not allow `events.amazonaws.com` are dropped. The text under the checkbox says which policy changes:
  - SQS and SNS: a statement in the access policy (Sid `AWSEvents_<rule>_<target id>`, with the bus name before the rule for custom buses, condition `aws:SourceArn` = rule ARN).
  - Lambda: `AddPermission` (`lambda:InvokeFunction`, principal `events.amazonaws.com`, `SourceArn` = rule ARN) with the same statement ID. Lambda statement IDs take only letters, digits, `-` and `_`, up to 100 characters, so an ID with other characters (a dot in a rule name) or a longer one is cleaned, cut and ends in `_<8 hex characters>` of a SHA-256 of the original. An existing statement with that ID counts as granted.
  - CloudWatch log groups: the account's Logs resource policy `TrustEventsToStoreLogEvents`, which allows `/aws/events/*` once and every other group by name. A group that doesn't exist is created.
- Expandable section "Additional settings", which opens by itself when one of its fields has an error:
  - "Configure target input", Select: "Matched event" (default), "Part of the matched event" (a JSON path), "Constant (JSON text)", "Input transformer" (two editors, "Input path" and "Template"; the template gets the Sandbox's check: each placeholder must be an input path or a reserved name, and the template must be JSON once each placeholder is replaced by null). A log group says that it takes only a JSON object with the fields "timestamp" and "message".
  - "Maximum age of event" (hours and minutes, 24 hours), "Retry attempts" (185), "Dead-letter queue (DLQ)": "None" or "Select an Amazon SQS queue as a DLQ". Playground adds a statement to the queue's access policy (Sid with `_dlq` at the end).
- Target IDs are generated by the API (`Target1`, `Target2`, ...) and kept when editing.
- When the targets can't be added after the rule was created, Playground removes the queue, topic and function policy statements it added for them.

### Step 4 - Configure tags - optional

- Container "Tags - optional" with the tag AttributeEditor from Create event bus.

### Step 5 - Review and create

- One Container per step, header "Step <n>: <step title>" with a normal "Edit" button that jumps to that step.
  - Step 1: KeyValuePairs "Name", "Description", "Event bus", "Rule type", "Status" ("Enabled" / "Disabled" indicator).
  - Step 2: read-only JSON "Event pattern", or "Schedule expression".
  - Step 3: table Target type | Target | ARN | Input | Role ("<name> (new)" for a role that will be created) | Dead-letter queue.
  - Step 4: table Key | Value, empty "No tags associated with this resource."
- "Create rule" creates the new execution roles, then calls `DescribeRule` (an existing name shows "Rule <name> already exists on event bus <bus>." under Name and returns to step 1, because `PutRule` would overwrite it), then `PutRule` (Name, Description, EventBusName, State, EventPattern or ScheduleExpression, Tags), then the access policy and function policy statements, then `PutTargets`. A Lambda target whose function does not exist fails at `AddPermission`, so the rule is created without targets and the red flash below shows.
- Success: go to the rule detail with a green flash "Rule <name> was created successfully."
- If `PutTargets` fails after `PutRule` succeeded: go to the rule detail with a red flash "Rule <name> was created, but its targets couldn't be added: <message>".

## Rule detail

Built without a capture.

- Title "Rule details | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Rules > <rule name>.
- Header h1 = rule name. Actions in the captured list order, all normal: "Delete", "Enable" / "Disable" (label follows the status), "Edit".
- Container "Details": KeyValuePairs, 3 columns: "Rule name", "Status" (indicator), "Type", "Description", "Event bus" (link to the bus detail), "Rule ARN" (copy).
- Tabs in order:
  - **Event pattern** (pattern rules): read-only JSON block, pretty-printed, copy button.
  - **Schedule** (schedule rules): KeyValuePairs "Schedule expression" (for example `rate(5 minutes)`).
  - **Targets**: table "Targets (<n>)", columns ID | Target type | Target (resource name, linked when Playground has its page) | Input | Role (link) | ARN (copy), no selection. Action "Edit" opens Edit rule at step 3. Under the table one expandable container per target, "Additional settings of <ID>", with the retry policy, the dead-letter queue, the input and the settings of its kind. Empty: bold "No targets", "This rule has no targets.", button "Edit". API: `ListTargetsByRule`.
  - **Tags**: same as the bus detail Tags tab.
- A rule that no longer exists shows an error alert "Rule <name> doesn't exist on event bus <bus>." with a link back to Rules.
- API: `DescribeRule`.

## Edit rule

Built without a capture.

- Title "Edit rule | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Rules > <rule name> > Edit rule.
- The Create rule wizard, prefilled. Name and Event bus are disabled. Rule type can change (`PutRule` replaces the whole rule). Opens at step 1, or step 3 from the Targets tab (query `?step=3`). Step 5 is titled "Review and update". Last button: primary "Update rule".
- Save: `DescribeRule` (so a deleted rule is not recreated), `PutRule` with the stored rule and the changes of the user on top (it replaces the whole rule: a left-out description or role is cleared and a left-out state becomes ENABLED), then `RemoveTargets` for removed IDs and `PutTargets` for new or changed targets, then `TagResource` / `UntagResource` for the tag changes. Targets are compared one by one, so a target added elsewhere stays. Target settings without a field stay. When a step fails, the rule, its targets and its tags return to what they were.
- Success: back to the rule detail with a green flash "Rule <name> was updated successfully."

## Archives and replays

Built without a capture.

- **Archives** (nav "Archives"): header "Archives" with a description, then tabs "Archives" and "Replays", kept in the URL. The Archives table has the columns Name (link) | Status | Source (link to the bus) | Retention period ("Indefinite" or "<n> days") | Events | Size | Creation time, with the actions "Start replay", "Edit", "Delete" and primary "Create archive". The Replays table has Name (link) | Status | Archive | Replay start time | Replay end time, with "Cancel" (only while the replay is starting or running) and primary "Start replay".
- **Create archive and Edit archive**: one form. Container "Archive detail": Name (disabled when editing), Description - optional, Source (the event bus, disabled when editing), Retention period ("Indefinite" or "Days" with a whole number from 1). Container "Encryption" with "Customize encryption settings (advanced)"; the key's policy must allow `events.amazonaws.com`. Container "Build event pattern": "All events" or "Events that match an event pattern" with a JSON editor. API: `CreateArchive`, `UpdateArchive`.
- **Archive details**: Delete, Edit and primary "Start replay". Container "Archive details" (name, ARN, description, source, status with its reason, retention period, events, size, KMS key, creation time), the event pattern ("Every event of the bus is archived." without one) and the replays of the archive.
- **Start new replay**: Name, Description - optional, Source archive, "Replay start time" and "End time" (date and time in UTC, the last hour by default). Container "Destination": the event bus of the archive (EventBridge allows no other) and "All rules" or "Specify rules" with a multiselect of the bus's rules, without the archive's own rule. A name that another replay has shows its error on the Name field. API: `StartReplay`.
- **Replay details**: "Cancel" while the replay is starting or running. Name, ARN, description, status, source archive, destination, rules (their names, linked to the rule pages), the event times replayed, the last replayed event, and the start and end of the replay. The page refreshes until the replay ends.
- Rules managed by AWS, such as the rule an archive adds to its bus, can't be deleted, enabled, disabled or edited: those buttons are disabled with the reason "Rules managed by an AWS service, such as the rule of an archive, can't be changed." A bus with an archive can't be deleted until the archive is.

## API destinations and connections

Built without a capture. Side nav section "Integration" with "API destinations" and "Connections", each its own page.

- **API destinations**: table Name (link) | Status | Invocation endpoint | HTTP method | Connection (link) | Creation time, with "Edit", "Delete" and primary "Create API destination".
- **Create API destination and Edit API destination**: Container "API destination detail": Name (disabled when editing), Description - optional, "API destination endpoint" (an https:// URL; each `*` in the path takes a path parameter of the target), "HTTP method" (POST, GET, HEAD, OPTIONS, PUT, PATCH, DELETE), "Invocation rate limit per second - optional" (1 to 300; EventBridge sets 300 when it is left empty). Container "Connection configuration": "Use an existing connection" with a select, or "Create a new connection" with the connection fields below, which Playground creates first. Primary button "Create API destination" ("Save changes" when editing). A rate limit emptied while editing is saved as 300. API: `CreateApiDestination`, `UpdateApiDestination`.
- **API destination details**: Delete and primary Edit. Name, ARN, description, status, invocation endpoint, HTTP method, rate limit, connection (link), creation and modification times.
- **Connections**: table Name (link) | Status | Authorization type | Creation time | Last authorized, with "Deauthorize" (only for an authorized connection), "Edit", "Delete" and primary "Create connection".
- **Create connection and Edit connection**: Container "Connection details": "Connection name" (disabled when editing), Description - optional. Container "Configure authorization": tiles "Basic (Username/Password)", "OAuth Client Credentials" and "API Key", then the fields of the type: "Username" and "Password"; "Authorization endpoint", "HTTP method" (GET, POST, PUT), "Client ID", "Client secret" and "OAuth Http Parameters - optional"; or "API key name" and "Value". Then "Invocation Http Parameters - optional": rows of Parameter ("Header", "Query string", "Body field"), Key, Value and "Value is secret". Container "Encryption" with "Customize encryption settings (advanced)". Primary button "Create connection" ("Save changes" when editing). API: `CreateConnection`, `UpdateConnection`.
- EventBridge returns no secret value, so Edit connection starts with the secret fields empty (placeholder "Unchanged") and an info alert: "EventBridge does not return secret values. To change the authorization or the parameters, enter every secret value again." When nothing in the authorization or the parameters changed, only the description and the key are sent; otherwise every secret is required again ("Enter the value again: EventBridge does not return it."). The authorization and its parameters replace the stored ones as a whole, so they are compared as one.
- **Connection details**: Delete, Deauthorize and primary Edit. Container "Connection details" (name, ARN, description, status with its reason, authorization type, the Secrets Manager secret (link), KMS key, creation, modification and last authorization times). Container "Authorization" with the type's fields and tables of the OAuth and invocation parameters (Parameter | Key | Value, where a secret value reads "Secret"). Table "API destinations" of the destinations that use the connection.
- **Deauthorize**: typed confirmation "confirm", text "EventBridge removes the authorization and the parameters of this connection. Its API destinations can no longer send requests until you edit the connection and enter the authorization again." API: `DeauthorizeConnection`.
- The pages refresh every second while a connection is authorizing, deauthorizing or being deleted.

## Sandbox

Built without a capture. Side nav section "Developer resources" with "Sandbox". Header "Sandbox", description "Try event patterns and input transformers on a sample event before you use them in a rule.", then tabs "Event pattern" and "Input transformer" (kept in the URL query as `tab=input-transformer`). Both tabs share the sample event, which starts as an EC2 instance state-change event.

- **Event pattern**: the containers of step 2 of Create rule (sample event, creation method, event pattern and "Test pattern"), starting with the pattern `{"source": ["aws.ec2"], "detail-type": ["EC2 Instance State-change Notification"]}`.
- **Input transformer**: Container "Sample event" with the JSON editor. Container "Target input transformer": "Input path" (a JSON object of names and JSON paths) and "Template" (description "JSON, or text in quotes. Also available: <aws.events.event>, <aws.events.event.json>, <aws.events.rule-name>, <aws.events.rule-arn> and <aws.events.event.ingestion-time>."), then "Generate output" and a read-only "Output" with a copy button. The output is worked out in the browser, by the emulator's rules: a placeholder outside quotes takes the value as JSON, inside quotes its text; a path that misses gives an empty value. The rule name is "example-rule". Errors (alert "Invalid template"): "The template uses <name>, which is not an input path." and "The template must be JSON once each placeholder is replaced by null: an object, or text in quotes."

## Schema registry

Built without a capture. Side nav section "Schema registry" with "Schemas".

- **Schemas**: header "Schemas" with a description, then tabs "AWS event schema registry" and "Custom schema registry". The open tab (`tab=custom`) and the custom registry (`registry=<name>`) are kept in the URL query.
  - "AWS event schema registry": table "AWS event schemas" of the read-only `aws.events` registry: Schema name (link) | Versions | Last modified, with the name filter and "Search by keyword" (on Enter; a cleared box shows the whole list again). API: `ListSchemas` and `SearchSchemas`, every page.
  - "Custom schema registry": Container "Custom schema registry" with "Edit registry", "Delete registry" (disabled while the registry holds schemas: "Delete the schemas of this registry first.") and "Create registry", a "Registry" select of the account's own registries (the first is shown until one is picked) and the registry's name, ARN, description and tags. Below it the table "Schemas" of the registry, with the same name filter and keyword search, "Delete" and primary "Create schema". API: `ListRegistries`, `DescribeRegistry`.
  - "Create registry" and "Edit registry" are dialogs: "Registry name" (create only), "Description - optional" and "Tags - optional". API: `CreateRegistry`, `UpdateRegistry`, `TagResource`, `UntagResource`.
- **Create schema**: Container "Schema details": "Schema name", "Description - optional", "Schema registry" (the account's own registries). Container "Schema definition": "Schema type" ("OpenAPI 3.0", "JSON Schema Draft 4"), "Start from" ("Template" or "Discover from an event") and the "Schema" JSON editor. "Discover from an event" adds an "Example event" editor and a "Discover schema" button that replaces the schema with the one EventBridge infers. An untouched template follows the schema type. Primary button "Create schema". API: `CreateSchema`, `GetDiscoveredSchema`.
- **Edit schema**: "Description - optional", the schema type and the definition, with the info alert "A changed definition is saved as version N. A changed description alone keeps the current version." A new definition is refused when the schema got another version since. API: `UpdateSchema`.
- **Schema details**: one version, the latest unless `version=<n>` names one. A version that doesn't exist gives "Schema version not found" with "Version <n> of the schema <name> doesn't exist." and a link to the latest version. Header buttons: "Export" (AWS event schemas only), "Delete version" (disabled for the last version: "A schema keeps at least one version. Delete the schema instead."), "Delete schema", "Edit" (custom registries only) and primary "Download code bindings". Container "Schema details" with a "Version" select in its header: schema name, registry (link), ARN, description, schema type, version, version created, last modified, version count. Tabs "Schema definition" (the formatted JSON with a copy button) and "Tags" (custom registries only). API: `DescribeSchema`, `ListSchemaVersions`, `DeleteSchemaVersion`, `DeleteSchema`.
- **Download code bindings**: a dialog with "Code binding language" ("Java 8+", "Python 3.6+", "TypeScript 3+", "Go 1+"). "Generate" asks EventBridge for the code of the shown version; once it is ready, "Download" saves `<schema>-<language>.zip`. API: `PutCodeBinding`, `DescribeCodeBinding`, `GetCodeBindingSource`.
- **Export schema**: a dialog with the version as JSON Schema Draft 4 and a copy button. API: `ExportSchema`.

## Pipes

Built without a capture, except the menu and the page title.

- Title "Pipes | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Pipes.
- Full-page table, single selection, header "Pipes (<n>)". Actions: refresh, "Start" or "Stop" (follows the selected pipe, disabled while it changes state and in a failed state that a start can't fix, with the reason), "Edit", "Delete", primary "Create pipe".
- Columns: Pipe name (link) | Status | Source (type and resource name) | Enrichment | Target | Last modified. The table refreshes every second while a pipe is being created, updated, started, stopped or deleted.

### Create pipe and Edit pipe

Wizard with six steps: "Specify source", "Filtering" (optional), "Enrichment" (optional), "Select target", "Pipe settings", "Review and create pipe" ("Review and save pipe" on edit). The name, the source and the starting position can't change on edit.

- **Specify source.** Pipe name, Description - optional. Source: SQS queue, Kinesis data stream or DynamoDB stream. Streams ask for the starting position: Latest, Trim horizon, and At timestamp (Kinesis only, in UTC). "Additional settings": batch size and batch window, and for streams the maximum age of a record, retry attempts, concurrent batches per shard, "Split batch on error" and a dead-letter queue.
- **Filtering.** Up to five event patterns in JSON editors. A record passes when one of them matches.
- **Enrichment.** None, Lambda function or Step Functions state machine, with an input template.
- **Select target.** SQS queue, SNS topic, Lambda function, Step Functions state machine, EventBridge event bus or Kinesis data stream. FIFO queues ask for a message group ID and an optional deduplication ID, streams for a partition key, event buses for a detail type and a source, functions and state machines for the invocation type. Below, the input template. A batch size that the target doesn't take is an error here.
- **Pipe settings.** "Start the pipe when it is created", the execution role ("Create and use a new service role" or "Use an existing service role"), "Customize encryption settings (advanced)" with a KMS key, the log level with a CloudWatch log group and "Include execution data", and tags (create only). The new role trusts `pipes.amazonaws.com` and allows only what this pipe uses. When the create fails after the role was made, Playground deletes the role, so the next try makes it for the current target. A taken pipe name shows on the Name field of the first step.
- **Review.** One container per step with an "Edit" button.

### Pipe details

- Header actions "Stop" or "Start" (disabled as in the list), "Edit", "Delete". Container "Pipe detail" with the status and its reason, then tabs Source, Filtering, Enrichment, Target, Settings, Tags.

## Schedules

Built without a capture, except the menu and the page title.

- Title "Schedules | Amazon EventBridge | <region>". Breadcrumbs: Amazon EventBridge > Schedules.
- Full-page table, single selection, header "Schedules (<n>)". Actions: refresh, "Disable" or "Enable" (follows the selected schedule), "Edit", "Delete", primary "Create schedule".
- Text filter and a schedule group select ("All schedule groups" first). Columns: Schedule name (link) | Schedule group (link) | Status | Target (type and resource name) | Last modified.
- The list has no schedule expression column: `ListSchedules` does not return it.

### Create schedule and Edit schedule

Wizard with four steps: "Specify schedule detail", "Select target", "Settings", "Review and create schedule" ("Review and save schedule" on edit). The name and the group can't change on edit.

- **Specify schedule detail.** Schedule name, Description - optional, Schedule group. Occurrence tiles "One-time schedule" and "Recurring schedule". Time zone (defaults to the browser's). One-time: date and time. Recurring: "Cron-based schedule" (six fields, each checked against its range, for example "Hours takes values from 0 to 23.") or "Rate-based schedule" (value and unit), with the resulting expression below. Flexible time window: must be chosen, "Off" or 5 minutes to 4 hours. Container "Timeframe" (recurring only): start and end date and time, optional.
- **Select target.** Target API: SQS queue, SNS topic, Lambda function, EventBridge event bus, Step Functions state machine, Kinesis data stream, ECS task, or any other API ("Universal target", a service and an API action). The console has a Firehose stream too. Playground leaves it out, because the emulator sends nothing to it; a schedule that has one keeps it, and the form and the Target tab say that nothing arrives there. Each shows its own fields: the message group ID of a FIFO queue, the partition key of a stream, the source and detail type of an event, the cluster, task definition and network of a task. Below, the message body, payload or input, with the Scheduler context attributes named in the description.
- **Settings.** Schedule state, "Delete the schedule after its completion", retry policy (maximum age of event, retry attempts), dead-letter queue, "Customize encryption settings (advanced)" with a KMS key, and the execution role: "Create and use a new service role" or "Use an existing service role". The new role trusts `scheduler.amazonaws.com` and allows only the target and the dead-letter queue of the schedule. When the create fails after the role was made, Playground deletes the role, so the next try makes it for the current target. A taken schedule name shows on the Name field of the first step. The KMS key can be a key or alias ARN, an alias name or a key ID; Playground sends the last two as ARNs.
- **Review.** One container per step with an "Edit" button.

### Schedule details

- Header actions "Disable" or "Enable", "Edit", "Delete". Container "Schedule detail", then tabs Schedule, Target, Retry policy, Dead-letter queue, Encryption.

## Schedule groups

Built without a capture.

- Table "Schedule groups (<n>)" with "Delete" and primary "Create schedule group". The default group can't be deleted. Deleting a group deletes its schedules, which the dialog says.
- "Create schedule group": name and tags. EventBridge Scheduler refuses a tag without a value, so the form and "Manage tags" ask for one ("Enter a value. Every tag of a schedule group needs one."). The name error says whether it is empty, too long or has characters other than letters, numbers, ".", "-" and "_". A taken name shows on the Name field. Details page: container "Schedule group detail", tabs "Schedules" (the same table, limited to the group; "Create schedule" preselects it) and "Tags".

## Delete confirmations

Built without a capture. Modals, not pages.

- **Delete event bus**: header "Delete event bus". Text "Delete event bus <name>? This action can't be undone." FormField `To confirm deletion, type "delete".`, input placeholder "delete". Footer: link "Cancel", primary "Delete", disabled until the input equals "delete".
  - When the bus still has rules: warning alert "This event bus has <n> rules. Delete its rules before you delete the event bus." with a link to the Rules tab, and "Delete" stays disabled.
  - API: `ListRules` (count), `DeleteEventBus`. Never offered for "default".
- **Delete rules** (one or more, from the list or the detail): header "Delete rule" or "Delete <n> rules". Text lists the selected rule names, then "This action can't be undone." Same typed field and footer.
  - API: per rule, `ListTargetsByRule` and `RemoveTargets` (all target IDs), then `DeleteRule`.
  - Failures per rule are listed in a red flash; the others still go through.
- Success: back to the list (or stay on the list) with a green flash "Event bus <name> was deleted." / "<n> rules were deleted."

## Emulator behaviour

Probed on 2026-11-14 against emulator v1.0.364. No EventBridge operation Playground uses returned 501.

- **Descriptions (release 1.0.1407):** the description of an archive, a replay, a connection, an API destination and a pipe can't hold a line break ("Member must satisfy regular expression pattern: .*"), so their forms refuse one. The description of a bus, a rule, a schedule, a registry and a schema can.

- **Lambda targets (probed 2026-12-08 on 1.0.1111):** PutEvents reaches a Lambda target only when the function's resource-based policy allows `events.amazonaws.com` with `AWS:SourceArn` set to the rule ARN. Without that statement nothing is delivered and nothing reports an error. With it, the function runs about 300 ms after `PutEvents`, on the default bus and on custom buses alike. The function's output reaches its log group `/aws/lambda/<name>` only when its execution role allows `logs:CreateLogGroup`, `logs:CreateLogStream` and `logs:PutLogEvents`.
- `AddPermission` statement IDs must match `[a-zA-Z0-9-_]+` (no dots, colons or slashes) and be at most 100 characters; a second statement with the same ID fails with `ResourceConflictException`.
- `ListEventBuses` always lists "default"; it has no `CreationTime`, `Description` or `Policy`. Custom buses carry `CreationTime` and `LastModifiedTime`.
- `CreateEventBus` on an existing name (also "default"): `ResourceAlreadyExistsException`. Names starting with "aws." are rejected.
- `DeleteEventBus`: "default" gives `ValidationException` "Cannot delete event bus default."; a bus with rules gives `ValidationException` "EventBus can't be deleted since it has rules."; a missing bus is deleted silently.
- **Bus settings.** A bus key whose policy doesn't allow `events.amazonaws.com` gives `AccessDeniedException`, an unknown alias `ValidationException`. A dead-letter queue that doesn't exist is accepted. `PutEvents` on a bus whose key is disabled answers `KMSEncryptionException` for each entry.
  - `UpdateEventBus` keeps every setting that is left out, so Playground sends empty values to clear them. `LogConfig` needs both `Level` and `IncludeDetail`.
  - The log records (`EVENT_INGEST_SUCCESS` at the level Info, `INVOCATION_FAILURE` at Error) reach a log group only through a CloudWatch Logs delivery from the bus, with the log type `INFO_LOGS` or `ERROR_LOGS`.
  - `PutPermission` stores any JSON object as the policy.
- **Archives and replays.** An archive adds the managed rule `Events-Archive-<name>` to its bus, which `DeleteRule` and `DisableRule` refuse (`ManagedRuleException`), so the bus can't be deleted until the archive is. Event count and size follow the archived events.
  - A replay goes from `STARTING` to `RUNNING` to `COMPLETED` within seconds; the events carry `replay-name`, and the archive's own rule ignores them. `CancelReplay` works while the replay is starting or running, then it ends `CANCELLED`. A replay to another bus gives `ValidationException` "Cross event bus replay is not permitted." A taken replay name gives `ResourceAlreadyExistsException` with HTTP status 400.
  - `UpdateArchive` keeps what is left out, so Playground sends empty values (and retention 0) to clear them.
- `PutRule` is an upsert that replaces the whole rule; tags given on an update are ignored. `ScheduleExpression` on a custom bus: `ValidationException` "ScheduleExpression is supported only on the default event bus." `rate(1 minutes)` is invalid (singular unit needed); the cron "?" rule is enforced; `{}` as pattern is invalid ("must name at least one field").
- `DescribeRule` returns Name, Arn, EventPattern or ScheduleExpression, State, Description (only when set), EventBusName and CreatedBy; no RoleArn or ManagedBy.
- `DeleteRule` with targets: `ValidationException` "Rule can't be deleted since it has targets." A missing rule is deleted silently.
- **Rule targets.** Rules also reach Step Functions, Kinesis, Firehose, ECS, CodeBuild, CodePipeline, Glue, Systems Manager Automation, API Gateway and CloudWatch log groups. Targets of other services (Batch, Redshift, SageMaker) are accepted and never called.
  - A target with a role is reached as that role, so the role needs the permission. For SQS, SNS, Lambda and log groups either the role or the resource policy can allow it, and an explicit deny wins.
  - Constant input, input paths and input transformers work, with the reserved names `<aws.events.event>`, `<aws.events.event.json>`, `<aws.events.rule-arn>`, `<aws.events.rule-name>` and `<aws.events.event.ingestion-time>`.
  - An event that can't be delivered reaches the dead-letter queue only when the queue's policy allows `events.amazonaws.com`. The message attributes are ERROR_CODE, ERROR_MESSAGE, RULE_ARN and TARGET_ARN.
  - ECS checks `ecs:RunTask` on the revision that it runs. A target can name a task definition without a revision (the latest one), so a role that Playground creates then allows every revision of the family; the ARN without a revision alone is not enough since release 1.0.1407.
  - A Glue workflow starts only when it has a trigger of the type EVENT. Without one the error is NO_RESOURCE.
- `PutTargets`: a FIFO queue without `SqsParameters.MessageGroupId` and a bus target without `RoleArn` are rejected; Lambda ARNs are accepted without the function existing. `ListTargetsByRule` pages with `NextToken`. The number of path parameters is not compared with the `*` parts of the path.
- Delivery: events reach SQS and SNS targets only when the queue or topic policy allows `events.amazonaws.com` (an `aws:SourceArn` condition is honoured). Disabled rules and non-matching events deliver nothing. Bus-to-bus forwarding works with a role that does not exist.
- `PutEvents`: a malformed or non-object detail gives `MalformedDetail`, an "aws." source gives `NotAuthorizedForSourceException`, more than 10 entries is a `ValidationException`. An entry for a bus that does not exist still gets an event ID.
- `TestEventPattern` needs the full envelope (`version` is optional); an invalid `time` gives "Parameter Event is not valid. Reason: Invalid time."; the account is not compared.
- **Scheduler.** Schedules run and deliver to SQS, SNS, Lambda, EventBridge, Step Functions, Kinesis and ECS. A Firehose stream is accepted as a target, but gets nothing: the emulator doesn't call it, not even as a universal target, and the event doesn't reach the dead-letter queue. A schedule whose role lacks the permission for its target delivers nothing and reports nothing, and the dead-letter queue also needs the role's permission. A schedule in the past is accepted. `CreateSchedule` and `ListSchedules` answer 404 for an unknown group. A role that doesn't trust Scheduler gives `ValidationException` "The execution role you provide must allow AWS EventBridge Scheduler to assume the role." `UpdateSchedule` replaces every setting, so Playground reads the schedule first and keeps the target settings it has no field for. `KmsKeyArn` takes a key ARN or an alias ARN; `alias/<name>` and a bare key ID fail its ARN pattern, and an alias that doesn't exist is refused with "Unable to access the KMS key".
- **API destinations and connections.** Requests reach only endpoints that the emulator serves itself, such as a Lambda function URL; other hosts get nothing and nothing reports it. A public function URL needs both the `lambda:InvokeFunctionUrl` statement and a `lambda:InvokeFunction` statement with `InvokedViaFunctionUrl`.
  - API key, Basic and OAuth connections all work: the request carries the key header, `Authorization: Basic ...` or `Authorization: Bearer <token>`, and the invocation parameters. An OAuth connection is authorized only when its authorization endpoint is served by the emulator; otherwise it becomes `DEAUTHORIZED` with "Could not connect to the specified endpoint." The target's path parameters, headers and query strings are added to each request.
  - Secrets are kept in a Secrets Manager secret named `events!connection/<name>/<id>`. `DescribeConnection` returns no secret value, and an `UpdateConnection` that sends authorization parameters without their secrets drops them, so Playground sends the authorization only when it changed. An update without `AuthParameters` keeps them.
  - `DeauthorizeConnection` empties the authorization (`DEAUTHORIZING`, then `DEAUTHORIZED`). `DeleteConnection` answers `DELETING` and works while API destinations use the connection.
  - A connection's KMS key is not checked for permissions; an unknown alias gives `ValidationException`. Private APIs (`InvocationConnectivityParameters`) are accepted only with OAuth.
  - `UpdateApiDestination` keeps a rate limit that is left out and refuses 0. A destination created without one reports 300.
  - A rule delivers to an API destination even without a role. Pipes accept an API destination target but never call it.
- **Pipes.** Pipes run with SQS, Kinesis and DynamoDB stream sources, and deliver to SQS, SNS, Lambda, Step Functions, Kinesis and event buses. Since release 1.0.1407 they also deliver to CloudWatch Logs log groups and submit Batch jobs; the wizard has no form for these two. Targets of other types (API Gateway, API destinations, ECS, Firehose) are accepted and the pipe says `RUNNING`, but they are never called, so the wizard doesn't offer them. Only Lambda functions and express state machines work as an enrichment; what they return replaces the batch.
  - Without an input template the target receives the whole source record as JSON, not only its body.
  - A pipe whose source doesn't exist becomes `CREATE_FAILED` with a reason. A role that lacks a permission delivers nothing and reports nothing.
  - A batch size over the target's limit (10 for queues and event buses) gives `ValidationException`. A second start or stop during a change gives `ConflictException`.
  - `UpdatePipe` keeps a setting that is left out, so Playground sends empty values to clear them. Since release 1.0.1502 it replaces the parameters of the source as a whole, as AWS does, so "Split batch on error" can be turned off again.
  - Logs reach only a CloudWatch log group that exists and that the role may write to. An S3 log destination gets one gzipped object per execution under `<prefix>/AWSLogs/<account>/PipesLogs/<region>/<pipe>/` since release 1.0.1407. A Firehose log destination receives nothing.
- `DeleteScheduleGroup` puts the group in `DELETING` and removes its schedules shortly after.
- **Schema registry.** The `aws.events` registry holds the schemas of AWS events (about 1,800, in pages of 100). Its schemas have no ARN, and every write to it answers `ForbiddenException` "Registry aws.events is an AWS-managed registry".
  - `DeleteRegistry` on a registry that holds schemas gives `ConflictException` "The registry you tried to delete is not empty."
  - `CreateSchema` checks only that the content is JSON, not that it is a valid OpenAPI or JSON Schema document. `UpdateSchema` with content makes a new version; with only a description it changes the description of the latest version. `DeleteSchemaVersion` on the last version gives `ConflictException` "Cannot delete all versions of a Schema."
  - `ExportSchema` works only for AWS event schemas and only as `JSONSchemaDraft4`; other schemas give `ForbiddenException` "You cannot export non discovered or non aws managed schemas."
  - `PutCodeBinding` answers `CREATE_IN_PROGRESS` and the code is ready within a second; a second call answers `CREATE_COMPLETE`. `GetCodeBindingSource` returns a zip file, and not found before the code is generated.
  - `SearchSchemas` searches any registry. It matches the schema name, part of it and words of the content, but not the description. A new or changed schema is found a few seconds later. In `aws.events` a common word gives pages of 100.
  - `DescribeSchema` with a version that doesn't exist gives `NotFoundException` "Schema with name <name> and version <n> does not exist."

  - Discoverers can be created, started, stopped and deleted, but no schema is ever discovered: the `discovered-schemas` registry never appears.
- **Partner event sources and global endpoints** (left out). `ListEventSources` is empty and `CreatePartnerEventSource` answers "Caller is not whitelisted for the event source partner namespace". `CreateEndpoint` needs an existing Route 53 health check ("A health check with ARN ... does not exist"), a secondary Region other than `us-east-1` and, with replication on, a role. The endpoint is `ACTIVE` after about a second, its URL is the emulator endpoint, and `PutEvents` with its `EndpointId` reaches the primary bus. The buses are not checked.
- **Input transformers** (probed through a rule with an SQS target). A placeholder outside quotes takes the value as JSON (`"i-123"`, `3`, `{"a":"b"}`, `[1,"two"]`, `true`, `null`), inside quotes its text (`i-123`, `3`, `null`). A path that misses gives `""` outside quotes and nothing inside. `<aws.events.event>` is the event without its detail and `<aws.events.event.json>` the whole event. `PutTargets` refuses a placeholder that is not an input path ("contains invalid placeholder") and a template that is not JSON once each placeholder is replaced by null. An object inside quotes and a bare `<name>` template are accepted but nothing is delivered.

## Left out of Playground

- Partner event sources, Global endpoints, Learn, Quick starts.
- Schema discovery on an event bus ("Start discovery"), and the "Discovered schema registry" tab: the emulator discovers no schemas.
- Connections to private APIs through VPC Lattice resource configurations.
- In step 2 of Create rule: the "Event source" choice (partner and other events) and sample events of EventBridge partners. The pattern form matches AWS services only.
- Cross-account targets, and the target types the emulator never calls (such as Batch, Redshift and SageMaker). AppSync, Run Command and OpsItem targets are kept when a rule that has them is edited.
- Event bus log delivery to S3 and Firehose.
- "CloudFormation Template" export, the "New" / "Updated" badges, and next-trigger-date previews for schedules.
- Pipes: Amazon MQ, Amazon MSK and self-managed Kafka sources, CloudWatch Logs and Batch targets, the target types the emulator never calls, and S3 and Firehose log destinations.
- Scheduler: the target parameters of a Step Functions execution name, SageMaker pipelines and the ECS placement, capacity provider and tag settings. A schedule that has them keeps them when it is edited.

## Captures still needed

For a later fidelity pass, saved console pages with the side nav expanded:

1. Event buses list (`#/eventbuses`) and the Default event bus page (`#/eventbus/default`).
2. Create event bus.
3. Event bus detail, every tab.
4. Rules list (`#/rules`) with the event bus selector, the "Any status" options open, and an empty bus.
5. Create rule wizard: every step for both rule types, the "Test pattern" result, and Review and create.
6. Rule detail for an event pattern rule and a schedule rule, and Edit rule.
7. Send events, before and after sending.
8. Delete event bus and Delete rule dialogs.
