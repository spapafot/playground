# Service coverage

What the real AWS console offers for each service, what Playground has built, and what is missing. Use it to plan improvements. Audited on 2026-11-15 at the end of Wave 3 and updated the same day for the API Gateway, CloudWatch, Lambda Monitor and S3 capture work, from the screen specs (`docs/screens/`) and the code (`apps/web/src/services/`, `apps/api/src/services/`).

The emulator cells were re-checked against emulator release 1.0.1111 on 2026-12-08, with a probe and a scan of the emulator source. Notes say "probed 2026-12-08" or "implemented in 1.0.1111 (source)" where a cell changed.

The optional [combined Docker image](docker.md) packages the existing console with AWS Emulator.
It adds no console service features or changes to the counts below. Its SDK gateway was checked
on 2026-12-12 against emulator 1.0.1207 for S3 object operations and EventBridge delivery to SQS,
from a host application and another container. The rest of the coverage remains at the recorded
per-service baselines. All resource state remains temporary.

**This index and the files in [`service-coverage/`](service-coverage/) are the single source of truth for what Playground has.** An agent working on one service reads that service file, not the other services. Other docs link here instead of repeating the list.

**Rule: every session that adds, changes or removes a feature updates that service file under `docs/service-coverage/` and the matching summary row in this index, in the same commit.** That means:

- the service file's rows (status, emulator cell, notes) and the counts in its summary row here;
- the "Cross-service gaps", "Quick wins" and "Probe and capture backlog" sections when the change affects them;
- any `Probe` cell a probe settled, replaced by the result;
- for a new service, a new file under `docs/service-coverage/` and a summary row here.

If the code and these files disagree, fix the files.

## How to read the tables

Each row is one console area: a side nav item, a tab, a page, an action or a setting, in console order.

| Column       | Values                                                                                                                                    |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Kind         | `Nav` (side nav item), `Tab`, `Page`, `Action`, `Setting`, `Shell` (top bar, menus, Console Home)                                         |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` (the notes say why)                                         |
| Emulator     | `Works` (exercised or recorded as implemented), `Partial`, `Stub (501)`, `Probe` (unknown, check with a script first), `-` (console-only) |
| Improvements | Ranked per service, with effort `S` (hours), `M` (a day or two), `L` (several days)                                                       |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe script against the emulator first, because the emulator differs from AWS in places that shape the UI.

## Summary

| Service                                               | Built | Partial | Missing | Out of scope | Gaps the emulator supports | Gaps to probe | Next steps                                                                                                           |
| ----------------------------------------------------- | ----- | ------- | ------- | ------------ | -------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| [Shell and Console Home](service-coverage/shell.md)   | 19    | 3       | 2       | 9            | 1                          | 0             | Recently visited in the Services menu, topic help, resource search                                                   |
| [S3](service-coverage/s3.md)                          | 16    | 11      | 32      | 1            | 10                         | 25            | Edit bucket policy/CORS/encryption, show versions, event notifications                                               |
| [SQS](service-coverage/sqs.md)                        | 25    | 0       | 3       | 0            | 0                          | 3             | Start DLQ redrive, capture the new tabs and the dialogs                                                              |
| [DynamoDB](service-coverage/dynamodb.md)              | 18    | 6       | 24      | 3            | 10                         | 12            | PartiQL editor, secondary indexes, streams tab                                                                       |
| [SNS](service-coverage/sns.md)                        | 29    | 2       | 7       | 0            | 1                          | 7             | Confirm pending subscriptions, delivery status logging, KMS key Select                                               |
| [EventBridge](service-coverage/eventbridge.md)        | 22    | 7       | 10      | 5            | 6                          | 10            | Scheduler, archives and replays, Pipes                                                                               |
| [IAM](service-coverage/iam.md)                        | 28    | 5       | 22      | 2            | 8                          | 14            | Inline policies, edit role summary, policy list actions                                                              |
| [CloudWatch](service-coverage/cloudwatch.md)          | 23    | 6       | 33      | 5            | 10                         | 19            | Alarm edit and tags, dashboard widget editing, Log Analytics saved queries                                           |
| [Lambda](service-coverage/lambda.md)                  | 18    | 9       | 29      | 2            | 15                         | 16            | More trigger sources, .zip download/upload, Web Functions                                                            |
| [API Gateway](service-coverage/apigateway.md)         | 22    | 7       | 20      | 0            | 6                          | 19            | REST Enable CORS, editing after create, authorizers                                                                  |
| [EC2](service-coverage/ec2.md)                        | 91    | 3       | 66      | 15           | 30                         | 21            | Spot and Reserved pages, instance alarms, Allowed AMIs                                                               |
| [Cognito](service-coverage/cognito.md)                | 59    | 8       | 16      | 4            | 5                          | 8             | Threat protection and log streaming (Plus), device actions, KMS key picker                                           |
| [ECR](service-coverage/ecr.md)                        | 17    | 4       | 0       | 6            | 2                          | 1             | Customer managed KMS key, lifecycle policies, scanning                                                               |
| [ECS](service-coverage/ecs.md)                        | 31    | 0       | 0       | 10           | 0                          | 5             | Capture the resource pages, Logs tabs, load balancing in Create service                                              |
| [Bedrock](service-coverage/bedrock.md)                | 41    | 1       | 16      | 19           | 4                          | 2             | Copy model, evaluations RAG tab and report, blueprint stage copy                                                     |
| [Bedrock AgentCore](service-coverage/agentcore.md)    | 26    | 1       | 13      | 11           | 10                         | 1             | Workload identities, Edit gateway target, memory events                                                              |
| [Aurora and RDS](service-coverage/rds.md)             | 62    | 2       | 5       | 19           | 4                          | 0             | Tags on groups, Recommendations badge, capture pages with databases                                                  |
| [Secrets Manager](service-coverage/secretsmanager.md) | 21    | 4       | 0       | 7            | 4                          | 0             | Redshift table, policy statement panel, rotation strategy                                                            |
| [KMS](service-coverage/kms.md)                        | 22    | 0       | 9       | 8            | 7                          | 2             | Key pickers on other services, asymmetric and HMAC keys, key policy default view                                     |
| [Lightsail](service-coverage/lightsail.md)            | 52    | 6       | 5       | 10           | 5                          | 4             | Container custom domains, bucket logging and CORS, capture resource pages                                            |
| [VPC](service-coverage/vpc.md)                        | 29    | 3       | 33      | 9            | 21                         | 12            | NAT gateways, network ACLs and DHCP option sets, endpoints                                                           |
| [Amplify](service-coverage/amplify.md)                | 23    | 3       | 0       | 2            | 2                          | 0             | Route 53 hosted zones for Add domain, Metrics custom range, capture the populated alarms, notifications and firewall |

"Gaps the emulator supports" counts `Missing` or `Partial` rows whose emulator cell is `Works`. "Gaps to probe" counts those whose emulator cell is `Probe`.

## Cross-service gaps

Playground's services were built one at a time, so several links between them are still missing even though both ends exist:

- **Lambda as a target:** done for API Gateway, EventBridge and SNS (2026-12-08): each uses the shared function picker and adds the resource-based policy statement for its service principal and the API, rule or topic ARN, without which the emulator delivers nothing. SNS also adds the queue policy statement for SQS endpoints, so both services now set up queue delivery themselves. S3 event notifications are the remaining source (below).
- **Lambda triggers:** Add trigger offers SQS only. API Gateway, EventBridge and SNS now add the function's invoke permission from their own pages, and the function's Configuration > Permissions page can add one by hand (2026-12-08), but the Lambda function page cannot start those connections itself or list them as triggers.
- **S3 event notifications:** not built, so S3 does not connect to SQS, SNS, Lambda or EventBridge yet.
- **Metrics:** CloudWatch metrics and the shared `MetricChart` are built, and Lambda Monitor and the SQS and EC2 instance Monitoring tabs use them. Probed 2026-11-15, the emulator publishes AWS/Lambda, AWS/SQS, AWS/SNS, AWS/DynamoDB, AWS/ApiGateway (HTTP APIs) and AWS/Events metrics almost at once, so the DynamoDB Monitor tab can be built next. Since release 1.0.1111 (probed 2026-12-08) it also publishes AWS/EC2 metrics by InstanceId about 2 s after launch (values 0) and SQS NumberOfEmptyReceives. S3 publishes no metrics.
- **EC2 instance alarms:** the EC2 Dashboard "Instance alarms" widget, the instance "Status and alarms" Alarms section and "Manage CloudWatch alarms" are not built. CloudWatch alarms exist in Playground, and since release 1.0.1111 the emulator publishes AWS/EC2 metrics (probed 2026-12-08), so all three can be built; the instance Monitoring tab already graphs those metrics (2026-12-08). Alarms are now evaluated on each whole minute, so the first state change takes up to about 60 s.
- **Lambda VPC configuration:** the Lambda Configuration "VPC" section is missing. VPCs, subnets and security groups are now readable through `/api/ec2/network/*`, with `VpcSelect`, `SubnetSelect` and `SecurityGroupMultiselect` in `apps/web/src/services/ec2/components`. The VPC console now exists, so the section can link its VPC and subnets with `VpcLink` and `SubnetLink` (`apps/web/src/services/vpc/components/network-links.tsx`), as the EC2 pages do.
- **VPC from other services:** EC2's launch form "Create new subnet" and its network pickers could open the VPC pages (Create subnet takes `?vpcId=`); RDS subnet groups, Lambda and AgentCore show VPC and subnet IDs as text.
- **IAM instance profiles:** EC2's "Modify IAM role" and the launch form's IAM instance profile list instance profiles, but IAM has no instance profile pages, and Create role does not create the instance profile the console makes for EC2 roles. Nothing in Playground creates one yet.
- **Auto Scaling target tracking alarms:** PutScalingPolicy returns two alarm names, but the emulator creates no such alarms (not re-probed on 1.0.1111, which publishes AWS/EC2 metrics by InstanceId), so target tracking policies never scale and would not show in CloudWatch alarm pages.
- **S3 for trust store bundles:** Create trust store takes a typed S3 URI of the CA bundle. There is no "Browse S3" picker, although Playground's S3 pages can upload the bundle.
- **Cognito authorizers in API Gateway:** user pools and app clients now exist in Playground, but the API Gateway pages have no authorizers (REST Cognito authorizers, HTTP API JWT authorizers). The emulator has open bug reports on both, so probe first.
- **Cognito Lambda triggers:** Extensions attaches Playground Lambda functions to a pool, but the Lambda function page does not show Cognito as a trigger source, and the emulator's bug reports say several triggers are not invoked.
- **KMS and SES for Cognito:** Playground now has a KMS console, but Cognito does not use it yet: encryption at rest stays read-only and the custom email and SMS sender triggers (which need a key) cannot be added. Playground has no SES client, so "Send email with Amazon SES" takes a typed FROM address instead of a verified identity picker.
- **KMS key pickers:** the KMS console (customer managed and AWS managed keys) exists since 2026-11-21, but the other services still show or take keys as text: Cognito, ECR, Bedrock guardrails, AgentCore token vault, S3, SNS, SQS, CloudWatch Logs, DynamoDB, EC2 (EBS), Lambda and EventBridge. RDS and Secrets Manager have their own pickers. The list and the details per service are in [kms.md](service-coverage/kms.md) "Follow-on".
- **Lambda for Secrets Manager rotation:** the rotation function picker lists Playground Lambda functions, but rotation only runs when the function's resource-based policy lets `secretsmanager.amazonaws.com` invoke it and its role can call Secrets Manager. Since 2026-12-08 the function's Configuration > Permissions page can add that statement ("Add permissions" with the service principal `secretsmanager.amazonaws.com`), but the rotation pages do not add it themselves as API Gateway, EventBridge and SNS do. The KMS key pickers of Secrets Manager read KMS directly; Cognito, ECR and S3 still show keys as text.
- **RDS and the other services:** RDS reads Secrets Manager (managed master passwords, the query editor's credentials, proxy secrets), IAM (proxy and export roles), S3 (exports), KMS and SNS (event subscriptions, which the emulator never delivers) through its own clients, and the EC2 network pickers. The RDS pages show secret ARNs as text and do not link to the Secrets Manager pages yet.
- **IAM for Cognito:** group roles, the SMS role and the user import role use IAM roles (Cognito can create the last two with the right trust policy); IAM has no Identity providers page for OIDC roles that trust a user pool.
- **ECS and the other services:** ECS reads EC2 subnets and security groups for awsvpc networking, IAM roles (Create default role makes `ecsTaskExecutionRole`) and Playground's ECR images. Still missing: the Logs tabs that would open the `awslogs` log group in CloudWatch Logs, load balancers and target groups (built in EC2) in Create service, and Cloud Map namespaces for Service Connect.
- **Amplify and the other services:** Amplify deploys from Playground S3 buckets (adding the bucket policy statement it needs), picks IAM service roles, creates CloudWatch alarms and SNS topics (notifications and alarm actions) and a WAFv2 web ACL for the firewall. Still missing: Route 53 (no module, so Add domain lists no hosted zones) and a WAF console to manage the web ACLs it creates. Alarms link to their CloudWatch alarm page.

## Quick wins

Small (`S`) items whose emulator side already works:

| Service    | Improvement                                                                      |
| ---------- | -------------------------------------------------------------------------------- |
| IAM        | Create inline policies on roles, users and groups (the API route already exists) |
| IAM        | Policies list Actions: Attach, Detach                                            |
| Lambda     | Account-wide Event source mappings page                                          |
| Lambda     | Download .zip (the API already fetches it)                                       |
| Lambda     | Monitor: Failed invocations and Most expensive invocations from logs             |
| DynamoDB   | Exports and streams tab; Update table class page                                 |
| CloudWatch | Custom time range on Log events and Search log group                             |
| CloudWatch | Alarm tags (TagResource works on alarm ARNs)                                     |
| Shell      | "Global" in IAM page titles                                                      |
| EC2        | Spot Requests list and detail, read-only (the describe calls work)               |
| EC2        | Allowed AMIs settings tab, with Manage behind a warning                          |
| EC2        | Associate Elastic IP address in the instance Actions menu                        |
| EC2        | Volumes: Manage auto-enabled I/O. Load balancers: Edit subnets, Capacity tab     |
| EC2        | Network interfaces: Associate and Disassociate address (reuse the EIP pages)     |
| EC2        | Launch templates: Create Auto Scaling group action, linking to the wizard        |
| Cognito    | User devices: forget device and remember / do not remember on the user page      |
| RDS        | Tags on subnet, parameter and option groups (shared tags hooks exist)            |
| RDS        | Recommendations count badge in the side nav                                      |
| Lightsail  | Container service as a distribution origin (the emulator accepts it)             |

## Probe and capture backlog

- **Probe:** 181 gaps have an unknown emulator side (Cognito adds 8, ECR 1, ECS 5, Bedrock 2, AgentCore 1, Secrets Manager 0, RDS 0, KMS 2, Lightsail 4, VPC 12, Amplify 0). One probe script per service, run before planning its next wave, turns those cells into `Works` or `Stub (501)`. The largest backlogs are S3 (25), EC2 (21), CloudWatch (19), API Gateway (19) and Lambda (16).
- **Capture first** (no capture, so labels and layout are unknown):
  - Lambda: Web Functions, Dashboard, Applications, Capacity providers, Layers, Event source mappings, MicroVMs, Network connectors, and the Add permissions and Edit permissions pages (built without a capture).
  - S3: every page behind the side nav items other than General purpose buckets (the nav itself is written up in `s3.md`, but only the bucket list was captured), the Directory buckets tab, and the Metadata, Management, File systems and Access Points tabs.
  - SQS: the queue list and the dialogs built without a capture, the Monitoring, SNS subscriptions and Lambda triggers tabs, and the "Subscribe to Amazon SNS topic" and "Configure Lambda function trigger" pages.
  - API Gateway: HTTP API Routes and Integrations pages, the stage details panel, the CORS, Throttling and Metrics edit forms, the REST resource tree and method pages, the Tags containers and the REST "API settings" page.
  - CloudWatch: the Log Analytics results table, its expanded record and the Query history dialog.
  - Shell: the console's search results, Help & support menu and footer items.
  - Cognito: every create, edit and detail page (built from conventions), the Threat protection and Log streaming pages of a Plus pool, the branding editor, the option lists of the wizard's attribute multiselect and the Users "Property" select, and the populated Groups, Resource servers, identity provider, Lambda trigger, import job and custom attribute tables.
  - ECR: the push commands modal, the Delete repository and Delete images dialogs, the list's Actions menu, the Lifecycle policy, Permissions and Repository tags tabs, the image details page and Edit repository.
  - EC2: the detail pages of volumes, snapshots, network interfaces, Elastic IPs, launch templates, load balancers, target groups and Auto Scaling groups; every delete and confirm dialog; the Auto Scaling wizard steps 2-7; every Actions modal and every dropdown's option list (none was open in the captures); the populated Key pairs, Volumes, Snapshots, Network interfaces, Elastic IPs, Launch templates and Placement groups lists; the Create image, Copy AMI and Edit AMI permissions pages and the instance Monitoring tab (built without a capture on 2026-12-08).
  - Bedrock: every details page, the configure prompt router and fine-tuning forms, the guardrail wizard steps after step 1, the Evaluations RAG tab, Data Automation libraries, and the populated lists (only empty lists, the catalog, system inference profiles and default routers were captured); the playground's configurations panel, a chat turn, the reading popovers, Expand, the Mode and More options menus, and the "Select model" inference column after a model is chosen (requested 2026-11-21).
  - AgentCore: every create form (none was opened) and every details page, and the populated lists of agents, browsers, gateways, memories, OAuth clients and batch evaluations.
  - RDS: a session with databases in it: instance and cluster details with every tab, Modify, Create read replica, Add reader, restores, snapshot details, Copy and Export snapshot, Create proxy and proxy details, Create option group, Create event subscription, Create zero-ETL integration, the Certificate update page and the query editor connected to a database.
  - Secrets Manager: the secret page and every dialog on it (the account had no secrets), the list with rows, the "Create" dropdown's items, the rotation strategy and the Weeks and Months schedule units.
  - KMS: the customer managed key page (the account had none), the Key actions menu, the key policy Edit mode and default view, the asymmetric key spec list, the HMAC and multi-Region options, and the custom key store create forms.
  - Lightsail: an account with resources: every list with rows, every resource page and tab, every dialog, the SSH keys page, the create forms for DNS zones, certificates, static IPs, load balancers and distributions, the High Availability database plans, the Memory-optimized and Compute-optimized instance sizes, and the option lists of the "Sort by", "SSH key" and database version selects.
  - VPC: the detail pages' Actions menus, every dropdown's option list, the VPC and subnet tabs other than Resource map and Flow logs, the route table tabs other than Routes, every create and edit page other than Create VPC and Create subnet, every dialog, and every page of NAT gateways, network ACLs, DHCP option sets, endpoints and peering.
  - ECS: the cluster, service, task, task definition family and revision pages with every tab, Create service, Run task, Update cluster, Update service, Update account settings, the JSON mode of Create new task definition, and every dialog (only the clusters, task definitions and account settings lists and the two create forms were captured).
  - Amplify: the Git create App settings and Review steps, the repository settings and service role pages, the Add branch and Deploy updates dialogs, the deployment Download menu, the branch Actions menu, the domain setup steps after "Check domain availability", the Firewall page, and the populated alarms, notifications and firewall (built from conventions).

## Service files

Read only the file for the service you are changing. Each file has the console areas, what Playground has built, emulator support and the ranked improvements.

| Service                | File                                                    |
| ---------------------- | ------------------------------------------------------- |
| Shell and Console Home | [shell.md](service-coverage/shell.md)                   |
| S3                     | [s3.md](service-coverage/s3.md)                         |
| SQS                    | [sqs.md](service-coverage/sqs.md)                       |
| DynamoDB               | [dynamodb.md](service-coverage/dynamodb.md)             |
| SNS                    | [sns.md](service-coverage/sns.md)                       |
| EventBridge            | [eventbridge.md](service-coverage/eventbridge.md)       |
| IAM                    | [iam.md](service-coverage/iam.md)                       |
| CloudWatch             | [cloudwatch.md](service-coverage/cloudwatch.md)         |
| Lambda                 | [lambda.md](service-coverage/lambda.md)                 |
| API Gateway            | [apigateway.md](service-coverage/apigateway.md)         |
| EC2                    | [ec2.md](service-coverage/ec2.md)                       |
| Cognito                | [cognito.md](service-coverage/cognito.md)               |
| ECR                    | [ecr.md](service-coverage/ecr.md)                       |
| ECS                    | [ecs.md](service-coverage/ecs.md)                       |
| Bedrock                | [bedrock.md](service-coverage/bedrock.md)               |
| Bedrock AgentCore      | [agentcore.md](service-coverage/agentcore.md)           |
| Aurora and RDS         | [rds.md](service-coverage/rds.md)                       |
| Secrets Manager        | [secretsmanager.md](service-coverage/secretsmanager.md) |
| KMS                    | [kms.md](service-coverage/kms.md)                       |
| Lightsail              | [lightsail.md](service-coverage/lightsail.md)           |
| VPC                    | [vpc.md](service-coverage/vpc.md)                       |
| Amplify                | [amplify.md](service-coverage/amplify.md)               |
