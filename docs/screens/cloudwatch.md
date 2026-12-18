# CloudWatch screen specs

Extracted on 2026-11-14 from two sets of saved console pages of 2026-11-14 (01-14 and a later set 01-05). Labels are verbatim from the real console. This file replaces re-reading the captures. Text marked "(convention)" was not in the captures and comes from console conventions or the CloudWatch APIs, so it is not verbatim. Account values (account IDs, ARNs, function and stream names) are replaced by placeholders.

Wave 3 built CloudWatch Logs; Wave 4 added metrics, alarms, dashboards and the Overview to the same service (`cloudwatch`). Each area has its own folder: `apps/web/src/services/cloudwatch/{logs,metrics,alarms,dashboards,overview}/` and `apps/api/src/services/cloudwatch/{logs,metrics,alarms,dashboards}/`.

Not captured / built without a capture:

- Logs: the contents of every Actions menu (log groups list, log group page), the Retention setting options, the Log class options, Delete log stream dialog, Edit deletion protection dialog, Manage tags dialog and Tags tab contents, empty states, the "older events" text when older events exist, the text shown while events load, search results with no match, the success and failure flash texts, the "Custom" time range, the "Display" menu, table preferences contents.
- Metrics, alarms, dashboards: the Overview with data (alarm summary, default dashboard), the alarms list with alarms, its Actions menu and Quick filters options, Create alarm steps 2-4, the alarm detail page, the Graphed metrics tab, the dashboard page, Add widget, the delete dialogs, every success and failure flash text.

Capture limitations, not features: 07 is "access denied" for `logs:GetLogEvents`; the later captures 01-05 replace it. 01 and 02 show "Failed to retrieve alarms" (`cloudwatch:DescribeAlarms` was denied); that alert is not part of the screen. The create log group page shows a warning about the Infrequent Access class being renamed Essentials (an AWS announcement, left out).

## Shared chrome

- Breadcrumb root "CloudWatch", then "Log management" (lower-case m), then the log group name, then the stream name or "All events". Every crumb but the last is a link.
- Browser titles in the console: "Log Groups | CloudWatch | <region>" on the list and the log group page, "CloudWatch | <region>" elsewhere. Playground keeps the shell pattern: `Log Groups | CloudWatch | us-east-1`, `Create log group | Log Groups | ...`, `<group> | Log Groups | ...`, `<stream> | <group> | Log Groups | ...`, `All events | <group> | Log Groups | ...`.
- Console side nav, verbatim: title "CloudWatch" with a "New" badge and a collapse arrow; "Favorites and recents"; "Ingestion", "Dashboards", "Alarms" (with alarm state counts); expandable sections "AI Operations", "GenAI Observability", "Application Signals (APM)", "Infrastructure Monitoring", "Logs" (expanded on Logs pages: "Log Management", "Log Analytics" with a "New" badge, "Log Anomalies"), "Metrics" ("Query Studio", "Classic metrics", "Explorer", "Streams"), "Network Monitoring"; divider; "Setup"; footer "Omni" (New), "Observability Workshops" (external).
- The "Alarms" item carries three counters (captures 01, 09-13), each a link to the alarm list filtered by state: a warning icon with aria-label "Number of alarms in alarm status" (`alarmState = ALARM`), a success icon "Number of alarms in OK status" (`OK`) and an in-progress icon "Number of alarms with insufficient alarm data" (`INSUFFICIENT_DATA`), each followed by the count in bold small text ("0").
- Playground side nav: title "CloudWatch" (links to the Overview), "Dashboards", "Alarms" with the three counters (refreshed every 10 seconds; Playground links them to `/cloudwatch/alarms?state=<STATE>`), expandable section "Logs" (expanded) with "Log Management" and "Log Analytics" (without the "New" badge), expandable section "Metrics" (expanded) with "Classic metrics". "Log Management" is active on every log group page, "Log Analytics" on Log Analytics, "Alarms" on every alarm page, "Dashboards" on every dashboard page.
- The side nav is open on list, detail and events pages and closed on Create log group and Create alarm.
- Playground URLs: Overview `/cloudwatch/overview` (also where `/cloudwatch` leads), Log Analytics `/cloudwatch/logs-insights` (`?logGroup=<group>`, repeatable, fills the log group filter), Metrics `/cloudwatch/metrics`, alarms `/cloudwatch/alarms`, Create alarm `/cloudwatch/alarms/create` (so an alarm literally named "create" cannot be opened), alarm `/cloudwatch/alarms/<encodeURIComponent(name)>`, dashboards `/cloudwatch/dashboards`, dashboard `/cloudwatch/dashboards/<name>`.
- Browser titles: `Overview | CloudWatch | us-east-1`, `Log Analytics | ...`, `Metrics | ...`, `Alarms | ...`, `Create alarm | Alarms | ...`, `<alarm> | Alarms | ...`, `Dashboards | ...`, `<dashboard> | Dashboards | ...`. The console's capture 04 title is "Select metric | Alarms | CloudWatch | <region>" while the dialog is open; Playground keeps the page's title.
- Playground URLs (cross-service contract, Lambda links here): log group page `/cloudwatch/log-groups/<encodeURIComponent(group)>`, stream events `/cloudwatch/log-groups/<encoded group>/streams/<encodeURIComponent(stream)>`, search `/cloudwatch/log-groups/<encoded group>/events?filterPattern=<pattern>`, create `/cloudwatch/log-groups/create` (so a group literally named "create" cannot be opened).

## Log groups list ("Log management", capture 05)

- The console page has tabs "Log groups", "Data sources - new", "Summary" and a collapsed expandable container "Get-set-go with unified data store" above the table. Playground shows only the log groups table (no tabs: the other two are not backed by the emulator).
- Table header "Log groups" with counter "(15)", "(1/15)" with a selection. Description under the title: "By default, we only load up to 10,000 log groups."
- Actions in order: refresh icon button, "Filters" (left out), "Actions" dropdown, "View in Logs Insights", "Start tailing", primary "Create log group". "View in Logs Insights" is disabled without a selection and opens Log Analytics with the selected groups in its log group filter (`/cloudwatch/logs-insights?logGroup=<group>&logGroup=<group>`). "Start tailing" is disabled without a selection too and opens live tail of the selected groups, which starts at once (more than 10 groups ask to choose fewer).
- Actions menu (convention, not captured): "Edit retention setting(s)", "Delete log group(s)". Both need a selection.
- Text filter placeholder "Filter log groups or try pattern search" (also its aria-label), with a checkbox "Exact match" to its right, checked by default. Playground filters the loaded groups as you type: a case-insensitive substring match, or case-sensitive with "Exact match" (DescribeLogGroups' `logGroupNamePattern` is a case-sensitive substring search). Pagination and the preferences cog on the right.
- Multi selection (checkboxes); row label "<group> is not selected", header "No log groups selected".
- Console columns in order: Log group | Log class | Anomaly detection | Deletion protection | Bearer token authentication | Data protection | Sensitive data count | Retention | Account retention policy | Metric filters | Contributor Insights | Subscription filters. Every header sortable except Deletion protection and Bearer token authentication.
- Playground columns: Log group (link to the log group page) | Log class | Deletion protection | Retention | Metric filters. The others are left out (no data from DescribeLogGroups).
  - Log class: "Standard", "Essentials" (API `INFREQUENT_ACCESS`; the console renamed it), "Delivery".
  - Deletion protection: status "Off" (stopped icon) or "On" (success icon, convention).
  - Retention: a link-style button showing "Never expire" or the period ("1 week"); it opens the Retention setting dialog for that group.
  - Metric filters: the number.
- Playground shows 50 groups per page (the console shows its 15 on one page).
- Footer text in the help panel area: "Displaying items 1 to 15 of 15" (left out).
- Empty state (convention): "No log groups", "To get started, create a log group.", button "Create log group".

## Retention setting dialog (admin capture 03)

- Modal header "Retention setting", close button. Body: text "Expire events after:" then a Select showing "Never expire". Footer: "Cancel", primary "Save".
- Options (convention, the CloudWatch Logs values): Never expire, 1 day, 3 days, 5 days, 1 week, 2 weeks, 1 month, 2 months, 3 months, 4 months, 5 months, 6 months, 12 months, 13 months, 18 months, 2 years, 3 years, 5 years, 6 years, 7 years, 8 years, 9 years, 10 years (1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288, 3653 days).
- Opened from the list Actions menu (for every selected group), the Retention cell, and the log group page Actions menu.

## Delete log group dialog (admin capture 05)

- Modal header "Delete log group". Body: "Are you sure you want to delete the following log group(s)?" then a bullet list of the names. Footer: "Cancel", primary "Delete". No typed confirmation.
- A group with deletion protection fails with the emulator message "LogGroup has delete protection enabled. Disable delete protection before attempting to delete the resource." (shown in a red flash).

## Create log group (capture 08)

- Breadcrumbs: CloudWatch > Log management > Create log group. Header h1 "Create log group", no description.
- Warning alert about the Infrequent Access class renamed to Essentials (left out).
- Container "Log group details" + Info. Inside, an info alert: "CloudWatch Logs offers three log classes: Standard, Essentials (formerly known as Infrequent Access), and Delivery." + external link "Learn more about the features offered by each log class."
- Fields in order:

| Field                  | Info | Control and default                                                                            | Notes                                                                                                                                                                                              |
| ---------------------- | ---- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Log group name         | no   | Input, placeholder "Enter log group name"                                                      | Constraint (convention): letters, numbers, period, hyphen, underscore, slash and number sign, up to 512 characters                                                                                 |
| Retention setting      | no   | Select, "Never expire"                                                                         | Options as in the Retention setting dialog                                                                                                                                                         |
| Log class              | yes  | Select, "Standard"                                                                             | Options (convention): "Standard", "Essentials"                                                                                                                                                     |
| KMS key ARN - optional | no   | Autosuggest "Choose an AWS KMS key or enter an ARN", button "Create an AWS KMS key" (external) | Playground: a plain input with that placeholder; no KMS picker or create button                                                                                                                    |
| Deletion protection    | no   | Checkbox "Deletion protection", unchecked                                                      | Description: "Deletion protection is turned off by default. Deletion protection helps prevent accidental or unintended deletion of log groups that store critical operational or compliance data." |

- Container "Tags", description "A tag is a label that you assign to an Amazon Web Services resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your Amazon Web Services costs." Empty text "No tags are associated with this log group.", button "Add new tag", hint "You can add up to 50 more tag(s)." (Playground's shared TagsEditor says "You can add 50 more tags.").
- Footer: "Cancel", primary "Create". On success Playground opens the new log group's page with a green flash (convention).

## Log group page (capture 06, admin 03-05)

- Breadcrumbs: CloudWatch > Log management > `<group>`. Header h1 = the group name.
- Actions in order: "Actions" dropdown, "View in Logs Insights", "Start tailing", primary "Search log group". "View in Logs Insights" opens Log Analytics with this group in the log group filter; "Start tailing" opens live tail of this group.
- Actions menu (convention): "Edit retention setting", "Edit deletion protection", "Delete log group".
- Container-variant expandable section "Log group details", expanded, three text-grid columns. Console order: (1) Log class + Info, ARN (copy button), Creation time ("3 months ago"), Retention ("Never expire"), Account retention policy, Stored bytes ("130.74 KB", underlined); (2) Metric filters, Subscription filters, Contributor Insights rules, KMS key ID, Deletion protection ("Off" status), Data protection; (3) Sensitive data count, Custom field indexes ("Configure"), Transformer ("Configure"), Anomaly detection, Bearer token authentication ("Off"), Syslog ingestion + Info ("Configure").
- Playground shows the values DescribeLogGroups returns: (1) Log class, ARN, Creation time; (2) Retention, Stored bytes, Metric filters; (3) KMS key ID, Deletion protection. The ARN ends in ":*" as in the console. Creation time is relative ("a few seconds ago", "3 months ago"); the full date is in its tooltip (convention).
- Console tabs: Log streams, Tags, Data protection, Anomaly detection, Metric filters, Subscription filters, Contributor Insights, Field indexes, Transformer. Playground: Log streams, Tags.

### Log streams tab

- Table header "Log streams" with counter "(40)", or "(100+)" when more streams can be loaded. Description: "By default, we only load the most recent log streams." followed by a link "Load more." when there are more.
- Actions in order: refresh icon, "Delete" (disabled without a selection), "Create log stream", "Search all log streams" (a link button to the search page).
- Filter placeholder "Filter log streams or try prefix search", or "Filter loaded log streams or try prefix search" when more streams exist. Checkboxes "Exact match" (unchecked) and "Show expired" + Info (left out: the emulator does not expire events). Typing filters the loaded streams; Enter runs a prefix search on the server (DescribeLogStreams `logStreamNamePrefix`, case-sensitive).
- Columns: Log stream (link to the events page) | Last event time (default sort, descending). Format "2026-08-10 08:55:55 (UTC)". A stream without events shows "-".
- Multi selection (checkboxes). Playground shows 50 streams per page (one DescribeLogStreams batch); the console shows its 40 on one page.

### Create log stream dialog (admin capture 04)

- Modal header "Create log stream". FormField "Log stream name" with an empty input. Footer "Cancel", primary "Create".

### Delete log stream dialog (convention)

- Modal header "Delete log stream", "Are you sure you want to delete the following log stream(s)?", bullet list, "Cancel", primary "Delete".

### Tags tab (convention)

- Table "Tags (n)" with Key | Value and a "Manage tags" button; the Manage tags modal reuses the tags editor.

## Log events (admin capture 01)

- Breadcrumbs: CloudWatch > Log management > `<group>` > `<stream>`.
- Header "Log events" (h2 size in the console). Actions in order: refresh icon, "Actions" dropdown, "Start tailing", "Create metric filter" (disabled).
- "Actions" (built without a capture): "Download search results (CSV)", "Download search results (ASCII)" and "Copy search results (ASCII)", each over the loaded events and disabled while none are loaded. The files hold Timestamp, Message (and Log stream name on the search page), timestamps in the page's time zone; the CSV quotes cells with commas, quotes or line breaks, and the ASCII table pads columns and separates them with " | ". They are named after the stream or group (`aws-lambda-orders.csv`). Copy confirms in the flashbar.
- "Start tailing" opens live tail of this group (and this stream, and the applied filter pattern), which starts at once.
- "Create metric filter" is disabled until a filter pattern is applied (Enter, or a pattern in the address on the search page; disabled reason "Enter a filter pattern and press Enter to create a metric filter from it."), then opens Create metric filter with that pattern.
- Description: "You can use the filter bar below to search for and match terms, phrases, or values in your log events." + external link "Learn more about filter patterns".
- Filter input placeholder "Filter events - press enter to search" with a clear button. Pressing Enter runs FilterLogEvents on this stream; an empty filter goes back to GetLogEvents.
- Time range group (aria-label "Date time range"): "Clear", "1m", "30m", "1h", "12h", "Custom" (calendar icon). "Custom" is a date range picker with absolute ranges only (placeholder "Custom", calendar trigger labelled "Custom time range", "Start date", "Start time", "End date", "End time", "Apply"); its dates and times are in the page's time zone (UTC, or the browser's for "Local timezone"). A custom range clears the quick range and the reverse; refresh keeps a custom range as it is while a quick range moves to end now.
- "UTC timezone" select ("Time zone"); Playground options "UTC timezone" and "Local timezone".
- "Display" menu (built without a capture): checkbox items "View in plain text", "View in columns with details" (default) and "Wrap lines". Plain text shows the loaded events as monospace lines (`<timestamp> <message>`, plus the stream name on the search page) with the same notices and "N events loaded"; "Wrap lines" wraps long messages in both views. The preferences cog is left out.
- Table: an expand toggle column (header checkbox "Expand all rows", row label "Expand this log event"), "Timestamp", "Message". Monospace cells, one line each, cut with an ellipsis.
  - Timestamps: "2026-11-14T14:50:45.440Z" in UTC; Playground's local format is "2026-11-14T16:50:45.440+02:00".
  - First row: "No older events at this moment." + link "Retry". When older events can be loaded (convention): "There are older events to load." + link "Load more.".
  - Last row: "No newer events at this moment." + italic "Auto retry paused." + link "Resume". Playground's Resume checks once for newer events.
  - An expanded row shows the whole message in a monospace block with a copy button. Playground pretty-prints messages that are a JSON object or array.
- Under the table: "15 events loaded".

## Search log group (admin capture 02)

- Breadcrumbs: CloudWatch > Log management > `<group>` > "All events". Same header, actions, description, filter, time range, time zone and Display menu as Log events; the filter keeps the pattern ("REPORT") with a clear button.
- Columns: toggle | Timestamp | Message | "Log stream name" (a link to the stream's events page).
- Events come oldest first (FilterLogEvents). The last row is a link "Load more." while there are more pages. Under the table: "201 events loaded".
- No match (convention): "No events found", "No events match the filter pattern in the selected time range."

## Overview (capture 01)

- Breadcrumbs: "CloudWatch" only in the console; Playground: CloudWatch > Overview. Header h1 "Overview" + Info.
- Header controls: time range "1h", "3h", "12h", "1d", "1w", "Custom" (calendar icon), select "UTC timezone", refresh with an interval menu, a full screen button. Under them: select "Overview" (dashboard picker), "Filter by resource group", "info" link, "Actions". Playground shows the time range (no Custom) and the text "UTC timezone"; the range applies to the default dashboard's widgets.
- Without alarms, metrics or default dashboard: heading "Get started with CloudWatch" with link "View getting started page" (external), text "You don't have any alarms, metrics or default dashboard. Once you set them up they will be displayed here.", then four centred cards with an icon, a text and a link:
  - "Set alarms on any of your metrics to receive notification when your metric crosses your specified threshold." - "Create alarms" (Playground: opens Create alarm)
  - "Create and name any CloudWatch dashboard **CloudWatch-Default** to display it here." - "Create a default dashboard" (Playground: opens Create new dashboard with the name filled in)
  - "Monitor using your existing system, application and custom log files." - "View logs" (Playground: Log Management)
  - "Write rules to indicate which events are of interest to your application and what automated action to take." - "View events" (Playground: EventBridge Rules)
- Playground shows "Get started" when there is no alarm and no `CloudWatch-Default` dashboard (the emulator always has metrics, see "Emulator behaviour").
- With data (built without a capture): container "Alarm summary (n)" with "View all alarms", three columns "In alarm", "OK", "Insufficient data" each with a large count linking to the filtered list, then "Alarms in alarm" listing the alarms in ALARM. Then the `CloudWatch-Default` dashboard's widgets with "Open dashboard", or a "Default dashboard" container with the create text and button.
- Left out: the "CloudWatch Omni - Observability for the AI Era" banner, "Configure the CloudWatch Agent", "Get started with Application Insights", the dashboard picker, resource group filter, Actions, refresh interval, full screen.

## Alarms list (capture 02)

- Breadcrumbs: CloudWatch > Alarms. Console tabs "Alarms" (selected) and "Mute rules"; Playground shows the table alone (DeleteAlarmMuteRule is a stub, and the other mute rule operations were not probed).
- Header h1 "Alarms" with counter "(0)". Actions in order: refresh icon, "Clear selection" (disabled, reason "This action requires an alarm selection."), "Create composite alarm" (left out), "Actions" (disabled until a selection, same reason), primary "Create alarm".
- Filter placeholder and aria-label "Filter alarms" (Playground: name substring, case-insensitive). Select "Quick filters" (aria-label "Quick filters for alarms"); Playground options (convention): "All alarms", "In alarm", "OK", "Insufficient data", kept in the `state` URL parameter. Pagination, "Preferences".
- Table aria-label "Alarms list view table", checkbox selection. Console columns: Name | State | Actions | Actions muted | Last state update (UTC) | Conditions. Playground leaves out "Actions muted".
  - Name links to the alarm page. State (convention): "In alarm" (warning icon), "OK" (success), "Insufficient data" (in-progress), the icons of the side nav counters.
  - Actions (convention): "No actions", "Actions enabled" or "Actions disabled".
  - Last state update (UTC): "2026-11-15 08:29:02".
  - Conditions (convention): "Latency > 10 for 1 datapoints within 5 minutes" (metric name, operator symbol, threshold, datapoints to alarm, period times evaluation periods).
- Actions menu (convention): "Delete", "Enable actions", "Disable actions". Delete opens "Delete alarm"/"Delete alarms" with "Are you sure you want to delete the following alarm(s)?", a bullet list, "Cancel" and "Delete". Success: "Successfully deleted alarm <name>." / "Actions disabled for <names>."
- Empty (convention): "No alarms", "You have not created any alarms." (or "No alarms are in the <state> state."), button "Create alarm".

## Create alarm (captures 03, 04, 11)

- Breadcrumbs: CloudWatch > Alarms > Create alarm. Wizard steps "Step 1 Specify metric and conditions", "Step 2 Configure actions", "Step 3 Add alarm details", "Step 4 Preview and create". Footer "Cancel", "Previous", primary "Next"; the last step's primary is "Create alarm" (convention).
- Step 1, h1 "Specify metric and conditions":
  - Container "Data source", description "Select the type of data to monitor", tiles "Metrics" / "Monitor CloudWatch metrics", "Logs" / "Monitor CloudWatch log queries", "Alarms" / "Combine multiple alarms". Playground shows "Metrics" only (in a three-column row, as wide as in the console).
  - Container "Type", description "Choose the metric type for this alarm.", tiles "Classic" / "Use the standard CloudWatch metric selection experience." and "PromQL" / "Use PromQL queries to define the metric for this alarm." Playground shows "Classic" only (PromQL alarms are not evaluated by the emulator).
  - Container "Metric" with a primary "Select metric" button. Nothing else shows until a metric is picked.
  - After picking (capture 11): header action "Edit" (aria-label "Edit metric"); a "Preview" graph with the time range, "UTC timezone", the text "This alarm will trigger when the blue line goes above the red line for 1 datapoints within 5 minutes." (the verb follows the condition, convention for the others: "goes above or is equal to", "goes below or is equal to", "goes below") and a chart aria-label "Alarm metric preview chart" with the red threshold line; beside it read-only "Namespace", "Metric name", one field per dimension (label = dimension name, value = its value), "Statistic" (autosuggest: Average, Sum, Minimum, Maximum, SampleCount, p99, p95, p90, p50, p10, or a typed percentile) and "Period" (select, "5 minutes"; Playground options 10 seconds, 20 seconds, 30 seconds, 1 minute, 5 minutes, 15 minutes, 1 hour, 6 hours, 1 day).
  - Container "Conditions": "Threshold type" tiles "Static" / "Use a value as a threshold" (Playground) and "Anomaly detection" / "Use a band as a threshold" (left out). "Whenever <metric name> is..." with description "Define the alarm condition.": tiles "Greater" / "> threshold", "Greater/Equal" / ">= threshold", "Lower/Equal" / "<= threshold", "Lower" / "< threshold". "than..." with description "Define the threshold value.", input placeholder "10000", constraint "Must be a number.".
  - Expandable "Additional configuration" (expanded): "Datapoints to alarm", description "Define the number of datapoints within the evaluation period that must be breaching to cause the alarm to go to ALARM state.", inputs [1] "out of" [1]; "Missing data treatment", description "How to treat missing data when evaluating the alarm.", select "Treat missing data as missing". Other options (convention): "Treat missing data as good (not breaching threshold)", "Treat missing data as bad (breaching threshold)", "Treat missing data as ignore (maintain the alarm state)". "Evaluation window" and "Enable warm-up treatment" are left out.
  - Errors (convention): "Select a metric.", "Enter a statistic such as Average, Sum or p90.", "Must be a number.", "Enter whole numbers of 1 or more.", "Datapoints to alarm must be less than or equal to the evaluation period."
- Step 2 "Configure actions" (built without a capture): container "Notification", description "Send a notification to an SNS topic when the alarm changes state.", rows of "Alarm state trigger" ("In alarm", "OK", "Insufficient data") and "Send a notification to the following SNS topic" (existing topics from Playground's SNS, placeholder "Select an existing SNS topic"), buttons "Add notification" and "Remove". Empty: "No notifications. The alarm changes state without notifying anyone." Up to 5 topics per state.
- Step 3 "Add alarm details" (built without a capture): container "Name and description", "Alarm name" (constraint "Up to 255 characters. The name cannot be changed later."), "Alarm description - optional" (textarea, "Up to 1024 characters.").
- Step 4 "Preview and create" (built without a capture): one container per step titled "Step 1: Specify metric and conditions" and so on, each with "Edit", listing the settings; notifications read "When In alarm" / "Send a notification to <topic>".
- On success Playground returns to the alarm list with "Successfully created alarm <name>." A name that exists fails with Playground's own 409 "An alarm named <name> already exists." (the emulator would overwrite it).

### Select metric dialog (capture 04)

- Modal header "Select metric", close button. Graph block: title "Untitled graph" (rename pencil left out), time range "1h", "3h", "12h", "1d", "3d", "1w" (aria-labels "1h (1 Hour)" ... "1w (1 Week)") and "Custom", "UTC timezone", chart type "Line", refresh. Empty graph: "Your CloudWatch graph is empty." / "Select some metrics to appear here."
- Tabs "Browse (1,036)", "Multi source query", "Graphed metrics", "Options", "Source"; buttons "Add math", "Add query", toggle "Alarm recommendations", "Graph with SQL", "Graph search". Playground: "Browse (n)" and "Graphed metrics (n)" only.
- Browse: search placeholder and aria-label "Filter by any metric, dimension, resource id or account id"; namespace cards with the name link and the metric count on one line (aria-label "Lambda, 233 metrics"). Selection is single (radio) in the dialog.
- Footer: "Cancel" and the primary "Select a single metric to continue" (disabled); Playground renames it "Select metric" once a metric is chosen (convention).

## Metrics (captures 09, 10)

- Breadcrumbs: CloudWatch > Metrics. Header "Metrics" + Info (h2 in the console; h1 in Playground, the page title). The console puts the time range, "UTC timezone", "Actions" and "Investigate" in the page header; Playground keeps them in the graph's header.
- Graph: title "Untitled graph", or the metric name when one metric is graphed (capture 10). The y axis unit ("Milliseconds") is left out: neither ListMetrics nor GetMetricData returns units.
- Tabs as in the dialog. "Browse (1,044)" counts the metrics at the current level: all of them, one namespace, or one dimension set ("Browse (107)").
- Namespace cards show the name without "AWS/" ("Lambda", "DynamoDB"; custom namespaces in full) and the count; "View automatic dashboard" and "Explore related" are left out. Clicking opens the namespace's dimension sets (Playground names them by their dimension names, "Metrics with no dimensions" without any, and for AWS/Lambda "By Function Name", "By Resource", "Across All Functions").
- Drill-down breadcrumb "All > Lambda > By Function Name"; region selector ("<region name>") left out. The search becomes placeholder "Search for any metric, dimension, resource id or account id", aria-label "Filter metrics".
- Table: selection column (select all aria-label "1 of 107 visible. Show all."; Playground "<shown> of <total> visible"), one column per dimension ("FunctionName 100/107" in the console; Playground shows only the name) and "Metric name". 100 rows per page, pagination and "Preferences". Selecting a row graphs it.
- Graphed metrics tab (built without a capture): Label | Details ("Lambda • Duration • FunctionName: orders") | Statistic (select) | Period (select, 1 minute to 1 day) | Actions (remove icon). New metrics start at "Average" and "5 minutes".
- Left out: "Alarm recommendations", "Download alarm code", "Create alarm" (on this tab), "Graph with SQL" (Metrics Insights is not implemented), "Graph search", "Multi source query", "Options", "Source", "Add math", "Add query", "Investigate", "Explore related", "Actions", chart types, refresh interval.

## Alarm detail (built without a capture)

- Breadcrumbs: CloudWatch > Alarms > `<name>`. Header h1 = the name; actions "Delete" and "Actions" ("Enable actions" / "Disable actions", the current one disabled).
- Graph container: the metric name, the conditions text as description, time range, "UTC timezone", refresh, the chart with a "Threshold <value>" line. Alarms on metric math (not created by Playground) show "This alarm watches a metric math expression, which Playground does not graph."
- Container "Details", three columns: Name, Type ("Metric alarm"), Description, State, Threshold, Last state update (UTC), State reason, Actions, Namespace, Metric name, Dimensions ("Api = orders"), Statistic, Period, Datapoints to alarm ("1 out of 1"), Missing data treatment, ARN (copy).
- Tabs "Actions" (Alarm state trigger | Type ("Notification" for SNS) | Target) and "History (n)" (Date (UTC) | Type ("Configuration update", "State update", "Action") | Description, newest first, with a refresh button).
- Not built: editing an alarm, alarm tags, the console's "Parent alarms" and "Muting" sections.

## Custom Dashboards (capture 12)

- Breadcrumbs: CloudWatch > Dashboards. Console tabs "Custom Dashboards" (selected) and "Automatic dashboards"; Playground shows the table alone.
- Header "Custom Dashboards" "(0)" + Info (h2 under the tabs in the console, h1 in Playground). Actions: "Share dashboard" (left out), "Delete" (disabled without a selection), primary "Create dashboard".
- Filter "Filter dashboards", pagination, "Preferences".
- Columns: selection (group label "Select dashboard"), Name | Sharing | Favorite | Last update (UTC). Playground: Name (link) | Last update (UTC) ("2026-11-15 08:29:46"); Sharing and Favorite are left out.
- Empty state: "No dashboards", "You have not created any dashboards.", link "Read more about Dashboards", button "Create dashboard".
- Delete (convention): "Delete dashboard" / "Delete dashboards", "Are you sure you want to delete the following dashboard(s)?", "Cancel", "Delete"; flash "Successfully deleted dashboard <name>."

### Create new dashboard dialog (capture 13)

- Modal "Create new dashboard". "Dashboard name" with placeholder "Dashboard name" and constraint `Valid characters in dashboard names include "0-9A-Za-z-_".` (also the error text).
- "Tags" with "A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs.", "No tags associated with the resource.", "Add new tag", "You can add up to 50 tags." (Playground counts down as tags are added).
- Footer "Cancel", primary "Create dashboard". Playground then opens the new dashboard with "Successfully created dashboard <name>."; a name that exists fails with Playground's own 409 (PutDashboard would overwrite it).

## Dashboard page (built without a capture)

- Breadcrumbs: CloudWatch > Dashboards > `<name>`. Header h1 = the name; actions: time range (1h to 1w), refresh, "Add widget", primary "Save" (enabled with unsaved changes, with the info alert "The dashboard has unsaved changes. Choose Save to keep the new widgets.").
- The widgets sit read-only on CloudWatch's 24-column grid at their x, y, width and height (36 px rows). Widgets without a position flow left to right below the placed ones.
  - `metric`: a line graph of its `metrics` rows (the "." shorthand repeats the value above; options `stat`, `period`, `label` per row; widget `stat`, `period`, `title`; `annotations.horizontal` as threshold lines). Expression rows are skipped. Every `view` is drawn as a line.
  - `text`: the Markdown's headings and paragraphs.
  - Any other type: "Playground does not show <type> widgets. Saving the dashboard keeps it."
- "Add widget" opens a dialog "Add widget" with "Widget title - optional" and the metrics browser (multi selection); "Create widget" appends a 12-wide, 6-high line widget below the others. "Save" writes the stored widgets unchanged plus the new ones ("Dashboard <name> saved."); validation messages come back as warnings.
- Empty: "This dashboard is empty", "Add a widget to graph your metrics.", "Add widget".
- Not built: moving, resizing, editing or removing widgets, other widget types, dashboard actions (rename, delete from this page, share), variables, auto refresh.

## Log Analytics (capture 14)

Console (capture 14):

- Tab bar "Query 1" with "Tab actions", new tab menu ("Query", "Top N"), "Help", "Feedback", "Preferences".
- Info banner: "Welcome to the new Log Analytics experience. Log Analytics combines Logs Insights, Live Tail, and Contributor Insights in a unified experience. Clicking OK sets Log Analytics as your default going forward. Opting out returns you to the prior experience. Manage this preference anytime from the top-right preferences menu." Buttons "OK", "Opt out (Logs Insights)".
- "Saved queries", "Query History", "Query scope"; quick ranges "5m", "30m", "1h", "3h", "12h", "1d", "1w", "Last 1 hour", "UTC timezone"; filters "Log group = All log groups", "Log class = Standard", "Add filter", "Collapse filters".
- Default query: `SOURCE logGroups(namePrefix: [], class: "STANDARD") START=-1h END=0s | fields @timestamp, @message | sort @timestamp desc | limit 10000` (four lines). "Undo", "Redo", "Add stats to visualize", "Analyze patterns", "Estimated bytes scanned: click to estimate", "Live tail", "Run" (Ctrl+Enter), "Discovered fields (13)", "Lookup tables".
- Welcome panel "Welcome to Log Analytics", "Bringing your CloudWatch log experiences together by combining Logs Insights , Live Tail , and Contributor Insights into a unified console.", "Try a query" with samples "25 most recently added log events", "List of log events that are not exceptions", "Format structured log lines with line_format", "Find the least-frequent values of a field with rare", then "What's included".

Playground:

- Header h1 "Log Analytics" with the actions "Saved queries" and "Query history" (h1 in Playground; the console page has no h1). Browser title `Log Analytics | CloudWatch | us-east-1`, breadcrumbs CloudWatch > Log Analytics.
- Query tabs "Query 1", "Query 2", ... Each tab has "Tab actions" ("Duplicate", "Close"; Close is disabled on the last tab); an icon button "New query tab" after the tabs adds a tab with the default query. A tab opened from or saved as a saved query takes its name as its title. "Top N" is left out (see "Left out of Playground"). Tabs live only on the page: they are not kept across visits.
- Scope, in the console's order: the quick ranges "30m", "1h" (default), "3h", "12h", "1d", "1w" (aria-label "Date time range"; the console's "5m" is left out because Cloudscape's segmented control lays out at most six segments in a row) and a select "UTC timezone" / "Local timezone" shared by all tabs; below them a multiselect "Log group" with placeholder "All log groups" (filterable; the console's "Log group = All log groups" filter), its choices shown as tokens. After the quick ranges, "Custom" opens the same absolute date range picker as the log events page, in the page's time zone; a custom range replaces the quick range until one is chosen again. Next to the log group filter, a select "Log class" with "Standard" (default) and "Essentials" (INFREQUENT_ACCESS; Delivery groups cannot be queried): the log group filter offers only groups of that class, "All log groups" means all groups of that class, and changing the class drops chosen groups of the other class. "Add filter", "Collapse filters" and "Last 1 hour" are left out.
- Query editor (aria-label "Query"): a plain text code editor holding the default query without its SOURCE line: `fields @timestamp, @message`, `| sort @timestamp desc`, `| limit 10000`. Playground sends the log group filter and the quick range as StartQuery parameters instead, because the emulator scans no log group for `namePrefix: []` (see "Emulator behaviour"). A query typed with its own `SOURCE` command is sent without log groups.
- Under the editor, in the console's order: "Add stats to visualize", "Analyze patterns", "Live tail", "Save", primary "Run".
  - "Add stats to visualize" (built without a capture) drops the query's trailing `sort` and `limit` commands (Logs Insights refuses them before the last stats command), adds `| stats count(*) by bin(5m)` and runs it; the results open on Visualization. A query with a stats command already runs as it is.
  - "Analyze patterns" (built without a capture) adds `| pattern @message` and runs it; the results list each `@pattern` (variable tokens shown as `<*>`) with `@sampleCount` and `@ratio`. A query with a pattern command already runs as it is.
  - "Live tail" opens live tail with the tab's log group filter.
  - "Save" opens "Save query" (below).
- Primary "Run" with the hint "Ctrl+Enter"; Ctrl+Enter (Cmd+Enter) in the editor runs the query. "All log groups" sends every log group, up to 50; more than 50 asks to choose groups in the filter. With no log groups: "There are no log groups to query. Create a log group first." An empty editor: "Enter a query.". Run shows a spinner while the query is Scheduled or Running; Playground polls GetQueryResults every second until Complete, Failed, Cancelled or Timeout.
- Before the first run: the welcome panel "Welcome to Log Analytics" with "Try a query" and the two samples the emulator runs ("25 most recently added log events", "List of log events that are not exceptions"); each puts its query into the editor. The line_format and rare samples and "What's included" are left out.
- A malformed query shows the emulator's message in an error alert, without the request details the emulator appends ("(Service: AWSLogs; ...)"). Failed, Cancelled and Timeout show "The query failed.", "The query was cancelled.", "The query timed out.".
- "Discovered fields (n)" (collapsed, below Run): each field of the results with the share of records that hold it, computed from the results (convention; the console takes them from GetLogGroupFields).

### Results table (built without a capture)

- Table "Logs" with the record count, and the statistics as its description: "Showing 2 of 2 records matched" and "3 records (91 B) scanned" (the console's line also shows the duration, which GetQueryResults does not give).
- Columns: an expand toggle when the results hold `@message` (header "Expand all rows" / "Collapse all rows", rows "Expand this record" / "Collapse this record"), "#", then one column per field in the query's order. `@timestamp` is shown in the chosen time zone; `@ptr` is not shown.
- An expanded record lists its other fields (aria-label "Fields of this record") and the message in a "Log event" block, JSON pretty-printed, with a copy button.
- Empty: "No results", "No records match the query in the selected time range."

### Visualization (built without a capture)

- The results sit under tabs "Logs" (the results table) and "Visualization". A query with a stats command opens on Visualization, others on Logs.
- `stats ... by bin(<period>)`: a line chart (aria-label "Query results chart") with one line per aggregate, or per value of the other group fields ("ERROR", "INFO", "-" for records without the field), the axis in UTC. Other grouped stats: a bar chart with one bar group per row (up to 50; "The chart shows the first 50 groups; N more are in the Logs tab.") and one series per aggregate. Stats without groups: one bar per aggregate. Aliases (`as name`) name the fields; empty aggregate values are left out.
- Without a stats command: "No visualization", "Add a stats command to the query to visualize its results."

### Saved queries (built without a capture)

- "Saved queries" opens a dialog "Saved queries": a filter "Find saved queries" (name and query text), Query name | Folder ("-" outside folders) | Query | Log groups | Last modified, single selection, "Cancel", "Delete" and primary "Open in editor". Empty: "No saved queries", "Save a query from the editor to run it again later."; no match: "No matches", "No saved query matches the filter."
- "Open in editor" puts the query and its log groups into the open tab, which takes the query's name. "Delete" opens "Delete saved query" (type "delete" to confirm); on success "Saved query <name> was deleted." and the saved queries dialog comes back. A tab opened from the deleted query keeps its text.
- "Save query": "Query name", "Folder - optional" (constraint 'Separate nested folders with "/", for example team/errors.'), and "Log groups" (the tab's log group filter, saved with the query; "None. The query runs on the log groups chosen then." without one). Folders are part of the name: `team/errors` is "errors" in the folder "team". Primary "Save query" updates the tab's saved query (renaming it when the name changed); "Save as new query" appears for a tab that has one. Success: "Query <name> was saved.".
- Validation before sending: "Enter a query name.", "Enter the folder in the Folder field." (a "/" in the name), "The folder and name can have up to 255 characters.". A taken name shows "A saved query named <name> already exists." on Query name.

### Live tail (built without a capture)

- Page `/cloudwatch/logs-insights/live-tail`, browser title `Live tail | CloudWatch | us-east-1`, breadcrumbs CloudWatch > Log Analytics > Live tail; Log Analytics stays active in the side nav. The address carries `logGroup` (repeated), `logStream` (repeated, with one log group) and `filterPattern`; with log groups in it, the session starts at once.
- Header h1 "Live tail", description "Shows the log events of the chosen log groups as they arrive. Playground checks for new events every 2 seconds.", and the "UTC timezone" / "Local timezone" select.
- Container "Filters" with the session actions in its header: "Clear" (disabled without events), "Pause" / "Resume", "Stop" while a session runs, else primary "Start". Fields: "Log groups" (multiselect, placeholder "Select log groups", constraint "Choose up to 10 log groups."; "Choose at least one log group." / "Choose up to 10 log groups." on Start), "Log streams" (tokens, only when opened for a stream; another log group drops them), "Filter pattern - optional" (placeholder "Filter events"), "Highlight terms - optional" (placeholder "ERROR, timeout", constraint "Separate up to 5 terms with commas."). Log groups, streams and pattern are fixed while a session runs or is paused; highlight terms change at any time.
- Table "Events (n)" (aria-label "Live tail events") with the session status as its description: "Not started", "Tailing since <time>", "Paused", "Stopped". Columns Timestamp | Log group | Log stream | Message, oldest first, messages wrapped, highlight terms marked (case-insensitive). It keeps the newest 1,000 events ("Showing the newest 1,000 events."). Empty: "No events" with "Waiting for new log events." during a session, else "Choose log groups and start a session to see their events as they arrive.".
- Resume shows the events that arrived while paused. A failed read stops the session with the alert "Live tail stopped" and the message.

### Query history dialog (built without a capture)

- Modal "Query history" with the newest 50 queries from DescribeQueries: Query | Log group | Status | Created, single selection, "Cancel" and primary "Open in editor". Opening a query puts it into the open tab with its log group in the filter; the emulator's `SOURCE "<group>" START=<ms> END=<ms> |` prefix is removed.
- Empty: "No queries", "Queries you run show up here."

## Left out of Playground

- Side nav: "Favorites and recents", "Ingestion", "AI Operations", "GenAI Observability", "Application Signals (APM)", "Infrastructure Monitoring", Logs > "Log Anomalies", Metrics > "Query Studio", "Explorer" and "Streams", "Network Monitoring", "Setup", "Omni", "Observability Workshops".
- Overview, alarms, metrics and dashboards: everything the sections above list as left out, plus "Custom" time ranges everywhere, composite alarms, mute rules, anomaly detection, Logs and Alarms data sources, PromQL, alarm editing and tags, automatic dashboards, dashboard sharing and favorites.
- List: tabs "Data sources" and "Summary", "Get-set-go with unified data store", "Filters", the columns without data.
- Log group page: the tabs other than Log streams and Tags, the detail fields without data.
- Log Analytics: the opt-in banner, "Top N" tabs (no capture shows what a Top N tab holds; the same ranking is a query such as `stats count(*) as events by level | sort events desc | limit 10`, which the emulator runs and Visualization draws as bars), "Help", "Feedback", "Preferences", "Undo", "Redo", "Estimated bytes scanned", "Lookup tables", custom filters ("Add filter"), stopping a running query, sharing saved queries, the console's live tail "Apply filters" while a session runs.
- Events: preferences.

## Emulator behaviour (probed 2026-11-14)

Checked with the SDK against the running emulator; Playground is built around these.

- **Release 1.0.1111 (probed 2026-12-08):** alarms are evaluated on each whole minute (see the alarms bullet below). Logs Insights runs the classic syntax (fields, filter on JSON fields, stats with bin) and the new `SOURCE logGroups(namePrefix: [...]) START=-1h END=0s | ...` syntax, with `logGroupNames` or `logGroupIdentifiers`; each query completes in under a second with statistics. DescribeQueries lists each query rewritten as `SOURCE "<group>" START=... END=...`. A syntax error answers 400 MalformedQueryException "unexpected symbol found | at line 1 and position N". GetLogGroupFields gives the discovered fields with percentages, and query definitions (saved queries) can be created, listed and deleted.
- DescribeLogGroups returns name, creationTime, metricFilterCount, arn (with ":*"), logGroupArn, storedBytes, logGroupClass, deletionProtectionEnabled and bearerTokenAuthenticationEnabled; retentionInDays only once set. With `logGroupNamePattern` it leaves out storedBytes, deletionProtectionEnabled and bearerTokenAuthenticationEnabled. The pattern search is case-sensitive. `limit` above 50 is rejected.
- storedBytes grows with PutLogEvents on the group (325 for five short events) while every stream reports storedBytes 0.
- Log classes: STANDARD, INFREQUENT_ACCESS and DELIVERY are accepted; ESSENTIALS is rejected (the console's rename has not reached the emulator).
- CreateLogGroup with an existing name: ResourceAlreadyExistsException (409). An invalid name: InvalidParameterException quoting the pattern `[\.\-_/#A-Za-z0-9]+`. A KMS key that does not exist: "The specified KMS Key Id could not be found."
- PutRetentionPolicy accepts only 1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288, 3653. DeleteRetentionPolicy sets "Never expire".
- Deletion protection works: DeleteLogGroup on a protected group fails with InvalidParameterException "LogGroup has delete protection enabled. Disable delete protection before attempting to delete the resource."; PutLogGroupDeletionProtection turns it off.
- Deleting a missing group or stream, and reading a missing stream, answer ResourceNotFoundException (404), unlike several other emulator services.
- DescribeLogStreams pages hold 50 streams with a nextToken. `orderBy: LastEventTime` cannot be combined with `logStreamNamePrefix` ("Cannot order by LastEventTime with a logStreamNamePrefix."); the prefix is case-sensitive. A stream without events has no first, last or ingestion time.
- GetLogEvents without a token returns the newest events (tail); `startFromHead` returns the oldest. Going forward past the end returns the same token that was sent; going backward past the start returns no events. The emulator marks end tokens with a "/s" suffix; Playground does not rely on it.
- PutLogEvents rejects empty messages and out-of-order batches, and silently rejects events older than 14 days (`rejectedLogEventsInfo.tooOldLogEventEndIndex`).
- FilterLogEvents returns oldest first across streams, each event with its logStreamName and eventId. It returns a nextToken even when the page held every event; the following call returns no events and no token. Filter patterns work: terms (case-sensitive), quoted phrases, `?A ?B`, `-term`, `%regex%`, JSON `{ $.level = "ERROR" }` and numeric comparisons. A malformed pattern answers InvalidParameterException ("If a filter pattern starts with '{' it must end with '}'"). `logStreamNames` with a missing stream answers 404; combining it with `logStreamNamePrefix` is rejected.
- Logs Insights (probed 2026-12-08, release 1.0.1111):
  - Queries go from Scheduled to Complete in about half a second. Every record carries `@ptr`; `@timestamp` comes as `YYYY-MM-DD HH:mm:ss.SSS` in UTC. Statistics hold recordsMatched, recordsScanned, bytesScanned, logGroupsScanned and resultCount. `limit` works.
  - SOURCE: `logGroups()`, a class-only filter, `namePrefix: []` and `namePrefix: [""]` scan no log group. `SOURCE "a"` scans none and `SOURCE "a", "b"` scans only a. A SOURCE command wins over the `logGroupNames` parameter, and its START and END are ignored: StartQuery's startTime and endTime decide. So Playground drops the SOURCE line of the console's default query and sends the log groups and the range as parameters.
  - Without log groups (no parameter, no usable SOURCE), a classic query fails with MalformedQueryException "Invalid syntax while using query definition snippets...". A missing group answers ResourceNotFoundException "Log group '<name>' does not exist for account ID '000000000000'" (404 in Playground). A window that ends before the group was created fails with MalformedQueryException "Query's end date and time is either before the log groups creation time...". SQL together with `logGroupNames` fails ("Only one of the parameters...").
  - Error messages end with the Java SDK's request details "(Service: AWSLogs; Status Code: 400; ...; Proxy: null)", and the positions in syntax errors are offset by the SOURCE clause the emulator prepends. Playground passes MalformedQueryException through as a 400 with the message and removes the request details on the page.
  - `#` comments, `line_format` and `rare` are not supported; `not like` with a regex, `stats ... by` a field and PPL work.
  - Patterns and stats (probed 2026-12-18): `pattern @message` returns `@pattern` (variable tokens as `<*>`), `@sampleCount` and `@ratio`, also after `sort` and `limit`; `anomaly` must follow `pattern`. A stats command after `sort` or `limit` fails with MalformedQueryException "Compile Error - sort or limit must be used after last stats command". `stats ... by bin(2m)` returns the bin as a field named `bin(2m)` (`YYYY-MM-DD HH:mm:ss.SSS`, UTC) next to the aggregates; `count()` and `count(*)` are named as written, aliases replace them. Grouped stats include a row for records without the group field (the field is absent), and aggregates over a missing field come back as "". Logs Insights runs on INFREQUENT_ACCESS groups too.
  - Query definitions (probed 2026-12-18): PutQueryDefinition creates (IDs like `00000000-0000-4000-8000-00000000000N`) and, with an ID, replaces every field, so it renames and clears log groups that are left out. A second definition with a taken name fails with InvalidParameterException "A query with this name [<name>] already exists." (Playground answers 409 with its own message). An unknown ID on update or delete fails with ResourceNotFoundException "Query definition id is invalid..." as HTTP 400 (404 in Playground). DescribeQueryDefinitions returns queryDefinitionId, name, queryString, lastModified (ms), logGroupNames and queryLanguage "CWLI", and pages with `maxResults` and nextToken. Names may hold "/".
  - GetQueryResults with an unknown id answers InvalidParameterException (400). DescribeQueries returns each query as `SOURCE "<group>" START=<ms> END=<ms> | ...` with logGroupName, queryDuration and userIdentity. GetLogGroupFields, StopQuery and the query definition operations work.
- Live tail (probed 2026-12-18): StartLiveTail answers a sessionStart and then about ten empty sessionUpdates before it ends, even while events are written to the group. So Playground's live tail does not use it: it reads FilterLogEvents for each log group every 2 seconds, starting 5 seconds before Start and then 10 seconds before the newest event seen, and shows each event ID once. FilterLogEvents with `startTime` answers a nextToken even when complete; the next page is empty with no token, which ends each read.
- Lambda functions write to `/aws/lambda/<function>`; those groups belong to the Lambda builder's tests.

### Metrics, alarms and dashboards (probed 2026-11-15)

- **Metrics:**
  - ListMetrics shows a metric right after PutMetricData (no delay). It answered 318 metrics in one page, without a NextToken. Metrics cannot be deleted; they stay until the emulator restarts.
  - The emulator publishes metrics of its own: `AWS/Usage` from the start, and `AWS/Lambda` (dimension sets FunctionName, FunctionName + Resource, none), `AWS/SQS`, `AWS/SNS`, `AWS/Events`, `AWS/Logs`, `AWS/DynamoDB` and `AWS/ApiGateway` once those services are used. So "no metrics" never happens.
  - GetMetricData: SampleCount, Average, Sum, Minimum, Maximum and percentiles work; datapoints come newest first unless `ScanBy: TimestampAscending`. Buckets start from StartTime, not from round period boundaries. A metric without data answers an empty result (StatusCode Complete), labelled with the metric name. A 1-second period on high-resolution data still returns one point per minute.
  - Period 7 fails: InvalidParameterValueException "The parameter Period must be a value in the set [1, 5, 10, 20, 30]." (plus multiples of 60). Statistic "Foo" fails: ValidationException "The value for parameter MetricDataQueries.member.1.MetricStat.Stat is not a valid statistic." Playground checks both before calling.
- **Alarms:**
  - A new alarm is INSUFFICIENT_DATA ("Unchecked: Initial alarm creation"); the first evaluation followed about 0.5 s later up to release 1.0.553; since 1.0.1111 alarms are evaluated on each whole minute, so the first state change can take up to a minute. Breaching data gives ALARM with a reason like "Threshold Crossed: 1 out of the last 1 datapoints [50.0 (15/11/26 08:28:00)] was greater than the threshold (10.0) (minimum 1 datapoint for OK -> ALARM transition)."
  - Without data: `breaching` goes to ALARM, `notBreaching` to OK, `missing` stays INSUFFICIENT_DATA. M of N (2 of 3) with one datapoint stays INSUFFICIENT_DATA.
  - PutMetricAlarm on an existing name overwrites it and re-evaluates (history "Alarm "<name>" updated"); Playground's create answers 409 instead.
  - DescribeAlarms with a missing name, DescribeAlarmHistory of a missing alarm, DeleteAlarms and Enable/DisableAlarmActions on a missing name all succeed; Playground answers 404 for the alarm routes by checking first.
  - Validation: DatapointsToAlarm above EvaluationPeriods "DatapointsToAlarm must be less than or equal to EvaluationPeriods"; period 7 "Period must be 10, 20, 30 or a multiple of 60". Percentiles go in ExtendedStatistic.
  - DescribeAlarmHistory items: ConfigurationUpdate ("Alarm "<name>" created"/"updated"), StateUpdate ("Alarm updated from INSUFFICIENT_DATA to ALARM", HistoryData with old and new state) and Action ("Successfully executed action <topic ARN>"), newest first.
  - Alarm actions reach SNS: an ALARM notification ("Subject: ALARM: "<name>" in us-east-1", the JSON alarm message) reached an SQS queue subscribed to the topic, with the topic's default policy and with a policy allowing `cloudwatch.amazonaws.com`. The queue still needs a policy allowing the topic.
  - Alarm ARNs: `arn:aws:cloudwatch:us-east-1:000000000000:alarm:<name>`; TagResource and ListTagsForResource work on them.
- **Dashboards:**
  - PutDashboard on an existing name overwrites it (Playground's create answers 409). Invalid JSON: DashboardInvalidInputError (400) "The field DashboardBody must be a valid JSON object". A metric widget without `metrics` fails with "The dashboard body is invalid, there are 3 validation errors:" and a JSON list of `dataPath` / `message`. Unknown widget types and `{}` are accepted.
  - An invalid name: InvalidParameterValueException "The value for field DashboardName contains invalid characters. It can only contain alphanumerics, dash (-) and underscore (_)."
  - ListDashboards returns name, ARN (`arn:aws:cloudwatch::000000000000:dashboard/<name>`, no region), LastModified and Size (14 for `{"widgets":[]}` up to release 1.0.553; 1.0.1111 reports 38 for the same body, so the size is not the body length). GetDashboard of a missing name: `ResourceNotFound` (404) "Dashboard <name> does not exist". DeleteDashboards of a missing name succeeds.
  - TagResource and ListTagsForResource work on dashboard ARNs.
