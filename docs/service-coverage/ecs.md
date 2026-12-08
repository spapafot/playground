# ECS

This file is the ECS part of the service coverage. Read this file when working on ECS. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when ECS changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Phase 4 (2026-12-08) builds the core console from saved console pages (2026-11-20) and a probe of release 1.0.1111 (`docs/screens/ecs.md` "Emulator behaviour"): clusters, services, tasks, task definitions and account settings, on Fargate only. The emulator implements 84 of the 88 ECS operations; the 4 stubs are gateway operations.

| Console area                                                                  | Kind    | Playground   | Emulator | Notes                                                                            |
| ----------------------------------------------------------------------------- | ------- | ------------ | -------- | -------------------------------------------------------------------------------- |
| Clusters, Task definitions, Account settings                                  | Nav     | Missing      | Works    | Side nav items in the console's order                                            |
| Express Mode                                                                  | Nav     | Out of scope | Works    | Guided deploy of an image as a service; not captured                             |
| Gateways                                                                      | Nav     | Out of scope | Partial  | 4 of the gateway operations are stubs                                            |
| Namespaces                                                                    | Nav     | Out of scope | -        | AWS Cloud Map namespaces; Playground has no Cloud Map                            |
| Daemon task definitions                                                       | Nav     | Out of scope | Probe    | Daemons need container instances                                                 |
| Search ECS resources, Favorites and recents, external links                   | Nav     | Out of scope | -        | Console-wide search and links to other consoles                                  |
| Clusters list                                                                 | Page    | Missing      | Works    | Captured header, filter, columns and empty state                                 |
| Create cluster - Cluster configuration                                        | Setting | Missing      | Works    | Generated name; Gateways and Service Connect defaults left out                   |
| Create cluster - Infrastructure                                               | Setting | Missing      | Works    | "Fargate only"; the EC2 tiles need Auto Scaling groups and container instances   |
| Create cluster - Monitoring                                                   | Setting | Missing      | Works    | Container Insights; ECS Exec settings if the probe shows them stored             |
| Create cluster - Encryption                                                   | Setting | Missing      | Probe    | Managed storage and Fargate ephemeral storage KMS keys                           |
| Create cluster - Tags                                                         | Setting | Missing      | Works    |                                                                                  |
| Cluster page - Services, Tasks, Infrastructure, Tags tabs                     | Tab     | Missing      | Works    | Built without a capture                                                          |
| Cluster page - Metrics, Scheduled tasks, Configuration, Event history tabs    | Tab     | Out of scope | Probe    |                                                                                  |
| Cluster - Update cluster                                                      | Action  | Missing      | Works    | UpdateCluster and UpdateClusterSettings work                                     |
| Cluster - Delete cluster                                                      | Action  | Missing      | Works    | Refused with 409 while services are active                                       |
| Create service                                                                | Page    | Missing      | Works    | Built without a capture; Fargate, rolling deployment, awsvpc networking          |
| Create service - Service Connect, discovery, load balancing, auto scaling     | Setting | Out of scope | Probe    |                                                                                  |
| Service page - Tasks, Deployments, Events, Configuration and networking, Tags | Tab     | Missing      | Works    | Built without a capture                                                          |
| Service page - Health and metrics, Logs, Service Connect tabs                 | Tab     | Out of scope | Probe    |                                                                                  |
| Service - Update service                                                      | Action  | Missing      | Works    | Desired count and revision                                                       |
| Service - Delete service                                                      | Action  | Missing      | Works    | Needs `force` while the desired count is above 0                                 |
| Run task                                                                      | Page    | Missing      | Works    | Built without a capture                                                          |
| Task page - Configuration, Tags tabs                                          | Tab     | Missing      | Works    | Built without a capture                                                          |
| Task page - Logs, Networking, Volumes tabs                                    | Tab     | Out of scope | Probe    |                                                                                  |
| Task - Stop                                                                   | Action  | Missing      | Works    |                                                                                  |
| Task definitions list                                                         | Page    | Missing      | Works    | Captured header, filters, columns and empty state                                |
| Create new task definition - form                                             | Page    | Missing      | Works    | Captured; AWS Fargate only                                                       |
| Create new task definition - JSON                                             | Page    | Missing      | Works    | Built without a capture                                                          |
| Task definition family page                                                   | Page    | Missing      | Works    | Built without a capture                                                          |
| Revision page - Containers, JSON, Storage, Tags tabs                          | Tab     | Missing      | Works    | Built without a capture                                                          |
| Create new revision                                                           | Action  | Missing      | Works    | Built without a capture                                                          |
| Deploy - Run task, Create service                                             | Action  | Missing      | Works    | Opens the clusters area's pages with the revision chosen                         |
| Deregister, Delete revisions                                                  | Action  | Missing      | Works    | Deleted revisions stay `DELETE_IN_PROGRESS`; the family stays listed as INACTIVE |
| Account settings                                                              | Page    | Missing      | Works    | Captured; the emulator stores ten settings                                       |
| Update account settings                                                       | Page    | Missing      | Works    | Built without a capture                                                          |

**Top improvements**

1. Capture the cluster, service, task, task definition and revision pages, Create service, Run task and the dialogs: all are built from console conventions (effort S, emulator: -)
2. Logs tabs on the service and task pages, from the `awslogs` configuration (effort M, emulator: Probe)
3. Load balancing and service auto scaling in Create service (effort M, emulator: Probe)
4. EC2 capacity: the other Create cluster tiles, container instances, daemon task definitions (effort L, emulator: Probe)
5. Namespaces and Service Connect, once Playground has Cloud Map (effort L, emulator: Probe)
