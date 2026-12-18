# CloudWatch dashboards screen specs

The dashboards part of CloudWatch: the dashboards list with its two tabs, the dashboard page and its widgets, and automatic dashboards. The rest of CloudWatch is in [cloudwatch.md](cloudwatch.md). Labels from the saved console pages of 2026-11-14 (capture 12 and 13) are verbatim. Everything else was built without a capture from console conventions and the CloudWatch dashboard body format, and is marked so.

Code: `apps/web/src/services/cloudwatch/dashboards/` and `apps/api/src/services/cloudwatch/dashboards/`.

## Dashboards list (capture 12)

- Breadcrumbs: CloudWatch > Dashboards. Tabs "Custom Dashboards" and "Automatic dashboards"; the open tab is in the URL (`?tab=automatic`).
- Each tab holds a full-page table with an h1 header (an h2 under the tabs in the console).

### Custom Dashboards tab (capture 12)

- Header "Custom Dashboards" "(0)" + Info. Actions: "Delete" (disabled without a selection), primary "Create dashboard". The console's "Share dashboard" is left out (see "Left out").
- Filter "Filter dashboards", pagination, "Preferences".
- Columns: selection (group label "Select dashboard"), Name (link) | Favorite | Last update (UTC) ("2026-11-15 08:29:46"). The console's Sharing column is left out.
- Favorite: a star button per row, "Add <name> to favorites" / "Remove <name> from favorites" (built without a capture). Favorites are kept in this browser, under `playground.cloudwatch.favoriteDashboards`; a renamed dashboard stays a favorite and a deleted one is dropped.
- Empty state: "No dashboards", "You have not created any dashboards.", link "Read more about Dashboards", button "Create dashboard".
- Delete (convention): "Delete dashboard" / "Delete dashboards", "Are you sure you want to delete the following dashboard(s)?", "Cancel", "Delete"; flash "Successfully deleted dashboard <name>." or "Successfully deleted <n> dashboards.".

### Create new dashboard dialog (capture 13)

- Modal "Create new dashboard". "Dashboard name" with placeholder "Dashboard name" and constraint `Valid characters in dashboard names include "0-9A-Za-z-_".` (also the error text).
- "Tags" with "A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs.", "No tags associated with the resource.", "Add new tag", "You can add up to 50 tags." (Playground counts down as tags are added).
- Footer "Cancel", primary "Create dashboard". Playground then opens the new dashboard with "Successfully created dashboard <name>.". A name that exists shows "A dashboard named <name> already exists." on the Name field (PutDashboard would overwrite it, so Playground checks first and answers 409).

### Automatic dashboards tab (built without a capture)

- Header "Automatic dashboards" "(n)", description "Dashboards CloudWatch builds from the metrics each service publishes."
- One row per namespace that has metrics, AWS namespaces first. Columns: Name (link; "Lambda" for `AWS/Lambda`, the namespace itself for custom ones) | Namespace | Metrics (count).
- Filter "Find automatic dashboards", pagination, "Preferences". Empty: "No automatic dashboards", "Automatic dashboards appear once a service publishes metrics."

## Dashboard page (built without a capture)

- Breadcrumbs: CloudWatch > Dashboards > `<name>`. Header h1 = the name, with a favorite star next to it.
- Header actions, left to right:
  - The time range control (1h, 3h, 12h, 1d, 3d, 1w and "Custom" absolute ranges).
  - Refresh, a split button whose menu "Auto refresh" offers Off, 10 seconds, 1 minute, 2 minutes, 5 minutes and 15 minutes. Refresh reloads every widget's data (metrics, log queries, alarm states).
  - "Add widget".
  - "Actions": "Save dashboard as", "Rename dashboard" (disabled with unsaved changes: "Save or discard the changes first."), "Delete dashboard", "View/edit source".
  - Primary "Save", enabled with unsaved changes.
- Unsaved changes show the info alert "The dashboard has unsaved changes. Choose Save to keep them." with the button "Discard changes". Save flashes "Dashboard <name> saved."; validation messages come back as warning flashes "CloudWatch returned a validation message".
- Empty: "This dashboard is empty", "Add a widget to graph your metrics, show text, alarms or log query results.", "Add widget".
- Not found: "Dashboard not found", "The dashboard <name> does not exist.", "View all dashboards".

### Grid

- CloudWatch's 24-column grid, 36 px rows with 8 px gaps. Each widget sits at its x, y, width and height; widgets without a position flow left to right below the placed ones, and a widget wider than the grid is cut to 24 columns.
- Each widget has, on hover or keyboard focus, a move handle ("Move <title>") and an actions menu ("Actions for <title>": "Edit", "Edit source", "Duplicate", "Delete"), and a resize corner ("Resize <title>"). Dragging moves or resizes in whole cells; the arrow keys on the handles move or resize by one cell. A widget that lands on others pushes them down.
- Every edit changes a draft of the stored widgets: fields Playground does not use (legends, axes, variables, `start`, `periodOverride`) are kept, and widgets it cannot show are saved unchanged.

### Widgets

- `metric`: rows of the `metrics` property. The "." shorthand repeats the value above. Row options: `id`, `label`, `stat`, `period`, `visible` (false sends the metric for expressions only). A row of only `{ "expression": ... }` is metric math, `SEARCH()` or a Metrics Insights `SELECT`; rows without an id get m1, m2... and e1, e2.... `annotations.horizontal` draws threshold lines. Views:
  - `timeSeries`: a line chart; with `stacked: true` a stacked area chart.
  - `singleValue` (Number): the latest value of each series.
  - `gauge`: the latest value within `yAxis.left.min` and `max`, as a bar.
  - `bar`: one horizontal bar per series at its latest value.
  - `pie`: a slice per series at its latest value.
  - `table`: label, last, minimum, maximum and average per series.
  - With `setPeriodToTimeRange`, number, gauge, bar and pie widgets ask for one value over the whole range.
- `text`: the Markdown's headings, paragraphs, lists, links (http, https and relative only; `[button:Text](url)` shows as a link), bold and code spans. No HTML.
- `alarm` (Alarm status): each listed alarm's name (link) and state, in the widget's order; an alarm that no longer exists shows "<name> - alarm not found".
- `log` (Logs table): the Logs Insights query over the dashboard's time range, one column per field (`@ptr` left out). Errors show "The query could not run." with "Retry".
- Any other type (explorer, custom): "Playground does not show <type> widgets. Saving the dashboard keeps it."

### Add widget dialog

- Modal "Add widget" with tiles. "Metrics" ("Graph the metrics you choose."): Line, Number, Gauge, Stacked area, Bar, Pie, Table. "Other content": Text, Alarm status, Logs table. "Cancel", primary "Next".
- New widgets go below the others: line, stacked area, bar and table 12 by 6, number 12 by 3, gauge and pie 6 by 6, text and alarm status 12 by 3, logs table 24 by 6.

### Widget editors

- Metric widget ("Add <type> widget" / "Edit widget", size max): "Widget title - optional", "Widget type" (the seven views), "Gauge range" (minimum and maximum, gauge only), the metrics browser with its graph, "Expressions" (Id, Expression, Label; "Add expression", "Remove"; the description lists the metric ids), "Graph only the expressions (the metrics stay in the widget for the expressions to use)", and "Widget preview". "Create widget" / "Update widget". Errors: "Choose at least one metric or add an expression.", "Show at least one metric.", "Start with a lowercase letter; use letters, numbers and underscores.", "Another row uses this id.", "Enter an expression.", "Enter a number for the minimum and the maximum.", "The maximum must be greater than the minimum.".
- Text widget ("Add text widget" / "Edit text widget"): "Markdown" with a live "Preview". Error "Enter some text.".
- Alarm status ("Add alarm status widget" / "Edit alarm status widget"): "Widget title - optional" (default "Alarm status"), an "Alarms" table with "Find alarms", Name and State. Error "Choose at least one alarm.".
- Logs table ("Add logs table widget" / "Edit logs table widget"): "Widget title - optional" (default "Logs table"), "Log groups" (up to 50), "Query" (default `fields @timestamp, @message, @logStream, @log | sort @timestamp desc | limit 20`). Saved as `SOURCE '<group>' | ...`, as the console stores it. Errors "Choose at least one log group.", "Enter a query.".
- "Edit source" ("Edit widget source"): the widget's JSON; "Update widget". It must be an object with a `type`.

### Dashboard actions

- "Save dashboard as": modal with "Dashboard name" (default `<name>-copy`) and "Save". Saves the dashboard as it is now, unsaved changes included, under the new name and opens it: "Successfully saved dashboard <name>.". The dashboard it came from is unchanged.
- "Rename dashboard": modal with "Dashboard name" and "Rename"; "Successfully renamed dashboard <old> to <new>.". CloudWatch has no rename, so Playground puts the body and tags under the new name and then deletes the old dashboard.
- A taken name shows "A dashboard named <name> already exists." on the Name field in both.
- "Delete dashboard": the list's delete dialog for this dashboard, then back to the list.
- "View/edit source": the whole body as JSON, "Update". Errors come from the body check ("The dashboard body is not valid JSON." and the others).

## Automatic dashboard page (built without a capture)

- Path `/cloudwatch/dashboards/automatic/<namespace>`. Breadcrumbs: CloudWatch > Dashboards > `<name>`; title `<name> | Dashboards`.
- Header h1 = "Lambda" (the namespace without "AWS/"), description "Built from the metrics in <namespace>.". Actions: the time range control, Refresh with auto refresh, "Save dashboard as" (copies it to a custom dashboard).
- Read-only widgets, 8 by 6, three to a row, titled "<metric>: <statistic>". Each graphs `SEARCH('{"<namespace>","<dimension>"...} MetricName="<metric>"', '<statistic>', 300)` over the dimension set most of that metric's data uses (one line per resource).
- The service's main graphs come first: Lambda Invocations, Duration, Errors, Throttles, ConcurrentExecutions, IteratorAge; SQS messages sent, received, deleted, visible, age of oldest, empty receives; SNS messages published, notifications delivered and failed, publish size; DynamoDB consumed read and write capacity, request latency, throttled requests, user and system errors; API Gateway Count, Latency, IntegrationLatency, 4XXError, 5XXError; EventBridge Invocations, TriggeredRules, MatchedEvents, FailedInvocations, PutEventsEntriesCount; EC2 CPU, network in and out, disk read and write bytes, status check failed; Logs incoming events and bytes, forwarded events, delivery errors. Then one graph per other metric, with Average.
- A namespace without metrics: "Automatic dashboard not found", "There are no metrics in the namespace <namespace>.", "View automatic dashboards".

## Left out

- "Share dashboard" and the Sharing column. Sharing creates a public link to the AWS console, signed in through Amazon Cognito; a console on your own machine has no public address to share.
- Dashboard variables, explorer and custom widgets (kept, not shown), the logs widget's bar, line and pie views, widget-level time ranges, "Period override", the time zone setting, "View in metrics" and the full-screen and "Enlarge" widget views.
- A warning when you leave a dashboard with unsaved changes.

## Emulator behaviour

Probed against the running emulator on 2026-12-18; see also "Metrics, alarms and dashboards" in [cloudwatch.md](cloudwatch.md).

- PutDashboard keeps any top-level fields (`start`, `periodOverride`) and returns them unchanged.
- Validation: an `alarm` widget without `alarms` fails ("Should have required property 'alarms'"); a `metric` widget without `metrics` fails ("Should have required property 'metrics'", "The metric widget should have specified a region and a data source or an alarm annotation"). An alarm ARN that does not exist, a `log` widget without a region, an unknown `view`, a gauge without a range, an invalid row id, a position off the grid (`x` 20 with `width` 10) and an empty `markdown` are all accepted.
- A body over 1 MB fails with LimitExceededException ("this emulator holds a dashboard document of at most 1048576 bytes"); a name over 255 characters with InvalidParameterValueException. Playground checks the size before creating or saving a dashboard.
- Deleting a dashboard deletes its tags: ListTagsForResource on its ARN then answers ResourceNotFoundException.
- `SEARCH('{"AWS/Lambda","FunctionName"} MetricName="Invocations"', 'Sum', 300)` returns one series per function, labelled "Invocations <function>"; the quoted schema works. A schema without dimensions (`{"AWS/Lambda"}`) matches only metrics without dimensions and returns one empty series labelled with the query id when there are none.
- Logs Insights: a `SOURCE '<group>'` command in a dashboard widget's query scans no log group, so Playground sends the groups as StartQuery's log group parameter and the rest of the query as the query.
