# Amazon ECS clusters, services and tasks (area spec)

The clusters area of the ECS console: the Clusters list, Create cluster, the cluster page with its services and tasks, Create service, Update service, Run task, and the service and task pages. `ecs.md` holds the shared chrome, the routes and the emulator probe. Labels are verbatim from the saved console pages (2026-11-20) unless marked "(convention)"; sections marked "built without a capture" use console conventions and keep their labels to a minimum.

## Clusters (captured empty)

- **Header:** h1 "Clusters" with the counter "(0)" and "Info". On the right: "Last updated" over the load time, the refresh icon button (aria label "Refresh clusters"), then "Create cluster" (primary, a link to the form). No other actions and **no row selection**.
- **Filter:** text filter, placeholder and aria label "Search clusters". Under it the note "By default, we only load up to 1,000 clusters at a time." Playground keeps the note only if it pages the same way (convention: leave it out when the API route lists every cluster).
- **Pagination** ("Previous page", "Page 1 of all pages", "Next page") and **preferences** (aria label "Preferences") on the right of the filter row.
- **Columns** (sortable and resizable unless noted): "Cluster", "Services", "Tasks", "Container instances", "CloudWatch monitoring", "Capacity provider strategy" (not sortable). At 1440 px the last two scroll into view sideways.
- **Values (convention, no rows were captured):**
  - Cluster: the name, a link to the cluster page.
  - Services: the number of active services.
  - Tasks: "No tasks running", or "<n> Pending | <n> Running" (pending and running counts).
  - Container instances: "-" when none, otherwise "<n> EC2".
  - CloudWatch monitoring: "Default" (Container Insights off), "Container Insights", "Container Insights with enhanced observability".
  - Capacity provider strategy: "No default found", or the default strategy's providers.
- **Empty state (captured):** bold "No clusters" and a primary "Create cluster". No description line.
- **Flash after create (convention):** green "Cluster <cluster name> has been created successfully." with a "View cluster" button; Playground opens the cluster page instead and shows the flash there.

## Create cluster (captured)

- **Header:** h1 "Create cluster" with "Info". Description: "An Amazon ECS cluster groups together tasks, and services, and allows for shared capacity and common configurations. All of your tasks, services, and capacity must belong to a cluster."
- **Footer:** "Cancel" (link button), "View CloudFormation template" (normal; left out), "Create" (primary).
- The capture opened with a red flash "There was an error while retrieving a list of namespaces" (a permission error of the capture's session); left out.

### "Cluster configuration" (container)

- **"Cluster name"**: input, placeholder "DevCluster", prefilled with a generated name (`ecs.md` "Generated defaults"). Constraint: "Cluster name must be 1 to 255 characters. Valid characters are a-z, A-Z, 0-9, hyphens (-), and underscores (\_)."
- **"Gateways - new, optional"** with "Info": "Choose gateways to associate with this cluster or [create a gateway]" (external link); multiselect placeholder "Choose gateways" with a refresh icon button ("Refresh gateways"); constraint "You can choose up to 5 more gateways." Left out: gateways are out of scope.
- **Expandable section "Service Connect defaults - optional"** (collapsed):
  - "Default namespace" with "Info": "Select or type the namespace name to specify a group of services that make up your application. You can overwrite this value at the service level."
  - Autosuggest placeholder "Select a namespace", refresh icon button ("Refresh namespaces"), normal button "Create a new namespace" (opens the Cloud Map console in a new tab, aria label "Create a new namespace (opens in new tab)").
  - Needs Cloud Map namespaces, which Playground does not have; kept only if the probe shows the emulator accepts `serviceConnectDefaults` (the lead decides).

### "Infrastructure - advanced" (expandable container, expanded)

- "Info". Description: "Configure the manner of obtaining compute resources that will be used to host your application."
- **"Select a method of obtaining compute capacity"**, description "Your cluster is automatically configured for AWS Fargate (serverless), but you may choose to add Amazon EC2 instances (servers)." Three tiles in one row:
  - "Fargate only" (default): "Serverless - you don't think about creating or managing servers. Great for most common workloads."
  - "Fargate and Managed Instances": "Managed instances - Amazon ECS will manage patching and scaling on your behalf while giving you configurability about the types of instances. Great for more advanced workloads."
  - "Fargate and Self-managed instances": "Self-managed instances - you must ensure the instances are patched and scaled properly, and you have full control over the instances."
- The fields under the second and third tiles were not captured (they appear only when the tile is chosen). Playground offers "Fargate only" unless the probe finds capacity providers or container instances that work (the other tiles stay visible and disabled, or are left out: the lead decides).

### "Monitoring - optional" (expandable container, collapsed)

- Description: "Configure observability, encryption, and logging options to maintain compliance and operational visibility of your container environment."
- h3 **"Container Insights"** with "Info", description "CloudWatch Container Insights is a monitoring and troubleshooting solution for containerized applications and microservices."
  - Radio group "Select the level of observability you want to achieve with Container Insights", description "Container Insights is turned off by default in your Account Settings. You can override that here at the cluster level."
    - "Container Insights with enhanced observability" with a blue badge "Recommended": "Provides detailed health and performance metrics at task and container level in addition to aggregated metrics at cluster and service level. Enables easier drill downs for faster problem isolation and troubleshooting."
    - "Container Insights": "Provides aggregated metrics at cluster and service level. You can run deep dive analysis with Logs Insights analytics."
    - "Turned off" (default): "Provides default CloudWatch metrics only."
  - The default follows the account setting (convention: the captured account had it off, and the description names the account setting).
  - API: cluster setting `containerInsights` = `enhanced`, `enabled`, `disabled`.
- h3 **"ECS Exec encryption and logging"** with "Info", description "Configure logging and security settings for running commands in your containers using ECS Exec."
  - "KMS Key ID for ECS Exec session": "Specify a KMS (Key Management Service) key ID to encrypt the data between the local client and the container." Autosuggest placeholder "Choose an AWS KMS key or enter an ARN" (aria label "Filter keys"), refresh icon button ("Refresh keys"), normal button "Create an AWS KMS key" (opens the KMS console).
  - Radio group "Logging for ECS Exec", "Choose the configuration for logging commands run using ECS Exec.":
    - "Default" (default): "Send logs to CloudWatch Logs using the awslogs log driver that's configured in your task definition. If no awslogs log driver is configured in the task definition, the output won't be logged."
    - "Override": "Log to the provided CloudWatch log group, Amazon S3 bucket, or both. Your ECS task role needs to include IAM permissions to log the output to CloudWatch and/or S3. Standard AWS data transfer charges and logging costs will apply." with "Learn more" (external). The fields under it were not captured.
    - "None": "The ECS Exec command session is not logged."
  - API: `configuration.executeCommandConfiguration` (`kmsKeyId`, `logging` `DEFAULT` / `OVERRIDE` / `NONE`).

### "Encryption - optional" (expandable container, collapsed)

- Description: "Choose the KMS keys used by tasks running in this cluster to encrypt your storage."
- "Managed storage" with "Info": "Choose the default KMS key used by tasks running in this cluster to encrypt managed storage." Key autosuggest as above ("Choose an AWS KMS key or enter an ARN", "Refresh keys", "Create an AWS KMS key").
- "Fargate ephemeral storage" with "Info": "Choose the default KMS key used by tasks running in this cluster to encrypt Fargate ephemeral storage." with "Learn more" (external); the same key autosuggest.
- API: `configuration.managedStorageConfiguration` (`kmsKeyId`, `fargateEphemeralStorageKmsKeyId`).
- Playground's key pickers list the emulator's KMS keys (aliases and IDs) and accept a typed ARN (convention); "Create an AWS KMS key" links to `/kms` in Playground.

### "Tags - optional" (expandable container, collapsed)

As in `ecs.md` "Shared conventions": "Tags help you to identify and organize your clusters."

### After Create (convention)

- Playground creates the cluster with `CreateCluster` (name, settings, configuration, tags; the default capacity providers `FARGATE` and `FARGATE_SPOT` only if the probe shows the emulator accepts them) and opens the cluster page with the green flash "Cluster <cluster name> has been created successfully."
- A taken name or an API error shows in a red alert above the footer, as other Playground forms do.

## Cluster page (built without a capture)

- **Header:** h1 `<cluster name>` with "Info"; actions "Delete cluster" and "Update cluster" (Update cluster opens a form with the Monitoring, Encryption and Tags sections of Create cluster; build it only if the probe shows `UpdateCluster` works).
- **"Cluster overview"** container, four columns: "ARN" (copyable), "Status" ("Active", "Inactive"), "CloudWatch monitoring" (as the list column), "Registered container instances" ("-" when none); "Services" with "Draining" and "Active" counts; "Tasks" with "Pending" and "Running" counts. A missing count is "-".
- **Tabs:** "Services", "Tasks", "Infrastructure", "Tags". The console also has "Metrics", "Scheduled tasks", "Configuration" and "Event history"; left out unless the probe finds their data.
- **Not found:** "Cluster not found", "The cluster <cluster name> does not exist in this Region.", "View clusters".
- **Delete cluster:** modal "Delete <cluster name>?" with "Deleting a cluster is permanent. A cluster that still has active services or running tasks can't be deleted." and the typed confirmation "To confirm deletion, type delete in the field." (`TypedConfirmationModal`); buttons "Cancel", "Delete". Flash "Cluster <cluster name> has been deleted." on the Clusters list. The API's in-use error shows in the modal.

### Services tab

- Table "Services (<n>)" with "Info". Actions: refresh icon button, "Delete service", "Update", "Create" (primary, to Create service). Single selection (convention); Delete and Update need a selected service.
- Filter: text filter "Filter services" (convention).
- Columns: "Service name" (link to the service page), "Status" ("Active", "Draining"), "Service type" ("REPLICA", "DAEMON"), "Deployments and tasks" ("<running>/<desired> Tasks running"), "Last deployment" (rollout state with a status icon: "In progress", "Completed", "Failed"), "Task definition" (`<family>:<revision>`, link to the revision page), "Launch type" ("FARGATE", "EC2", or the capacity provider strategy).
- Empty: "No services", "No services to display.", "Create".

### Tasks tab

- Table "Tasks (<n>)" with "Info". Actions: refresh icon button, "Stop" (button dropdown: "Stop selected", "Stop all"), "Run new task" (primary, to Run task). Multiple selection.
- Filters: text filter "Filter tasks"; select "Filter desired status": "Running" (default), "Stopped", "Any desired status" (convention).
- Columns: "Task" (the task ID, link to the task page), "Last status", "Desired status", "Task definition" (`<family>:<revision>`), "Health status" ("Unknown", "Healthy", "Unhealthy"), "Created at", "Started by" (the service's deployment ID for service tasks), "Group" (`service:<service>` or `family:<family>`), "Launch type", "CPU", "Memory".
- Statuses are capitalised as the console shows them ("Running", "Provisioning", "Pending", "Stopped").
- Empty: "No tasks", "No tasks to display.", "Run new task".
- **Stop task:** modal "Stop task" with "Are you sure you want to stop the selected tasks? Stopped tasks can't be restarted." and the list of task IDs; "Cancel", "Stop". "Stop all" lists every running task of the cluster. Flash "Stopped <n> task(s)." Polls while a task is stopping (convention).

### Infrastructure tab

- "Capacity providers (<n>)": columns "Capacity provider", "Type" ("FARGATE", "FARGATE_SPOT", "Auto Scaling group"), "Status"; and the cluster's default capacity provider strategy as "Base" and "Weight" per provider.
- "Container instances (<n>)": columns "Container instance", "EC2 instance", "Status", "Running tasks", "Availability Zone"; empty "No container instances", "No container instances to display."
- Show only what the emulator returns; without either, the tab shows the two empty tables.

### Tags tab

- `TagsTable` "Tags (<n>)" with "Manage tags" (modal with `TagsEditor`, full tag set saved with `TagResource` / `UntagResource`). Empty "No tags", "No tags to display."

## Create service (built without a capture)

- Route `/ecs/clusters/:cluster/services/create`, title and h1 "Create service" with "Info"; breadcrumbs end in "Create service". Side nav stays open.
- **"Service details":** "Task definition family" (select of active families), "Task definition revision" (select, latest by default, "(LATEST)" after the newest), "Service name" (constraint "Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed.").
- **"Environment":** "Existing cluster" (the current cluster, read-only). Expandable "Compute configuration - advanced": "Compute options" radio "Capacity provider strategy" / "Launch type"; "Launch type" select ("FARGATE" default), "Platform version" ("LATEST").
- **"Deployment configuration":** "Service type" radio "Replica" (default) / "Daemon"; "Desired tasks" (number, default 1, Replica only); "Deployment options" collapsed with "Min running tasks %" (100) and "Max running tasks %" (200).
- **"Networking"** (awsvpc task definitions only): "VPC" (default VPC first), "Subnets" (multiselect, every subnet of the VPC chosen by default), "Security group" ("Use an existing security group" with a multiselect, default group chosen), "Public IP" toggle "Turned on". Reuse the EC2 `VpcSelect`, `SubnetSelect` and `SecurityGroupMultiselect` where they fit.
- **"Tags - optional"**: "Tags help you to identify and organize your services."
- Left out unless the probe supports them: Service Connect, service discovery, load balancing, VPC Lattice, service auto scaling, volume, deployment circuit breaker and alarms.
- Footer "Cancel", "Create". On success: the service page with "Service <service name> has been created successfully."

## Update service (built without a capture)

- Route `/ecs/clusters/:cluster/services/:service/update`, h1 "Update <service name>".
- Fields that `UpdateService` takes and the emulator applies: "Task definition revision" (with "Force new deployment" checkbox), "Desired tasks", the deployment percentages, networking. The family, service name and service type are read-only.
- Footer "Cancel", "Update". Flash "Service <service name> has been updated."

## Service page (built without a capture)

- **Header:** h1 `<service name>` with "Info"; actions "Delete service", "Update service" (primary).
- **"Service overview"** container: "Status", "ARN" (copyable), "Cluster" (link), "Service type", "Task definition: revision" (link), "Tasks" ("<pending> Pending | <running> Running", with "Desired tasks: <n>"), "Launch type", "Created".
- **Tabs:** "Tasks", "Deployments", "Events", "Configuration and networking", "Tags". The console also has "Health and metrics", "Logs" and "Service Connect"; left out unless the probe finds their data.
- **Tasks tab:** the cluster's Tasks table filtered to this service (same columns, "Stop" but no "Run new task").
- **Deployments tab:** table "Deployments (<n>)": "Deployment ID", "Status" ("Primary", "Active", "Inactive"), "Rollout state" ("In progress", "Completed", "Failed"), "Task definition", "Desired", "Pending", "Running", "Created at", "Updated at". The newest deployment first.
- **Events tab:** table "Events (<n>)": "Event ID", "Event time", "Message"; text filter "Filter events"; newest first (`DescribeServices` `events`). Empty "No events", "No events to display."
- **Configuration and networking tab:** "Service configuration" (scheduling strategy, desired tasks, deployment percentages, platform version) and "Network configuration" (VPC, subnets, security groups, public IP), as key-value pairs.
- **Tags tab:** as on the cluster page.
- **Delete service:** modal "Delete <service name>?" with a checkbox "Force delete" ("Delete the service even if it has not been scaled down to zero tasks.") and the typed confirmation "delete"; "Cancel", "Delete". Without force, a service with desired tasks above zero is scaled to 0 first (convention: the console does the same). Flash "Service <service name> has been deleted." on the cluster page.
- **Not found:** "Service not found", "The service <service name> does not exist in the cluster <cluster name>.", "View services".

## Run task (built without a capture)

- Route `/ecs/clusters/:cluster/run-task`, title and h1 "Run task" with "Info"; breadcrumbs end in "Run task".
- **"Environment":** "Existing cluster" (read-only) and "Compute configuration - advanced" as on Create service.
- **"Deployment configuration":** "Task definition family", "Task definition revision", "Desired tasks" (number, default 1, 1 to 10), "Task group" (optional).
- **"Networking":** as on Create service (awsvpc only).
- **"Task overrides - optional"** (collapsed): per container "Command override" and "Environment variable overrides"; build only if the probe shows overrides take effect.
- **"Tags - optional"**.
- Footer "Cancel", "Create". On success: the cluster page's Tasks tab with "Created <n> task(s)." Failures that `RunTask` returns in `failures` show in a red flash with their reason.

## Task page (built without a capture)

- **Header:** h1 the task ID with "Info"; action "Stop" (disabled once the task has stopped). Polls while the task is in a transitional state.
- **"Task overview"** container: "ARN" (copyable), "Last status", "Desired status", "Health status", "Created at", "Started at", "Stopped at" and "Stopped reason" (stopped tasks only).
- **Tabs:** "Configuration", "Tags". The console's "Logs", "Networking" and "Volumes" tabs are left out unless the probe finds their data (Networking can join Configuration when the task has an ENI attachment).
- **Configuration tab:**
  - "Configuration": "Operating system/Architecture", "CPU | Memory", "Platform version", "Launch type", "Task definition: revision" (link), "Cluster" (link), "Started by", "Task group", "Availability Zone", and "Private IP" when the task has one.
  - "Containers (<n>)": "Container name", "Image URI", "Status", "Health status", "Essential" ("Yes", "No"), "Exit code" ("-" while running), "Reason" (stopped containers).
- **Not found:** "Task not found", "The task <task id> does not exist in the cluster <cluster name>. Stopped tasks are kept for a short time only.", "View tasks".
