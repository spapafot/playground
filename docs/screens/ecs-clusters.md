# Amazon ECS clusters, services and tasks (area spec)

The clusters area of the ECS console: the Clusters list, Create cluster, the cluster page with its services and tasks, Update cluster, Create service, Update service, Run task, and the service and task pages. `ecs.md` holds the shared chrome, the routes and the emulator probe. Labels are verbatim from the saved console pages (2026-11-20) unless marked "(convention)"; sections marked "built without a capture" use console conventions and keep their labels to a minimum.

**Scope (lead decisions):** clusters are "Fargate only" (capacity providers `FARGATE` and `FARGATE_SPOT`). Gateways, VPC Lattice and container instances are left out, and so are the volumes of services (`ecs-integrations.md`). ECS Exec settings and Encryption are kept because the probe shows the emulator stores them. Task overrides are kept because the probe shows they take effect. Pages poll every 2 seconds while a task is `PROVISIONING`, `PENDING` or `DEACTIVATING` (or has not reached its desired status), while a service deploys, places tasks or drains, and while a cluster has pending tasks or draining services (convention).

## Clusters (captured empty)

- **Header:** h1 "Clusters" with the counter "(0)" and "Info". On the right: "Last updated" over the load time, the refresh icon button (aria label "Refresh clusters"), then "Create cluster" (primary, a link to the form). No other actions and **no row selection**.
- **Filter:** text filter, placeholder and aria label "Search clusters". The console's note "By default, we only load up to 1,000 clusters at a time." is left out: the API route lists every cluster (convention).
- **Pagination** ("Previous page", "Page 1 of all pages", "Next page") and **preferences** (aria label "Preferences") on the right of the filter row.
- **Columns** (sortable and resizable unless noted): "Cluster", "Services", "Tasks", "Container instances", "CloudWatch monitoring", "Capacity provider strategy" (not sortable). At 1440 px the last two scroll into view sideways.
- **Values (convention, no rows were captured):**
  - Cluster: the name, a link to the cluster page.
  - Services: the number of active services.
  - Tasks: "No tasks running", or "<n> Pending | <n> Running" (pending and running counts).
  - Container instances: "-" when none, otherwise "<n> EC2".
  - CloudWatch monitoring: "Default" (Container Insights off), "Container Insights", "Container Insights with enhanced observability".
  - Capacity provider strategy: "No default found", or the default strategy's providers.
- **Empty state (captured):** bold "No clusters" and a primary "Create cluster". No description line. A filter with no match shows "No matches", "No clusters match the search." (convention).
- **Flash after create (convention):** green "Cluster <cluster name> has been created successfully." with a "View cluster" button; Playground opens the cluster page instead and shows the flash there.

## Create cluster (captured)

- **Header:** h1 "Create cluster" with "Info". Description: "An Amazon ECS cluster groups together tasks, and services, and allows for shared capacity and common configurations. All of your tasks, services, and capacity must belong to a cluster."
- **Breadcrumbs (captured):** the service crumb, then "Create cluster", with no "Clusters" crumb in between. The side navigation stays open.
- **Footer:** "Cancel" (link button), "View CloudFormation template" (normal; left out), "Create" (primary).
- The capture opened with a red flash "There was an error while retrieving a list of namespaces" (a permission error of the capture's session); left out.

### "Cluster configuration" (container)

- **"Cluster name"**: input, placeholder "DevCluster", prefilled with a generated name (`ecs.md` "Generated defaults"). Constraint: "Cluster name must be 1 to 255 characters. Valid characters are a-z, A-Z, 0-9, hyphens (-), and underscores (\_)."
- **"Gateways - new, optional"** with "Info": "Choose gateways to associate with this cluster or [create a gateway]" (external link); multiselect placeholder "Choose gateways" with a refresh icon button ("Refresh gateways"); constraint "You can choose up to 5 more gateways." Left out: gateways are out of scope.
- **Expandable section "Service Connect defaults - optional"** (collapsed):
  - "Default namespace" with "Info": "Select or type the namespace name to specify a group of services that make up your application. You can overwrite this value at the service level."
  - Autosuggest placeholder "Select a namespace", refresh icon button ("Refresh namespaces"), normal button "Create a new namespace" (opens the Cloud Map console in a new tab, aria label "Create a new namespace (opens in new tab)").
  - Playground leaves the "Create a new namespace" button out, because it has no Cloud Map pages. A typed name that does not exist yet shows "This namespace does not exist yet. It will be created.", and the create makes it as an HTTP namespace, as ECS does. Update cluster has the same field, open; emptying it takes the default away.

### "Infrastructure - advanced" (expandable container, expanded)

- "Info". Description: "Configure the manner of obtaining compute resources that will be used to host your application."
- **"Select a method of obtaining compute capacity"**, description "Your cluster is automatically configured for AWS Fargate (serverless), but you may choose to add Amazon EC2 instances (servers)." Three tiles in one row:
  - "Fargate only" (default): "Serverless - you don't think about creating or managing servers. Great for most common workloads."
  - "Fargate and Managed Instances": "Managed instances - Amazon ECS will manage patching and scaling on your behalf while giving you configurability about the types of instances. Great for more advanced workloads."
  - "Fargate and Self-managed instances": "Self-managed instances - you must ensure the instances are patched and scaled properly, and you have full control over the instances."
- The fields under the second and third tiles were not captured (they appear only when the tile is chosen). **Lead decision:** Playground shows the "Fargate only" tile alone; the other two are left out.

### "Monitoring - optional" (expandable container, collapsed)

- Description: "Configure observability, encryption, and logging options to maintain compliance and operational visibility of your container environment."
- h3 **"Container Insights"** with "Info", description "CloudWatch Container Insights is a monitoring and troubleshooting solution for containerized applications and microservices."
  - Radio group "Select the level of observability you want to achieve with Container Insights", description "Container Insights is turned off by default in your Account Settings. You can override that here at the cluster level."
    - "Container Insights with enhanced observability" with a blue badge "Recommended": "Provides detailed health and performance metrics at task and container level in addition to aggregated metrics at cluster and service level. Enables easier drill downs for faster problem isolation and troubleshooting."
    - "Container Insights": "Provides aggregated metrics at cluster and service level. You can run deep dive analysis with Logs Insights analytics."
    - "Turned off" (default): "Provides default CloudWatch metrics only."
  - The default is "Turned off" (convention: the captured account had it off, and the form does not read the account setting).
  - API: cluster setting `containerInsights` = `enhanced`, `enabled`, `disabled`.
- h3 **"ECS Exec encryption and logging"** with "Info", description "Configure logging and security settings for running commands in your containers using ECS Exec."
  - "KMS Key ID for ECS Exec session": "Specify a KMS (Key Management Service) key ID to encrypt the data between the local client and the container." Autosuggest placeholder "Choose an AWS KMS key or enter an ARN" (aria label "Filter keys"), refresh icon button ("Refresh keys"), normal button "Create an AWS KMS key" (opens the KMS console).
  - Radio group "Logging for ECS Exec", "Choose the configuration for logging commands run using ECS Exec.":
    - "Default" (default): "Send logs to CloudWatch Logs using the awslogs log driver that's configured in your task definition. If no awslogs log driver is configured in the task definition, the output won't be logged."
    - "Override": "Log to the provided CloudWatch log group, Amazon S3 bucket, or both. Your ECS task role needs to include IAM permissions to log the output to CloudWatch and/or S3. Standard AWS data transfer charges and logging costs will apply." with "Learn more" (external). The fields under it were not captured; Playground shows "CloudWatch log group - optional", "Amazon S3 bucket - optional" and "S3 key prefix - optional" (convention), and on Create asks for one of the first two with "Enter a CloudWatch log group, an Amazon S3 bucket, or both."
    - "None": "The ECS Exec command session is not logged."
  - API: `configuration.executeCommandConfiguration` (`kmsKeyId`, `logging` `DEFAULT` / `OVERRIDE` / `NONE`, `logConfiguration` for Override).

### "Encryption - optional" (expandable container, collapsed)

- Description: "Choose the KMS keys used by tasks running in this cluster to encrypt your storage."
- "Managed storage" with "Info": "Choose the default KMS key used by tasks running in this cluster to encrypt managed storage." Key autosuggest as above ("Choose an AWS KMS key or enter an ARN", "Refresh keys", "Create an AWS KMS key").
- "Fargate ephemeral storage" with "Info": "Choose the default KMS key used by tasks running in this cluster to encrypt Fargate ephemeral storage." with "Learn more" (external); the same key autosuggest.
- API: `configuration.managedStorageConfiguration` (`kmsKeyId`, `fargateEphemeralStorageKmsKeyId`).
- Playground's key pickers list the emulator's enabled customer managed keys (aliases, else key IDs) and accept a typed ARN (convention); "Create an AWS KMS key" opens Playground's KMS Create key page in a new tab.

### "Tags - optional" (expandable container, collapsed)

As in `ecs.md` "Shared conventions": "Tags help you to identify and organize your clusters."

### After Create (convention)

- Playground creates the cluster with `CreateCluster` (name, Container Insights setting, configuration, tags), the capacity providers `FARGATE` and `FARGATE_SPOT`, and the default strategy `FARGATE` with base 0 and weight 1. It opens the cluster page with the green flash "Cluster <cluster name> has been created successfully."
- A taken name answers 409 "A cluster named <cluster name> already exists." (the API checks for an active cluster of that name first), shown at the "Cluster name" field, which gets the focus, as in every ECS and ECR form where the answer of the API belongs at a field. Other API errors show in a red flash, as other Playground forms do.

## Cluster page (built without a capture)

- **Header:** h1 `<cluster name>` with "Info"; actions "Delete cluster" and "Update cluster".
- **"Cluster overview"** container, four columns: "ARN" (copyable), "Status" ("Active", "Inactive"), "CloudWatch monitoring" (as the list column), "Registered container instances" ("-" when none); "Services" with "Draining" and "Active" counts; "Tasks" with "Pending" and "Running" counts. A missing count is "-".
- **Tabs:** "Services", "Tasks", "Infrastructure", "Metrics", "Scheduled tasks", "Configuration" and "Event history" (these four in `ecs-integrations.md`), "Tags", kept in the URL as `?tab=`.
- **Not found:** "Cluster not found", "The cluster <cluster name> does not exist in this Region.", "View clusters". An `INACTIVE` cluster counts as not found.
- **Delete cluster:** modal "Delete <cluster name>?" with "Deleting a cluster is permanent. A cluster that still has active services or running tasks can't be deleted." and the typed confirmation "To confirm deletion, type delete in the field." (`TypedConfirmationModal`); buttons "Cancel", "Delete". Flash "Cluster <cluster name> has been deleted." on the Clusters list. A 409 (services, tasks, or the cluster still settling after create) shows the emulator's message in the modal.

### Update cluster (built without a capture)

- Route `/ecs/clusters/:cluster/update`, title and h1 "Update cluster"; breadcrumbs "Clusters", `<cluster name>`, "Update cluster" (convention).
- The "Monitoring - optional" and "Encryption - optional" sections of Create cluster, expanded and prefilled from the cluster, then "Tags - optional" with the cluster's own tags (`aws:` tags are kept out of the editor and left alone).
- Footer "Cancel", "Update". Saves with `UpdateCluster` (settings and configuration), then the tags. The encryption of the ECS Exec logs (`cloudWatchEncryptionEnabled`, `s3EncryptionEnabled`) has no field and is kept as long as its log group or bucket stays. The tags are saved only if they changed. Flash "Cluster <cluster name> has been updated." on the cluster page.

### Services tab

- Table "Services (<n>)" with "Info". Actions: refresh icon button ("Refresh services"), "Delete service", "Update", "Create" (primary, to Create service). Single selection (convention); Delete and Update need a selected service.
- Filter: text filter "Filter services" (convention).
- Columns: "Service name" (link to the service page), "Status" ("Active", "Draining"), "Service type" ("REPLICA"), "Deployments and tasks" ("<running>/<desired> Tasks running"), "Last deployment" (rollout state with a status icon: "In progress", "Completed", "Failed"), "Task definition" (`<family>:<revision>`, link to the revision page), "Launch type" ("FARGATE", or the capacity provider strategy's providers).
- Empty: "No services", "No services to display.", "Create".

### Tasks tab

- Table "Tasks (<n>)" with "Info". Actions: refresh icon button ("Refresh tasks"), "Stop" (button dropdown: "Stop selected", "Stop all"), "Run new task" (primary, to Run task). Multiple selection.
- Filters: text filter "Filter tasks"; select "Filter desired status": "Running" (default), "Stopped", "Any desired status" (convention).
- Columns: "Task" (the task ID, link to the task page), "Last status", "Desired status", "Task definition" (`<family>:<revision>`), "Health status" ("Unknown", "Healthy", "Unhealthy"), "Created at", "Started by" (the service's deployment ID for service tasks), "Group" (`service:<service>` or `family:<family>`), "Launch type", "CPU", "Memory".
- Statuses are capitalised as the console shows them ("Running", "Provisioning", "Pending", "Stopped").
- Empty: "No tasks", "No tasks to display.", "Run new task".
- **Stop task:** modal "Stop task" with "Are you sure you want to stop the selected tasks? Stopped tasks can't be restarted." and the list of task IDs; "Cancel", "Stop". "Stop all" lists every running task of the cluster. Flash "Stopped <n> task." or "Stopped <n> tasks."; a task that fails to stop gets its own red flash. When the whole request is refused, the dialog stays open and shows the error inside. Polls while a task is stopping (convention).

### Infrastructure tab

- "Capacity providers (<n>)" with "Info" and the description "The default capacity provider strategy places tasks that name no launch type or strategy: Base tasks first, then the rest by Weight." (convention). Columns "Capacity provider", "Type" ("FARGATE", "FARGATE_SPOT"), "Status", "Base" and "Weight" (from the default strategy, "-" for a provider outside it).
- "Container instances" is left out: clusters are Fargate only (lead decision).

### Tags tab

- `TagsTable` "Tags (<n>)" with "Manage tags" (modal "Manage tags" with `TagsEditor`, "Add tag", "Cancel", "Save"; the full user tag set is saved with `TagResource` / `UntagResource`, `aws:` tags are kept out). Flash "Tags of <name> have been updated." When the save is refused, the dialog stays open with the edited tags and shows the error inside. Empty "No tags", "No tags to display." The service and task pages use the same tab.

## Create service (built without a capture)

- Route `/ecs/clusters/:cluster/services/create`, title and h1 "Create service" with "Info"; breadcrumbs "Clusters", `<cluster name>`, "Create service" (convention). Side nav stays open.
- `?taskDefinition=<family>:<revision>` or `?taskDefinition=<family>` (its newest active revision) prefills the task definition, as the task definitions area links here.
- **"Service details":** "Task definition family" (select of active families, "Choose an existing task definition. To create a new task definition, go to Task definitions."), "Task definition revision" (select of active revisions, newest first and chosen by default, "(LATEST)" after the newest), "Service name" ("Assign a unique name for this service.", constraint "Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed.").
- **"Environment":** "Existing cluster" (select of the clusters, the route's cluster by default). Expandable "Compute configuration - advanced" (expanded): "Compute options" radio "Capacity provider strategy" (default, prefilled with the chosen cluster's default strategy) / "Launch type". The strategy is an attribute editor with "Capacity provider", "Base" and "Weight" and "Add capacity provider" (one row per provider, whole numbers, at least one weight above 0, at most one base above 0). "Launch type" select ("FARGATE"). "Platform version" select ("LATEST", "1.4.0").
- **"Deployment configuration":** "Desired tasks" (whole number, default 1); expandable "Deployment options" with "Min running tasks %" (100) and "Max running tasks %" (200, at least the minimum); expandable "Deployment failure detection" with the checkboxes "Use the Amazon ECS deployment circuit breaker" and "Rollback on failures" (both on). The "Service type" radio is left out: the emulator refuses Daemon services on Fargate, so every service is a replica.
- **"Networking"** (shown unless the chosen revision is loaded and does not use `awsvpc`): "VPC" (the default VPC chosen), "Subnets" (multiselect, every subnet of the VPC chosen by default), "Security group" (multiselect, the VPC's `default` group chosen), "Public IP" toggle "Turned on" / "Turned off". Uses the EC2 `VpcSelect` and `SecurityGroupMultiselect`. At least one subnet: "Choose at least one subnet."
- **"Tags - optional"**: "Tags help you to identify and organize your services."
- **"Service Connect - optional"**, **"Service discovery - optional"**, **"Load balancing - optional"** and **"Service auto scaling - optional"**, after "Networking": see `ecs-integrations.md`.
- A task definition with a volume "Configure at deployment" shows a warning under the revision, here and on Update service: "The task definition leaves the volume <name> to the deployment. The emulator creates such volumes only for Run task: the tasks of a service start without it and write to their ephemeral storage."
- Left out: VPC Lattice, volumes and alarms.
- Footer "Cancel", "Create". On success: the service page with "Service <service name> has been created successfully."

## Update service (built without a capture)

- Route `/ecs/clusters/:cluster/services/:service/update`, title "Update service", h1 "Update <service name>"; breadcrumbs "Clusters", `<cluster name>`, "Services", `<service name>`, "Update service".
- "Service details": "Task definition family", "Service name" and "Service type" read-only; "Task definition revision" (the family's active revisions and the current one, "(LATEST)" after the newest); checkbox "Force new deployment". Then the "Deployment configuration" container of Create service, prefilled, "Service Connect", "Service discovery", "Load balancing" and "Service auto scaling" (`ecs-integrations.md`).
- `UpdateService` gets the desired count and deployment settings, the revision only when it changed, and `forceNewDeployment` only when ticked. Networking and the compute options stay as created (lead decision: desired count, revision and force new deployment).
- Footer "Cancel", "Update". Flash "Service <service name> has been updated." on the service page.

## Service page (built without a capture)

- **Header:** h1 `<service name>` with "Info"; actions "Delete service", "Update service" (primary, disabled unless the service is Active).
- **"Service overview"** container: "Status", "ARN" (copyable), "Cluster" (link), "Service type", "Task definition: revision" (link), "Tasks" ("<pending> Pending | <running> Running", with "Desired tasks: <n>"), "Launch type", "Created".
- **Tabs:** "Tasks", "Health and metrics", "Logs" (both in `ecs-integrations.md`), "Deployments", "Events", "Configuration and networking", "Service auto scaling" and "Service Connect" (both in `ecs-integrations.md`), "Tags" (`?tab=`).
- **Tasks tab:** the cluster's Tasks table filtered to this service (same columns, "Stop" but no "Run new task").
- **Deployments tab:** table "Deployments (<n>)": "Deployment ID", "Status" ("Primary", "Active", "Inactive"), "Rollout state" ("In progress", "Completed", "Failed"), "Task definition", "Desired", "Pending", "Running", "Failed", "Created at", "Updated at". The newest deployment first.
- **Events tab:** table "Events (<n>)": "Event ID", "Event time", "Message"; text filter "Filter events"; newest first (`DescribeServices` `events`). Empty "No events", "No events to display."
- **Configuration and networking tab:** "Service configuration" ("Service type", "Desired tasks", "Min running tasks %", "Max running tasks %", "Deployment circuit breaker" ("Turned on, with rollback", "Turned on", "Turned off"), "Deployment strategy", "Platform version", "Created by") and "Network configuration" ("VPC" (from the first subnet), "Subnets", "Security groups", "Public IP") and "Load balancing" ("Target groups" (links to EC2), "Containers", "Health check grace period"), as key-value pairs.
- **Tags tab:** as on the cluster page.
- **Delete service:** modal "Delete <service name>?" with "Deleting a service stops its tasks. Without force delete, the service is first scaled down to 0 tasks. Either way it drains its tasks and is removed once they have stopped.", a checkbox "Force delete" ("Delete the service even if it has not been scaled down to zero tasks.") and the typed confirmation "delete"; "Cancel", "Delete". Without force, Playground sets the desired count to 0 first (convention: the console does the same). Flash "Service <service name> has been deleted." on the cluster page's Services tab.
- **Not found:** "Service not found", "The service <service name> does not exist in the cluster <cluster name>.", "View services". An `INACTIVE` service counts as not found.

## Run task (built without a capture)

- Route `/ecs/clusters/:cluster/run-task`, title and h1 "Run task" with "Info"; breadcrumbs "Clusters", `<cluster name>`, "Run task". Reads `?taskDefinition=` as Create service does.
- **"Environment":** "Existing cluster" and "Compute configuration - advanced" as on Create service.
- **"Deployment configuration":** "Task definition family", "Task definition revision", "Desired tasks" ("Specify the number of tasks to launch.", 1 to 10, constraint "From 1 to 10 tasks."), "Task group - optional" ("The name of the task group to associate with the task. Without one, the group is the family of the task definition.").
- **"Networking":** as on Create service (awsvpc only).
- **"Volume"**, only for a task definition with a volume "Configure at deployment": see `ecs-integrations.md`.
- **"Task overrides - optional"** (collapsed, "Override the command and the environment variables of the containers for these tasks only."): per container of the revision, an h3 with its name, "Command override" (constraint "Comma-separated, for example: sh,-c,echo hello") and "Environment variable overrides" (attribute editor "Key" / "Value", "Add environment variable", unique keys). Only containers with an override are sent.
- **"Tags - optional"**: "Tags help you to identify and organize your tasks."
- Footer "Cancel", "Create". On success: the cluster page's Tasks tab with "Created <n> task." or "Created <n> tasks." Failures that `RunTask` returns in `failures` show in a red flash "Failed to run task" with their reason.

## Task page (built without a capture)

- **Header:** h1 the task ID with "Info"; action "Stop" (the "Stop task" modal; disabled once the desired status is Stopped). Polls while the task is in a transitional state.
- **"Task overview"** container: "ARN" (copyable), "Last status", "Desired status", "Health status", "Created at", "Started at", "Stopped at", "Stopped reason" and "Stop code" (stopped tasks only).
- **Tabs:** "Configuration", "Logs", "Networking", "Volumes", "Tags" (`?tab=`). The middle three are in `ecs-integrations.md`.
- **Configuration tab:**
  - "Configuration": "Operating system/Architecture" (`Linux/X86_64`), "CPU | Memory", "Platform version", "Launch type" (the capacity provider, else the launch type), "Task definition: revision" (link), "Cluster" (link), "Started by", "Task group", "Availability Zone", and "Private IP", "Subnet ID" and "ENI ID" when the task has an ENI attachment.
  - "Containers (<n>)": "Container name", "Image URI", "Status", "Health status", "Essential" ("Yes", "No", from the task definition), "Exit code" ("-" until the container exits), "Reason".
- **Not found:** "Task not found", "The task <task id> does not exist in the cluster <cluster name>. Stopped tasks are kept for a short time only.", "View tasks".

## Emulator behaviour (clusters area)

Probed against the running emulator on 2026-12-08 (`lc-ecs-e-*` resources, all deleted).

- **Clusters:**
  - `CreateCluster` stores the Container Insights setting, `executeCommandConfiguration` (with `logConfiguration`) and `managedStorageConfiguration`, but `DescribeClusters` returns them only with `include` `SETTINGS` and `CONFIGURATIONS`. `STATISTICS` and `TAGS` need `include` too.
  - Capacity providers `FARGATE` and `FARGATE_SPOT` are accepted; `DescribeCapacityProviders` answers both as `ACTIVE` with type `FARGATE` and `FARGATE_SPOT`.
  - Right after `CreateCluster` with capacity providers, `attachmentsStatus` is `UPDATE_IN_PROGRESS` for about 0.5 s; a `DeleteCluster` then answers `UpdateInProgressException` "The specified cluster is in a busy state. ..." (409). `UpdateCluster` works at once. A cluster without capacity providers deletes at once.
  - A cluster with running tasks refuses `DeleteCluster` with `ClusterContainsTasksException` (409) until every task has stopped; active services give `ClusterContainsServicesException`.
  - A bad name answers `InvalidParameterException` "Cluster name must match ^[a-zA-Z0-9\-_]{1,255}$, but was <name>".
  - Deleted clusters stay listed as `INACTIVE` for a while; Playground filters them out and answers 404 for them.
  - The emulator holds at most 64 clusters and 64 services, deleted ones included. Its `ClientException` says to delete one, which does not help, so Playground answers "The emulator holds at most 64 clusters, and deleted ones count too. Only a new emulator, which starts empty, clears them." (400, in the flash).
- **Services:**
  - `DAEMON` services are refused on Fargate: "The daemon scheduling strategy does not support the FARGATE launch type. Change the launch type and try again".
  - The rolling deployment settings and the circuit breaker are stored and returned.
  - `UpdateService` with a new revision and `forceNewDeployment` answers at least two deployments, the new `PRIMARY` one first.
  - A deleted service turns `DRAINING`, then `INACTIVE` within a few seconds, and leaves the list. `ListServices` on a missing cluster answers 404; `CreateService` or `RunTask` with a missing task definition answers 404.
  - `CreateService` with a taken name answers `InvalidParameterException` "Creation of service was not idempotent.", also with the same settings, but the same client token answers the existing service. Playground sends no token and looks the name up before it creates anything; a draining service still has its name, a deleted one does not. Playground answers 409 `ServiceAlreadyExistsException`, and Create service shows "A service with this name already exists in the cluster." at "Service name".
  - Service tasks carry the `aws:ecs:*` tags of their service; Playground's tag editors keep `aws:` keys out.
- **Tasks:**
  - Task IDs are 32-digit counters (`000...045`), not random hex.
  - A task goes `PROVISIONING`, `PENDING` (about 1 s later), `RUNNING` (about 1.5 s) once the image is cached. The first pull of an image keeps the task `PENDING` for more than 12 s.
  - Container overrides take effect: a `command` override that exits with code 5 leaves the task `STOPPED` with that exit code, `stopCode` `EssentialContainerExited` and `stoppedReason` "Essential container in task exited", about 5 s after the start. The exit code already shows while the task is still `RUNNING`.
  - A busybox `sleep 600` stopped by itself after about 30 s with exit code 0.
  - `RunTask` without a network configuration for an `awsvpc` task definition answers `InvalidParameterException` (400).
  - `StopTask` ends with `stopCode` `UserInitiated`, `stoppedReason` set to the given reason, and exit code 143 for a running container (`null` when it was stopped before `RUNNING`). An unknown task ID answers `InvalidParameterException` "The referenced task was not found", which the stop route reports per task.
  - Task details: `platformVersion` `1.4.0`, the `ecs.cpu-architecture` attribute `x86_64`, an ENI attachment `ATTACHED` while running with the subnet, ENI ID and private IP. A tag with an empty value comes back as `''`.
  - `DescribeTasks` answers a `MISSING` failure for an unknown task ID; Playground answers 404.
