# Amazon Lightsail screen specs

Amazon Lightsail (Wave 4, branch `feat/lightsail`). Labels are verbatim from the real console unless marked "(convention)". The area specs hold the pages that were built without a capture: `lightsail-instances.md`, `lightsail-databases.md`, `lightsail-containers.md`, `lightsail-storage.md`, `lightsail-networking.md`, `lightsail-web-addresses.md` and `lightsail-domains-snapshots.md`. `docs/service-coverage/lightsail.md` records what is built.

## Captures

The captures are git-ignored: they hold the account ID, the signed-in role and the Region. Never copy a value from them into the repo; write `<account id>` and `<name>` instead. Extract with a small Node script kept outside the repo, never read a capture whole. Lightsail pages have no content iframe: the page is inline in `main#application-main-body` under `div#app`, the side nav is `nav[aria-label="Side navigation"]` (current item `aria-current=page`), and Lightsail's own test hooks show as `integ_*` class names (`integ_selected` on the chosen option).

All are saved console pages of 2026-11-20. The first set (`lightsail/`) was refused on most pages, so a later set (`admin/lightsail/`) replaces those.

| File                                               | Screen                               | Console URL (under `/lightsail/webapp/`) |
| -------------------------------------------------- | ------------------------------------ | ---------------------------------------- |
| `lightsail/01-instances-empty.html`                | Instances, empty                     | `home/instances`                         |
| `lightsail/02-databases-empty.html`                | Databases, empty                     | `home/databases`                         |
| `lightsail/03-containers-empty.html`               | Containers, empty                    | `home/containers`                        |
| `lightsail/05-storage.html`                        | Storage landing, no resources        | `home/storage`                           |
| `lightsail/07-snapshots-empty.html`                | Snapshots, empty                     | `home/snapshots`                         |
| `lightsail/10-exports-empty.html`                  | Exports, empty                       | `exports`                                |
| `lightsail/18-getting-started.html`                | Getting started                      | `home/getting-started`                   |
| `admin/lightsail/01-networking.html`               | Networking landing, no resources     | `home/networking`                        |
| `admin/lightsail/02-domains.html`                  | Domains & DNS landing, no resources  | `home/domains`                           |
| `admin/lightsail/03-certificates.html`             | SSL/TLS certificates, empty table    | `home/certificates`                      |
| `admin/lightsail/04-web-addresses.html`            | Lightsail web addresses, empty table | `home/web-addresses`                     |
| `admin/lightsail/05-alarm-notifications.html`      | Alarm notifications, nothing pending | `notifications`                          |
| `admin/lightsail/06-create-instance.html`          | Create an instance                   | `create/instance`                        |
| `admin/lightsail/07-create-database.html`          | Create a database                    | `create/database`                        |
| `admin/lightsail/08-create-container-service.html` | Create a container service           | `create/container-service`               |
| `admin/lightsail/09-create-bucket.html`            | Create a new bucket                  | `create/bucket`                          |
| `admin/lightsail/10-create-disk.html`              | Create an additional storage disk    | `create/disk`                            |

Not captured, because every list was empty: every list with rows, every resource page, every dialog except Create web address. Not opened: Create DNS zone, Register a domain, Create certificate, Create static IP, Create load balancer, the SSH keys page, the option lists of the "Sort by", "SSH key" and database version selects, the High Availability database plans, the Memory-optimized and Compute-optimized instance sizes, the Region picker and the help panels.

Built without a capture (from console conventions): every list with resources, every resource page and tab, every dialog except Create web address, the SSH keys page, and the create forms for DNS zones, certificates, static IPs, load balancers and the open sections of Create a distribution. Create web address and the start of Create a distribution come from pictures of the console. The area specs list each one.

## Component libraries

The console mixes two libraries:

- **Cloudscape** (`awsui_*`, visual refresh): the app layout, toolbar, side nav, page headers with "Info" and a description (Exports, Getting started, Certificates, Web addresses, Alarm notifications), tables with a search box and an in-table empty state (Certificates, Web addresses), the "Free credits" alert, expandable sections, and the whole create-instance form (tiles, radio group, selects, form fields, checkbox, tag editor).
- **An older Lightsail library** (CSS-in-JS, modules such as HelpMarker, LinkButton, BundlePicker, SortButton, RegionFlag, ResourceIcon): the Storage, Networking and Domains landing cards and the database, container service, bucket and disk create forms (help-marker headings, a location block with a flag, link-style buttons, bundle carousels with a "Sort by" button row, Standard / High Availability tabs, a power slider, a Summary block, key-only and key-value tag sections).

Playground builds everything with Cloudscape (DESIGN.md 1): bundle carousels and radio cards become `Tiles`, the "Sort by" button row becomes a `Select`, the power slider is `Slider`, key-only and key-value tags become one `TagsEditor` (a key-only tag is a key with an empty value), and help markers become `InfoLink`s.

## Shared chrome

- **Browser title:** the console reads "Lightsail" or "Lightsail | <region>" on lists, "Create an instance | Lightsail" and similar on forms. Playground builds `<page> | Lightsail | us-east-1`.
- **Breadcrumbs:** the console shows none. Playground's shell always shows them (convention): "Lightsail" > list > resource or form.
- **Side nav** (captured, the same on every list page; no header):
  1. Getting started · Instances · Containers · Databases · Networking · Storage · Domains & DNS · Snapshots
  2. Lightsail web addresses ("New" badge) · Certificates · Exports · Alarm notifications · Documentation (external)
  3. Lightsail for Research (external) · Get the mobile app
  - Playground shows group 1, a divider, then Lightsail web addresses, Certificates, Exports and Alarm notifications. Left out: the "New" badge, Documentation, Lightsail for Research and Get the mobile app (external). The side nav title is "Lightsail" (the shell always has one).
- **Create forms** hide the side nav (`closesNavigation`), have one primary button at the end and no Cancel, as captured. Left out on every form: the "Free credits for new AWS accounts" info alert and "Your use of AWS services is subject to the AWS Customer Agreement." (AWS billing and legal text).
- **Home-style header** on Instances, Containers, Databases, Networking, Storage, Domains & DNS and Snapshots: an h1 with the time-of-day greeting ("Good morning", "Good afternoon"; Playground adds "Good evening" after 18:00, convention), then a search box with placeholder and aria-label "Filter by name, location, tag, or type". The filter matches resource name, location (Region and zone), tags and resource type.
- **Location block** at the top of each create form: "You are creating this instance in <city> , Zone A (<zone>)" with a flag, then "Change AWS Region and Availability Zone". Playground: "You are creating this instance in Virginia, Zone A (us-east-1a)" (the Region's `displayName` from GetRegions, no flag); the button opens a modal with the Region read-only and the zones `us-east-1a`-`f` (convention). Forms for Region-wide resources ("all zones (<region>)") have "Change AWS Region", which Playground leaves out: there is one Region.
- **Empty states:** an h2, a short paragraph, a create action and a "Learn more about ..." link. Playground drops the external "Learn more" links.
- **Prices:** from the emulator's catalogs (GetBundles, GetRelationalDatabaseBundles, GetBucketBundles, GetContainerServicePowers, GetDistributionBundles), written as the console does ("$5", "USD per month", "$15 USD").

## Playground routes

Resource names are URL-encoded single segments. Detail pages take their tab from `?tab=` (as ECR does).

| Route                                         | Page                                              | Area              |
| --------------------------------------------- | ------------------------------------------------- | ----------------- |
| `/lightsail/getting-started`                  | Getting started                                   | domains-snapshots |
| `/lightsail/instances`                        | Instances (home page of the service)              | instances         |
| `/lightsail/instances/create`                 | Create an instance (`?snapshot=` from a snapshot) | instances         |
| `/lightsail/instances/:name`                  | Instance page                                     | instances         |
| `/lightsail/instances/ssh-keys`               | SSH keys                                          | instances         |
| `/lightsail/containers`                       | Container services                                | containers        |
| `/lightsail/containers/create`                | Create a container service                        | containers        |
| `/lightsail/containers/:name`                 | Container service page                            | containers        |
| `/lightsail/databases`                        | Databases                                         | databases         |
| `/lightsail/databases/create`                 | Create a database (`?snapshot=`)                  | databases         |
| `/lightsail/databases/:name`                  | Database page                                     | databases         |
| `/lightsail/networking`                       | Networking                                        | networking        |
| `/lightsail/networking/static-ips/create`     | Create a static IP                                | networking        |
| `/lightsail/networking/static-ips/:name`      | Static IP page                                    | networking        |
| `/lightsail/networking/load-balancers/create` | Create a load balancer                            | networking        |
| `/lightsail/networking/load-balancers/:name`  | Load balancer page                                | networking        |
| `/lightsail/networking/distributions/create`  | Create a distribution                             | networking        |
| `/lightsail/networking/distributions/:name`   | Distribution page                                 | networking        |
| `/lightsail/storage`                          | Storage                                           | storage           |
| `/lightsail/storage/buckets/create`           | Create a new bucket                               | storage           |
| `/lightsail/storage/buckets/:name`            | Bucket page                                       | storage           |
| `/lightsail/storage/disks/create`             | Create an additional storage disk (`?snapshot=`)  | storage           |
| `/lightsail/storage/disks/:name`              | Disk page                                         | storage           |
| `/lightsail/domains`                          | Domains & DNS                                     | domains-snapshots |
| `/lightsail/domains/create`                   | Create a DNS zone                                 | domains-snapshots |
| `/lightsail/domains/:name`                    | DNS zone page                                     | domains-snapshots |
| `/lightsail/snapshots`                        | Snapshots                                         | domains-snapshots |
| `/lightsail/web-addresses`                    | Lightsail web addresses                           | web-addresses     |
| `/lightsail/certificates`                     | SSL/TLS certificates                              | domains-snapshots |
| `/lightsail/certificates/create`              | Create a certificate                              | domains-snapshots |
| `/lightsail/exports`                          | Exports                                           | domains-snapshots |
| `/lightsail/notifications`                    | Alarm notifications                               | domains-snapshots |

API routes are under `/api/lightsail`, one router per area folder (`apps/api/src/services/lightsail/<area>/routes.ts`), plus the shared `/catalog/*` and `PUT /tags/:resourceName`.

## Instances (captured empty)

- Header: h1 greeting, then the filter.
- Empty state: h2 "You have no instances", text "Create an instance to get started with Lightsail", button "Create instance". Link "Learn more about instances" (left out).
- With instances (built without a capture): see `lightsail-instances.md`.

## Databases (captured empty)

- Header: h1 greeting, then the filter.
- Empty state: h2 "You have no databases right now.", text "Create a database and get started!", link-style "Create database". Link "Learn more about databases" (left out).

## Containers (captured empty)

- Header: h1 greeting, then the filter.
- Empty state: h2 "You have no container services right now.", text "A container service is a compute resource to which you can deploy containers. Containers are standard units of software that package code and dependencies so the applications run quickly and reliably from one computing environment to another.", link "Create container service". Link "Learn more about container services" (left out).

## Storage (captured with no resources)

- Header: h1 greeting, then the filter.
- Intro: h2 "Store your data", text "Storage resources allow you to increase the amount of data storage available to your Amazon Lightsail resources."
- Two resource cards (icon, title, text, links):
  - **Bucket:** "A bucket is a cloud storage resource available in the Amazon Lightsail object storage service. Buckets are used to store objects, which consist of data and its descriptive metadata." Links "Learn more about buckets" (left out) and "Create bucket".
  - **Disk:** "Disks are storage volumes that you can mount as hard drives on your Lightsail instances. A disk persists independently from the life of the instance it is attached to." Links "Learn more about disks" (left out) and "Create disk".
- With resources (built without a capture): see `lightsail-storage.md`.

## Networking (captured with no resources)

- Header: h1 greeting, then the filter.
- Intro: h2 "Connect your project!", text "Networking resources allow you to specify how users and outside services connect to your Lightsail resources. They can be used to specify routing of internet traffic, speed up the delivery of your content, improve redundancy, and increase the capacity of your resources."
- Three resource cards:
  - **Static IP:** "A static IP is a fixed, public IP address that you can attach to an instance." Links "Learn more about static IPs" (left out), "Create static IP".
  - **Distribution:** "A content delivery network (CDN) distribution speeds up the delivery of your content to your users around the world." Links "Learn more about distributions" (left out), "Create distribution".
  - **Load balancer:** "A load balancer adds redundancy and increases capacity by distributing traffic to multiple instances." Links "Learn more about load balancers" (left out), "Create load balancer".

## Domains & DNS (captured with no resources)

- Header: h1 greeting, then the filter.
- h2 "Create a DNS Zone": "A DNS zone contains the domain name system (DNS) records for your domain. By creating a DNS zone, you can easily map your registered domain and its subdomains to your Lightsail resources. If you have a domain registered elsewhere, you can add it to Lightsail by creating a DNS zone." Links "Learn more about DNS zones" (left out) and "Create DNS zone".
- h2 "Register a domain" with "Register domain": left out (domain registration is out of scope).

## Snapshots (captured empty)

- Header: h1 greeting, then the filter.
- Empty state: h2 "You have no snapshots", then "A snapshot is a backup of a Lightsail instance." and "You can create them from the Snapshots tab in an instance management page." Link "Learn more about snapshots" (left out).

## SSL/TLS certificates (captured empty)

- Header: h1 "SSL/TLS certificates (0)" with "Info", button "Create certificate".
- Description: "TLS certificates allow encrypted web traffic (HTTPS) connections to Lightsail resources. They also allow for the use of a registered domain with your resources. You can't delete certificates while they're in use by a resource"
- Info alert: "Load balancer TLS certificates are not shown in this list. Certificates for load balancers can be managed from the load balancer that they're attached to."
- Table: search placeholder "Find certificates"; columns Name (sortable), AWS Region (sortable), Status (sortable), Attached resource, Actions; empty state "No certificates" / "Create a certificate to get started." with "Create certificate". No pagination or preferences.

## Exports (captured empty)

- Header: h1 "Exports" with "Info". Description: "Export Lightsail instance and disk snapshots to Amazon Elastic Compute Cloud (Amazon EC2). You can create EC2 instances from your exported snapshots after the export is complete."
- h2 "Current tasks", text "There are no tasks currently in progress."
- Button "View snapshots".

## Alarm notifications (captured with nothing pending)

- h1 "Alarm notifications": "Displays notifications for any alarms with the In alarm state that you have configured." / "You don't have any alarms with the In alarm state."
- h1 "Contacts pending verification": "Displays email contacts that are pending verification." / "You don't have any email contacts that are pending verification."
- No buttons. Playground keeps the two headings (as Cloudscape headers, the second at h2 level, convention).

## Getting started (captured)

- h1 "Welcome to Amazon Lightsail". Description: "Lightsail makes it easy to create and manage cloud resources like virtual private servers, containers, databases, and more, with simple, predictable monthly pricing. To learn more about Lightsail, review the [Lightsail User Guide]. For pricing details, review [Lightsail pricing]." Playground drops the two external links and keeps the first sentence.
- Expandable "Free credits for new AWS accounts": left out.
- Sections (h3, button, text, link):
  - **"Begin your Lightsail journey"**: button "Create an instance"; "Get started by creating your first Lightsail instance. A Lightsail instance is a virtual private server (VPS) with pre-installed software, compute, storage, and networking bundled into one plan. Use it to host websites (e.g. WordPress), run web applications (e.g. Node.js), or set up development environments." Link "Learn more" (left out). **Built.**
  - "Register an Amazon Route 53 domain in Lightsail" (Register a domain), "Host an application using a Lightsail web address" (Start setup) and "Host a static website" (Start setup, needs a web address): left out.

## Lightsail web addresses (captured, empty table)

See `lightsail-web-addresses.md`.

## Create an instance (captured, Cloudscape)

h1 "Create an instance". Sections in order:

1. **"Instance location"** (Info): "You are creating this instance in <city> , Zone A (<zone>)"; button "Change AWS Region and Availability Zone".
2. **"Pick your instance image"** (Info): "The instance image you pick determines the operating system and whether there are any included applications in your instance."
   - h3 "Select a platform" (tiles, each name / count / description): "Linux apps" / "18 blueprints" / "Pre-configured apps like WordPress, Node.js, and LAMP on Linux" (selected); "Microsoft Windows" / "6 blueprints" / "Windows Server with or without pre-configured apps"; "Linux operating system" / "10 blueprints" / "Start fresh with Amazon Linux, Ubuntu, Debian, or other Linux distributions". Playground counts the emulator's blueprints per tile: Linux apps = `type` `app` on `LINUX_UNIX` (16), Microsoft Windows = `WINDOWS` (6), Linux operating system = `type` `os` on `LINUX_UNIX` (11).
   - h3 "Select a blueprint" (tiles: name, version, publisher). Playground shows the emulator's `name` and `version` (the emulator returns no publisher). Expandable "<blueprint> details" (collapsed) shows the emulator's description.
3. **"Choose your instance plan"** (Info): "Instance plans include the instance's network type and a size which determines what bundled compute resources the instance will have."
   - h3 "Select a plan type" (Info), tiles: "General purpose" / "Best for most workloads. Ideal for web servers, development environments, and small to medium databases."; "Memory-optimized" / "Best for memory-intensive applications. Ideal for in-memory databases, real-time analytics, and applications with high memory demands."; "Compute-optimized" / "Best for compute-intensive applications. Ideal for batch processing, high-performance computing, and CPU-bound workloads.". A tile shows only when the emulator has a bundle of that type, so Compute-optimized is missing.
   - h3 "Select a network type" (Info), radio buttons: "Dual-stack" / "For workloads that require full network compatibility. Includes a public IPv4 and a public IPv6 address."; "IPv6-only" / "For workloads that do not require a public IPv4 address. Includes a public IPv6 address.". IPv6-only is disabled with the warning "<blueprint> isn't compatible with an IPv6-only instance plan." (the list of compatible applications comes from the AWS docs, because GetBlueprints does not tell), or, convention, "Memory-optimized plans have no IPv6-only size.". A change of the image, plan type or network type keeps the size of the same name.
   - h3 "Select a size": "Sort by" select ("Price per month"); each tile shows the price, "USD per month", then "General purpose · Dual-stack · {RAM} Memory · {n} vCPUs Processing · {disk} SSD Storage · {n} TB Transfer". Sizes below the blueprint's minimum are disabled with "Not available for selected blueprint". Playground filters bundles by the blueprint's platform (`supportedPlatforms`), disables those whose `power` is below the blueprint's `minPower` (Windows 500, SQL Server 2000). Sort options (convention, the option list was not captured): Price per month, Memory, Processing, Storage, Transfer.
   - Text: "Both inbound and outbound data transfer count towards your data transfer allowance. Only outbound data transfer in excess of your plan's data transfer allowance is subject to overage charges."
4. **"Configure your instance"**
   - h3 "Instance name": "Instance names help you identify an instance once it's created. The instance name must be unique in the AWS Region for your Lightsail account." Input (aria-label "Instance name"), default `<blueprint name>-1`; number input (aria-label "Number of instances to create", no visible label), default 1. Several instances get the names `<name>-1`, `<name>-2`... (convention; the console's exact pattern was not captured).
   - "Automatic snapshots - optional" (Info): "Automatic snapshots run on a daily schedule to create a backup image of your instance and attached disks. Snapshot storage is billed based on actual disk utilization, not disk size. Successive snapshots are cost-optimized, so you're only charged for data that changed."; checkbox "Enable Automatic Snapshots"; when checked, "Snapshot time" (00:00 UTC to 23:00 UTC, default 06:00; convention). Disabled for a Windows blueprint: "Automatic snapshots are not available for Windows instances."
   - "Tagging options - optional" (Info): "You can't rename your Lightsail resources. But you can add tags, and you can rename tags as many times as you need. Key-value tags are used to filter and organize your resources, organize your billing, and control access to your resources in the Lightsail console."; "No tags associated with the resource."; "Add new tag"; "You can add up to 50 tags."
   - Expandable "Advanced settings - optional" (expanded): "Configure launch scripts and SSH keys."
     - "Launch script" (Info): "You can add a shell script that will run in your instance the first time it launches."; button "Add launch script" (reveals a textarea, convention).
     - "SSH key" (Info): "Select an existing key pair to SSH into your instance. You can also create or upload a new SSH key pair to use instead."; link "Manage SSH keys" (to `/lightsail/instances/ssh-keys`); select "Default SSH key" plus the account's key pairs; buttons "Create custom key" and "Upload key" (modals, built without a capture).
5. Primary button "Create instance". No Cancel, no cost panel.

## Create a database (captured, older library)

h1 "Create a database".

1. **"Database location"**: "You are creating this database in <city> , Zone A (<zone>)"; "Change AWS Region and Availability Zone".
2. **"Pick your database"**: two engine tiles, each with a version select: "MySQL" and "PostgreSQL". Under the selected engine an h3 "<engine> <version>" and the engine text, for MySQL: "MySQL is the most popular open source database in the world. MySQL on Lightsail offers the features of the MySQL community edition. It provides the flexibility to easily scale compute resources or storage capacity for your database." The PostgreSQL text was not captured (convention: "PostgreSQL is a powerful, open source object-relational database system."). Versions come from GetRelationalDatabaseBlueprints (MySQL 8.4.11; PostgreSQL 13 to 18), the default from `isEngineDefault`.
3. **"Optional"**: "You can specify your own database user name and password. Otherwise, we'll manage them for you."; link-style buttons "Specify login credentials" (reveals user name and password fields) and "Specify the master database name" (reveals the field). The sub-sections were not captured.
4. **"Choose your database plan"**: tabs "Standard" and "High Availability". Standard: "Standard plan databases are created in one Availability Zone only, with no redundancy". High Availability text not captured (convention: "High availability plan databases are created with a standby database in a separate Availability Zone."). "Sort by:" (Price per month, Memory, Processing, Storage, Transfer); plan tiles with Price per month, Memory, Processing, Storage, Transfer ("$15 USD", "1 GB", "2 vCPUs", "40 GB SSD", "100 GB"). Note: "If you need to import more than 10 GB of data, we recommend choosing a larger database plan."
5. **"Identify your database"**: "Your Lightsail resources must have unique names."; input default "Database-1".
6. **"Tagging options"**: "Use tags to filter and organize your resources in the Lightsail console. Key-value tags can also be used to organize your billing, and to control access to your resources." "Key-only tags" / "Add key-only tags" and "Key-value tags" / "Add key-value tag" become one `TagsEditor`.
7. Primary button "Create database".

## Create a container service (captured, older library)

h1 "Create a container service"; "A container service is a compute resource to which you can deploy containers."

1. **"Container service location"**: "You are creating this container service in <city> , all zones (<region>)" (Playground: "Virginia, all zones (us-east-1)"); "Change AWS Region" left out.
2. **"Choose your container service capacity"**: "The power specifies the memory, vCPUs, and base cost of each node in your container service. The scale specifies the number of compute nodes in your container service."
   - h4 "Choose the power": tiles with a badge (Na, Mi, Sm, Md, Lg, Xl), the name (Nano, Micro, Small, Medium, Large, Xlarge), "$7 USD" "per node", Memory, Processing. Default Micro.
   - h4 "Choose the scale": slider 1 to 20 with "× 1".
   - "Your container service will cost $ 10 USD per month."
3. **"Set up your first deployment"**: "A deployment specifies the containers you want to launch on your container service, and their configuration."; link-style "Set up deployment" (reveals the deployment fields, built without a capture).
4. **"Identify your service"**: "The name of your container service must be unique within each AWS Region in your Lightsail account. It must also be lower-case, and DNS-compliant."; input default "container-service-1"; "The default domain of your container service will be:" "container-service-1.<random-guid>.<region>.cs.amazonlightsail.com". Playground says the emulator serves the service at `https://127.0.0.1:9297/lightsail-container-service/us-east-1/<name>/<id>` (see Emulator behaviour) instead of the domain line.
5. **"Summary"**: the cost text; "Your container service configuration:" "✓ Micro (1 GB RAM, 0.25 vCPUs) × 1 node"; warning "It might take a few minutes for your container service to be available for use."
6. Primary button "Create container service". No tagging section on this form.

## Create a new bucket (captured, older library)

h1 "Create a new bucket"; "Create a bucket to store and retrieve data, at any time, from anywhere on the internet. You can upload files to your bucket, which are then stored as objects."

1. **"Bucket location"**: "You are creating this bucket in <city> , all zones (<region>)"; "Change AWS Region" left out.
2. **"Choose your storage plan"**: "Choose how much storage space and network transfer your bucket needs each month. You can change this at any time after you create your bucket. You will incur an overage charge if your bucket goes over its storage space or network transfer quota." Three tiles: "5 GB" "$1 USD" (Storage 5 GB, Transfer 25 GB), "100 GB" "$3 USD", "250 GB" "$5 USD".
3. **"Identify your bucket"**: "The name of your bucket must be unique across all of Amazon Lightsail and Amazon S3. It must also be lower-case, and DNS-compliant."; input placeholder "Bucket-1", default "bucket-" plus 6 random characters; "The domain of your bucket will be:" "<name>.s3.<region>.amazonaws.com". Playground shows the emulator's URL `https://127.0.0.1:9297/<name>`.
4. **"Summary"**: "Your bucket will cost $ 1 USD per month."; "Configuration": "✓ 5 GB storage", "✓ 25 GB data transfer".
5. Primary button "Create bucket".

## Create an additional storage disk (captured, older library)

h1 "Create an additional storage disk".

1. **"New disk location"**: "You are creating this disk in <city> , Zone A (<zone>)"; "Change AWS Region and Availability Zone".
2. **"Choose your disk size"**: "Block storage costs 0.10 USD per allocated GB per month."; tiles "8 GB" "0.80 USD", "32 GB" "3.20 USD", "64 GB" "6.40 USD", "128 GB" "12.80 USD", "256 GB" "25.60 USD", "Custom" "Variable Pricing" (a size input, 8 to 16,384 GB, convention).
3. **"Identify your disk"**: "Your Lightsail storage disks must all have unique names."; input default "Disk-1".
4. **"Tagging options"**: as on the database form.
5. "Your estimated cost for this 8 GB disk will be 0.80 USD per month."; primary button "Create disk".

## Emulator behaviour (probed 2026-11-21, release 1.0.553)

Release 1.0.553, commit `d587c76` (2026-11-21). The probe scripts created resources named `lc-ls-probe-*`, all deleted afterwards except the records listed under "Exports".

### Source scan

163 operation files in `services/service-com-amazonaws-lightsail-lightsail-20161128/src/ops/`, **no stubs** (no `SCAFFOLDED, NOT IMPLEMENTED:` line). Research-log 1.1a's "161/162" was the baseline. Partial 501s: `Get{Instance,Bucket,Distribution,LoadBalancer,RelationalDatabase}MetricData` answer `NotImplemented` for a metric name outside their own catalog.

Open emulator reports at that commit (`issues/things-that-do-not-work/`) that matter here: the container service public endpoint answers 501; managed databases serve no SQL (outdated: a MySQL client works at 1.0.553, see Databases); not-found messages use one generic sentence; PutAlarm and DeleteAlarm error codes; GetBlueprints and GetBundles catalogs truncated with locally written descriptions. The report that GetInstanceMetricData answers no data is outdated (see Metrics).

### Errors

- Every client error answers HTTP **400**. A missing resource is `NotFoundException` with `code` `DoesNotExist` and "The specified resource <name> does not exist within types [<Type>]. Please provide a valid resource name." (`errors.ts` maps the name to 404).
- A taken name is `InvalidInputException` with one of several sentences: "Some names are already in use: <name>" (key pairs), "an instance named '<name>' already exists", "a static IP named ... already exists", "a disk named ... already exists", "a relational database named ... already exists", "a container service named ... already exists in us-east-1", "a load balancer named ... already exists in us-east-1", "bucketName '<name>' is already in use by a bucket; a bucket name must be unique", "certificateName ... already names a certificate of this account", "distributionName ... already names a distribution of this account", "domainName ... already names a domain recordset of this account". Playground maps `InvalidInputException` whose message matches `already (exists|in use|names)` to 409.
- A wrong state is `OperationFailureException` ("The instance <name> is stopped: an instance can be rebooted only while it is running or coming up. Start it instead.", "The static IP ... is already attached to the instance ...", "You can't detach this disk right now. The instance it is attached to must be stopped first; ...", "You can't perform this operation because the disk is still attached to a Lightsail instance: <name>."). Playground maps it to 409 and shows the message.
- Model validation is `ValidationException` ("Value '30' at 'scale' failed to satisfy constraint: Member must have value less than or equal to 20"; bucket names must match `^[a-z0-9][a-z0-9-]{1,52}[a-z0-9]$`).
- Deleting a missing resource answers `NotFoundException` (unlike several other services).

### Timing and states

Every asynchronous change settles in about **525 ms** (one internal tick): instances pending -> running, stopping -> stopped; disks pending -> available; databases creating / stopping / starting / rebooting -> available or stopped; snapshots pending -> available (instance, database) or completed (disk); load balancers provisioning -> active; distributions InProgress -> Deployed; container services PENDING -> READY (no deployment) or PENDING -> DEPLOYING -> RUNNING (about 1 s), UPDATING -> RUNNING or DISABLED; certificates PENDING_VALIDATION -> ISSUED; export records Started -> Succeeded. Pages poll while a resource is in a transitional state (convention).

### Catalogs

- **GetRegions** (`includeAvailabilityZones`): 19 Regions; us-east-1 is "Virginia" with zones `us-east-1a`-`f`; other Regions have no zones. `relationalDatabaseAvailabilityZones` is empty, yet databases accept any us-east-1 zone and pick one when none is given.
- **GetBlueprints**: 33 rows. Windows: Windows Server 2016/2019/2022/2025 and SQL Server 2019/2022 Express (`minPower` 500, SQL 2000). Linux OS (`type` `os`): Amazon Linux 2023 and 2, Ubuntu 20.04/22.04/24.04, Debian 11/12, AlmaLinux 9, CentOS Stream 9, FreeBSD 14, openSUSE 15. Apps (`type` `app`): WordPress, WordPress Multisite, LAMP, Node.js, Joomla, Drupal, Magento, MEAN, Ghost, Redmine, Nginx, Django, GitLab, PrestaShop, cPanel & WHM, Plesk. Names are generated from ids ("Ubuntu 24 04", "Wordpress"); versions are a build date for apps (`2026.09.17`).
- **GetBundles**: 20 rows, `nano_3_0` to `16xlarge_3_0` (Linux, $5 to $1,764) and `nano_win_3_0` to `8xlarge_win_3_0` (Windows, $9.50 to $1,254). Fields: `price`, `cpuCount`, `ramSizeInGb`, `diskSizeInGb`, `transferPerMonthInGb`, `power`, `instanceType`, `supportedPlatforms`, `publicIpv4AddressCount` (always 1). No plan type, no IPv6-only bundle. Release 1.0.1111 (2026-12-08): 46 rows, adding `*_ipv6_3_0` and `*_win_ipv6_3_0` IPv6-only bundles (`publicIpv4AddressCount` 0, cheaper, `nano_ipv6_3_0` at $3.50) and the memory-optimized `m_large_1_0` and `m_xlarge_1_0`.
- **CreateInstances does not validate the bundle against the blueprint**: a Windows blueprint on a Linux bundle and WordPress on Nano are accepted. Playground filters and disables sizes in the form.
- **GetRelationalDatabaseBundles**: 12 (`micro_2_0` $15 to `2xlarge_2_0` $490, and the `_ha_` versions "Micro with High Availability" $30 and up). **GetRelationalDatabaseBlueprints**: `mysql_8_4` (8.4.11, default), `postgres_13` to `postgres_18` (18.6 default).
- **GetBucketBundles**: `small_1_0` "Object Storage 5GB" $1 (5 GB / 25 GB), `medium_1_0` $3 (100 / 250), `large_1_0` $5 (250 / 500).
- **GetContainerServicePowers**: nano $7 (0.25 vCPU, 0.5 GB), micro $10 (0.25, 1), small $15 (0.5, 1), medium $40 (1, 2), large $80 (2, 4), xlarge $160 (4, 8). Scale 1 to 20.
- **GetDistributionBundles**: `small_1_0` "50GB" $2.50, `medium_1_0` "200GB" $5, `large_1_0` "500GB" $10.

### Key pairs

CreateKeyPair returns the private key once and the fingerprint; despite its name, `privateKeyBase64` holds plain PEM text (as AWS does), saved as is to a `.pem` file. ImportKeyPair takes an `ssh-rsa` public key in base64 ("publicKeyBase64 is not a base64-encoded public key of the ssh-rsa type" otherwise). DownloadDefaultKeyPair creates `LightsailDefaultKeyPair` on first use and returns its keys; GetKeyPairs lists it only with `includeDefaultKeyPair`. Deleting the default key pair needs `expectedFingerprint`.

### Instances

- GetInstance returns `publicIpAddress` (198.18.0.x, a documentation range, not reachable), `privateIpAddress`, `ipv6Addresses`, `ipAddressType` `dualstack`, `username` (`ubuntu` for Ubuntu), `sshKeyName`, `hardware` (CPU, RAM, disks with the system disk `/dev/xvda`), `networking.ports` (22 and 80 open to everyone by default), `networking.monthlyTransfer`, `addOns`, `metadataOptions`, tags (a key-only tag has no `value`).
- The public IP changes on every start and after a static IP is detached.
- GetInstanceAccessDetails (`ssh`) answers a certificate, a private key, the IP, user name and host key fingerprints; nothing listens on the IP, so Playground shows "Connect using your own SSH client" details only (convention), not browser SSH.
- GetInstancePortStates, PutInstancePublicPorts (replaces all rules), OpenInstancePublicPorts and CloseInstancePublicPorts work.
- Stop and Start work (also `force`); Reboot while stopped is refused; Stop while stopped succeeds.
- GetOperationsForResource lists the instance's operations (CreateInstance, the port changes), which gives the console's History tab.
- Automatic snapshots: the AutoSnapshot add-on with `snapshotTimeOfDay` in whole hours ("must be in HH:00 format"); GetAutoSnapshots shows one in progress right after create. EnableAddOn and DisableAddOn work.
- CreateInstanceSnapshot and CreateInstancesFromSnapshot (another zone and bundle) work; the snapshot records attached disks.
- DeleteInstance also detaches its disks (two operations); `forceDeleteAddOns` is accepted.

### Static IPs

AllocateStaticIp (198.18.0.x), AttachStaticIp (the instance's public IP becomes the static IP, `isStaticIp` true), DetachStaticIp, ReleaseStaticIp. Attaching an attached IP elsewhere is refused (`OperationFailureException`). Releasing an attached static IP succeeds and detaches it (AWS refuses that; Playground asks for detach first, convention).

### Disks

CreateDisk takes 8 to 16,384 GB ("sizeInGb must be between 8 and 16384 GB, got 3"). AttachDisk works on a running instance (`/dev/xvdf`, state `in-use`, `attachmentState` `attached`); DetachDisk needs the instance stopped; DeleteDisk refuses an attached disk. CreateDiskSnapshot and CreateDiskFromSnapshot (another zone, a larger size) work.

### Databases

- CreateRelationalDatabase works with or without a zone, credentials and master database name; without a password the emulator generates one (20 characters, read with GetRelationalDatabaseMasterUserPassword). Passwords must be 8 to 41 characters (MySQL). An `_ha_` bundle sets `secondaryAvailabilityZone`.
- `masterEndpoint` is `0.0.0.0:<port>` with ports from 9300 up; a TCP connection to `127.0.0.1:<port>` succeeds (the main tree's Docker Compose publishes 9300-9396), and the listener serves SQL: a MySQL client logs in with the master user, `create table`, `insert`, `select` and `show tables` work, and a wrong password gets "Access denied" (databases builder, 2026-11-21; the open emulator report is outdated). The PostgreSQL listener answers its SSL and startup handshake; queries were not tried. Playground shows `<emulator host>:<port>`.
- Since release 1.0.1502 `masterEndpoint` is a name such as `ls-<id>.<id>.us-east-1.rds.localhost` with the usual port of the engine (3306 for MySQL, 5432 for PostgreSQL). Nothing answers there from outside of the emulator: the database still listens on a port of `EMULATOR_LISTENER_PORT_RANGE`, and no operation reports which one. The Connect tab shows the reported endpoint with a warning "The port of this database is not known".
- UpdateRelationalDatabase applies public mode, backup retention, backup and maintenance windows and password rotation at once (no pending values); each change adds an event ("Applied database modification: ...").
- GetRelationalDatabaseEvents works. Log streams are `error`, `general` and `slowquery` for MySQL since release 1.0.1111 (up to 1.0.553 they were file names: `error/mysql-error-running.log`, `error/mysql-error.log`, `general/mysql-general.log`, `slowquery/mysql-slowquery.log`); GetRelationalDatabaseLogEvents needs a listed stream name ("Sorry, the input log stream name is not valid." otherwise) and answers one "Database created" event in the error log. The MySQL blueprint is `mysql_8_4` since 1.0.1111 (`mysql_8_0` before).
- Stop, Start and Reboot work (reboot refused while stopped). CreateRelationalDatabaseSnapshot and CreateRelationalDatabaseFromSnapshot (another bundle) work. Point-in-time restore (`useLatestRestorableTime`) is refused: "no automated backup ... this account has taken none" (left out).
- GetRelationalDatabaseParameters answers 10 parameters; the console has no parameters page (left out).

### Container services

- Created PENDING; READY without a deployment, DEPLOYING then RUNNING with one. Deployment versions increment and the old one turns INACTIVE.
- The emulator accepts upper-case service names (AWS refuses them); Playground validates lower-case DNS names in the form.
- `url` is `https://127.0.0.1:9297/lightsail-container-service/us-east-1/<name>/<id>`; it answers 501 "This container service's public endpoint is not implemented: the emulator runs no container runtime, so the deployed image's response cannot be served." Playground shows the URL with that note.
- UpdateContainerService changes power and scale, and disables / enables the service (DISABLED).
- GetContainerLog answers no events; GetContainerImages is empty and RegisterContainerImage needs an image pushed to the emulator's registry, which refuses the login of CreateContainerServiceRegistryLogin (401): Logs and Images tabs left out.
- GetContainerServiceMetricData answers no data: Metrics tab left out.

### Buckets

- CreateBucket stores the bucket in the emulator's S3 store: `url` is `https://127.0.0.1:9297/<name>` (path style). The bucket is not listed by S3 `ListBuckets`, so the S3 console does not show it, but S3 PutObject and ListObjectsV2 on its name work with the emulator credentials, which gives the bucket's Objects tab.
- Access keys: at most 2 per bucket ("already holds 2 access keys, the maximum a bucket may have"); the secret is returned once.
- UpdateBucket sets access rules (`getObject` private or public, `allowPublicOverrides`), versioning, read-only access accounts and access logging; UpdateBucketBundle changes the plan once (`ableToUpdateBundle` turns false); SetResourceAccessForBucket lists instances in `resourcesReceivingAccess`.
- GetBucketMetricData answers BucketSizeBytes and NumberOfObjects (one daily point).
- DeleteBucket refuses a non-empty bucket ("Bucket is not empty"); `forceDelete` empties it.

### Load balancers

Created provisioning -> active, HTTP on port 80, `dnsName` `<name>-<id>.us-east-1.lb.lightsail.local` (does not resolve). Attached instances stay `initial` / `Lb.RegistrationInProgress` (no health checks). UpdateLoadBalancerAttribute sets HealthCheckPath, SessionStickinessEnabled and HttpsRedirectionEnabled (accepted without a certificate). TLS certificates are ISSUED at once with validation records; attach and delete work. GetLoadBalancerTlsPolicies returns `TLS-2016-08` (default) and `TLS-FS-1-2-Res-2019-08`. Metrics answer no data (left out).

### Distributions

Origins can be an instance, a bucket or a load balancer. Created InProgress -> Deployed, `domainName` `<id>.cdn.lightsail.local`. UpdateDistribution (cache behaviour, enable / disable), UpdateDistributionBundle, ResetDistributionCache / GetDistributionLatestCacheReset, Attach / DetachCertificateToDistribution (sets `alternativeDomainNames`) work. Metrics answer no data (left out).

### Certificates and DNS zones

CreateCertificate answers PENDING_VALIDATION, then within a second ISSUED when DNS zones in the account cover all its domains, otherwise FAILED (since 1.0.1299; before, always ISSUED). Load balancer certificates are still always issued; its validation records carry only the domain and a status, no CNAME name or value (load balancer certificates do the same, see `lightsail-networking.md`). Wildcard domains are refused (AWS accepts them). CreateDomain takes only a registrable name, one label before the public suffix (`example.com`, not `www.example.com`), and writes four NS records and a SOA record for the zone (since 1.0.1299). CreateDomainEntry accepts A, AAAA, CNAME, MX, TXT, NS, SRV and alias A records without validating the target (an A record of "not-an-ip" is accepted); Playground validates A and AAAA values in the form. UpdateDomainEntry and DeleteDomainEntry work by entry id.

### Snapshots and exports

ExportSnapshot works for instance and disk snapshots; the export records reach Succeeded and **cannot be deleted** (no API). CreateCloudFormationStack answers Succeeded and records a stack, but creates no EC2 instance, so "Create Amazon EC2 instance" is left out. CopySnapshot works within us-east-1 (no other Region to copy to: left out).

### Metrics and alarms

- GetInstanceMetricData answers one datapoint (value 0) per call for every instance metric (CPUUtilization, NetworkIn, NetworkOut, StatusCheckFailed, StatusCheckFailed_Instance, StatusCheckFailed_System, BurstCapacityTime, BurstCapacityPercentage, MetadataNoToken).
- PutAlarm works on instance metrics except MetadataNoToken, which it refuses although GetInstanceMetricData answers it; alarms stay INSUFFICIENT_DATA (never evaluated). PutAlarm on an existing name replaces every setting. TestAlarm sets ALARM (or OK) and the state stays, so the Alarm notifications page then shows it. GetAlarms has no state-change time. DeleteAlarm works.
- CreateContactMethod: one contact per protocol (a second email contact replaces the first). Email contacts stay PendingVerification (SendContactMethodVerification succeeds for email only, nothing is sent); SMS contacts are Valid at once. DeleteContactMethod works by protocol.

### Tags

TagResource adds or overwrites, UntagResource removes by key, for any resource name; a missing name answers `NotFoundException`. No call reads the tags by resource name, so `PUT /tags/:resourceName` takes `{ tags, loaded }`, the edited tags and those that the form was opened with, and saves the difference: a tag that was changed elsewhere meanwhile stays. When the new tags are refused, the removed ones come back. TagResource with a key alone takes the value away.
