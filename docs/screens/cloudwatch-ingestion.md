# CloudWatch Ingestion and Setup

The side nav's "Ingestion" and "Setup" pages, on the CloudWatch observability admin API (telemetry config, telemetry rules, telemetry pipelines, resource tags for telemetry) and CloudWatch's OTel enrichment. The side nav itself is in [cloudwatch.md](cloudwatch.md).

Every screen here was built without a capture. Labels follow the console's conventions and the names the AWS documentation gives these features.

## Ingestion

- Page `/cloudwatch/ingestion`, browser title `Ingestion | CloudWatch | us-east-1`, breadcrumbs CloudWatch > Ingestion. "Ingestion" is active in the side nav on every page below.
- Header h1 "Ingestion", description "See which telemetry your AWS resources send, turn it on with enablement rules and process it with pipelines."
- Tabs "Telemetry config", "Enablement rules", "Pipelines". The open tab is in the address (`?tab=telemetry-config`, `enablement-rules`, `pipelines`); Telemetry config is the default.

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
  - "Selection criteria - optional", placeholder `ResourceTags.env = 'prod'`, up to 2,048 characters.
- Container "Destination", for log rules only: "Log group name - optional" (placeholder `/aws/vpc-flow-logs/<resourceId>`, up to 512 characters), "Retention" (Never expire and the 22 CloudWatch Logs periods). For VPCs also "Traffic type" (All, Accept, Reject; default All) and "Maximum aggregation interval" (1 minute, 10 minutes; default 10 minutes).
- Footer "Cancel" and primary "Create rule" / "Save changes"; both return to the Enablement rules tab with "Enablement rule <name> was created." / "... was updated.".
- Editing keeps the rule's settings the form does not show (other delivery settings, a KMS key, a scope). A missing rule shows "Enablement rule not found" with "View enablement rules".

### Pipelines tab

- Table "Pipelines (n)", description "Pipelines read telemetry from a source, change it with processors and deliver it to destinations.", single selection, search "Find pipelines". Columns Name (link to its edit page) | Status (Active, Creating, Updating, Deleting, Create failed, Update failed) | Sources | Processors (the number) | Destinations | Created | Last updated. The list is checked every 2 seconds while a pipeline is changing.
- Actions "Delete", "Edit", primary "Create pipeline". Empty: "No pipelines", "Create a pipeline to process telemetry before CloudWatch stores it.", button "Create pipeline".
- Delete: "Delete pipeline" with "The pipeline stops processing telemetry. Telemetry it already delivered is kept."

### Create and edit pipeline

- Pages `/cloudwatch/ingestion/pipelines/create` ("Create pipeline") and `/cloudwatch/ingestion/pipelines/<name>/edit` ("Edit <name>", with "Status: <status> - <reason>" above the editor). The side nav is closed.
- Container "Pipeline details" (create only): "Pipeline name", constraint "3 to 28 lowercase letters, numbers and hyphens, starting with a letter."; messages for a short, long or badly formed name and "A pipeline with this name already exists.".
- Container "Pipeline configuration", description "The pipeline definition in YAML or JSON: a source, optional processors and one or more sinks.", a code editor (aria-label "Pipeline configuration") and a "Validate" button in the header. A new pipeline starts with a source `http` and a sink `cloudwatch_logs`. Validate shows "The configuration is valid." or "The configuration has n errors" with one line per error ("<field>: <message>"). An empty editor: "Enter the pipeline configuration."
- Saving checks the configuration first; a defective one is refused with its errors under the editor and nothing is created or changed.

## Setup

- Page `/cloudwatch/setup`, browser title `Setup | CloudWatch | us-east-1`, breadcrumbs CloudWatch > Setup. In the side nav "Setup" sits after a divider below the Metrics section.
- Header h1 "Setup", description "Settings for the telemetry of this account in this Region."
- Container "Resource tags for telemetry": description "Adds the tags of your AWS resources to the telemetry they send, so you can filter and group telemetry by tag. CloudWatch reads the tags through an AWS Resource Explorer managed view." Key-value pairs "Status" (On / Off / Impaired) and "Resource Explorer view" (the view's ARN with a copy button, "-" while off). Action primary "Turn on" or "Turn off"; flashes "Resource tags for telemetry was turned on." / "... turned off.".
- Container "OTel enrichment": description "Adds OpenTelemetry resource attributes, such as the resource ARN and its tags, to the metrics of AWS services so you can query them with PromQL." Key-value pairs "Status", "Resource tag labels" (Included / Not included), "Last updated", "Included namespaces" ("All supported namespaces" without filters; "<namespace> (<metrics>)" separated by semicolons) and "Excluded namespaces". Actions: primary "Turn on" while off; "Turn off" and "Edit" while on.
- Dialog "Turn on OTel enrichment" / "Edit OTel enrichment": checkbox "Include resource tag labels" (on by default) with "Adds the resource's tags to its metrics as labels. Without it, metrics get the resource ARN only."; "Include namespaces - optional" and "Exclude namespaces - optional", each a list of rows "Namespace" (placeholder `AWS/EC2`) and "Metric names - optional" (comma-separated), "Add namespace" / "Remove". Messages "Enter a namespace.", "Namespaces cannot start with a colon.", "Add up to 100 namespace filters in all.". Footer "Cancel" and primary "Turn on" / "Save changes".

## Left out of Playground

- Organization-wide telemetry config, organization telemetry rules and centralization rules: the emulator answers 501 for the organization's telemetry rules and resource lists, and Playground has no organization.
- Tags on telemetry rules and pipelines: the emulator's tagging operations are not implemented.
- S3 table integrations, connectors, dataset integrations and third-party (Azure) telemetry enrichments.
- Testing a pipeline with sample records and refreshing a pipeline.
- Rule settings for CloudTrail, load balancer, WAF, MSK and other delivery parameters, a KMS key and the VPC flow log format (edits keep the stored values).

## Emulator behaviour

- Telemetry config goes from Turning on to On (and Turning off to Off) about a second after the request. The resource list answers even while telemetry config is off; Playground shows it only while it is on, as AWS does. On a fresh emulator it holds the default VPC only.
- Enablement rules are stored but change nothing: a VPC log rule leaves the default VPC's logs at Disabled.
- The emulator accepts log sources that don't belong to the resource type and a rule without a resource type; the form offers only matching sources and needs a type.
- CreateTelemetryPipeline and UpdateTelemetryPipeline accept any configuration and any name; ValidateTelemetryPipelineConfiguration reports the defects. Playground validates before it saves and checks the name rule itself.
- Resource tags for telemetry answers "not found" until it is turned on the first time; Playground shows Off.
- StartOTelEnrichment while enrichment runs keeps the old settings, so Playground stops and starts it again to apply changed settings.
