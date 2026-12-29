# Lightsail

Playground covers instances, SSH keys, databases, container services, buckets, disks, networking, web addresses, domains, certificates, snapshots and alarm notifications.

Column values are explained in the [coverage index](../service-coverage.md).

## Shell and navigation

| Console area                                                                        | Kind  | Playground   | Emulator | Notes                                                                                                                             |
| ----------------------------------------------------------------------------------- | ----- | ------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Side nav: Getting started ... Snapshots, Certificates, Exports, Alarm notifications | Nav   | Built        | Works    | The console's nav has no title; Playground's shell shows "Lightsail"                                                              |
| Side nav: Lightsail web addresses                                                   | Nav   | Built        | Works    | -                                                                                                                                 |
| Side nav: Documentation, Lightsail for Research, Get the mobile app                 | Nav   | Out of scope | -        | External links                                                                                                                    |
| Breadcrumbs                                                                         | Shell | Built        | -        | The console shows none; Playground's shell always does ("Amazon Lightsail" > list > resource)                                     |
| Home-style header (greeting and "Filter by name, location, tag, or type")           | Shell | Built        | -        | On Instances, Containers, Databases, Networking, Storage, Domains & DNS and Snapshots; "Good evening" after 18:00 is Playground's |
| Location block and "Change AWS Region and Availability Zone"                        | Shell | Partial      | Works    | The Region is read-only (one Region)                                                                                              |
| "Free credits for new AWS accounts" alerts, AWS Customer Agreement line             | Shell | Out of scope | -        | AWS billing and legal text                                                                                                        |

## Instances and SSH keys

| Console area                                    | Kind    | Playground | Emulator | Notes                                                                                                         |
| ----------------------------------------------- | ------- | ---------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| Instances (empty state)                         | Page    | Built      | Works    | -                                                                                                             |
| Instances with resources (cards, actions menu)  | Page    | Built      | Works    | Stop/Start, Reboot, Delete per card                                                                           |
| Create an instance                              | Page    | Partial    | Works    | No compute-optimized plans: the emulator has no such sizes                                                    |
| Create - automatic snapshot time                | Setting | Built      | Works    | -                                                                                                             |
| Create from an instance snapshot (`?snapshot=`) | Page    | Built      | Works    | Reached from the instance's Snapshots tab and the Snapshots page                                              |
| SSH keys                                        | Page    | Built      | Works    | Create (downloads the .pem), upload (pasted ssh-rsa text, no file picker), download default key, delete       |
| Instance page - Connect                         | Tab     | Partial    | Partial  | "Connect using your own SSH client" details only; no browser SSH or RDP (the emulator runs no instance OS)    |
| Instance page - Metrics                         | Tab     | Built      | Partial  | Charts and alarms; the emulator answers one zero datapoint per call                                           |
| Instance page - Networking                      | Tab     | Built      | Works    | Static IP attach/detach, IPv4 and IPv6 firewall rules (PutInstancePublicPorts), a switch for IPv6 (on or off) |
| Change networking type                          | Page    | Built      | Works    | Dual-stack or IPv6-only; the emulator keeps the plan and its price, where AWS changes both                    |
| Instance page - Storage                         | Tab     | Built      | Works    | Attach / detach additional disks; detach waits for the emulator to let go (about 0.5 s)                       |
| Instance page - Snapshots                       | Tab     | Built      | Works    | Manual snapshots; automatic snapshots on/off with the time, history, keep one, delete one                     |
| Instance page - Tags, History, Delete           | Tab     | Built      | Works    | History from GetOperationsForResource                                                                         |

## Databases

| Console area                        | Kind   | Playground    | Emulator | Notes                                                                                                                                                                         |
| ----------------------------------- | ------ | ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Databases (empty state)             | Page   | Built         | Works    | -                                                                                                                                                                             |
| Databases with resources            | Page   | Built         | Works    | Cards with Start/Stop, Reboot, Delete (final snapshot option)                                                                                                                 |
| Create a database                   | Page   | Built         | Works    | Standard and High Availability plans, credentials, master database name; `?snapshot=` creates from a database snapshot                                                        |
| Database page - Connect             | Tab    | Built         | Partial  | Endpoint, port, user name and the password on request; Change password. The emulator reports the usual port of the engine but listens on another one, and does not tell which |
| Database page - Networking          | Tab    | Built         | Works    | Public mode                                                                                                                                                                   |
| Database page - Snapshots & backups | Tab    | Built         | Works    | Automatic backups and windows, manual snapshots, create from snapshot                                                                                                         |
| Database page - Logs                | Tab    | Built         | Works    | Log streams, events, and recent events. MySQL streams are error, general and slowquery                                                                                        |
| Database page - Tags, Delete        | Tab    | Built         | Works    | -                                                                                                                                                                             |
| Database page - Metrics             | Tab    | Not supported | Partial  | The emulator answers no data                                                                                                                                                  |
| Point-in-time restore               | Action | Not supported | Partial  | The emulator takes no automated backups of a Lightsail database and refuses the restore                                                                                       |

## Containers

| Console area                          | Kind | Playground    | Emulator | Notes                                                                                                                                                        |
| ------------------------------------- | ---- | ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Containers (empty state)              | Page | Built         | Works    | -                                                                                                                                                            |
| Containers with resources             | Page | Built         | Works    | Cards with Disable/Enable, Delete                                                                                                                            |
| Create a container service            | Page | Built         | Works    | With the first deployment                                                                                                                                    |
| Service page - Deployments            | Tab  | Built         | Partial  | Deploy and modify; versions. The public URL answers 501 (no container runtime), shown with a note                                                            |
| Service page - Capacity, Tags, Delete | Tab  | Built         | Works    | -                                                                                                                                                            |
| Service page - Logs, Images, Metrics  | Tab  | Not supported | Partial  | The emulator runs no containers, so there are no log events or metric data, and its image registry refuses the login of Lightsail, so no image can be pushed |
| Service page - Custom domains         | Tab  | Built         | Works    | Certificates and up to four domains. A distribution of the service does not add its default domain here, as AWS does                                         |

## Storage

| Console area                                        | Kind    | Playground | Emulator | Notes                                                                                                                                                                 |
| --------------------------------------------------- | ------- | ---------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage (landing)                                   | Page    | Built      | Works    | Cards when empty, two tables with resources                                                                                                                           |
| Create a new bucket                                 | Page    | Built      | Works    | The emulator URL replaces the amazonaws.com domain line                                                                                                               |
| Bucket page - Objects                               | Tab     | Built      | Works    | Through the S3 API on the bucket's name: browse, upload files, folders, download, delete. No folder upload, no object versions                                        |
| Bucket page - Metrics                               | Tab     | Built      | Works    | BucketSizeBytes and NumberOfObjects                                                                                                                                   |
| Bucket page - Permissions                           | Tab     | Partial    | Works    | Bucket access, instance access, access keys (max 2), cross-account access. Without individual object permissions: the emulator refuses to make a single object public |
| Bucket page - Versioning, Change plan, Tags, Delete | Tab     | Built      | Works    | Change plan once per month, as the emulator enforces                                                                                                                  |
| Bucket access logging, CORS                         | Setting | Built      | Partial  | Stored, but the emulator writes no log files and applies no CORS rules. On AWS only the API and the CLI have both                                                     |
| Create an additional storage disk                   | Page    | Built      | Works    | `?snapshot=` creates from a disk snapshot                                                                                                                             |
| Disk page - Attach, Snapshots, Tags, Delete         | Tab     | Built      | Works    | Detach needs the instance stopped (emulator)                                                                                                                          |
| Disk automatic snapshots                            | Tab     | Built      | Works    | On/off with the time, history, keep one as a manual snapshot, delete. AWS has this in its API only, not in its console                                                |

## Networking

| Console area                                                                | Kind    | Playground    | Emulator | Notes                                                                                                           |
| --------------------------------------------------------------------------- | ------- | ------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| Networking (landing)                                                        | Page    | Built         | Works    | Cards when empty, three tables with resources                                                                   |
| Create a static IP, static IP page                                          | Page    | Built         | Works    | Releasing an attached IP is refused by Playground (the emulator silently detaches)                              |
| Create a load balancer                                                      | Page    | Built         | Works    | -                                                                                                               |
| Load balancer - Target instances                                            | Tab     | Built         | Partial  | Targets stay "initial" (no health checks in the emulator)                                                       |
| Load balancer - Inbound traffic                                             | Tab     | Built         | Works    | TLS certificates (max 2), HTTPS redirection, TLS policy. The DNS name (`*.lb.lightsail.local`) does not resolve |
| Load balancer - Health checks, Session persistence, Tags, Delete            | Tab     | Built         | Works    | -                                                                                                               |
| Create a distribution                                                       | Page    | Built         | Works    | Instance, bucket, load balancer or container service origins; caching presets are Playground's mapping          |
| Distribution - Hosting settings of a bucket origin                          | Setting | Built         | Works    | Private origin access and custom error responses. The distribution serves no pages in the emulator              |
| Distribution - Security (WAF)                                               | Tab     | Built         | Works    | Rule groups and their settings are stored; the emulator inspects no requests. Not with the smallest plan        |
| Load balancer and distribution - Networking (IPv6)                          | Tab     | Built         | Works    | -                                                                                                               |
| Distribution - General, Origin, Caching, Domains, Change plan, Tags, Delete | Tab     | Built         | Works    | Cache reset; a web address or a certificate. The response timeout is not offered, and a save keeps it           |
| Load balancer and distribution metrics                                      | Tab     | Not supported | Partial  | The emulator answers no data                                                                                    |
| Container service as a distribution origin                                  | Setting | Built         | Works    | The service cannot be deleted while a distribution uses it                                                      |

## Domains & DNS, certificates, snapshots, exports, alarm notifications, getting started

| Console area                                      | Kind    | Playground    | Emulator | Notes                                                                                                                                                            |
| ------------------------------------------------- | ------- | ------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domains & DNS (landing)                           | Page    | Built         | Works    | -                                                                                                                                                                |
| Domains & DNS - Register a domain                 | Action  | Out of scope  | -        | Domain registration is out of scope (Route 53 Domains)                                                                                                           |
| Create a DNS zone                                 | Page    | Built         | Works    | -                                                                                                                                                                |
| DNS zone - DNS records                            | Tab     | Built         | Works    | A, AAAA, CNAME, MX, TXT, NS, SRV and aliases (load balancers, distributions). Playground validates targets; the emulator does not. Shows the zone's name servers |
| DNS zone - Tags, Delete                           | Tab     | Built         | Works    | -                                                                                                                                                                |
| DNS zone - alias to container services            | Setting | Built         | Works    | A and AAAA records                                                                                                                                               |
| SSL/TLS certificates                              | Page    | Built         | Works    | Validation records show domain and status only, because the emulator sends no CNAME values. Delete is disabled while in use                                      |
| Web addresses - list, create, delete              | Page    | Built         | Works    | Check a name, create a child, claim a held parent. The emulator does not reserve the names that AWS keeps for itself                                             |
| Web addresses - attach, detach, transfer          | Action  | Built         | Works    | To a distribution, as in the console. A transfer works once in 24 hours                                                                                          |
| Create a certificate                              | Page    | Built         | Works    | AWS does not support wildcard domains here, so Playground leaves them out. A certificate is issued only when your DNS zones cover its domains                    |
| Snapshots                                         | Page    | Built         | Works    | Instance, disk and database sections, grouped by source                                                                                                          |
| Snapshots - Create new instance / disk / database | Action  | Built         | Works    | Opens the create form with `?snapshot=`                                                                                                                          |
| Snapshots - Export to Amazon EC2                  | Action  | Built         | Works    | Instance and disk snapshots; the export records cannot be deleted in the emulator (the confirm says so)                                                          |
| Snapshots - Copy                                  | Action  | Out of scope  | Works    | One Region only                                                                                                                                                  |
| Exports                                           | Page    | Built         | Works    | Current tasks and completed exports                                                                                                                              |
| Exports - Create Amazon EC2 instance              | Action  | Not supported | Partial  | The emulator reports success but creates no EC2 instance                                                                                                         |
| Alarm notifications                               | Page    | Built         | Works    | Alarms in ALARM (TestAlarm puts them there; the emulator never evaluates alarms) and email contacts pending verification                                         |
| Instance Metrics tab (charts, alarms, contacts)   | Tab     | Built         | Partial  | Zero-valued datapoints; alarms stay INSUFFICIENT_DATA until tested; MetadataNoToken alarms are refused                                                           |
| Getting started                                   | Page    | Built         | -        | Only "Begin your Lightsail journey" (the domain, web address and static website sections are out of scope)                                                       |
