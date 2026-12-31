# CloudWatch metric pages

The Metrics section's pages beyond Classic metrics: Query Studio, Explorer and Streams. Classic metrics is in [cloudwatch.md](cloudwatch.md).

Every screen here was built without a capture. Labels follow the console's conventions and the names the AWS documentation gives these settings.

## Query Studio

- Side nav "Metrics" > "Query Studio". Description "Query your metrics with Metrics Insights SQL, graph the results and save queries to run again."
- Container "Metrics Insights query" with a segmented control "Builder" / "Editor" and the actions "Save as new query" (only while a saved query is open), "Save", "Run" (primary). While a saved query is open, the header says "Saved query: <name>".
- Builder: "Namespace", "Metric name" and "Statistic" (Average (AVG), Sum (SUM), Minimum (MIN), Maximum (MAX), Sample count (COUNT)) in three columns; "Filter by - optional" rows Dimension | Operator (=, !=) | Value with "Add filter"; then "Group by - optional" (dimensions of the metric), "Order by - optional" (None or a statistic, then Descending / Ascending) and "Limit - optional" (1 to 500). The SQL it writes shows under "SQL", for example `SELECT AVG(Latency) FROM "lc-shop" GROUP BY Api ORDER BY AVG() DESC LIMIT 10`. Names that are not plain identifiers are double-quoted; quotes in values are doubled.
- Switching to "Editor" copies the builder's SQL into the editor ("SQL query", the code editor in SQL mode). The editor's text does not go back to the builder.
- Run checks the builder ("Choose a namespace.", "Choose a metric.", the limit) or the editor ("Enter a query.", at most 2,048 characters). A refused query shows the error alert "The query could not be run" with the emulator's reason.
- Container "Query results" with the graph time range control (1h to 1w, Custom) in its header: the graph, then the table "Results (n)": Label | Data points | Minimum | Maximum | Latest value. Empty: "The query returned no data in this time range." Before the first run: "Run a query to see its results."
- Table "Saved queries (n)" with "Find saved queries": Name (the path with its folders, a link that opens the query in the editor and runs it) | Last updated. Actions "Delete" (typed confirmation; "Saved query <name> was deleted.") and "Rename".
- "Save" updates the open query ("Query <name> was saved."); without one, and with "Save as new query", it opens the dialog "Save query": "Query name" with the description 'Put the query in folders with slashes, for example "team/latency".' "Rename query" uses the same field with "Rename" ("Query <old> was renamed to <new>."). The name can't be empty, start or end with a slash, contain "//" or be taken. A rename changes only the name. When the query changed elsewhere, "Save" shows the warning below the editor, and a second "Save" replaces the new text.
- PromQL is left out: Playground has no way to run a PromQL query against the emulator, so the language choice is not shown, and saved PromQL and metric math queries are not listed.

## Explorer

- Side nav "Metrics" > "Explorer". Header h1, breadcrumb and document title all say "Explorer", the side nav item's name. Description "Graph one metric across its dimensions: filter it, aggregate it and split it into several graphs."
- Container "Metric": "Namespace", "Metric name" and "Statistic" (Average, Sum, Minimum, Maximum, Sample count) in three columns; "From" rows Dimension | Value with "Add filter" (empty: "All metrics with this name."); "Aggregate by" ("Across all metrics" or a dimension: one line per value) and "Split by" ("No split" or a dimension: one graph per value, up to 12).
- Container "Graphs (n)" with the graph time range control. Each graph has its title above it: "<metric> (<statistic>)", or "<dimension>: <value>" when split. Before a metric is chosen: "Choose a namespace and a metric to graph it." More than 12 values show an info alert "Showing the first 12 of n values of <dimension>. Add a filter under From to see the others."
- The graphs update as the settings change; there is no Run button. Each graph is one Metrics Insights query: `SELECT <statistic>(<metric>) FROM "<namespace>" WHERE <From filters> [AND <split dimension> = '<value>'] [GROUP BY <aggregate dimension>]`.
- The console's resource tag and property filters are left out: the emulator's metrics carry no resource tags, so tag filters and groups find nothing.

## Metric streams list

- Side nav "Metrics" > "Streams". Page title "Metric streams", breadcrumb "Streams".
- Table "Metric streams (n)" with the description "Metric streams send CloudWatch metrics continuously to an Amazon Data Firehose stream."
- Columns: Name (link to the stream) | State ("Running" / "Stopped" with status icons) | Output format (JSON, OpenTelemetry 1.0, OpenTelemetry 0.7) | Destination (the Firehose stream's name) | Created | Last updated.
- Search "Find metric streams" looks through the name, the Firehose stream ARN and the output format.
- Single selection. Actions after refresh: "Delete", "Stop" (running streams), "Start" (stopped streams), "Create metric stream" (primary).
- Empty state "No metric streams" / "No metric streams to display." with "Create metric stream".
- Delete is the typed confirmation ("delete"); its text says the Firehose stream and the role are kept. Success: "Metric stream <name> was deleted."
- Start and stop: "Metric stream <name> was started." / "... was stopped."

## Create metric stream

- Breadcrumb "Streams" > "Create metric stream"; the side navigation is closed. Description "Continuously stream CloudWatch metrics to an Amazon Data Firehose stream."
- Container "Metrics to be streamed": radio "All metrics", "Include namespaces", "Exclude namespaces". The two namespace choices show rows "Namespace" (suggests the namespaces that have metrics, any text allowed) and "Metric names - optional" (comma-separated; empty means every metric of the namespace), with "Add namespace" and "Remove".
- Container "Additional statistics - optional": rows "Namespace", "Metric name", "Statistics" (comma-separated, such as "p99, p50"), "Add additional statistics".
- Container "Destination": "Firehose stream ARN" (the Firehose streams of the account or a typed ARN, with a refresh button and "Create Firehose stream" in a new tab), "Output format" (JSON default), and the service role choice: "Create and use a new service role" (name `MetricStreams-FirehosePutRecords_<suffix>`) or "Use an existing service role" (roles that metric streams can assume are listed first).
- Container "Metric stream name": "Metric stream name", constraint "Up to 255 letters, numbers, hyphens (-) and underscores (_). The name can't be changed later."
- Container "Tags - optional" with the shared tags editor.
- Footer "Cancel", "Create metric stream". Success: "Metric stream <name> was created." and the stream's page opens.
- Checked in the form before sending: name (required, pattern, taken), Firehose ARN shape, role, at least one namespace for an include or exclude list, repeated namespaces, statistics (percentiles, TM, TC, TS, WM, PR and IQM only), tags. A taken name shows on the name field; a taken new role name shows on the role field.
- A new role trusts `streams.metrics.cloudwatch.amazonaws.com` and may put records to the chosen Firehose stream. It is removed again when the stream is refused.

## Metric stream page

- Title: the stream name. Actions "Delete", "Stop" or "Start", "Edit" (primary).
- Container "Details" in three columns: State, Output format, Metrics to be streamed | Firehose stream ARN, Service role ARN, ARN (with copy buttons) | Created, Last updated.
- Table "Included namespaces (n)" or "Excluded namespaces (n)": Namespace | Metric names ("All metrics" when none are listed). Left out for "All metrics".
- Table "Additional statistics (n)": Namespace | Metric name | Statistics. Empty: "No additional statistics. The stream sends minimum, maximum, sample count and sum."
- Tags table with "Manage tags" (dialog with the tags editor, "Save").
- A direct link to a missing stream shows "Metric stream not found" with "Go to metric streams".

## Edit metric stream

- Breadcrumb "Streams" > `<name>` > "Edit"; the side navigation is closed. Title "Edit <name>".
- The create page's containers without the name and the tags. The current role is selected as an existing role. Footer "Cancel", "Save changes". Success: "Metric stream <name> was updated."
- The stream keeps its state: a stopped stream stays stopped after an edit.

## Emulator behaviour

- Metrics Insights SQL runs: SELECT with AVG, SUM, MIN, MAX and COUNT, FROM a namespace or SCHEMA(), WHERE with =, !=, LIKE, IN and AND, GROUP BY, ORDER BY a statistic and LIMIT. A grouped query answers one series per group, labelled with the metric name and the group values; an ungrouped one is labelled with the query id. A syntax error answers 400 "Error in expression '<id>': Invalid syntax".
- Saved queries (metric data query definitions) keep any path; a taken path answers 409.
- Metrics Insights filters and groups on resource tags (`tag.<key>`) answer no data: the emulator's metrics carry no resource tags.

- A running stream delivers: new metric data in its namespaces reaches the Firehose stream as JSON records, and the stream publishes `PublishErrorRate` under `AWS/CloudWatch/MetricStreams`.
- The emulator accepts a Firehose stream that does not exist and a Firehose ARN of any shape, so the form checks the ARN's shape itself. It refuses a role ARN that is not an IAM role ARN and a name with other characters.
- Basic statistics such as "Average" as additional statistics are refused for the JSON format.
- Updating a stream keeps its tags (tags sent with an update are ignored) and its state.
- Stopping or deleting a stream that does not exist succeeds; Playground checks first and answers not found.
- A missing stream's error message is "UnknownError"; Playground uses its own words.
