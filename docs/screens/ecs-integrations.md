# Amazon ECS integrations (area spec)

What the cluster, service and task pages show or set up in other services: logs, metrics, load balancing, auto scaling, Service Connect, service discovery, scheduled tasks and event capture. Every screen here is built without a capture, from console conventions. The pages they belong to are in `ecs-clusters.md`.

## Metrics tab (cluster page) and Health and metrics tab (service page)

- Cluster page: "Metrics" after "Infrastructure", `?tab=metrics`. Container "Metrics" with the description "Container Insights sends the metrics of this cluster to Amazon CloudWatch.", the shared time range buttons and "Refresh metrics".
- Cluster graphs, two in a row: "CPU" (CPU units: "Utilized", "Reserved"), "Memory" (Megabytes: "Utilized", "Reserved"), "Network" (Bytes/Second: "Received", "Sent"), "Storage" (Bytes: "Read", "Written"), "Task count", "Service count".
- With Container Insights off, an info alert replaces them: "Container Insights is turned off", "Turn it on under Monitoring to see the CPU, memory, network and storage use of this cluster, and its number of tasks and services.", button "Update cluster".
- Service page: "Health and metrics" after "Tasks", `?tab=metrics`. "CPU utilization" and "Memory utilization" (Percent) always; with Container Insights on also "Task count" ("Desired", "Running", "Pending"), "CPU", "Memory", "Network" and "Storage". With it off the description says "Turn on Container Insights in the cluster's settings to see task counts, network and storage too."

- "Load balancer health" sits above the graphs of a service that uses load balancing, one block for each target group: "Target group" and "Load balancer" (links to EC2), "DNS name" (copyable), "Container" (`<container>:<port>`), "Healthy targets", "Unhealthy targets" and "Other targets" ("1 Initial, 2 Draining"). It polls while tasks start or drain.

## Load balancing (Create service, Update service)

- Container "Load balancing - optional" with "Info" and "Distribute traffic across the healthy tasks of this service.", after "Networking". Toggle "Use load balancing", off by default.
- "Load balancer type": "Application Load Balancer" (default, HTTP listeners) or "Network Load Balancer" (TCP listeners).
- "Container": every TCP port of the task definition as `<container> <port>:<port>`, the first one chosen. "Health check grace period": 0 (default) to 2147483647 seconds.
- A warning, "The load balancer can't reach the tasks", when no chosen security group has an inbound rule for the container port.
- "Create a new load balancer" (default): "Load balancer name". It is internet-facing, in one subnet for each Availability Zone of the chosen subnets, with the security groups of the service. An Application Load Balancer needs two zones. "Use an existing load balancer": "Load balancer", those of the chosen type in the VPC.
- "Create new listener" (default): "Listener port" (80). A port that a listener of the load balancer has shows "The load balancer already has a listener on port <port>.", and the API answers 409 for it before it creates the listener. "Use an existing listener": "Existing listener" (`HTTP:80`), only with an existing load balancer.
- "Create new target group" (default): "Target group name", and for an Application Load Balancer "Health check path" ("/"). On an existing listener also "Path pattern" and "Evaluation order", the rule that sends traffic to the group. A Network Load Balancer listener has no rules, so there only "Use an existing target group" works.
- "Use an existing target group": groups with target type IP in the VPC and with the listener's protocol. On an existing listener only the groups of that load balancer, otherwise those that no other load balancer uses.
- When the service is refused, the load balancer, listener, rule and target group made for it are deleted again. Deleting a service keeps them, as they are ordinary EC2 resources.
- Update service of a service without load balancing shows the same section. With it, "Current load balancing" offers "Keep" (default, with the grace period), "Use another target group" (its grace period starts as the one of the service) and "Turn off load balancing".
- Left out: HTTPS and TLS listeners, more than one target group, and blue/green deployments.

## Service auto scaling (Create service, Update service, service page)

- Container "Service auto scaling - optional" with "Info" and "Adjust the desired tasks within limits, in response to CloudWatch alarms.", after "Load balancing". Toggle "Use service auto scaling", off by default.
- "Minimum number of tasks" (1) and "Maximum number of tasks" (10): whole numbers up to 10000, the maximum at least the minimum, and the desired tasks within them.
- "Add scaling policy", at most one for each metric: "Policy name", "ECS service metric" ("Average CPU utilization", "Average memory utilization"), "Target value" (a percentage above 0, up to 100, decimals allowed, 70), "Scale-out cooldown period" and "Scale-in cooldown period" (seconds, 300), "Turn off scale-in".
- When auto scaling is refused, a new service is deleted again. Update service saves the service first and then its auto scaling; if only the second fails, it says "The service was updated, but its auto scaling was not".
- Update service edits target tracking policies for these two metrics. Others, such as step scaling, are named under the policies and stay as they are.
- Tab "Service auto scaling" after "Configuration and networking", `?tab=autoscaling`: the limits and the desired tasks; table "Scaling policies (<n>)": "Policy name", "Policy type", "Metric", "Target value", "Scale-out cooldown", "Scale-in cooldown", "Scale-in", "CloudWatch alarms" (links); table "Scaling activities (<n>)", newest first: "Start time", "Status", "Description", "Cause", "Status message", "End time". It reads again every 10 seconds. Without auto scaling: "Service auto scaling is turned off" and "Update service".
- Deleting a service ends its auto scaling first, which also deletes the policies and their alarms.

## Scheduled tasks tab (cluster page), Create and Edit scheduled task

- Tab "Scheduled tasks" after "Metrics", `?tab=scheduled-tasks`: the Amazon EventBridge rules on the default event bus that have a schedule and this cluster as a target. Description "Amazon EventBridge rules that run tasks on this cluster on a schedule."
- Columns "Rule name" (link to the rule in EventBridge), "State" ("Enabled", "Disabled"), "Schedule" (the expression), "Task definition" (link), "Tasks" (how many each run starts). Actions for the selected row: "Enable" or "Disable", "Edit", "Delete"; then "Create scheduled task". Empty: "No scheduled tasks", "No rule runs tasks on this cluster."
- "Delete scheduled task" is the typed confirmation: "This deletes its EventBridge rule. Tasks that are running already keep running." and, for a rule with more targets, "Its <n> other targets go too."
- The forms ("Create scheduled task", "Edit <rule name>" with "Save changes") have three containers and the "Task overrides - optional" section of Run task:
  - "Schedule": "Scheduled rule name" (up to 64 letters, numbers, periods, hyphens and underscores; read-only when editing; a taken name shows "A rule named <name> already exists on the default event bus."), "Scheduled rule description - optional" (512 characters), "Scheduled rule type" ("Run at fixed interval", "Cron expression" in UTC) with the rate and cron fields of EventBridge.
  - "Target": "Task definition family", "Task definition revision" with "Always the latest" ("Each run uses the newest active revision at that time.") before the numbers, "Number of tasks" (1 to 10), "EventBridge IAM role for this target": `ecsEventsRole` (made with the policy `AmazonEC2ContainerServiceEventsRole` when the account has none) or another role that EventBridge can assume.
  - "Networking", as in Run task.
- A new schedule uses the Fargate launch type. Editing keeps the rule's state, its tags, its other targets and what else its target sets, for example a capacity provider strategy or a platform version. A rule with other targets says so at the top. A schedule without a revision stays without one, and the tab shows it as "<family> (always the latest)". An edit that EventBridge refuses leaves the rule and its targets as they were.
- A create that fails deletes the rule and the role it made.

## Service Connect (Create service, Update service)

- Container "Service Connect - optional" with "Info": "Let the services of a namespace call each other by name." Toggle "Use Service Connect", off at first.
- "Service Connect configuration" radio: "Client side only" (default) / "Client and server".
- "Namespace": the picker of Create cluster, with the cluster's default namespace filled in. Required: "Choose or enter a namespace." A name that does not exist yet is made as an HTTP namespace, and deleted again when the service is refused.
- "Client and server" shows "Port mappings", an attribute editor with "Port alias" (select of the task definition's named ports), "Discovery name - optional", "DNS name - optional" and "Port - optional", and "Add port mapping". The first named port is chosen at first, with its container port. An endpoint without a port has no client alias. The placeholders show what ECS uses for an empty field: the port alias, and `<discovery name>.<namespace>`. A task definition without a named port shows a warning.
- Checks: every port alias belongs to the task definition and is used once; discovery names have up to 64 and DNS names up to 127 lowercase letters, numbers, underscores, hyphens (and periods in DNS names); a DNS name needs a port ("Enter a port for the DNS name."); two rows can't share a DNS name and port.
- Update service shows the current settings and sends them only when they changed, because sending them starts a deployment. What has no field here (proxy logs, timeouts, TLS, the ingress port override and further client aliases) stays with the port alias it belongs to. It goes when its row is removed, also when the same port is added again, and when another port alias is chosen. Under "Port alias", an endpoint with such settings says: "This endpoint has settings without a field here, such as timeouts, a port override or further aliases. They go when you choose another port alias." Turning the toggle off turns Service Connect off.

## Service discovery (Create service, Update service)

- Container "Service discovery - optional" with "Info", after "Service Connect": "Register the tasks of this service under a DNS name in AWS Cloud Map." Toggle "Use service discovery", off at first. Turned on, an info box says that the DNS name does not resolve inside a task on the emulator, and points to Service Connect.
- "Service discovery service" radio: "Create new service discovery service" (default) / "Select existing service discovery service".
- New:
  - "DNS namespace": the namespace picker without the namespaces that answer API calls only. A name that does not exist yet is made as a private DNS namespace in the VPC of the service.
  - "Service discovery name": the service's name until another is typed. Below it "DNS name: <name>.<namespace>". A name that the namespace already has shows "The namespace <namespace> already has a service with this name." at the field, after Create or Update.
  - "DNS record type": "A" (default) or "SRV". "TTL": 15 seconds at first.
- Existing: "Existing service discovery service", a select of the Cloud Map services of every namespace ("<name>.<namespace>", record type and ID), with "Refresh service discovery services".
- "Container port to register" (`<container>:<port>`) only for SRV records, which name a port. The first port of the task definition is chosen at first.
- Checks: a namespace with DNS names, a domain name for a new one, a name of up to 127 letters, numbers, underscores and hyphens, a whole number for the TTL, and a port of the task definition. A name the namespace already has is refused.
- A create or update that ECS refuses deletes the Cloud Map service and the namespace it made.
- Update service starts with the current registry as the existing service and sends it only when it changed, so a Cloud Map service that is gone does not stop other changes. Turning the toggle off takes the service out of its registry; the Cloud Map service stays.
- Left out: descriptions of the namespace and the service, and pages that delete them.

## Service discovery (Configuration and networking tab)

- Container "Service discovery", after "Load balancing": "Service discovery name", "Service discovery ID", "Namespace", "DNS name", "DNS record type", "TTL" and "Registered container port", then the table "Registered tasks (<n>)" with "Task" (link), "Service", "Cluster", "Private IP", "Port" and "Health status". Several services can register in one Cloud Map service, also from different clusters.
- The page reads again every 5 seconds until each running task is registered.
- Without a registry: "The service does not use service discovery." With a Cloud Map service that was deleted: a warning that the tasks can't register.

## Service Connect tab (service page)

- After "Service auto scaling", `?tab=service-connect`. Off: "Service Connect is turned off" with "Update service".
- On: "Service Connect" ("Namespace", "Configuration"), table "Endpoints (<n>)" ("Port alias", "Discovery name", "DNS name", "Port") and table "Services in this namespace (<n>)" ("Service", "Cluster", both links), which holds the services of every cluster.

## Configuration tab (cluster page)

- After "Scheduled tasks", `?tab=configuration`; the saved settings, read-only ("Update cluster" changes them).
- "Cluster configuration": "CloudWatch monitoring", "Default capacity provider strategy", "Default Service Connect namespace". "Encryption": "Managed storage" and "Fargate ephemeral storage" (the KMS key, or "AWS owned key"). "ECS Exec": "Logging" ("Default", "Override", "None"), "KMS key", "CloudWatch log group" and "S3 bucket" (links), "S3 key prefix".

## Event history tab (cluster page)

- After "Configuration", `?tab=event-history`. Event capture is on when a rule that sends to the log group is enabled and the log group exists. While it is off: "Event capture is turned off", "Turn it on to save the task, service and deployment events of this cluster. An Amazon EventBridge rule sends them to a log group in Amazon CloudWatch Logs.", button "Turn on event capture".
- Turning it on makes the log group `/aws/events/ecs/containerinsights/<cluster>/performance`, lets EventBridge write to it (resource policy `TrustEventsToStoreLogEvents`, the one the EventBridge rules use) and makes the rule `ecs-event-capture-<cluster>`. A failure leaves none of it. When that rule is still there, disabled or without the log group as its target, it is used again. A log group that was deleted is made again. A disabled rule with another name stays as it is.
- On: table "Events (<n>)", newest first, at most the newest 1000 of the time range. Columns "Time", "Event type" ("Task state change", "Service action", "Deployment state change"), "Resource" (link to the task or the service), "Status" (the task's last status, or what happened, such as "Service steady state"), "Reason". "Find events", an event type filter and the range buttons "1h" to "1w" (3h at first). It reads again every 10 seconds.
- Actions "View in CloudWatch" (the log group) and "Turn off event capture", whose dialog names the rule and says what happens to it. The rule `ecs-event-capture-<cluster>` is deleted when the log group is its only target: "The EventBridge rule `<rule>` is deleted." A rule with another name or with other targets only loses this target: "The EventBridge rule `<rule>` stays. Only this log group is removed from its targets." The log group with the events so far always stays.

## Logs tab (service and task pages)

- Third tab of the task page ("Logs", after "Configuration") and second tab of the service page (after "Tasks"), `?tab=logs`.
- Table "Logs" with "Info"; on the service page the description "The logs of running tasks and of tasks that stopped recently." Actions: refresh ("Refresh logs") and "View in CloudWatch".
- Filter row: "Container" select ("All containers", then each container with the `awslogs` driver), "Find log events - press enter to search" (a CloudWatch Logs filter pattern), and the time range "Clear", "1m", "30m", "1h", "12h".
- Columns "Timestamp" (local time with the UTC offset), "Message", "Task" (service page only, link to the task) and "Container". Oldest first; "Load more" under the table.
- "View in CloudWatch" opens the log stream of a task's container, or the log group of a service. It is disabled while several streams or groups are shown.
- Empty: "No log events" with "The containers wrote no logs yet."; with a filter "No matches". Without an `awslogs` container: "No log configuration", "No container of the task definition sends its logs to CloudWatch Logs."
- A service reads only its own tasks' streams (`<prefix>/<container>/<task id>`): another service of the same task definition writes to the same log group.

## Networking tab (task page)

- "Network configuration": "ENI ID" (link to EC2), "Subnet ID" and "VPC ID" (links to VPC), "Private IP" and "Public IP" (copyable), "MAC address", "Security groups" (links, `<id> (<name>)`). The VPC, the groups and the public address come from the network interface in EC2. A stopped task's interface is gone: its ID shows without a link and those values as "-".
- With a public IP address, an info alert: "The emulator does not route traffic to the public IP address. To open the containers of this task, put a load balancer in front of its service."
- Table "Port mappings (<n>)": "Container name", "Container port", "Protocol", "Port name", "App protocol". Empty "No port mappings", "No container maps a port."

## Volume (Run task)

- Container "Volume" with "Info": "The task definition leaves this volume to the deployment. ECS creates one EBS volume for each task."
- "Volume name" and "EBS volume type" ("General Purpose SSD (gp3)") read-only; "Size (GiB)" (1 to 16384, 20 at first); "File system type" ("XFS", "ext4", "ext3"); "Infrastructure role": `ecsInfrastructureRole` (made with the policy `AmazonECSInfrastructureRolePolicyForVolumes` when the account has none) or another role that ECS can assume; checkbox "Delete the volume when the task stops" (on).
- Left out: other volume types, IOPS, throughput, snapshots, encryption and volume tags.
- A scheduled task can't configure the volume, as on AWS. Its form warns: "The task definition leaves the volume <name> to the deployment, which a schedule can't configure. Its tasks will not start."

## Volumes tab (task page)

- Table "Volumes (<n>)": "Volume name", "Volume type" ("Bind mount", "Amazon EBS", "Amazon EFS"), "Volume ID" (the EBS volume as a link, or the EFS file system ID), "Status" (the EBS attachment). Empty "No volumes", "The task definition declares no volumes."
- Table "Mount points (<n>)": "Container name", "Volume name", "Container path", "Read only". Empty "No mount points", "No container mounts a volume."

## Emulator behaviour (integrations)

- **Metrics:**
  - `AWS/ECS` has `CPUUtilization` and `MemoryUtilization` for each service, one point a minute, whatever the Container Insights setting.
  - `ECS/ContainerInsights` has the cluster, service and task definition family dimensions, and only while Container Insights is on. The counts appear at once, the usage metrics once a task runs. A cluster without it has no metrics.
  - The `enhanced` setting is stored, but no series with a task or container dimension appears.
- **Logs:**
  - `awslogs` writes standard output to `<prefix>/<container>/<task id>` within seconds. A container that writes nothing gets no stream.
  - `FilterLogEvents` refuses the whole request when one of the named streams does not exist ("The specified log stream does not exist."), as CloudWatch does. The Logs tab lists the streams first.
  - `FilterLogEvents` answers a page token as long as it answered events, so "Load more" can lead to an empty page.
  - A program the emulator does not provide leaves the container `RUNNING` with the reason "This emulator performs a container's declared program itself and provides no program named ...". The task's Containers table shows it.
- **Load balancing:**
  - `CreateListener` with the settings of a listener that exists answers that listener, so Playground looks the port up first. Without that, taking back a refused service would delete it.
  - The tasks register in the target group once they run, and are healthy a few seconds later at most. The load balancer answers on `127.0.0.1` and a port of its own, which `DNSName` holds, not on the listener port.
  - `UpdateService` takes a new `loadBalancers` list, or an empty one to remove them, and starts a deployment for either.
  - ECS refuses a container that is not in the task definition, a target group that no load balancer uses, and the target type `instance`.
- **Auto scaling:**
  - Target tracking policies create their two CloudWatch alarms, and the alarms change the desired count when the metric crosses the target. An alarm state set by hand (`SetAlarmState`) changes nothing.
  - `CPUUtilization` and `MemoryUtilization` stay far below 1 percent for an idle container, so a policy needs a very small target value to add tasks.
  - `ALBRequestCountPerTarget` is stored, but its alarms ask for the dimensions `ClusterName` and `ServiceName`, which the metric does not have. They never get data, so the form leaves the metric out.
  - Registering a minimum above the desired count raises the count within seconds. `UpdateService` still accepts a desired count above the maximum.
  - Deleting a service leaves its scalable target behind.
- **Scheduled tasks:**
  - A rule with a cluster as its target runs its tasks on time. Their "Started by" is `events-rule/<rule name>`, and the container overrides come from the target's constant input (`{"containerOverrides": [...]}`).
  - A task definition ARN without a revision runs the newest active revision.
  - `PutTargets` does not check the task definition or the subnets, and a run that ECS refuses shows nowhere, so Playground first checks that the task definition exists, has the overridden containers and gets a subnet when it needs one.
- **Volumes configured at deployment:**
  - `RunTask` creates a real EBS volume for each task, attaches it before the containers start and deletes it when the task stops, unless `deleteOnTermination` is false. EC2 lists it with the tags `AmazonECSCreated` (the task) and `AmazonECSManaged`.
  - `RunTask` refuses a volume without its configuration, a configuration for another name, a second configuration, and a file system other than `ext3`, `ext4`, `ntfs` or `xfs`. It takes any size and any role, also one that does not exist. Without a type it makes a `gp2` volume.
  - `CreateService` and `UpdateService` store `volumeConfigurations` on the deployment. They check only that ECS can assume the role (since release 1.0.1407). The tasks get no volume: the mount path is on their own ephemeral storage.
  - A task definition with two such volumes registers, but no task can run from it.
- **Service Connect:**
  - A client task reaches the DNS name and port of a server task in the same namespace. It reaches an endpoint without a client alias at `<discovery name>.<namespace>` and the container port. ECS drops an alias that has a DNS name and no port.
  - ECS takes a namespace that does not exist and a port name that the task definition lacks. Playground checks them.
  - A cluster stores its default namespace as an ARN, and a service that names no namespace of its own gets that ARN too; Playground shows the name. `CreateCluster` makes a namespace that does not exist as an HTTP namespace (up to release 1.0.1341 it only stored the name). Playground makes it first, so it can take it back when the cluster is refused.
  - A default namespace given by its ARN must exist. When the namespace was deleted since, the forms show the ARN with "This namespace no longer exists. Choose another one."
  - The configuration is on the deployment. Since release 1.0.1407 ECS makes a Cloud Map service for each endpoint, under its discovery name, and lists it in `serviceConnectResources`. A discovery name that another service of the namespace has is refused ("SC service is already used by `<namespace ARN>`").
  - The Cloud Map service stays when Service Connect is turned off, when the endpoint gets another discovery name, and when the service is deleted. Then the name is refused to every service, also to the one that had it, and Cloud Map keeps the namespace. So Playground deletes the Cloud Map services that a saved or deleted service no longer publishes. Cloud Map refuses that while tasks of another service are registered there. A service without tasks that names such a Cloud Map service as its registry, which only the CLI can set up, loses its registry.
  - Cloud Map answers the create of a namespace as "SUBMITTED"; the namespace is there within a second.
- **Service discovery:**
  - Each task registers under its task ID when it runs, with its private IP, its cluster and service, and the port for SRV records. `DiscoverInstances` answers it. It leaves when it stops or when the service leaves the registry.
  - The DNS name does not resolve inside a task: a task reaches only private IP addresses, EC2 private host names and Service Connect names.
  - ECS takes one registry per service. For SRV records it needs a container name and port of the task definition. It refuses a Cloud Map service that does not exist.
  - Cloud Map refuses DNS records in an HTTP namespace, a second namespace or service with the same name, and the delete of a namespace that still has services.
  - A deleted namespace is still listed for a moment, so Playground waits until it is gone before it reports a failed create.
- **Events:**
  - EventBridge gets "ECS Task State Change", "ECS Service Action" (`SERVICE_STEADY_STATE`), "ECS Deployment State Change" (`SERVICE_DEPLOYMENT_IN_PROGRESS`, `SERVICE_DEPLOYMENT_COMPLETED`) and "ECS Container Instance State Change". A stopped task carries its `stoppedReason`.
  - Deployment events have no `clusterArn`, only the service's ARN in `resources`, so the rule matches either of the two (`$or`).
  - Event times have whole seconds. All events of a rule go to one log stream, named after the rule.
- **Network:** a task's public IP address (3.0.0.x) answers nothing. A load balancer reaches the task on its private address.
