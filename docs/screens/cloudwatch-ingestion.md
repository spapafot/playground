# CloudWatch Ingestion and Setup

The side nav's "Ingestion" and "Setup" pages, on the CloudWatch observability admin API (telemetry config, telemetry rules, telemetry pipelines, S3 table integrations, resource tags for telemetry) and CloudWatch's OTel enrichment. The side nav itself is in [cloudwatch.md](cloudwatch.md).

Every screen here was built without a capture. Labels follow the console's conventions and the names the AWS documentation gives these features.

## Ingestion

- Page `/cloudwatch/ingestion`, browser title `Ingestion | CloudWatch | us-east-1`, breadcrumbs CloudWatch > Ingestion. "Ingestion" is active in the side nav on every page below.
- Header h1 "Ingestion", description "See which telemetry your AWS resources send, turn it on with enablement rules and process it with pipelines."
- Tabs "Telemetry config", "Enablement rules", "Pipelines", "S3 table integrations". The open tab is in the address (`?tab=telemetry-config`, `enablement-rules`, `pipelines`, `s3-table-integrations`); Telemetry config is the default.

### Telemetry config tab

- Container "Telemetry config" with the description "Telemetry config finds the resources in this account and shows whether each one sends logs, metrics, traces and insights to CloudWatch." Its action is primary "Turn on telemetry config", or "Turn off telemetry config" while it is on or turning on. Flash: "Telemetry config is turning on." / "Telemetry config is turning off."
- Key-value pairs: "Status" (Off, Turning on, On, Turning off, Failed to turn on, Failed to turn off, with status icons) and "Failure reason" ("-" without one). The status is checked every 2 seconds while it is turning on or off.
- Turning on covers this Region only: the console's choice of other Regions is left out, as the emulator runs one Region.
- While it is on: table "Resources (n)", description "The resources in this account and Region, and the telemetry each one sends.", search "Find resources", columns Resource | Resource type | Logs | Metrics | Traces | Insights | Log source | Tags. Each telemetry column shows "Enabled" (success icon), "Disabled" (stopped icon) or "-" when the resource can't send that telemetry. Resource types show readable names ("VPC", "Lambda function"). Empty: "No resources", "Telemetry config found no resources in this account."
- While it is off: a container with "Turn on telemetry config to see the telemetry of your resources."

### Enablement rules tab

- Table "Enablement rules (n)" in a container, description "Rules turn on telemetry for every resource of a type, now and when new ones are created.", single selection, search "Find enablement rules". Columns Name | Resource type | Telemetry type | Log sources | Created | Last updated.
- Actions: "Delete", "Edit" (both need a selection), primary "Create rule". Empty: "No enablement rules", "Create a rule to turn on telemetry for a type of resource.", button "Create rule".
- Delete: the typed confirmation dialog "Delete enablement rule" with "Resources keep the telemetry the rule turned on; new resources no longer get it."; flash "Enablement rule <name> was deleted."

### Create and edit enablement rule

- Pages `/cloudwatch/ingestion/rules/create` ("Create enablement rule", title `Create enablement rule | Ingestion | ...`) and `/cloudwatch/ingestion/rules/<name>/edit` ("Edit <name>"). The side nav is closed. Description "Turn on telemetry for every resource of a type, including the ones created later."
- Container "Rule details":
  - "Rule name" (create only), constraint "Up to 100 letters, numbers and the characters - _ . # /". Messages: "Enter a rule name.", "Rule names can be up to 100 characters.", "Rule names can contain only letters, numbers and the characters - _ . # /", "A rule with this name already exists." (also when the API answers that the name is taken).
  - "Resource type": a filtered select of the 26 resource types with their API name as the description ("Choose a resource type.").
  - "Telemetry type": Logs, Metrics, Traces, Insights ("Choose a telemetry type.").
  - "Log sources - optional" (multiselect), only for log rules of VPCs (VPC flow logs), EKS clusters (API server, audit, authenticator, controller manager and scheduler logs) and Route 53 Resolver endpoints (Resolver query logs). Description "Without a choice, the rule turns on every log source of the resource."
  - "Log types - optional" (multiselect), only for log rules of resource types that deliver several kinds of logs: load balancers (access, connection, health check logs), CloudFront distributions (access, connection logs), S3 buckets (server access logs), Network Firewall firewalls (flow, alert, TLS logs), Config configuration recorders (configuration item logs), Security Hub (security finding logs), Bedrock knowledge bases and AgentCore payment managers (application logs) and the other AgentCore resources (application, usage logs). Description "Without a choice, the rule turns on the resource's default log types."
  - "Selection criteria - optional", placeholder `ResourceTags.env = 'prod'`, up to 2,048 characters.
- Container "Destination", for log rules only (not CloudWatch Omni, whose events go to a log group CloudWatch manages): "Log group name - optional" (placeholder `/aws/vpc-flow-logs/<resourceId>`, up to 512 characters), "Retention" (Never expire and the 22 CloudWatch Logs periods), "KMS key ARN - optional" ("Enter the ARN of a KMS key, such as arn:aws:kms:us-east-1:111122223333:key/<key id>." for anything else).
  - For VPCs also "Traffic type" (All, Accept, Reject; default All), "Maximum aggregation interval" (1 minute, 10 minutes; default 10 minutes), "Log format - optional" (fields such as `${srcaddr}` separated by spaces; "Enter the log format as fields such as ${srcaddr}, separated by spaces."), and for each EC2 tag field the format uses (`${interface-tag}`, `${instance-tag}`, `${asg-tag}` and their `-2` fields) an input "<Network interface / Instance / Auto Scaling group> tag key" ("Enter a tag key.", up to 128 characters, the second key different from the first; a `-2` field without the first one is refused). Checkbox "Update flow logs automatically" under "Configuration updates".
- Container "CloudTrail events" (CloudTrail log rules): code editor "Advanced event selectors - optional" with the API's JSON (`Name`, `FieldSelectors` with `Field` and `Equals`, `StartsWith`, `EndsWith`, `NotEquals`, `NotStartsWith`, `NotEndsWith`). Messages for bad JSON, an empty list, a selector without field selectors and unknown members.
- Container "Load balancer logs" (load balancer log rules): "Output format" (Default, Plain text, JSON) and, unless JSON, "Field delimiter - optional" (up to 5 characters, a Playground limit taken from CloudWatch Logs deliveries).
- Container "WAF logging" (WAF web ACL log rules): "Redacted fields - optional" (checkboxes URI path, Query string, HTTP method), "Redacted headers - optional" (comma-separated, up to 64 characters each, 100 redacted fields in all), "Filters - optional" (rows Behavior Keep logs / Drop logs, Requirement Meets all conditions / Meets any condition, Rule actions (Allow, Block, Count, CAPTCHA, Challenge, Excluded as count), Labels (comma-separated); "Add filter", "Remove"; "Choose a rule action or enter a label." for a row without either; label pattern and length messages) and, with at least one filter, "Default behavior".
- Container "Monitoring" (MSK metric rules): "Enhanced monitoring level" (Default, Per broker, Per topic per broker, Per topic per partition).
- Footer "Cancel" and primary "Create rule" / "Save changes"; both return to the Enablement rules tab with "Enablement rule <name> was created." / "... was updated.".
- Every setting is shown only for the resource and telemetry type it applies to, and the ones that don't apply are cleared on save. Editing keeps the settings the form does not show (target Regions, a scope). A missing rule shows "Enablement rule not found" with "View enablement rules".

### Pipelines tab

- Table "Pipelines (n)", description "Pipelines read telemetry from a source, change it with processors and deliver it to destinations.", single selection, search "Find pipelines". Columns Name (link to its edit page) | Status (Active, Creating, Updating, Deleting, Create failed, Update failed) | Sources | Processors (the number) | Destinations | Created | Last updated. The list is checked every 2 seconds while a pipeline is changing.
- Actions "Delete", "Refresh pipeline", "Edit", primary "Create pipeline". Empty: "No pipelines", "Create a pipeline to process telemetry before CloudWatch stores it.", button "Create pipeline".
- "Refresh pipeline" re-discovers the selected pipeline's sources. It is enabled only for Active and Update failed pipelines (disabled reason "Only active pipelines and pipelines whose update failed can be refreshed."). Flash "Pipeline <name> is refreshing its sources."; a refresh that is still running is refused with "A refresh of the pipeline is already running".
- Delete: "Delete pipeline" with "The pipeline stops processing telemetry. Telemetry it already delivered is kept."

### Create and edit pipeline

- Pages `/cloudwatch/ingestion/pipelines/create` ("Create pipeline") and `/cloudwatch/ingestion/pipelines/<name>/edit` ("Edit <name>", with "Status: <status> - <reason>" above the editor and, after a refresh, "Last refreshed: <time> - <n> of <m> sources active"). The side nav is closed.
- Container "Pipeline details" (create only): "Pipeline name", constraint "3 to 28 lowercase letters, numbers and hyphens, starting with a letter."; messages for a short, long or badly formed name and "A pipeline with this name already exists.".
- Container "Pipeline configuration", description "The pipeline definition in YAML or JSON: a source, optional processors and one or more sinks.", a code editor (aria-label "Pipeline configuration") and a "Validate" button in the header. A new pipeline starts with a source `http` and a sink `cloudwatch_logs`. Validate shows "The configuration is valid." or "The configuration has n errors" with one line per error ("<field>: <message>"). An empty editor: "Enter the pipeline configuration."
- Saving checks the configuration first; a defective one is refused with its errors under the editor and nothing is created or changed. "Validate" and "Test pipeline" never save.
- Container "Test pipeline", description "Run sample records through the processors in the editor. Nothing is saved or delivered.", header button "Test pipeline". "Record format" (Text, JSON), "Signal type" (Logs, Metrics), "Sample records" (a text area, one record per line, up to 100, each up to 256 KB). Messages "Enter at least one sample record.", "Enter up to 100 sample records.", "Record <n> is not valid JSON.", "Enter the pipeline configuration before you test it.".
- Results: table "Results" with "Every record was processed." or "<n> of <m> records could not be processed.", columns Record | Sample record | Processed record (the record the processors produced, or the record's error with an error icon). A refused test (a defective configuration) shows the alert "The pipeline could not be tested" with the reason.

### S3 table integrations tab

- The AWS console creates the integration from CloudWatch Logs "Settings" > "Global" ("Create S3 Table Integration"); Playground keeps it with the other ingestion settings on this tab.
- Table "S3 table integrations (n)" in a container, description "An S3 table integration makes your CloudWatch Logs data available as Apache Iceberg tables in Amazon S3 Tables, for analytics tools such as Amazon Athena.", single selection, search "Find S3 table integrations". Columns Integration ARN (with a copy button) | Status (Active, Deleting) | Destination table bucket (the table bucket's ARN with a copy button) | Encryption (SSE-S3, SSE-KMS) | Service role (the role's name, linked to the IAM role) | Created.
- Actions "Delete" (needs a selection) and primary "Create S3 table integration". An account has one integration in each Region: while one exists, the create button is disabled with "An account can have one S3 table integration in each Region. Delete it to create another."
- Empty: "No S3 table integrations", "Create an integration to query your logs with analytics tools that read Apache Iceberg tables.", button "Create S3 table integration".
- Delete: "Delete S3 table integration" with "CloudWatch Logs stops delivering log events to its tables."; flash "S3 table integration <ARN> was deleted.". A role Playground made for the integration stays, as in AWS.

### Create S3 table integration

- Page `/cloudwatch/ingestion/s3-table-integrations/create` ("Create S3 table integration", title `Create S3 table integration | Ingestion | ...`), description "Make your CloudWatch Logs data available as Apache Iceberg tables in a table bucket that CloudWatch manages." The side nav is closed.
- Container "Encryption", description "How the integration's tables are encrypted.": radio buttons "Server-side encryption with Amazon S3 managed keys (SSE-S3)" (default) and "Server-side encryption with AWS Key Management Service keys (SSE-KMS)". SSE-KMS shows "AWS KMS key" (the customer managed keys, or a typed ARN), description "Choose a customer managed key or enter its ARN. The key policy must let CloudWatch and S3 Tables use the key." Messages "Choose a KMS key." and "Enter the ARN of a KMS key, such as arn:aws:kms:us-east-1:111122223333:key/<key id>." (an alias or key ID is refused).
- Container "Service role", description "CloudWatch Logs assumes this role to write log events to the tables.": "Create and use a new service role" (default, "Service role name" `CloudWatchLogsS3TablesRole_<4 characters>`) or "Use an existing service role" (roles that trust `logs.amazonaws.com` first). A new role trusts `logs.amazonaws.com` and may call `logs:integrateWithS3Table`. A taken role name: "A role named <name> already exists. Choose it as an existing role or enter another name." on the role field.
- Footer "Cancel" and primary "Create S3 table integration"; success returns to the tab with "The S3 table integration was created.". With an integration already there the page shows "This account already has an S3 table integration in this Region. Delete it to create another." and the button is disabled. Playground checks this before it makes a new role, and deletes a role it made when the create still fails.
- Left out: the console's "Enable all log sources and types to be available in the S3 table" checkbox and the data sources an integration is associated with (CloudWatch Logs' own operations).

## Setup

- Page `/cloudwatch/setup`, browser title `Setup | CloudWatch | us-east-1`, breadcrumbs CloudWatch > Setup. In the side nav "Setup" sits after a divider below the Metrics section.
- Header h1 "Setup", description "Settings for the telemetry of this account in this Region."
- Container "Resource tags for telemetry": description "Adds the tags of your AWS resources to the telemetry they send, so you can filter and group telemetry by tag. CloudWatch reads the tags through an AWS Resource Explorer managed view." Key-value pairs "Status" (On / Off / Impaired) and "Resource Explorer view" (the view's ARN with a copy button, "-" while off). Action primary "Turn on" or "Turn off"; flashes "Resource tags for telemetry was turned on." / "... turned off.".
- Container "OTel enrichment": description "Adds OpenTelemetry resource attributes, such as the resource ARN and its tags, to the metrics of AWS services so you can query them with PromQL." Key-value pairs "Status", "Resource tag labels" (Included / Not included), "Last updated", "Included namespaces" ("All supported namespaces" without filters; "<namespace> (<metrics>)" separated by semicolons) and "Excluded namespaces". Actions: primary "Turn on" while off; "Turn off" and "Edit" while on.
- Dialog "Turn on OTel enrichment" / "Edit OTel enrichment": checkbox "Include resource tag labels" (on by default) with "Adds the resource's tags to its metrics as labels. Without it, metrics get the resource ARN only."; "Include namespaces - optional" and "Exclude namespaces - optional", each a list of rows "Namespace" (placeholder `AWS/EC2`) and "Metric names - optional" (comma-separated), "Add namespace" / "Remove". Messages "Enter a namespace.", "Namespaces cannot start with a colon.", "Add up to 100 namespace filters in all.". Footer "Cancel" and primary "Turn on" / "Save changes".

## Left out of Playground

- Organization-wide telemetry config, organization telemetry rules and organization centralization rules: the emulator answers 501 for the organization's telemetry rules and resource lists, and Playground has no organization.
- Tags on telemetry rules and pipelines: the emulator's tagging operations are not implemented.
- Connectors, dataset integrations and third-party (Azure) telemetry enrichments: products for other clouds and third parties.
- Tags on S3 table integrations: the emulator's tagging operations are not implemented.
- Target Regions of a rule ("Target regions", "All regions"): Playground covers one Region, as for telemetry config. Edits keep a rule's stored Regions.

## Emulator behaviour

- Telemetry config goes from Turning on to On (and Turning off to Off) about a second after the request. The resource list answers even while telemetry config is off; Playground shows it only while it is on, as AWS does. On a fresh emulator it holds the default VPC only.
- Enablement rules are stored but change nothing: a VPC log rule leaves the default VPC's logs at Disabled.
- The emulator accepts log sources that don't belong to the resource type and a rule without a resource type; the form offers only matching sources and needs a type.
- The emulator stores every delivery setting as sent and checks only the API's own rules (enum values, the KMS key ARN pattern, label pattern, tag key counts and lengths); it does not check that a setting matches the resource type, that the KMS key exists or the field delimiter's length.
- CreateTelemetryPipeline and UpdateTelemetryPipeline accept any configuration and any name; ValidateTelemetryPipelineConfiguration reports the defects. Playground validates before it saves and checks the name rule itself.
- TestTelemetryPipeline runs only the processors csv, parse_json, add_entries, delete_entries, rename_keys, copy_values, lowercase_string, uppercase_string, trim_string, substitute_string and split_string; a configuration with any other processor is refused with a message that lists them. Metric signals are processed like log records. A text record reaches the processors as its `message` field.
- StartTelemetryPipelineRefresh is refused while the pipeline is Creating or Updating and while a refresh started in the last 3 seconds still runs. GetTelemetryPipeline then reports the refresh time and "0 of 1" sources active, "1 of 1" once it finishes.
- Resource tags for telemetry answers "not found" until it is turned on the first time; Playground shows Off.
- StartOTelEnrichment while enrichment runs keeps the old settings, so Playground stops and starts it again to apply changed settings.
- An S3 table integration is Active as soon as it is created and the emulator does not check its role: a role that does not exist, or one CloudWatch Logs cannot assume, is accepted. A KMS key ARN only has to look like an ARN (the key need not exist; an alias ARN is accepted too) and SSE-KMS without a key is accepted; Playground asks for a key ARN. The destination table bucket (`aws-cloudwatch-telemetry-<id>`) is only reported: no table bucket exists behind it.
- A second integration is refused with "Only one S3 Table integration is allowed per account". Reading or deleting a missing integration answers 404.
