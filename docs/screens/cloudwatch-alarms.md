# CloudWatch alarms screen specs

The alarms part of CloudWatch: the alarms list with its Mute rules tab, Create alarm (and editing a metric alarm in the same wizard), Create composite alarm, the alarm page and the mute rule pages. The rest of CloudWatch is in [cloudwatch.md](cloudwatch.md), including the Select metric dialog the wizard opens. Labels from the saved console pages of 2026-11-14 (captures 02, 03, 04 and 11) are verbatim. Everything else was built without a capture from console conventions and the CloudWatch alarm APIs, and is marked so.

Code: `apps/web/src/services/cloudwatch/alarms/` and `apps/api/src/services/cloudwatch/alarms/`.

## Alarms list (capture 02)

- Breadcrumbs: CloudWatch > Alarms. Tabs "Alarms" (selected) and "Mute rules"; the open tab is in the URL (`?tab=mute-rules`).
- Header h1 "Alarms" with counter "(0)". Actions in order: refresh icon, "Clear selection" (disabled, reason "This action requires an alarm selection."), "Create composite alarm", "Actions" (disabled until a selection, same reason), primary "Create alarm". "Create composite alarm" (convention) opens Create composite alarm with the selected alarms as its first conditions.
- Filter placeholder and aria-label "Filter alarms" (Playground: name substring, case-insensitive). Select "Quick filters" (aria-label "Quick filters for alarms"); Playground options (convention): "All alarms", "In alarm", "OK", "Insufficient data", kept in the `state` URL parameter. Pagination, "Preferences".
- Table aria-label "Alarms list view table", checkbox selection. Console columns: Name | State | Actions | Actions muted | Last state update (UTC) | Conditions. Playground adds "Type" after Name.
  - Name links to the alarm page. State (convention): "In alarm" (warning icon), "OK" (success), "Insufficient data" (in-progress), the icons of the side nav counters.
  - Type (convention): "Metric alarm", "Composite alarm" or "Log alarm".
  - Actions (convention): "No actions", "Actions enabled" or "Actions disabled".
  - Actions muted (convention): "Muted by <rule>, <rule>" while an active mute rule targets the alarm, else "-".
  - Last state update (UTC): "2026-11-15 08:29:02".
  - Conditions (convention): "Latency > 10 for 1 datapoints within 5 minutes" (metric name, operator symbol, threshold, datapoints to alarm, period times evaluation periods); a composite alarm shows its rule; a log alarm "count(*) > 1 for 1 out of 2 query results" (aggregation, operator symbol, threshold, query results to alarm out of the results evaluated).
- Actions menu (convention): "Delete", "Enable actions", "Disable actions". Delete opens "Delete alarm"/"Delete alarms" with "Are you sure you want to delete the following alarm(s)?", a bullet list, "Cancel" and "Delete". Composite alarms are deleted first, one at a time, and an alarm a deleted composite alarm used is tried again, so a composite alarm and its alarms go in one confirmation. Success: "Successfully deleted alarm <name>." / "Successfully deleted <n> alarms." / "Actions disabled for <names>." An alarm that another composite alarm still uses fails with "The alarm <name> can't be deleted while a composite alarm's rule uses it. Remove it from the rule or delete the composite alarm first."
- Empty (convention): "No alarms", "You have not created any alarms." (or "No alarms are in the <state> state."), button "Create alarm".

### Mute rules tab (built without a capture)

- Container table "Mute rules" with counter, description "Mute rules hold back the actions of alarms on a schedule, for example during maintenance. The alarms still change state." Actions: refresh, "Delete" (single selection), primary "Create mute rule".
- Columns: Name (link to the mute rule page) | Status ("Active", "Scheduled", "Expired") | Schedule type ("Recurring", "One time") | Expire date (UTC) | Last updated (UTC).
- Delete opens the shared delete dialog (type "delete" to confirm). Success: "Mute rule <name> was deleted."
- Empty: "No mute rules", "Create a mute rule to silence alarm actions on a schedule.", button "Create mute rule".

## Create alarm (captures 03, 04, 11)

- Breadcrumbs: CloudWatch > Alarms > Create alarm. Wizard steps "Step 1 Specify metric and conditions", "Step 2 Configure actions", "Step 3 Add alarm details", "Step 4 Preview and create". Footer "Cancel", "Previous", primary "Next"; the last step's primary is "Create alarm" (convention).
- Step 1, h1 "Specify metric and conditions":
  - Container "Data source", description "Select the type of data to monitor", tiles "Metrics" / "Monitor CloudWatch metrics", "Logs" / "Monitor CloudWatch log queries", "Alarms" / "Combine multiple alarms". Playground shows "Metrics" only (in a three-column row, as wide as in the console); composite alarms have their own page.
  - Container "Type", description "Choose the metric type for this alarm.", tiles "Classic" / "Use the standard CloudWatch metric selection experience." and "PromQL" / "Use PromQL queries to define the metric for this alarm." Playground shows "Classic" only (PromQL alarms are not evaluated by the emulator).
  - Container "Metric" with a primary "Select metric" button. Nothing else shows until a metric is picked.
  - After picking (capture 11): header action "Edit" (aria-label "Edit metric"); a "Preview" graph with the time range, "UTC timezone", the text "This alarm will trigger when the blue line goes above the red line for 1 datapoints within 5 minutes." (the verb follows the condition, convention for the others: "goes above or is equal to", "goes below or is equal to", "goes below") and a chart aria-label "Alarm metric preview chart" with the red threshold line; beside it read-only "Namespace", "Metric name", one field per dimension (label = dimension name, value = its value), "Statistic" (autosuggest: Average, Sum, Minimum, Maximum, SampleCount, p99, p95, p90, p50, p10, or a typed percentile) and "Period" (select, "5 minutes"; Playground options 10 seconds, 20 seconds, 30 seconds, 1 minute, 5 minutes, 15 minutes, 1 hour, 6 hours, 1 day).
  - Container "Conditions": "Threshold type" tiles "Static" / "Use a value as a threshold" (Playground) and "Anomaly detection" / "Use a band as a threshold" (left out). "Whenever <metric name> is..." with description "Define the alarm condition.": tiles "Greater" / "> threshold", "Greater/Equal" / ">= threshold", "Lower/Equal" / "<= threshold", "Lower" / "< threshold". "than..." with description "Define the threshold value.", input placeholder "10000", constraint "Must be a number.".
  - Expandable "Additional configuration" (expanded): "Datapoints to alarm", description "Define the number of datapoints within the evaluation period that must be breaching to cause the alarm to go to ALARM state.", inputs [1] "out of" [1]; "Missing data treatment", description "How to treat missing data when evaluating the alarm.", select "Treat missing data as missing". Other options (convention): "Treat missing data as good (not breaching threshold)", "Treat missing data as bad (breaching threshold)", "Treat missing data as ignore (maintain the alarm state)". "Evaluation window" and "Enable warm-up treatment" are left out.
  - Errors (convention): "Select a metric.", "Enter a statistic such as Average, Sum or p90.", "Must be a number.", "Enter whole numbers of 1 or more.", "Datapoints to alarm must be less than or equal to the evaluation period."
- Step 2 "Configure actions" (built without a capture): one container per action type, each with rows of "Alarm state trigger" ("In alarm", "OK", "Insufficient data"), the target and "Remove", and an add button. Up to 5 actions per state across all types ("An alarm can have at most 5 actions for each state.").
  - "Notification", description "Send a notification to an SNS topic when the alarm changes state.": "Send a notification to the following SNS topic" (existing topics from Playground's SNS, placeholder "Select an existing SNS topic"), "Add notification". Empty: "No notifications."
  - "Lambda action", description "Invoke a Lambda function when the alarm changes state. Playground lets the alarm invoke the function by adding a statement to its resource-based policy.": "Function" (the shared Lambda function picker), "Add Lambda action".
  - "Auto Scaling action", description "Run an EC2 Auto Scaling policy when the alarm changes state.": a scaling policy select (placeholder "Select a scaling policy", each option with "Auto Scaling group <group>"), "Add Auto Scaling action". No policies: "No scaling policies. Add a dynamic scaling policy to an Auto Scaling group first."
  - "EC2 action", description "Stop, terminate, reboot or recover the instance this alarm watches.": "Take the following action" ("Recover this instance", "Stop this instance", "Terminate this instance", "Reboot this instance"), "Add EC2 action". Shown only when the metric has an `InstanceId` dimension ("EC2 actions need a metric with an InstanceId dimension.").
  - "Systems Manager action", description "Create an OpsItem in Systems Manager OpsCenter when the alarm changes state.": "Severity" ("1 - Critical", "2 - High", "3 - Medium", "4 - Low") and "Category - optional" ("No category", Availability, Cost, Performance, Recovery, Security), "Add Systems Manager action".
  - Actions the wizard cannot edit (an Incident Manager response plan, anything else) are kept: an info alert "This alarm has <n> more action(s) that Playground can't edit, such as Incident Manager response plans. Saving keeps them."
  - Errors: "Select an SNS topic.", "Choose a Lambda function.", "Select a scaling policy."
- Step 3 "Add alarm details" (built without a capture): container "Name and description", "Alarm name" (constraint "Up to 255 characters. The name cannot be changed later."), "Alarm description - optional" (textarea, "Up to 1024 characters."). Container "Tags" with the shared tag editor (up to 50 tags). A name the alarm list already has: "An alarm named <name> already exists. Enter another name." on the field.
- Step 4 "Preview and create" (built without a capture): one container per step titled "Step 1: Specify metric and conditions" and so on, each with "Edit", listing the settings; actions read "When In alarm" / "Send a notification to <topic>", or "<type>: <target>" ("Lambda action: on-alarm", "Systems Manager action: Create an OpsItem with severity 2 and category Performance"). Tags are listed on create.
- On success Playground returns to the alarm list with "Successfully created alarm <name>." A name that was taken meanwhile comes back as the same error on the name field, and the wizard returns to step 3. If the put fails after Playground added a Lambda policy statement, the statement is removed again.

### Edit (built without a capture)

- The alarm page's "Edit" opens the same wizard at `/cloudwatch/alarms/<name>/edit` with every setting filled in. Breadcrumbs: CloudWatch > Alarms > `<name>` > Edit; title "Edit <name>".
- "Alarm name" is disabled ("The name of an alarm cannot be changed."); the Tags container is not shown (tags are edited on the alarm page). Clearing the description removes it. The last step's primary is "Update alarm"; success returns to the alarm page with "Successfully updated alarm <name>."
- Alarms on metric math (not created by Playground) cannot be edited: the wizard edits a single metric.

## Create composite alarm (built without a capture)

- Breadcrumbs: CloudWatch > Alarms > Create composite alarm, at `/cloudwatch/alarms/create-composite` (`?alarm=<name>` once per pre-selected alarm). Header h1 "Create composite alarm". Footer "Cancel" and primary "Create composite alarm".
- Container "Conditions", description "The composite alarm goes into ALARM when its rule is true. The rule names other alarms and their states." A segmented control "Rule builder" / "Rule editor":
  - Rule builder: "The composite alarm is in alarm when" ("Any condition (OR)" / "All conditions (AND)", aria-label "Combine conditions"), then condition rows of "Alarm" (any alarm, placeholder "Choose an alarm"), "Condition" ("is" / "is not") and "State" ("In alarm", "OK", "Insufficient data"), "Add condition", "Remove".
  - Rule editor: textarea "Rule" (aria-label "Alarm rule"), description "Use ALARM("name"), OK("name") and INSUFFICIENT_DATA("name") with AND, OR, NOT and parentheses. TRUE and FALSE also work.", constraint "Up to 10240 characters. Alarm names or ARNs." Switching back keeps a rule the builder cannot show as text: "The rule builder shows conditions joined by one operator, without parentheses, TRUE or FALSE. Keep editing this rule as text."
- Actions: the Notification, Lambda action and Systems Manager action containers of Create alarm step 2 (composite alarms take no Auto Scaling or EC2 actions).
- Container "Actions suppressor - optional", description "Hold back this alarm's actions while another alarm is in ALARM, for example during a deployment.": "Suppressor alarm" ("No actions suppressor" or an alarm), and with an alarm "Wait period (seconds)" ("How long the suppressor alarm can take to go into ALARM after this alarm does, before the actions run.", default 120) and "Extension period (seconds)" ("How long the actions stay suppressed after the suppressor alarm leaves ALARM.", default 60), 0 to 86400 each.
- Container "Name and description" ("Alarm name", "Alarm description - optional") and "Tags", as in Create alarm.
- Errors: "Add at least one condition.", "Choose an alarm.", "Use the rule editor for alarm names with double quotes.", "Enter a rule.", "Enter an alarm name.", the taken-name error, and the emulator's refusal of a rule (for example an alarm that does not exist) in a flash.
- Success opens the new alarm's page with "Successfully created alarm <name>."
- Edit: the alarm page's "Edit" opens this form with the rule (in the builder when it fits, else in the editor), actions and suppressor filled in; name disabled, no Tags container, primary "Update composite alarm".

## Alarm detail (built without a capture)

- Breadcrumbs: CloudWatch > Alarms > `<name>`. Header h1 = the name; actions "Delete", "Edit" and "Actions" ("Enable actions" / "Disable actions", the current one disabled).
- Metric alarm: graph container with the metric name, the conditions text as description, time range, "UTC timezone", refresh, the chart with a "Threshold <value>" line. Alarms on metric math (not created by Playground) show "This alarm watches a metric math expression, which Playground does not graph."
- Composite alarm: container "Alarm rule" with the rule as code instead of the graph.
- Container "Details", three columns: Name, Type ("Metric alarm" / "Composite alarm"), Description, State, Last state update (UTC), State reason, Actions, Mute rules (the active rules muting it, linked, or "-"), ARN (copy). A metric alarm adds Threshold, Namespace, Metric name, Dimensions ("Api = orders"), Statistic, Period, Datapoints to alarm ("1 out of 1"), Missing data treatment. A composite alarm adds Actions suppressor, Wait period, Extension period and Actions suppression ("Not suppressed", "Suppressed during the wait period", "Suppressed while the suppressor alarm is in alarm", "Suppressed during the extension period").
- Tabs:
  - "Alarms in the rule" (composite only): Name (link) | State | Last state update (UTC); empty "The rule names no other alarm."
  - "Actions": table "Alarm actions", Alarm state trigger | Type ("Notification", "Lambda action", "Auto Scaling action", "EC2 action", "Systems Manager action", "Incident Manager action", "Other action") | Action (topic or function name, scaling policy name, "Stop this instance", "Create an OpsItem with severity 1") | ARN. Empty "This alarm takes no actions."
  - "History (n)": Date (UTC) | Type ("Configuration update", "State update", "Action") | Description, newest first, with a refresh button.
  - "Tags": the shared tags table with "Manage tags" (dialog "Manage tags", "Save"); success "Tags for alarm <name> updated successfully." Empty "No tags are associated with this alarm."
- Not found: "Alarm not found" with a link back to Alarms.
- Not built: the console's "Parent alarms" section.

## Create mute rule (built without a capture)

- Breadcrumbs: CloudWatch > Alarms > Mute rules > Create mute rule, at `/cloudwatch/alarm-mute-rules/create`. Header h1 "Create mute rule", description "Hold back the actions of alarms on a schedule. The alarms still change state and keep their history." Footer "Cancel", primary "Create mute rule".
- Container "Mute rule details": "Name" ("Up to 255 characters. The name cannot be changed later."), "Description - optional" ("Up to 1024 characters.").
- Container "Schedule": "Schedule type" tiles "Recurring" / "Mute on a cron schedule, for example every night." and "One time" / "Mute once, from a date and time."
  - Recurring: "Cron expression" (`cron(` [input] `)`, placeholder "0 2 * * MON-FRI", description "Minute, hour, day of month, month and day of the week, separated by spaces. Names such as MON-FRI work for days and months.", constraint "For example 0 2 * * * mutes every day at 02:00."); "Start date - optional" ("The rule mutes nothing before this date.") and "Expire date - optional" ("The rule mutes nothing after this date."), date and time, in UTC, whole minutes.
  - One time: "Mute starts at", date and time in the chosen time zone, whole minutes.
  - "Duration" ("How long the alarms stay muted each time the schedule starts.", a number and a unit Minutes / Hours / Days, "1 minute to 15 days.") and "Time zone" ("The schedule is read in this time zone.", UTC first, then the IANA zones).
- Container "Target alarms" ("The alarms whose actions this rule mutes."): multiselect "Alarms" (placeholder "Choose alarms", up to 100).
- Errors: "Enter a mute rule name.", "A mute rule named <name> already exists. Enter another name.", "Enter five fields: minute, hour, day of month, month and day of the week.", "Enter both a date and a time for the <start/expire> date.", "Mute rules take whole minutes. Set the seconds to 00.", "The expire date must be after the start date.", "Enter the date and time the mute starts.", "Enter a duration from 1 minute to 15 days.", "Choose at least one alarm."
- Success opens the mute rule page with "Successfully created mute rule <name>."
- Mute rules cannot be tagged in Playground (see "Emulator behaviour").

### Edit mute rule (built without a capture)

- The mute rule page's "Edit" opens the same form at `/cloudwatch/alarm-mute-rules/<name>/edit` with every setting filled in. Breadcrumbs: CloudWatch > Alarms > Mute rules > `<name>` > Edit; title "Edit <name> | Mute rules". Header h1 "Edit <name>".
- "Name" is disabled ("The name of a mute rule cannot be changed."). Saving sends every setting, so a cleared description or date is removed. Footer "Cancel" (back to the rule) and primary "Save changes"; success returns to the rule page with "Successfully updated mute rule <name>."

## Mute rule page (built without a capture)

- Breadcrumbs: CloudWatch > Alarms > Mute rules > `<name>`; title "<name> | Mute rules". Header h1 = the name, actions "Delete" (shared delete dialog; success returns to the Mute rules tab with "Mute rule <name> was deleted.") and "Edit".
- Container "Details": Name, Description, Status, Last updated (UTC), ARN (copy); "Schedule": Schedule type, Schedule (the expression), Duration ("2 hours", "2 days 12 hours"), Time zone, Start date (UTC), Expire date (UTC).
- Table "Target alarms (n)": Alarm name (link), or "<name> (deleted)" for a target that no longer exists. Empty: "This rule mutes no alarm."
- Not found: "Mute rule not found" with a link back to the Mute rules tab.

## Left out of Playground

- The "Logs" and "Alarms" data sources and the "Anomaly detection" threshold type of Create alarm, PromQL, "Evaluation window" and "Enable warm-up treatment".
- Editing alarms on metric math, the "Parent alarms" section of the alarm page, tagging mute rules.

## Emulator behaviour

Probed with the SDK against the running emulator; Playground is built around these. The older alarm findings (evaluation on the whole minute, missing data, history items, SNS delivery) are in [cloudwatch.md](cloudwatch.md) "Metrics, alarms and dashboards".

- **Editing:** PutMetricAlarm on an existing name replaces every setting; leaving out the description clears it. Tags stay. PutCompositeAlarm works the same way for composite alarms.
- **Lambda actions** (`arn:aws:lambda:<region>:<account>:function:<name>`): the alarm invokes the function only when the function's resource-based policy allows `lambda.alarms.cloudwatch.amazonaws.com` with the alarm's ARN as source; otherwise the history shows "Failed to execute action". With the statement, the function gets an event with `source: "aws.cloudwatch"`, `alarmArn` and `alarmData`. Playground adds the statement before the put and removes it if the put fails.
- **EC2 actions** (`arn:aws:automate:<region>:ec2:stop|terminate|reboot|recover`, also the older `arn:aws:swf:...:action/actions/AWS_EC2.InstanceId.<Verb>/1.0` form): refused unless the metric has an `InstanceId` dimension ("Invalid use of EC2 action..."). A missing instance shows as a failed action in the history.
- **Auto Scaling actions** (scaling policy ARNs): the policy runs (desired capacity changes, with a scaling activity). DescribePolicies keeps `Alarms` empty. A malformed ARN is refused; a well-formed ARN of a policy that does not exist is accepted.
- **Systems Manager actions** (`arn:aws:ssm:<region>:<account>:opsitem:<severity>#CATEGORY=<category>`): each transition creates an OpsItem (Source "CloudWatch Alarm", title the alarm name). Severities outside 1-4 are accepted at put time. Incident Manager response plan ARNs are accepted at put time; whether they run was not checked.
- **Composite alarms:** PutCompositeAlarm checks the rule's syntax and that every alarm it names exists. DeleteAlarms takes at most one composite alarm per request, and refuses to delete an alarm a composite alarm uses ("composite alarm(s) depending on it"). DescribeAlarms with `ChildrenOfAlarmName` lists the alarms in a rule, and cannot be combined with other filters. DescribeAlarms lists composite alarms only when `AlarmTypes` includes `CompositeAlarm`.
- **Mute rules:** PutAlarmMuteRule takes `cron(` five fields `)` or `at(yyyy-MM-ddThh:mm)`, a duration from PT1M to P15D and an IANA time zone (default UTC); start and expire dates must be whole minutes and are refused on one-time rules. Put on an existing name replaces the rule (Playground's create answers 409). Targets may name alarms that do not exist, and deleting a target alarm leaves the rule. ListAlarmMuteRules summaries carry the ARN but not the name. GetAlarmMuteRule of a missing rule answers ResourceNotFoundException with the message "UnknownError" (Playground answers 404 with its own message). Tags on mute rules can be written but ListTagsForResource refuses mute rule ARNs, so Playground offers none.
- **Muting:** while a rule is ACTIVE, its alarms still change state, and their actions are replaced by the history entry "Alarm actions muted by alarm mute rule <rule>". DescribeAlarms has no muted field: Playground derives "Actions muted" from the ACTIVE rules' targets.
- **Anomaly detection and log alarms:** an alarm with `ThresholdMetricId` on an `ANOMALY_DETECTION_BAND` expression is evaluated against the band. PutLogAlarm alarms run their scheduled query and change state when the query is a plain filter with `count(*)` as the aggregation; a query with its own `stats` fails each run. Log alarms are listed only with `AlarmTypes` including `LogAlarm`, and their history only with that filter too.
