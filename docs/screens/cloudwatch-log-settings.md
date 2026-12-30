# CloudWatch log group settings

The log group settings that go beyond retention, deletion protection and tags: the list's extra columns, tabs and filters, the log group page's settings tabs, Create metric filter and Log Anomalies. The log groups list and the log group page themselves are in [cloudwatch.md](cloudwatch.md).

Every screen here was built without a capture. Labels follow the console's conventions and the names the AWS documentation gives these settings.

## Log groups list

- Tabs "Log groups", "Data sources - new" and "Summary". The table keeps its "Log groups (n)" heading inside the first tab.
- Columns in the console's order: Log group | Log class | Anomaly detection | Deletion protection | Bearer token authentication | Data protection | Sensitive data count | Retention | Account retention policy | Metric filters | Contributor Insights | Subscription filters.
  - Shown by default: Log group, Log class, Anomaly detection, Data protection, Retention, Metric filters and Subscription filters, so the table fits a 1440 px window with the side nav open. The others are turned on under "Preferences" > "Column preferences", next to the page size.
  - Anomaly detection: "Configure" or "1 detector" / "n detectors", a link to the group's Anomaly detection tab.
  - Bearer token authentication and Data protection: "On" / "Off" with the status icons Deletion protection uses.
  - Sensitive data count: events with sensitive data found in the last two weeks (the AWS/Logs LogEventsWithFindings metric).
  - Account retention policy: the name of the account retention policy that applies, or "-".
  - Every column sorts except Deletion protection and Bearer token authentication.
- "Filters" button after refresh. It opens a row of selects under the search: "Log class" (Any log class, Standard, Essentials, Delivery), "Deletion protection" (Any, On, Off), "Data protection" (Any, On, Off), "Anomaly detection" (Any, Configured, Not configured). The button shows "Filters (n)" while n filters are set.
- Data sources - new: table "Data sources" with Data source | Type | Format | Log groups.
- Summary: container "Summary" with Log groups, Stored bytes, a count per log class ("Standard log class", "Essentials log class", "Delivery log class"), Never expire, Deletion protection on, Data protection on, Metric filters, Subscription filters, Anomaly detection configured, Contributor Insights rules.

## Log group details

- All 18 fields in the console's order: (1) Log class, ARN, Creation time, Retention, Account retention policy, Stored bytes; (2) Metric filters, Subscription filters, Contributor Insights rules, KMS key ID, Deletion protection, Data protection; (3) Sensitive data count, Custom field indexes, Transformer, Anomaly detection, Bearer token authentication, Syslog ingestion.
- For a log group of another log class than Standard, every settings tab except Contributor Insights shows only "<tab> not available" and "Only log groups of the Standard log class have this setting. The log class of this log group is <log class>." (built without a capture).
- Custom field indexes, Transformer and Anomaly detection show "Configure" (or the count, "On", "n detectors") as a link that opens their tab.
- Actions adds "Edit bearer token authentication" and "Manage syslog ingestion" after "Edit deletion protection".
- Dialog "Edit bearer token authentication": a toggle "Bearer token authentication" ("Lets clients send log events to this log group over HTTP with a bearer token instead of signing each request."), primary button "Save".
- Dialog "Syslog ingestion": table "VPC endpoints (n)" with VPC endpoint ID | Name | VPC | Added and a "Remove" action; empty state "No VPC endpoints" / "Syslog ingestion is off for this log group." Below it "Add a VPC endpoint", a select of the account's VPC endpoints not used yet (name, ID and service name, VPC and state), with the button "Add VPC endpoint". Footer "Close".

## Log group tabs

Tabs in the console's order: Log streams, Tags, Data protection, Anomaly detection, Metric filters, Subscription filters, Contributor Insights, Field indexes, Transformer. The open tab is kept in the address (`?tab=metric-filters`), so other pages can link to a tab.

### Data protection

- Container "Data protection", description "Mask sensitive data as it is ingested, and audit where it is found."
- Without a policy: empty state "No data protection policy" with "Create data protection policy".
- With one: Data identifiers, Audit destination (link to the log group), Last updated, and the policy document with a copy button. Actions "Delete" and "Edit".
- Dialog "Create data protection policy" / "Edit data protection policy": multiselect "Managed data identifiers" (Email address, IP address, Credit card number), select "Audit destination - optional" ("No audit destination" or a log group). Primary button "Activate data protection" (create) or "Save".
- An edit keeps what the dialog has no field for: custom identifiers, other managed identifiers ("The policy also covers <names>. A save keeps that."), and audit destinations in S3 or Firehose.
- When the policy was deleted elsewhere, the warning says "The policy was deleted. Saving again creates a policy with these settings only."
- Delete asks "Delete the data protection policy of <log group>?".

### Anomaly detection

- Table "Anomaly detectors": Detector name | Status | Evaluation frequency | Filter pattern | Anomaly visibility time | Creation time. Actions "Delete", "Edit", "Create anomaly detector". The description links to Log Anomalies.
- Dialog "Create anomaly detector": "Detector name", "Evaluation frequency" (1 min, 5 min, 10 min, 15 min, 30 min, 1 hour; default 5 min), "Filter pattern - optional", "Anomaly visibility time" (7 to 90 days, default 7).
- Dialog "Edit anomaly detector <name>": an "Active" toggle and the same fields without the name. Only the changed fields are sent.

### Metric filters

- Table "Metric filters": Filter name | Filter pattern | Metric | Metric value | Default value | Unit | Dimensions. Actions "Edit", "Delete", "Create alarm", "Create metric filter".
- "Create alarm" opens Create alarm with the filter's metric (namespace and name) selected, through `?namespace=&metricName=` on the wizard's address. A filter with dimensions publishes one metric per dimension value, so for it the wizard opens without a metric.

### Create metric filter

A three-step wizard at `/cloudwatch/log-groups/<log group>/metric-filters/create`, which reads `?filterPattern=` (the log events page's "Create metric filter" fills it in). Edit uses the same wizard at `.../metric-filters/<filter>/edit`, with the filter name disabled.

1. "Define pattern": container "Create filter pattern" with "Filter pattern" ("Specify the terms or pattern to match in your log events to create metrics."). Container "Test pattern" with "Select log data to test" ("Custom log data" or one of the group's newest 50 log streams; a stream copies its newest 50 events into the box), "Log event messages" (one per line), button "Test pattern" and a "Results (n of m matched)" table: Event number | Event message | Extracted values.
2. "Assign metric": container "Create filter name" with "Filter name"; container "Metric details" with "Metric namespace", "Metric name", "Metric value", "Default value - optional", "Unit - optional", "Dimensions - optional" (up to 3, "Add dimension").
3. "Review and create" (or "Review and save"): "Step 1: Define pattern" and "Step 2: Assign metric" with "Edit" buttons. Submit "Create metric filter" or "Save changes".

A taken filter name is shown on the Filter name field. Dimensions and a default value can't be used together. An edit keeps the settings that the wizard has no field for, such as a filter that reads transformed log events.

### Subscription filters

- Table "Subscription filters": Name | Filter pattern | Destination ARN | Destination type | Distribution | Creation time. Actions "Delete", "Edit" and a "Create" dropdown with "Create Lambda subscription filter", "Create Kinesis subscription filter", "Create Firehose subscription filter".
- Dialog "Create <destination> subscription filter": the Lambda function picker, or "Kinesis data stream ARN" / "Firehose stream ARN" (the streams of the account or a typed ARN, with a refresh button and a button to create one in a new tab) with the service role field (new role or existing); "Distribution method" (By log stream, Random) for Kinesis; "Subscription filter pattern"; "Subscription filter name". Primary button "Start streaming".
- Each ARN is checked for its shape before anything is sent, with a message naming the expected form: `arn:aws:lambda:<region>:<account id>:function:<name>`, `arn:aws:kinesis:<region>:<account id>:stream/<name>` or `arn:aws:firehose:<region>:<account id>:deliverystream/<name>`. The Lambda picker also takes a typed function name, as the function pickers of other forms do, and sends it as the function's ARN.
- "Edit" opens "Edit <destination> subscription filter" with the stored values: the name can't be changed and the destination type stays; the primary button is "Save changes". A filter to another kind of destination can't be edited. The destination and its role are saved together: when they changed elsewhere, another destination or role is saved only by a second save.
- No OpenSearch Service destination: the console creates a Lambda function that forwards to the domain, which Playground does not build.
- For a Lambda destination Playground first lets CloudWatch Logs invoke the function, as the console does. A new role for a stream trusts CloudWatch Logs and may put records into that stream only. Both are removed again when the filter is refused. Deleting a Lambda filter also removes the invoke statement Playground added for it (one per log group and filter); other statements stay. A taken new role name: "A role named <name> already exists. Choose it as an existing role or enter another name." on the role field.

### Contributor Insights

- Table "Contributor Insights rules": Rule name | State | Keys | Aggregate on | Filters | Log format. Actions "View contributors", "Enable" / "Disable", "Edit", "Delete", "Create rule".
- Dialog "Create rule": "Rule name", "Log groups" (up to 20, starting with this log group), "Log format" (JSON, Common Log Format (CLF)), "Keys" (up to 4), "Aggregate on" (Count, Sum with "Value field"), "Filters - optional" (Match, Condition, Values; up to 4), checkbox "Create rule in enabled state".
- "Edit" opens "Edit rule <name>" with the stored values: the name can't be changed, the state stays as it is (no checkbox), and the primary button is "Save changes". The dialog reads the rule again when it opens.
- "View contributors" opens "Top contributors of <rule>": a graph with one line per contributor over the last hour in five-minute periods, then the contributors with one column per key and their value. Without contributors the graph shows "No data available." with "The rule found no contributors in the last hour."

### Field indexes

- Container "Field index policy" with Indexed fields, Source (Log group or Account), Last updated. Actions "Delete" and "Edit" (or "Create field index policy").
- Table "Field indexes": Field | Type | Category (Automatic, Custom, Default, Inactive) | Last scan time | Last event time.
- Dialog: "Fields to index", up to 20, "Add field".

### Transformer

- Table "Transformer": Order | Processor | Settings, with "Delete" and "Edit" (or "Create transformer").
- Dialog "Create transformer" / "Edit transformer": a segmented control "Edit processors with" (Form, JSON) above "Processors", and "Test transformer - optional" with log event messages and a results table (Event number | Original log | Transformed log).
- Form: one container "Processor n" per processor, with move up, move down and "Remove", a "Processor n type" select and the processor's settings; "Add processor" below (up to 20). A new transformer starts with Parse JSON. Covered processors and their fields: Parse JSON (Source, Destination), Grok (Source, Match), CSV (Source, Delimiter, Quote character, Columns), Parse key-value (Source, Destination, Field delimiter, Key-value delimiter, Key prefix, Non-match value, Overwrite if exists), Add keys (Key, Value, Overwrite if exists), Delete keys (Keys), Rename keys (Key, Rename to, Overwrite if exists), Copy value and Move keys (Source key, Target key, Overwrite if exists), Lowercase string, Uppercase string and Trim string (Keys), Split string (Source key, Delimiter), Substitute string (Source key, From (regular expression), To), Date time converter (Source key, Target key, Match patterns, Target format, Source timezone, Target timezone, Locale). Lists are comma-separated; the entry lists use "Add entry".
- JSON: the processors as PutTransformer takes them. Switching to the form refuses processors it doesn't cover ("The form covers ... Edit other processors as JSON."), and a saved transformer with such processors opens in JSON.
- When the transformer was deleted elsewhere, the warning says "The transformer was deleted. Saving again creates it with these processors."

## Log Anomalies

- Nav link "Log Anomalies" under Logs, after Log Analytics. Page header "Log Anomalies".
- Table "Anomalies": Priority | Anomaly | Log group | Anomaly detector | State | First seen | Last seen. Empty state "No anomalies".
- Table "Anomaly detectors": Detector name | Log group | Status | Evaluation frequency | Creation time, with "Delete" and "Edit". New detectors are created from a log group's Anomaly detection tab.

## Emulator behaviour

- Subscription filters: more than two per log group are accepted. A Lambda destination needs a resource policy statement for `logs.amazonaws.com` first. A missing Kinesis or Firehose stream is refused ("Could not deliver test message to specified Kinesis stream"). A put with an existing name replaces the filter and keeps its creation time; delivery follows the new pattern at once. A log group is refused as a destination.
- Data protection: the policy has exactly two statements, Audit and Deidentify, over the same data identifiers. Only EmailAddress, IpAddress and CreditCardNumber are detected; other managed identifiers and custom identifiers are stored but never match. Findings reach the audit log group as JSON, and the AWS/Logs LogEventsWithFindings metric counts them. After a delete, DescribeLogGroups reports the data protection status DELETED.
- Field indexes: the policy needs at least one field. Deleting a missing policy answers not found. A policy can hold `Fields`, `FieldsV2` (fields with a type) or both, but no field in both; a save changes only `Fields`.
- Transformer: the first processor must be a parser. Deleting a missing transformer answers not found; reading one returns an empty list. Every processor of the form works. Move keys needs a target key that already exists and moves the source under it (a missing target is refused with "No corresponding field"). An unknown timezone is ignored. Empty entry lists, key lists, match patterns and grok matches are refused.
- Anomaly detection: detectors stay in training and ListAnomalies is always empty. Visibility time defaults to 7 days.
- Contributor Insights: rules work end to end and report real contributors. A put with an existing name replaces the rule, and rules over several log groups work. The report gives each contributor's value per period only for periods with data.
- Metric filters: dimensions and a default value are refused together. Deleting a missing filter answers not found.
- Data sources: ListAggregateLogGroupSummaries puts every log group under the data source Unknown.
- Syslog ingestion: an unknown VPC endpoint is refused ("failed validation"). A log group takes several endpoints, and one endpoint can serve several log groups. Removing an endpoint the group doesn't use is refused. Interface endpoints stay in the state pending. A VPC takes only one CloudWatch Logs endpoint with private DNS.
