# CloudWatch metric pages

The Metrics section's pages beyond Classic metrics: Query Studio, Explorer and Streams. Classic metrics is in [cloudwatch.md](cloudwatch.md).

Every screen here was built without a capture. Labels follow the console's conventions and the names the AWS documentation gives these settings.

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
- Container "Destination": "Firehose stream ARN" (typed: "Playground can't create Firehose streams. Enter the ARN of an existing stream."), "Output format" (JSON default), and the service role choice: "Create and use a new service role" (name `MetricStreams-FirehosePutRecords_<suffix>`) or "Use an existing service role" (roles that metric streams can assume are listed first).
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

- A running stream delivers: new metric data in its namespaces reaches the Firehose stream as JSON records, and the stream publishes `PublishErrorRate` under `AWS/CloudWatch/MetricStreams`.
- The emulator accepts a Firehose stream that does not exist and a Firehose ARN of any shape, so the form checks the ARN's shape itself. It refuses a role ARN that is not an IAM role ARN and a name with other characters.
- Basic statistics such as "Average" as additional statistics are refused for the JSON format.
- Updating a stream keeps its tags (tags sent with an update are ignored) and its state.
- Stopping or deleting a stream that does not exist succeeds; Playground checks first and answers not found.
- A missing stream's error message is "UnknownError"; Playground uses its own words.
