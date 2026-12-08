# Lightsail

This file is the Lightsail part of the service coverage. Read this file when working on Lightsail. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when Lightsail changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Built in Wave 4 (2026-11-21, branch `feat/lightsail`) from the 2026-11-20 captures (`lightsail/01-03, 05, 07, 10, 18` and `admin/lightsail/01-10`) and a probe of release 1.0.553, which implements all 163 Lightsail operations (`docs/screens/lightsail.md` "Emulator behaviour"). No list had rows and no resource page was captured, so every list with resources, every resource page and every dialog is built without a capture (the area specs `docs/screens/lightsail-*.md` list them). The console mixes Cloudscape with an older Lightsail library; Playground builds everything with Cloudscape.

## Shell and navigation

| Console area                                                                        | Kind  | Playground   | Emulator | Notes                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------- | ----- | ------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Side nav: Getting started ... Snapshots, Certificates, Exports, Alarm notifications | Nav   | Built        | Works    | The console's nav has no title; Playground's shell shows "Lightsail"                                                                                                                                                    |
| Side nav: Lightsail web addresses                                                   | Nav   | Out of scope | Works    | CheckSubdomainAvailability, CreateSubdomain, DeleteSubdomain, GetSubdomains and UpdateSubdomainAssociation implemented in 1.0.1111 (source) (now implemented; left out by decision); captured page recorded in the spec |
| Side nav: Documentation, Lightsail for Research, Get the mobile app                 | Nav   | Out of scope | -        | External links                                                                                                                                                                                                          |
| Breadcrumbs                                                                         | Shell | Partial      | -        | The console shows none; Playground's shell always does ("Amazon Lightsail" > list > resource)                                                                                                                           |
| Home-style header (greeting and "Filter by name, location, tag, or type")           | Shell | Built        | -        | On Instances, Containers, Databases, Networking, Storage, Domains & DNS and Snapshots; "Good evening" after 18:00 is Playground's                                                                                       |
| Location block and "Change AWS Region and Availability Zone"                        | Shell | Partial      | Works    | The Region is read-only (one Region); the zone picker is built without a capture; "Change AWS Region" on Region-wide forms is left out                                                                                  |
| "Free credits for new AWS accounts" alerts, AWS Customer Agreement line             | Shell | Out of scope | -        | AWS billing and legal text                                                                                                                                                                                              |

## Instances and SSH keys

| Console area                                    | Kind    | Playground | Emulator | Notes                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------- | ------- | ---------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instances (empty state)                         | Page    | Built      | Works    | Captured                                                                                                                                                                                                                                                                                                                               |
| Instances with resources (cards, actions menu)  | Page    | Built      | Works    | Built without a capture: Stop/Start, Reboot, Delete per card                                                                                                                                                                                                                                                                           |
| Create an instance                              | Page    | Partial    | Works    | Captured. Plan type and network type left out: the page offers general purpose dual-stack sizes only. Since 1.0.1111 the emulator also lists IPv6-only and memory-optimized bundles, so both choices could now be built (probed 2026-12-08). Playground filters sizes by platform and minimum power, which the emulator does not check |
| Create - automatic snapshot time                | Setting | Partial    | Works    | The checkbox only; the emulator picks 06:00 and the Snapshots tab changes it                                                                                                                                                                                                                                                           |
| Create from an instance snapshot (`?snapshot=`) | Page    | Built      | Works    | Reached from the instance's Snapshots tab and the Snapshots page                                                                                                                                                                                                                                                                       |
| SSH keys                                        | Page    | Built      | Works    | Built without a capture; create (downloads the .pem), upload (pasted ssh-rsa text, no file picker), download default key, delete                                                                                                                                                                                                       |
| Instance page - Connect                         | Tab     | Partial    | Partial  | "Connect using your own SSH client" details only; no browser SSH or RDP (the emulator runs no instance OS)                                                                                                                                                                                                                             |
| Instance page - Metrics                         | Tab     | Built      | Partial  | Charts and alarms (domains-snapshots builder); the emulator answers one zero datapoint per call                                                                                                                                                                                                                                        |
| Instance page - Networking                      | Tab     | Built      | Works    | Static IP attach/detach, IPv4 and IPv6 firewall rules (PutInstancePublicPorts). Turning IPv6 off is not built                                                                                                                                                                                                                          |
| Instance page - Storage                         | Tab     | Built      | Works    | Attach / detach additional disks; detach waits for the emulator to let go (about 0.5 s)                                                                                                                                                                                                                                                |
| Instance page - Snapshots                       | Tab     | Built      | Works    | Manual snapshots, automatic snapshots on/off with the time                                                                                                                                                                                                                                                                             |
| Instance page - Tags, History, Delete           | Tab     | Built      | Works    | History from GetOperationsForResource                                                                                                                                                                                                                                                                                                  |

## Databases

| Console area                        | Kind   | Playground   | Emulator | Notes                                                                                                                            |
| ----------------------------------- | ------ | ------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Databases (empty state)             | Page   | Built        | Works    | Captured                                                                                                                         |
| Databases with resources            | Page   | Built        | Works    | Built without a capture: cards with Start/Stop, Reboot, Delete (final snapshot option)                                           |
| Create a database                   | Page   | Built        | Works    | Captured; Standard and High Availability plans, credentials, master database name; `?snapshot=` creates from a database snapshot |
| Database page - Connect             | Tab    | Built        | Works    | `<emulator host>:<port>` (the emulator answers 0.0.0.0); MySQL serves SQL on it; password shown on request; Change password      |
| Database page - Networking          | Tab    | Built        | Works    | Public mode                                                                                                                      |
| Database page - Snapshots & backups | Tab    | Built        | Works    | Automatic backups and windows, manual snapshots, create from snapshot                                                            |
| Database page - Logs                | Tab    | Built        | Works    | Log streams, events, and recent events. MySQL streams are error, general and slowquery since 1.0.1111                            |
| Database page - Tags, Delete        | Tab    | Built        | Works    |                                                                                                                                  |
| Database page - Metrics             | Tab    | Out of scope | Partial  | GetRelationalDatabaseMetricData answers no data                                                                                  |
| Point-in-time restore               | Action | Out of scope | Partial  | Refused: the emulator takes no automated backups                                                                                 |

## Containers

| Console area                          | Kind | Playground   | Emulator | Notes                                                                                             |
| ------------------------------------- | ---- | ------------ | -------- | ------------------------------------------------------------------------------------------------- |
| Containers (empty state)              | Page | Built        | Works    | Captured                                                                                          |
| Containers with resources             | Page | Built        | Works    | Built without a capture: cards with Disable/Enable, Delete                                        |
| Create a container service            | Page | Built        | Works    | Captured; the first deployment fields are built without a capture                                 |
| Service page - Deployments            | Tab  | Built        | Partial  | Deploy and modify; versions. The public URL answers 501 (no container runtime), shown with a note |
| Service page - Capacity, Tags, Delete | Tab  | Built        | Works    |                                                                                                   |
| Service page - Logs, Images, Metrics  | Tab  | Out of scope | Partial  | No log events, images need a push to the emulator's registry, no metric data                      |
| Service page - Custom domains         | Tab  | Missing      | Probe    | Needs certificates (now built); not probed with a container service                               |

## Storage

| Console area                                        | Kind    | Playground | Emulator | Notes                                                                                                                          |
| --------------------------------------------------- | ------- | ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Storage (landing)                                   | Page    | Built      | Works    | Captured landing cards; with resources two tables (built without a capture)                                                    |
| Create a new bucket                                 | Page    | Built      | Works    | Captured; the emulator URL replaces the amazonaws.com domain line                                                              |
| Bucket page - Objects                               | Tab     | Built      | Works    | Through the S3 API on the bucket's name: browse, upload files, folders, download, delete. No folder upload, no object versions |
| Bucket page - Metrics                               | Tab     | Built      | Works    | BucketSizeBytes and NumberOfObjects                                                                                            |
| Bucket page - Permissions                           | Tab     | Partial    | Works    | Bucket access, instance access, access keys (max 2), cross-account access. Per-object access is not built                      |
| Bucket page - Versioning, Change plan, Tags, Delete | Tab     | Built      | Works    | Change plan once per month, as the emulator enforces                                                                           |
| Bucket access logging, CORS                         | Setting | Missing    | Probe    | UpdateBucket accepts them; not built                                                                                           |
| Create an additional storage disk                   | Page    | Built      | Works    | Captured; `?snapshot=` creates from a disk snapshot                                                                            |
| Disk page - Attach, Snapshots, Tags, Delete         | Tab     | Built      | Works    | Detach needs the instance stopped (emulator)                                                                                   |
| Disk automatic snapshots, metrics                   | Tab     | Missing    | Probe    | Not probed                                                                                                                     |

## Networking

| Console area                                                                       | Kind    | Playground   | Emulator | Notes                                                                                                                    |
| ---------------------------------------------------------------------------------- | ------- | ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| Networking (landing)                                                               | Page    | Built        | Works    | Captured landing cards; with resources three tables (built without a capture)                                            |
| Create a static IP, static IP page                                                 | Page    | Built        | Works    | Built without a capture; releasing an attached IP is refused by Playground (the emulator silently detaches)              |
| Create a load balancer                                                             | Page    | Built        | Works    | Built without a capture                                                                                                  |
| Load balancer - Target instances                                                   | Tab     | Built        | Partial  | Targets stay "initial" (no health checks in the emulator)                                                                |
| Load balancer - Inbound traffic                                                    | Tab     | Built        | Works    | TLS certificates (max 2), HTTPS redirection, TLS policy. The DNS name (`*.lb.lightsail.local`) does not resolve          |
| Load balancer - Health checks, Session persistence, Tags, Delete                   | Tab     | Built        | Works    |                                                                                                                          |
| Create a distribution                                                              | Page    | Built        | Works    | Built without a capture: instance, bucket or load balancer origins; caching presets are Playground's mapping             |
| Distribution - General, Origin, Caching, Custom domains, Change plan, Tags, Delete | Tab     | Built        | Works    | Cache reset; certificate attach. Custom error responses, response timeout and changing the IP address type are not built |
| Load balancer and distribution metrics                                             | Tab     | Out of scope | Partial  | No data                                                                                                                  |
| Container service as a distribution origin                                         | Setting | Missing      | Works    | The emulator accepts it; not offered                                                                                     |

## Domains & DNS, certificates, snapshots, exports, alarm notifications, getting started

| Console area                                        | Kind    | Playground   | Emulator | Notes                                                                                                                                                      |
| --------------------------------------------------- | ------- | ------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domains & DNS (landing)                             | Page    | Built        | Works    | Captured "Create a DNS Zone" section; with zones a list (built without a capture)                                                                          |
| Domains & DNS - Register a domain                   | Action  | Out of scope | -        | Domain registration is out of scope (Route 53 Domains)                                                                                                     |
| Create a DNS zone                                   | Page    | Built        | Works    | Built without a capture                                                                                                                                    |
| DNS zone - DNS records                              | Tab     | Built        | Works    | A, AAAA, CNAME, MX, TXT, NS, SRV and alias A (load balancers, distributions). Playground validates targets; the emulator does not. No NS/SOA records exist |
| DNS zone - Tags, Delete                             | Tab     | Built        | Works    |                                                                                                                                                            |
| DNS zone - alias to instances or container services | Setting | Missing      | Probe    | Not offered                                                                                                                                                |
| SSL/TLS certificates                                | Page    | Built        | Works    | Captured table; validation records (domain and status only: the emulator sends no CNAME values); Delete disabled while in use                              |
| Create a certificate                                | Page    | Built        | Works    | Built without a capture; wildcard domains are refused by the emulator                                                                                      |
| Snapshots                                           | Page    | Built        | Works    | Captured empty state; with snapshots, instance, disk and database sections grouped by source (built without a capture)                                     |
| Snapshots - Create new instance / disk / database   | Action  | Built        | Works    | Opens the create form with `?snapshot=`                                                                                                                    |
| Snapshots - Export to Amazon EC2                    | Action  | Built        | Works    | Instance and disk snapshots; the export records cannot be deleted in the emulator (the confirm says so)                                                    |
| Snapshots - Copy                                    | Action  | Out of scope | Works    | One Region only                                                                                                                                            |
| Exports                                             | Page    | Built        | Works    | Captured "Current tasks"; completed exports table built without a capture                                                                                  |
| Exports - Create Amazon EC2 instance                | Action  | Out of scope | Partial  | CreateCloudFormationStack answers Succeeded but creates no EC2 instance                                                                                    |
| Alarm notifications                                 | Page    | Built        | Works    | Captured; alarms in ALARM (TestAlarm puts them there; the emulator never evaluates alarms) and email contacts pending verification                         |
| Instance Metrics tab (charts, alarms, contacts)     | Tab     | Built        | Partial  | Built without a capture; zero-valued datapoints; alarms stay INSUFFICIENT_DATA until tested; MetadataNoToken alarms are refused                            |
| Getting started                                     | Page    | Built        | -        | Captured; only "Begin your Lightsail journey" (the domain, web address and static website sections are out of scope)                                       |

## Top improvements

1. Container service custom domains, now that certificates exist (effort S, emulator: Probe)
2. Bucket access logging and CORS; per-object public access (effort S, emulator: Probe)
3. Container service as a distribution origin; changing a distribution's or instance's IP address type (effort S, emulator: Works)
4. Capture any list with resources and every resource page from a real account; every one of them is a convention so far (effort M, emulator: -)
5. Browser SSH / RDP is impossible without a running OS; nothing to do unless the emulator gains one
