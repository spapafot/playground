# Amazon ECS integrations (area spec)

What the cluster, service and task pages show or set up in other services: logs, metrics, load balancing, auto scaling, Service Connect, scheduled tasks and event capture. Every screen here is built without a capture, from console conventions. The pages they belong to are in `ecs-clusters.md`.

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

## Volumes tab (task page)

- Table "Volumes (<n>)": "Volume name", "Volume type" ("Bind mount", "Amazon EBS", "Amazon EFS"), "Volume ID" (the EBS volume as a link, or the EFS file system ID), "Status" (the EBS attachment). Empty "No volumes", "The task definition declares no volumes."
- Table "Mount points (<n>)": "Container name", "Volume name", "Container path", "Read only". Empty "No mount points", "No container mounts a volume."

## Emulator behaviour (integrations)

- **Logs:**
  - `awslogs` writes standard output to `<prefix>/<container>/<task id>` within seconds. A container that writes nothing gets no stream.
  - `FilterLogEvents` refuses the whole request when one of the named streams does not exist ("The specified log stream does not exist."), as CloudWatch does. The Logs tab lists the streams first.
  - `FilterLogEvents` answers a page token as long as it answered events, so "Load more" can lead to an empty page.
  - A program the emulator does not provide leaves the container `RUNNING` with the reason "This emulator performs a container's declared program itself and provides no program named ...". The task's Containers table shows it.
- **Network:** a task's public IP address (3.0.0.x) answers nothing. A load balancer reaches the task on its private address.
