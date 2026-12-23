# Amazon ECS screen specs

Amazon Elastic Container Service, the core console: clusters, services, tasks, task definitions and account settings. Labels are verbatim from the real console unless marked "(convention)". The area specs hold the screens: `ecs-clusters.md` (clusters, services, tasks), `ecs-integrations.md` (logs, metrics, load balancing and the other services they use) and `ecs-task-definitions.md` (task definitions). Account settings are below. Express Mode, gateways, namespaces and daemon task definitions are out of scope (see "Left out"). `docs/service-coverage/ecs.md` records what is built.

## Captures

The captures are git-ignored: they hold the account ID, the signed-in role and user, ARNs and the Region. Never copy a value from them into the repo; write `<account id>`, `<region>`, `<cluster name>`, `<family>` and `<IAM user or role>` instead. Extract with a small Node script kept outside the repo, never read a capture whole.

ECS pages have **no content iframe**: the page content is inline in `<main>` (class `awsui_main-landmark_*`), and the side nav (`nav[aria-label="Side navigation"]`), the breadcrumbs (`nav[aria-label="Breadcrumbs"]`) and the top bar sit in the same document. The few `<iframe>` elements are empty. Collapsed expandable sections keep their content in the DOM, so the hidden form fields can be read; closed selects and button dropdowns do not, so no option list or dropdown item was captured.

All are saved console pages (2026-11-20). Every list was empty: no list with rows, no resource page and no dialog was captured.

| Screen                     | Console URL (under `/ecs/v2/`) | Spec                      |
| -------------------------- | ------------------------------ | ------------------------- |
| Clusters, empty            | `clusters`                     | `ecs-clusters.md`         |
| Create cluster             | `create-cluster`               | `ecs-clusters.md`         |
| Task definitions, empty    | `task-definitions`             | `ecs-task-definitions.md` |
| Create new task definition | `create-task-definition`       | `ecs-task-definitions.md` |
| Account settings           | `account-settings`             | below                     |
| Namespaces, empty          | `namespaces`                   | left out                  |
| Daemon task definitions    | `daemon-task-definitions`      | left out                  |
| Gateways, empty            | `gateways`                     | left out                  |

Rendered to PNG (Edge, JavaScript off, network blocked, 1440 px wide) and compared with the text extraction. The body class is `awsui-one-theme` (plus `user-type-federated` and sometimes `using-keyboard`), the same theme as DESIGN.md.

Built without a capture (from console conventions, listed in the area specs): every list with rows, the cluster, service, task, task definition family and revision pages, Create service, Update service, Run task, Create new revision, the JSON editor mode, Update account settings, and every dialog (delete cluster, delete service, stop task, deregister and delete task definition revisions, manage tags).

## Shared chrome

- **Browser title:** `<page> | Elastic Container Service | <region>`, as captured: "Clusters", "Task definitions", "Account settings", "Create cluster" and "Create task definition" (the form's h1 reads "Create new task definition", its title does not). Playground builds `<page> | Elastic Container Service | us-east-1`: `documentTitleName` "Elastic Container Service", `navigationTitle` and `fullName` "Amazon Elastic Container Service", `name` "ECS".
- **Breadcrumbs (captured):** "Amazon Elastic Container Service" > the page: "Clusters", "Task definitions", "Account settings", "Create cluster", "Create task definition". The create forms have no "Clusters" or "Task definitions" crumb in between. The root crumb links to the console's ECS home (`/ecs/v2/home`); Playground links it to `/ecs/clusters`.
- **Breadcrumbs (convention) for pages without a capture:** "Amazon Elastic Container Service" > "Clusters" > `<cluster name>` > "Services" > `<service name>` (or "Tasks" > `<task id>`); "Amazon Elastic Container Service" > "Task definitions" > `<family>` > "Revision <revision>". Create service, Run task and Create new revision end in their action name.
- **Side nav** (captured, the same on every page, title "Amazon Elastic Container Service" linking to the console's getting-started page):
  1. "Search ECS resources" (with the shortcut "Ctrl+K"), "Favorites and recents"
  2. divider, "Express Mode", "Clusters", "Gateways" (blue "New" badge, a popover trigger "Show gateways feature announcement"), "Namespaces", "Task definitions", "Daemon task definitions", "Account settings"
  3. divider, "AWS Resource Explorer", "AWS Batch", "Amazon ECR", "Repositories" (each external, "Opens in new tab")
  4. divider, "Online learning workshop", "Documentation", "Discover products", "Subscriptions" (external)
  5. divider, a normal button "Tell us what you think"
  - **Playground shows** "Clusters", "Task definitions" and "Account settings", in that order, with the title linking to `/ecs/clusters`. Everything else is left out (see "Left out"). Optional (convention): "Amazon ECR" linking inside Playground to `/ecr/private-registry/repositories`, since Playground has ECR; the console's link opens a new tab.
  - The active item is "Clusters" on the clusters list and Create cluster, "Task definitions" on the task definition list and form, "Account settings" on account settings. Playground's prefix matching gives the same result with the routes below.
- **Side nav on forms:** the console keeps it open on Create cluster and Create new task definition (both captures). Playground follows the capture: these routes do not set `closesNavigation`.

## Playground routes

Names are single URL-encoded segments. Detail pages keep their tab in `?tab=` (as ECR and Lightsail do), which also keeps the cluster's tabs apart from `/services/:service` and `/tasks/:task`.

| Route                                                     | Page                                                                                   | Spec                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------- |
| `/ecs/clusters`                                           | Clusters (home page of the service)                                                    | `ecs-clusters.md`         |
| `/ecs/clusters/create`                                    | Create cluster (registered before `:cluster`)                                          | `ecs-clusters.md`         |
| `/ecs/clusters/:cluster`                                  | Cluster page; `?tab=services` (default), `tasks`, `infrastructure`, `tags`             | `ecs-clusters.md`         |
| `/ecs/clusters/:cluster/services/create`                  | Create service (registered before `:service`)                                          | `ecs-clusters.md`         |
| `/ecs/clusters/:cluster/services/:service`                | Service page; `?tab=tasks` (default), `deployments`, `events`, `configuration`, `tags` | `ecs-clusters.md`         |
| `/ecs/clusters/:cluster/services/:service/update`         | Update service                                                                         | `ecs-clusters.md`         |
| `/ecs/clusters/:cluster/run-task`                         | Run task                                                                               | `ecs-clusters.md`         |
| `/ecs/clusters/:cluster/tasks/:task`                      | Task page (`:task` is the task ID); `?tab=configuration` (default), `tags`             | `ecs-clusters.md`         |
| `/ecs/task-definitions`                                   | Task definitions                                                                       | `ecs-task-definitions.md` |
| `/ecs/task-definitions/create`                            | Create new task definition; `?mode=json` for the JSON editor                           | `ecs-task-definitions.md` |
| `/ecs/task-definitions/:family`                           | Task definition family page (its revisions)                                            | `ecs-task-definitions.md` |
| `/ecs/task-definitions/:family/:revision`                 | Revision page; `?tab=containers` (default), `json`, `storage`, `tags`                  | `ecs-task-definitions.md` |
| `/ecs/task-definitions/:family/:revision/create-revision` | Create new revision from that revision; `?mode=json`                                   | `ecs-task-definitions.md` |
| `/ecs/account-settings`                                   | Account settings                                                                       | below                     |
| `/ecs/account-settings/edit`                              | Update account settings                                                                | below                     |

The console's own paths for reference: `/ecs/v2/create-cluster` and `/ecs/v2/create-task-definition` (Playground nests them under the list instead, so the side nav item stays active), `/ecs/v2/account-settings/account-settings-edit` (the "Update" link, captured). A cluster, service or family literally named `create` cannot be opened by URL, because the static route wins; ECR and Lightsail accept the same trade-off.

## Shared conventions

- **List header** (both lists): h1 with the counter in a lighter weight ("Clusters (0)"), an "Info" link, then on the right "Last updated" over the time of the last load ("November 20, 2026, 11:14 (UTC+2:00)": month name, day, year, 24-hour time without seconds, offset with minutes), the refresh icon button, then the actions with the primary one last. Playground shows its local time in the same format.
- **Tables:** sortable, resizable columns; pagination and the preferences cog on the right of the filter row; the empty state sits inside the table.
- **Create forms:** h1 with "Info" (and on Create cluster a description), one container per topic, expandable containers and sections whose title ends in an italic qualifier: " - optional", " - advanced", " - conditional", " - new, optional". Footer: "Cancel" (link button), any secondary button, then the primary "Create".
- **Generated defaults:** both forms open with a generated name: two words and six random lower-case letters and digits, joined by hyphens (`<word>-<word>-<6 characters>`). Playground generates the same shape (convention for the word lists).
- **Tags section** (both forms, collapsed container "Tags - optional" with "Info"): description "Tags help you to identify and organize your clusters." / "... your task definitions."; an info alert "Account settings for Resource Tagging Authorization are currently turned on." with "The ecs:TagResource Action is required to tag ECS resources."; the tag editor "No tags associated with the resource.", "Add tag", "You can add 50 more tags." Playground uses `TagsEditor`. The alert shows only while the account setting is on (convention).
- **On/off values:** status indicators "Turned on" (success) and "Turned off" (stopped, grey).
- **Info links** open the help panel. Their text was not captured; Playground shows its default service help (DESIGN.md "Toolbar").
- **Notifications:** the console's flashbar region is labelled "Amazon ECS Notifications". Flash texts after an action are convention (each area spec lists them).

## Account settings (captured)

- **Header:** h1 "Account settings", no "Info"; normal button "Update" on the right (link to the edit page).
- Seven containers, each an h2 with "Info" (except the two noted), a description, and key-value pairs:

| Container (h2)                                | Description                                                                                                                                                                                                                                         | Key                                                                          | Captured value                 | API setting (convention)                                            |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------- |
| "Account"                                     | "The settings on this page apply to this specific IAM user or role."                                                                                                                                                                                | "IAM user or role"                                                           | `<IAM user or role>`           | the caller's identity                                               |
| "AWSVPC Trunking"                             | "Amazon ECS awsvpc trunking increases the number of tasks that you can run in the awsvpc network mode for each EC2 instance in a specific EC2 instance type family."                                                                                | "AWSVPC Trunking"                                                            | "Turned off"                   | `awsvpcTrunking`                                                    |
| "CloudWatch Container Insights observability" | "CloudWatch Container Insights is a monitoring and troubleshooting solution for containerized applications and microservices."                                                                                                                      | "CloudWatch Container Insights"                                              | "Turned off"                   | `containerInsights`                                                 |
| "Amazon ECS Runtime Monitoring" (no Info)     | "View your GuardDuty settings for Amazon ECS."                                                                                                                                                                                                      | "Amazon ECS runtime monitoring"                                              | "Turned off"                   | `guardDutyActivate`                                                 |
| "Resource Tagging Authorization"              | "You can tag Amazon ECS resources with values that you define to help you organize and identify them. Use the Consistent Authorization Experience (CAE) to tag resources and grant permissions more easily to a resource across a group of people." | "Resource Tagging Authorization"                                             | "Turned on"                    | `tagResourceAuthorization`                                          |
| "Default log driver mode"                     | "The default log delivery mode for containers that don't have a mode specified in the container definition."                                                                                                                                        | "Default log driver mode"                                                    | "Non-blocking" (plain text)    | `defaultLogDriverMode` (`blocking`, `non-blocking`)                 |
| "Fargate task retirement" (no Info)           | "Configure how Fargate retires tasks for infrastructure maintenance."                                                                                                                                                                               | "Fargate task retirement wait period"; "Fargate event windows" (two columns) | "7 days" (plain); "Turned off" | `fargateTaskRetirementWaitPeriod` (0, 7, 14); `fargateEventWindows` |

- "Turned on" / "Turned off" are status indicators (success / stopped). `containerInsights` also takes `enhanced`; Playground shows it as "Container Insights with enhanced observability" (convention, the Create cluster label) and `enabled` as "Turned on".
- Playground shows only the settings the emulator stores; the "Account" container shows the identity the emulator reports for its credentials (convention). Like the console, it shows the ARN's resource after its type: "emulator" for `arn:aws:iam::000000000000:user/emulator` (an assumed role would read `<role>/<session>`).
- The emulator also stores `containerInstanceLongArnFormat`, `serviceLongArnFormat`, `taskLongArnFormat` and `fargateFIPSMode`; the captured page does not show them, so Playground does not either.

### Update account settings (built without a capture)

- Route `/ecs/account-settings/edit`, breadcrumbs "Amazon Elastic Container Service" > "Account settings" > "Update account settings" (convention), title "Update account settings".
- The same containers, each with its control: a toggle per on/off setting ("Turned on" / "Turned off"); radio buttons for Container Insights ("Container Insights with enhanced observability", "Container Insights", "Turned off") and for the default log driver mode ("Blocking", "Non-blocking"); a select for the task retirement wait period ("0 days", "7 days", "14 days"). Settings the emulator refuses stay read-only: "Amazon ECS runtime monitoring" (`guardDutyActivate`) shows its status only, and the "Account" container its identity.
- Footer "Cancel", "Save changes"; on success back to Account settings with the flash "Account settings updated." (convention). "Save changes" sends one `PutAccountSetting` per changed setting, in the page's order, with `enabled` / `disabled` for the toggles; with nothing changed it goes back without a call. A failure shows the red flash "Failed to update account settings".
- Playground has no way to go back to the account default (`DeleteAccountSetting`) in the UI; the API offers `DELETE /api/ecs/account-settings/:name` for scripts and tests.

## Emulator behaviour

Probed on release 1.0.1111 (2026-12-08). Release 1.0.1341 (2026-12-23) has no stubs left: it implements all 88 ECS operations, the gateway operations too.

- **Gateways:**
  - `CreateGateway` takes HTTPS on port 443 only and turns deletion protection on unless told otherwise.
  - The first service with a gateway connector in an associated cluster gets a route. ECS then makes a load balancer, an HTTPS listener, a host rule, a target group, a security group and a certificate, and deletes the load balancer and the target group with the route.
  - The target group stays empty while the task runs, so the gateway never reaches it: the `serviceUrl` answers 404, and the host name of the rule answers 503.
- **Express Mode:** `CreateExpressGatewayService` stores a record that is `ACTIVE` at once and starts nothing: no task, load balancer, target group, log group or URL. `ListServices` and `DescribeServices` don't know the service, and an empty image is accepted.
- **Daemons:** daemon task definitions register. `CreateDaemon` refuses Fargate: the capacity provider "must be of MANAGED_INSTANCES type". Without a container instance no daemon task starts.
- **Monitoring of a task definition:** the AWS Distro for OpenTelemetry sidecar stays `RUNNING`, but its program never starts, so it collects nothing.
- **Capacity providers:** `FARGATE` and `FARGATE_SPOT` exist and are ACTIVE from the start. A new cluster can take both, with a default strategy.
- **Clusters:**
  - A second CreateCluster with the same arguments returns the stored cluster; with different arguments it fails with `InvalidParameterException`.
  - DescribeClusters answers a `MISSING` failure for an unknown name instead of an error.
  - DeleteCluster fails with `ClusterContainsServicesException` ("The Cluster cannot be deleted while Services are active.") while a service is active; Playground answers 409.
  - A deleted cluster is still described, with status `INACTIVE`, but ListClusters leaves it out.
  - UpdateClusterSettings (Container Insights), PutClusterCapacityProviders, TagResource, UntagResource and ListTagsForResource work.
- **Task definitions:**
  - RegisterTaskDefinition works for Fargate with `awsvpc`, CPU and memory, the runtime platform, port mappings and tags.
  - A private ECR image needs an execution role on Fargate: `ClientException` "Fargate requires task definition to have execution role ARN to support ECR images." (400). Public images (`nginx:latest`, `public.ecr.aws/...`) need none.
  - A missing revision answers `ClientException` "Unable to describe task definition."; Playground answers 404.
  - DeregisterTaskDefinition sets `INACTIVE` with `deregisteredAt`. DeleteTaskDefinitions answers `DELETE_IN_PROGRESS` and a `MISSING` failure for an unknown revision.
  - Deleted revisions stay `DELETE_IN_PROGRESS` and are not listed, but their family stays in ListTaskDefinitionFamilies with status `INACTIVE` until the emulator restarts. ListTaskDefinitionFamilies takes only `ACTIVE`, `INACTIVE` or `ALL`; `INACTIVE` lists the families without an active revision.
  - ListTaskDefinitions lists `ACTIVE` revisions by default and takes `INACTIVE` and `DELETE_IN_PROGRESS` too; `familyPrefix` takes the whole family name. DescribeTaskDefinition with a bare family returns its newest ACTIVE revision, and "Unable to describe task definition." when none is active. A deleted revision is still described, with `DELETE_IN_PROGRESS` and `deleteRequestedAt`. Revision numbers keep counting after deletes.
  - DeleteTaskDefinitions of an ACTIVE revision answers a failure "The specified task definition is still in ACTIVE status. Please deregister the target and try again."; Playground answers 409. Deleting a deleted revision again succeeds.
  - Fargate needs `executionRoleArn` for `awslogs` ("Fargate requires task definition to have execution role ARN to support log driver awslogs."), for `secrets` and for `repositoryCredentials`, as for private ECR images. The role ARNs are not checked: a role that does not exist is accepted.
  - Refused with `ClientException`: a CPU and memory pair outside the Fargate table ("No Fargate configuration exists for given values: 256 CPU, 8192 memory. See the Amazon ECS documentation for the valid values."), a container memory above the task memory ("The 'memory' setting for container 'a' is greater than for the task."), no essential container ("Task definition doesn't have any essential container."), duplicate container names, ephemeral storage under 21 GiB. A family outside `[a-zA-Z0-9_-]{1,255}` answers `InvalidParameterException`.
  - Stored as sent: `restartPolicy`, `healthCheck`, `dependsOn` (even on a container that does not exist), start and stop timeouts, `entryPoint`, `command`, `workingDirectory`, `ulimits`, `dockerLabels`, `environment` and `environmentFiles`, `readonlyRootFilesystem`, container `cpu`, `memory` and `memoryReservation`, `ephemeralStorage`, `volumes` (a bind mount comes back with `host: {}`), `volumesFrom`, `mountPoints`, `enableFaultInjection`, `pidMode`, ARM64 and the Windows Server platforms, and tags. Task `cpu` and `memory` also take the text forms "1 vCPU" and "3 GB".
  - The `awslogs-create-group` option is stored as given; RegisterTaskDefinition creates no log group.
  - The emulator checks the task execution role's IAM permissions when a task starts, as AWS does. AWS's `AmazonECSTaskExecutionRolePolicy` (all "Create default role" attaches) allows `logs:CreateLogStream` and `logs:PutLogEvents` but not `logs:CreateLogGroup`, so a task whose `awslogs-create-group` has to create the group stops with `TaskFailedToStart` "ResourceInitializationError: failed to validate logger args: ... AccessDeniedException ... is not authorized to perform: logs:CreateLogGroup"; without `awslogs-create-group` it stops with "The specified log group does not exist." When the group exists, the task starts with that role, with or without `awslogs-create-group` (probed 2026-12-08). Playground's create pages therefore create the `awslogs` log groups before registering, as the console's log auto-configuration does (`POST /api/ecs/task-definitions?createLogGroups=true`).
  - TagResource, UntagResource and ListTagsForResource work on revision ARNs.
  - IAM has the AWS managed `AmazonECSTaskExecutionRolePolicy`; `ecsTaskExecutionRole` does not exist until someone creates it (the form's "Create default role").
- **Tasks:**
  - RunTask on Fargate answers `PROVISIONING`, then `PENDING` after about 1 s and `RUNNING` after about 1.5 s. Each task gets an ENI attachment in the chosen subnet, a private IP, platform version `1.4.0`, an Availability Zone and an image digest.
  - Containers run in the emulator's own process, not in Docker. A container whose command ends stops the task (exit code 0 for `sh -c "echo ...; sleep 20"`, after about 7 s); an image without a command keeps running.
  - StopTask answers `DEACTIVATING` at once and `STOPPED` about 0.5 s later; the container exit code is 143. A missing task answers `InvalidParameterException` "The referenced task was not found"; Playground answers 404.
  - RunTask with a missing revision answers `ClientException` "TaskDefinition not found."; Playground answers 404.
  - Stopped tasks stay listed with `desiredStatus` `STOPPED`.
  - RunTask with an INACTIVE revision answers `ClientException` "TaskDefinition is inactive". Create service and Run task replace a link's inactive revision with the newest active one.
  - A stopped task loses its tags, and TagResource on it answers "The specified task is stopped. Specify a running task and try again."; the task page disables "Manage tags" for a stopped task.
- **Services:**
  - CreateService places `desiredCount` tasks at once. After a few seconds the deployment is `PRIMARY` with rollout `COMPLETED`, and the events read "(service <name>) has started 1 tasks: (task <id>).", "(service <name>) has reached a steady state." and "(service <name>) (deployment <id>) deployment completed."
  - UpdateService with only `desiredCount` keeps one deployment. A new revision adds a `PRIMARY` deployment (rollout `IN_PROGRESS`) next to the old one, now `ACTIVE`.
  - DeleteService fails with `InvalidParameterException` "The service cannot be stopped while it is scaled above 0." unless `force` is set; a forced delete answers `DRAINING`.
  - DescribeServices answers a `MISSING` failure for an unknown name.
  - ListServiceDeployments works.
- **Account settings:** ListAccountSettings with `effectiveSettings` returns eleven settings at the account root, ten per page with a `nextToken`: `awsvpcTrunking` disabled, `containerInsights` disabled, `containerInstanceLongArnFormat` enabled, `defaultLogDriverMode` non-blocking, `fargateEventWindows` disabled, `fargateFIPSMode` disabled, `fargateTaskRetirementWaitPeriod` 7, `guardDutyActivate` disabled, `serviceLongArnFormat` enabled, `tagResourceAuthorization` disabled, then `taskLongArnFormat` enabled on the second page. PutAccountSetting stores the value for the calling user (`arn:aws:iam::000000000000:user/emulator`, as STS GetCallerIdentity reports it); DeleteAccountSetting removes it and the root value shows again.
  - The on/off settings take `enabled` / `disabled` and also `on` / `off`; `containerInsights` also takes `enhanced`; `fargateTaskRetirementWaitPeriod` takes only 0, 7 or 14.
  - `guardDutyActivate` is read-only ("managed by Amazon Web Services and is read-only"), and the long ARN format settings cannot be turned off.
  - DeleteAccountSetting of a setting the caller has not set answers `InvalidParameterException` "Referenced setting doesn't exist".

## Left out

- **Side nav:**
  - "Search ECS resources" (Ctrl+K) and "Favorites and recents": console-wide search and favourites; Playground has its own top bar search.
  - "Express Mode": the console's guided flow that deploys a container image as a service with defaults (not captured).
  - "Gateways" ("New"): the gateways list (captured empty: "Gateways (0)", "Last updated", "Delete" and "Create", filter "Find gateways" with an "Any status" select, columns "Gateway name", "Status", "Type", "Created at", empty state "No gateways" with "Create gateway"). The page is out of scope; the forms that need a namespace pick or make one.
  - "Namespaces": AWS Cloud Map namespaces used by Service Connect (captured empty: "Namespaces (0)", "Search namespaces", columns "Namespace", "Namespace ID", "Resource owner", "Created at", "No namespaces" / "No namespaces to display."). Out of scope for now.
  - "Daemon task definitions": task definitions for daemon tasks that run on every container instance (captured empty: "Daemon task definitions (0)", "Deploy", the split buttons "Create new revision" and "Create new daemon task definition" (primary), filter "Filter daemon task definitions" with an "All" status select, columns "Family", "Last revision", "Last revision status", "Registered at", "Delete requested at", "No daemon task definitions"). Out of scope for now.
  - "AWS Resource Explorer", "AWS Batch", "Amazon ECR", "Repositories", "Online learning workshop", "Documentation", "Discover products", "Subscriptions": external links (see the optional ECR link above). "Tell us what you think": feedback.
- **On the captured screens:**
  - Create cluster: the red flash "There was an error while retrieving a list of namespaces" (a permission error of the capture's session, with "Diagnose with AWS assistant"); "View CloudFormation template"; the "Gateways - new, optional" field (gateways are out of scope). The other parts depend on the probe (see `ecs-clusters.md`).
  - The "Diagnose with AWS assistant" buttons.
  - Create new task definition: the "Managed Instances" and "Amazon EC2 instances" launch types and what depends on them ("Isolation mode", "GPU sharing", the Neuron and GPU fields, "Container network settings", the EC2 task placement constraints), "Monitoring" (it adds AWS Distro for OpenTelemetry sidecars), and the logging sidecar alert with the other log destinations. "Deploy" > "Update service" on the task definition pages (it needs a service picker).
  - The console's links to other consoles that open a new tab ("create a gateway", "Create a new namespace", "Create an AWS KMS key"). Playground links to its own KMS console where it keeps a KMS key picker (convention).
