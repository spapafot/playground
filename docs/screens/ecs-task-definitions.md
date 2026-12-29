# Amazon ECS task definitions (area spec)

The task definitions area of the ECS console: the Task definitions list, Create new task definition (form and JSON), the family and revision pages, Create new revision, and the deregister and delete dialogs. `ecs.md` holds the shared chrome, the routes and the emulator probe. Labels are verbatim from the saved console pages (2026-11-20) unless marked "(convention)"; sections marked "built without a capture" use console conventions and keep their labels to a minimum.

## Task definitions (captured empty)

- **Header:** h1 "Task definitions" with the counter "(0)" and "Info". On the right: "Last updated" over the load time, the refresh icon button (aria label "Refresh task definitions"), then three button dropdowns:
  - "Deploy" (normal, disabled without a selection). Items (not captured, convention): "Create service", "Update service", "Run task".
  - "Create new revision" (normal, disabled without a selection). Items (not captured, convention): "Create new revision", "Create new revision with JSON".
  - "Create new task definition" (primary). Items (not captured, convention): "Create new task definition", "Create new task definition with JSON".
  - Playground's "Create service" and "Run task" first ask for the cluster (a modal with a cluster select, convention), then open the form with the family and revision chosen. "Update service" is left out (it needs a service picker).
- **Filters:** a text filter with suggestions (combobox), placeholder and aria label "Filter task definitions"; a select with the inline label "Filter status", value "Active". Options (not captured, convention): "Active", "Inactive", "All".
- **Pagination** and **preferences** (aria label "Task definitions table preferences") on the right.
- **Selection:** single (radio buttons; the selection column is labelled "Task definition selection").
- **Columns:** "Task definition" (sortable; the family name, link to the family page), "Status of last revision" ("ACTIVE" or "INACTIVE" as the API writes it, convention).
- **Empty state (captured):** bold "No task definitions", "No task definitions to display.", a normal button "Create new task definition".
- The list shows families (`ListTaskDefinitionFamilies` with the status filter), one row each; the status column reads the newest revision in any status (convention). A family whose revisions were all deleted stays listed under "Inactive" and "All" with `DELETE_IN_PROGRESS` (`ecs.md` "Emulator behaviour"); Playground shows that as the API reports it.
- "Deploy" and "Create new revision" use the selected family's newest ACTIVE revision; "Deploy" is disabled without one.
- **"Choose a cluster" (built without a capture):** a modal with "Choose the cluster to run a task from <family>:<revision>." (or "Choose the cluster to create a service from <family>:<revision>."), a select "Existing cluster" (placeholder "Choose a cluster") with the ACTIVE clusters, "No clusters. Create cluster" when there are none, and "Cancel", "Continue" (primary). "Continue" opens Run task or Create service of that cluster with `?taskDefinition=<family>:<revision>`.

## Create new task definition (captured)

- **Title** "Create task definition", **h1** "Create new task definition" with "Info". No description.
- **Footer:** "Cancel" (link button), "Create" (primary).
- **Breadcrumbs:** "Amazon Elastic Container Service" > "Create task definition" (captured, no "Task definitions" crumb). The side navigation stays open.
- The form below shows the captured defaults, with "AWS Fargate" as the only launch type (lead decision); its checkbox is checked and read-only. The probe found no Fargate field that the emulator refuses or drops: everything captured for Fargate is kept, in the captured order. Left out: what applies only to Managed Instances or EC2 (the other launch types, "Isolation mode", "GPU sharing", the Neuron and GPU fields, "Container network settings") and the sidecar-based "Monitoring".

### "Task definition configuration" (container)

- **"Task definition family"** with "Info", description "Specify a unique task definition family name." Input placeholder "Task definition family name", prefilled with a generated name (`ecs.md` "Generated defaults"). Constraint: "Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed."

### "Infrastructure requirements" (expandable container, expanded)

- "Info". Description: "Specify the infrastructure requirements for the task definition."
- **"Launch type"** with "Info", description "Selection of the launch type will change task definition parameters." Checkboxes (several can be chosen), each with a description:
  - "AWS Fargate" (checked): "Serverless compute for containers."
  - "Managed Instances": "Use if you have specific hardware constraints, such as GPU accelerators, CPU instruction sets, or network-optimized hardware (offloads scaling, patching, and instance management to AWS)."
  - "Amazon EC2 instances": "Self-managed infrastructure using Amazon EC2 instances."
  - API: `requiresCompatibilities` `FARGATE`, `MANAGED_INSTANCES`, `EC2`.
- **"Isolation mode - new"** with "Info", description "Choose how strongly this task is isolated from other tasks on the same instance." Checkbox "Use task isolation", disabled, constraint "Isolation mode is available when Managed Instances is the only launch type." Left out unless Managed Instances is offered.
- **"OS, Architecture, Network mode"**, description "Network mode is used for tasks and is dependent on the compute type selected." Two selects side by side:
  - "Operating system/Architecture" with "Info", default "Linux/X86_64". Options (not captured, convention): "Linux/X86_64", "Linux/ARM64", then the Windows Server Full and Core variants ("Windows Server 2022 Full/X86_64" and so on). API: `runtimePlatform` (`operatingSystemFamily` `LINUX` and the `WINDOWS_SERVER_*` values, `cpuArchitecture` `X86_64` / `ARM64`).
  - "Network mode" with "Info", value "awsvpc", **disabled** while Fargate is chosen. Options with EC2 only (convention): "awsvpc", "bridge", "host", "none" (and "default" on Windows).
- **"Task size"** with "Info", description "Specify the amount of CPU and memory to reserve for your task." Two selects: "CPU" (default "1 vCPU") and "Memory" (default "3 GB"). Options (not captured, convention: the Fargate table; Memory lists only the values valid for the chosen CPU):

  | CPU        | API `cpu` | Memory                            |
  | ---------- | --------- | --------------------------------- |
  | ".25 vCPU" | 256       | ".5 GB", "1 GB", "2 GB"           |
  | ".5 vCPU"  | 512       | "1 GB" to "4 GB" in 1 GB steps    |
  | "1 vCPU"   | 1024      | "2 GB" to "8 GB" in 1 GB steps    |
  | "2 vCPU"   | 2048      | "4 GB" to "16 GB" in 1 GB steps   |
  | "4 vCPU"   | 4096      | "8 GB" to "30 GB" in 1 GB steps   |
  | "8 vCPU"   | 8192      | "16 GB" to "60 GB" in 4 GB steps  |
  | "16 vCPU"  | 16384     | "32 GB" to "120 GB" in 8 GB steps |

  API `memory` is in MiB ("3 GB" is `3072`).

- **Expandable section "Task roles - conditional"** (expanded):
  - "Task role" with "Info": "A task IAM role allows containers in the task to make API requests to AWS services." Select, value "-" (none); refresh icon button ("Refresh"); normal button "Create new role".
  - "Task execution role" with "Info": "A task execution IAM role is used by the container agent to make AWS API requests on your behalf. If you don't already have a task execution IAM role created, we can create one for you." Select, value "Create default role"; refresh icon button; "Create new role".
  - Playground lists the emulator's IAM roles in both selects (convention); the refresh buttons reload them and "Create new role" opens Playground's IAM create role page in a new tab.
  - "Create default role" is offered while `ecsTaskExecutionRole` does not exist. On "Create", Playground creates it first (trusting `ecs-tasks.amazonaws.com`, with the AWS managed policy `AmazonECSTaskExecutionRolePolicy`, which the emulator's IAM has) and registers with its ARN. Once the role exists, the select shows it instead of the option.
  - **Fargate rule:** a task execution role is needed for `awslogs`, secrets (a "ValueFrom" environment variable), private registry authentication and private Amazon ECR images (`ecs.md` "Emulator behaviour"). Playground checks this before the call: "Choose a task execution role. AWS Fargate needs one for log collection, secrets, private registry authentication and Amazon ECR images." (convention).
- **Expandable section "Task placement - optional"** (collapsed): info alert "Task placement constraints are not supported for AWS Fargate launch type." (the constraint fields for EC2 were not captured; left out).
- **Expandable section "GPU sharing - optional"** (collapsed): "GPU sharing" with "Info", "Share a single GPU across multiple containers using NVIDIA Multi-Process Service. When GPU sharing is off, containers use whole-GPU (exclusive) access."; checkbox "Turn on GPU sharing", disabled, constraint "GPU sharing is not supported when the Fargate launch type is selected." Left out.
- **Expandable section "Fault injection - optional"** (collapsed): "Fault injection", checkbox "Enable fault injection" (API `enableFaultInjection`).

### "Container - 1" (expandable container, expanded)

- Header "Container - 1" with "Info"; on the right a grey badge "Essential container" and a normal button "Remove" (aria label "Remove container - 1"). Containers are numbered "Container - 2" and so on.
- **"Container details"**: "Specify a name, container image, and whether the container should be marked as essential. Each task definition must have at least one essential container."
  - "Name": input, placeholder "wordpress", default "Main". Constraint "Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed."
  - "Essential container": select, "Yes" (options "Yes", "No", convention).
  - "Image URI": input, placeholder "repository-uri/image:tag", with a normal button "Browse ECR images" next to it. Constraint "Up to 255 letters (uppercase and lowercase), numbers, hyphens, underscores, colons, periods, forward slashes, and number signs are allowed." Playground's "Browse ECR images" opens a modal "Browse ECR images" (built without a capture) with the selects "Repository" and "Image tag" over Playground's ECR repositories and their tagged images; "Select image" fills the URI with the registry URI the emulator's ECS knows plus the tag. A private ECR image needs the task execution role (above).
- **"Private registry"** with "Info": "Store credentials in Secrets Manager, and then use the credentials to reference images in private registries." Toggle "Private registry authentication" (off). The secret field shown when on was not captured (convention: an input "Secrets Manager ARN or name", `repositoryCredentials.credentialsParameter`).
- **"Port mappings"** with "Info": "Add port mappings to allow the container to access ports on the host to send or receive traffic. For port name, a default will be assigned if left blank." One row by default:
  - "Container port" (number, placeholder and value "80"), "Protocol" (select "TCP"; options "TCP", "UDP"), "Port name" (placeholder "container-port-protocol"), "App protocol" (select "HTTP"; options "HTTP", "HTTP2", "GRPC", convention), "Remove" (aria label "Remove port mapping with port name ").
  - "Add port mapping" under the rows.
  - The default port name (convention): `<container name lower-cased>-<port>-<protocol>`, as the placeholder suggests.
- **"Read only root file system"** with "Info": "When this parameter is turned on, the container is given read-only access to its root file system." Checkbox "Read only".
- **"Resource allocation limits - conditional"** with "Info": "Container-level CPU, GPU, and memory limits are different from task-level values. They define how much resources are allocated for the container. If container attempts to exceed the memory specified in hard limit, the container is terminated." Three columns:
  - "CPU" (number, placeholder "1", constraint "in vCPU"), "Memory hard limit" (placeholder "3", "in GB"), "Memory soft limit" (placeholder "1", "in GB"). API: `cpu` in CPU units (1 vCPU = 1024), `memory` and `memoryReservation` in MiB.
  - "Neuron device" (select, disabled, "Managed Neuron devices are not available with AWS Fargate launch type."), "All GPUs" (checkbox "Allocate all instance GPUs", disabled, "GPUs are not available with AWS Fargate launch type."), "GPU" (number, placeholder "1", disabled, same constraint). Left out with Fargate only.
- **Expandable section "Environment variables - optional"** (expanded):
  - "Environment variables" with "Info" and a normal button "Bulk edit".
  - "Add individually", "Add environment variables using plain text values or secrets from AWS Secrets Manager or Parameter Store."; button "Add environment variable". The row fields were not captured (convention: "Key", "Value type" select "Value" / "ValueFrom", "Value", "Remove").
  - "Add from file" with "Info", "Add environment variables in bulk by providing an environment file hosted on Amazon S3."; button "Add environment file"; "You can add 10 more environment files."
  - "Bulk edit" opens the modal "Bulk edit environment variables" with a text area of `KEY=value` lines for the plain values; "ValueFrom" rows are kept as they are (convention).
- **Expandable section "Logging - optional"** (expanded):
  - Info alert "CPU and memory allocation for a sidecar": "There are logging options that will automatically add a sidecar to your task definition if it does not already exist. AWS provides CPU and memory adjustment recommendations based on the selected options."
  - Info alert: "We recommend that you use log collection for tasks running on AWS Fargate and Managed Instances. Learn more about [log collection]."
  - "Log collection" with "Info": "Configure your task to send container logs to a logging destination using a default configuration. See pricing information on [Amazon CloudWatch]." (external link). Checkbox "Use log collection", **checked**.
  - "Destination": select "Amazon CloudWatch" (the other destinations were not captured; Playground offers CloudWatch only).
  - Options table "Key" / "Value type" / "Value", four rows by default; the first three keys are read-only:
    - `awslogs-group`, "Value", `/ecs/<family>` (follows the family name)
    - `awslogs-region`, "Value", `<region>` (Playground: `us-east-1`)
    - `awslogs-stream-prefix`, "Value", `ecs`
    - `awslogs-create-group`, "Value", `true`, with "Remove" (aria label "Remove log configuration option: awslogs-create-group")
  - "Add log configuration option". "Value type" options "Value" / "ValueFrom" (convention).
  - API: `logConfiguration` `{ logDriver: "awslogs", options }`; "ValueFrom" rows go to `secretOptions`.
  - Playground leaves out the sidecar alert and the "Learn more" link. The emulator stores `awslogs-create-group` as given and creates no log group (`ecs.md` "Emulator behaviour").
- **Expandable section "Restart policy - optional"** (collapsed), description "Configure a container restart policy to restart individual containers locally without restarting the whole task.":
  - "Restart policy" with "Info", "Configure container restart policy to restart a container locally"; toggle "Enable Restart policy".
  - "Ignored exit codes", "Exit codes that the container will not restart on."; constraint "Ignored exit codes must be integers separated by commas (,). The maximum number of exit codes is 50."
  - "Attempt reset period", "Period (in seconds) after which the container is running and the number of restart attempts is reset to zero."; placeholder "300"; constraint "Attempt reset period must be an integer between 60 and 1800."
  - Playground shows the two fields while the toggle is on (convention).
- **Expandable section "HealthCheck - optional"** (collapsed): "HealthCheck" with "Info".
  - "Command": "Enter a comma separated list of commands that the container runs to determine if it is healthy. The list will automatically be converted into a string array in the task definition’s JSON file." (the capture has a typographic apostrophe here); placeholder "CMD-SHELL, curl -f http://localhost/ || exit 1".
  - "Interval": "The time period in seconds between each health check validation. The valid values are between 5 and 300. The default value is 30."; constraint "seconds".
  - "Timeout": "The time period in seconds to wait for a health check to succeed before it is considered a failure. The valid values are between 2 and 60. The default value is 5."; "seconds".
  - "Start period": "The optional grace period within which to provide containers time to bootstrap before failed health checks count towards the maximum number of retries. The valid values are between 0 and 300."; "seconds".
  - "Retries": "The number of times to retry a failed health check before the container is considered unhealthy. The valid values are between 1 and 10. The default value is 3."
- **Expandable section "Startup dependency ordering - optional"** (collapsed): info alert "You need more than one container to configure startup dependency ordering." The fields for two or more containers were not captured (convention: "Container name", "Condition" START / COMPLETE / SUCCESS / HEALTHY, "Add container dependency").
- **Expandable section "Container timeouts - optional"** (collapsed):
  - "Start timeout" with "Info", "Time duration (in seconds) to wait before giving up on resolving dependencies for a container."; placeholder "2"; constraint "Start timeout must be a natural number greater than or equal to 2."
  - "Stop timeout" with "Info", "Time duration (in seconds) to wait before the container is forcefully killed if it doesn't exit normally on its own."; placeholder "120"; constraint "Stop timeout must be a natural number between 2 and 120."
- **Expandable section "Container network settings - optional"** (collapsed): info alert "Container network settings are not configurable" / "Container network settings cannot be configured when network mode is awsvpc." Left out with awsvpc only.
- **Expandable section "Docker configuration - optional"** (collapsed): "Docker configuration" with "Info".
  - "Entry point", "The Docker ENTRYPOINT that is passed to the container. For more information, see the Docker run reference."; placeholder "comma delimited: sh,-c".
  - "Command", "The Docker CMD that is passed to the container. For more information, see the [Docker run reference]." (external); text area, placeholder "echo,hello world"; constraint "Comma delimited commands and parameters".
  - "Working directory", "The working directory for running binaries within your container."; placeholder "/usr/app".
- **Expandable section "Resource limits (Ulimits) - optional"** (collapsed): "Ulimits" with "Info"; button "Add ulimit" (row fields not captured; convention: "Limit name" select, "Soft limit", "Hard limit", "Remove").
- **Expandable section "Docker labels - optional"** (collapsed): "Key value pairs" with "Info"; button "Add key value pair".

After the container: a normal button "Add container" with a plus icon, and the small text "You can add up to 9 more containers." (10 at most).

### "Storage - optional" (expandable container, expanded)

- "Ephemeral storage" with "Info": "The amount of ephemeral storage, in GiB, to allocate for the task. By default, your tasks hosted on AWS Fargate receive a minimum of 20 GiB of ephemeral storage."
  - "Amount": number, placeholder "21", constraint "To specify a custom amount of ephemeral storage, specify a value between 21 GiB up to a maximum of 200 GiB." API `ephemeralStorage.sizeInGiB`.
- "Volumes" with "Info": "Add one or more data volumes for your task to provide additional storage for the containers in the task. For each data volume, you must add a mount point to specify where to mount the data volume in the container."; button "Add volume" (fields not captured; convention: "Volume name", "Volume type" with "Bind mount" and "Configure at deployment" ("Run task creates an EBS volume for each task."; one per task definition: "Only one volume can be configured at deployment."), and per container "Add mount point" with "Container", "Source volume", "Container path", "Read only").
- "Volumes from" with "Info": "Mount data volumes from another container."; button "Add volume from".

### "Monitoring - optional" (expandable container, collapsed)

- Description: "Configure your application trace and metric collection settings using the AWS Distro for OpenTelemetry integration."
- Info alert "CPU and memory allocation for a sidecar": "There are monitoring options that will automatically add a sidecar to your task definition if it does not already exist. AWS provides CPU and memory adjustment recommendations based on the selected options."
- "Trace collection" with "Info": "Amazon ECS creates an AWS Distro for OpenTelemetry sidecar to route traces from your application to AWS X-Ray. See pricing information on [AWS X-Ray]."; checkbox "Use trace collection".
- "Metric collection" with "Info" and a "Preview" popover trigger (aria label "Metric collection preview"): "Amazon ECS creates an AWS Distro for OpenTelemetry sidecar to route custom container and application metrics to Amazon CloudWatch or Amazon Managed Service for Prometheus."; checkbox "Use metric collection".
- Left out: Playground adds no sidecars.

### "Tags - optional" (expandable container, collapsed)

As in `ecs.md` "Shared conventions": "Tags help you to identify and organize your task definitions."

### After Create (convention)

- `RegisterTaskDefinition` with the form's values; on success the new revision's page with the green flash "Task definition <family>:<revision> has been successfully created."
- Validation before the call (convention): family and container names as the constraints say, an image URI, at least one essential container, unique container names, container CPU and memory within the task size, port numbers 1 to 65535, the health check and timeout ranges above, and the Fargate execution role rule. A section with an error opens so the message shows.
- A refusal from the emulator shows the red flash "Failed to create task definition" with its message; a failure to create the default role shows "Failed to create the task execution role".

## Create new task definition with JSON (built without a capture)

- Route `/ecs/task-definitions/create?mode=json`, h1 "Create new task definition with JSON" with "Info".
- One container "Task definition JSON" with `JsonEditor`, prefilled with a minimal Fargate template (family, `requiresCompatibilities`, `networkMode`, `cpu`, `memory`, one `containerDefinitions` entry with `name`, `image`, `essential`, `portMappings` and the `awslogs` options of the form). The JSON is sent to `RegisterTaskDefinition`; read-only response fields (`taskDefinitionArn`, `revision`, `status`, `registeredAt` and the like) are dropped first, and a note under the editor says so (convention).
- Playground's template is the form's defaults as `RegisterTaskDefinition` JSON with the image `nginx:latest`. The `awslogs` options and `executionRoleArn` are included only when `ecsTaskExecutionRole` exists, since Fargate refuses `awslogs` without an execution role. The note reads "The JSON is sent to RegisterTaskDefinition. Read-only fields of a described task definition (taskDefinitionArn, revision, status, registeredAt and the like) are removed first." The browser title stays "Create task definition".
- Footer "Cancel", "Create". API errors show under the editor.

## Task definition family page (built without a capture)

- Route `/ecs/task-definitions/:family`, h1 `<family>` with "Info".
- Actions: refresh icon button, "Deploy" (as on the list), "Actions" (button dropdown: "Deregister", "Delete"), "Create new revision" (primary button dropdown: "Create new revision", "Create new revision with JSON"). All need a selected revision except the refresh.
- Filter "Filter status" ("Active" default, "Inactive", "All") as on the list.
- Table "Revisions (<n>)" (convention), multiple selection, columns "Task definition: revision" (`<family>:<revision>`, link to the revision page), "Status" ("ACTIVE", "INACTIVE", "DELETE_IN_PROGRESS"), "Created at" (`registeredAt`). Newest revision first.
- Empty: "No revisions", "No revisions to display." with "Create new revision" disabled.
- Disabled reasons (convention): "Deploy" "Only an active revision can be deployed." (one ACTIVE revision selected), "Deregister" "Choose active revisions only.", "Delete" "Deregister the revision before you delete it.".
- A family whose revisions were all deleted still opens; "All" lists them as `DELETE_IN_PROGRESS`. A family with no revision at all shows "Task definition not found" with "View task definitions".

## Revision page (built without a capture)

- Route `/ecs/task-definitions/:family/:revision`, h1 `<family>:<revision>` with "Info"; the last breadcrumb reads "Revision <revision>" (convention). Actions "Deploy", "Actions" ("Deregister" for an active revision, "Delete" for an inactive one), "Create new revision" (primary dropdown).
- **"Overview"** container: "ARN" (copyable), "Status", "Time created", "App environment" ("Fargate", "EC2", "Managed Instances"), "Operating system/Architecture", "Network mode", "Task size" ("CPU: 1 vCPU", "Memory: 3 GB"), "Task role", "Task execution role" (role names, links to Playground's IAM role page), "Fault injection" ("Turned on" / "Turned off").
- **Tabs:** "Containers", "JSON", "Storage", "Tags".
  - **Containers:** table "Containers (<n>)": "Container name", "Image", "Essential" ("Yes", "No"), "CPU", "Memory hard/soft limit" ("3 GB / 1 GB", "-" when unset), "Port mappings" ("80/tcp"); below it an expandable section per container with its environment variables (a "ValueFrom" and the credentials of a private registry link to the secret or the parameter), log configuration, health check and Docker settings as key-value pairs.
  - **JSON:** the task definition as `DescribeTaskDefinition` returns it, in a read-only `JsonBlock` with copy, plus a normal button "Download JSON" (`<family>-revision<revision>.json`, convention).
  - **Storage:** "Ephemeral storage" (amount or "Default (20 GiB)") and "Volumes (<n>)" with "Volume name", "Type", "Mount points".
  - **Tags:** `TagsTable` "Tags (<n>)" with "Manage tags": a modal "Manage tags" with `TagsEditor`, "Cancel" and "Save" (`TagResource` and `UntagResource` for the difference), then the flash "Updated the tags of <family>:<revision>." A refused save shows inside the dialog, which keeps the edited tags (convention).
- **Not found:** "Task definition not found", "The task definition <family>:<revision> does not exist.", "View task definitions".

## Create new revision (built without a capture)

- Route `/ecs/task-definitions/:family/:revision/create-revision`, title and h1 "Create new revision" with "Info"; breadcrumbs end in "Create new revision".
- The Create new task definition form, prefilled from that revision; the family field is read-only. "Create" registers the next revision and opens it with the flash "Task definition <family>:<revision> has been successfully created."
- The new revision keeps the revision's tags and the registrable members the form does not show (for example `pidMode`, or a volume's host path). A volume of another type, such as EFS, shows its type in a disabled select and is kept. The side navigation stays open, as on Create new task definition.
- `?mode=json`: h1 "Create new revision with JSON", the JSON editor prefilled with the revision's registrable fields.
- The family page and the list (selected family's newest active revision) link here.

## Deregister (built without a capture)

- Modal "Deregister <family>:<revision>?" (or "Deregister <n> task definition revisions?" for a selection on the family page).
- Text: "After you deregister a task definition revision, it is marked INACTIVE. Existing tasks and services that reference an INACTIVE revision continue to run, but you can't use it to run new tasks or create new services."
- Buttons "Cancel", "Deregister". Flash "Deregistered <family>:<revision>." The page stays and shows the INACTIVE status.

## Delete (built without a capture)

- Only INACTIVE revisions can be deleted; "Delete" is disabled for active ones with the reason "Deregister the revision before you delete it." (convention).
- Modal "Delete <family>:<revision>?" with "Deleting a task definition revision is permanent. Its status changes to DELETE_IN_PROGRESS until no task or service uses it, then it is removed." and the typed confirmation "To confirm deletion, type delete in the field." (`TypedConfirmationModal`).
- Buttons "Cancel", "Delete". `DeleteTaskDefinitions` takes up to 10 revisions and reports `failures` per revision; Playground shows each failure in a red flash. The flash reads "Deleted <family>:<revision>."; the revision page then goes to the family page, which stays (the family keeps its deleted revisions under "All", see "Task definition family page"), and the family page stays where it is.
