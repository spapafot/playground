# EC2 Instances and Instance types screen specs

Extracted on 2026-11-15 from saved console pages of 2026-11-14: Instances (8:00:49 with the Actions menu open, 8:01:03 with one running instance selected), Instance details (7:57:44, 7:58:19, 7:58:34, 7:58:45, 7:58:55, 7:59:14: one capture per tab) and InstanceTypes (7:17:54), plus an older empty Instances list (`ec2/01`). Labels are verbatim from the console; "(convention)" marks text that is not in a capture. Shared chrome, routes and the instance type catalog are in [ec2.md](ec2.md).

Not captured (built from console conventions):

- The Instance state dropdown (its items are the state items of the captured Actions menu), every confirmation modal behind it, and the flash messages.
- Every modal behind the Actions menu: Change termination protection, Change shutdown behavior, Change instance type, Edit user data, Modify instance metadata options, Manage tags, Change source/destination check, Change security groups, Modify IAM role, Manage detailed monitoring, Get system log, Get instance screenshot.
- The Preferences modal of both lists (column list, page size), the Tags tab, the property filter suggestions.
- The Instance types detail panel for a selected type (the capture shows the empty panel only).
- The instance not-found state.
- The Create image page and the Monitoring tab (2026-12-08; labels from console conventions and the CloudWatch metric names).

Capture limitations, not features: the captures show account values (account ID, instance, VPC, subnet and security group IDs, IPs, the key pair and instance names); none are copied. The console writes a missing value as "–" (en dash); Playground writes "-".

## Instances list (`/ec2/instances`)

- Full-page table, multi selection ("Select all instances").
- Header h1 `Instances` with the counter `(selected/total)`, for example `(1/1)`, and Info. Without data (loading, error) there is no counter, as in the empty capture.
- Actions in order:
  - "Last updated" / `less than a minute ago` (the age of the loaded data), then the refresh icon button "Refresh instances".
  - `Connect` is left out: nothing in the emulator can be connected to (see [ec2.md](ec2.md)).
  - `Instance state` dropdown (see below), `Actions` dropdown (see below).
  - Primary split button `Launch instances` (link to the launch page) with the "More actions" menu: `Launch instance from template` (link to the launch page with an empty `launchTemplateId`, where the launch page asks for the template). `Migrate a server` is left out (AWS Application Migration Service).
- Select `Saved filter sets`, placeholder `Choose filter set`, in front of the filter. With a filter set, the button next to the tokens is `Clear filters` with the menu (convention) `Save as new filter set`, `Update current filter set`, `Delete current filter set`. The sets are kept in the browser's storage (`playground.ec2.instances.filterSets`). The hook (`components/use-saved-filter-sets.tsx`) is not specific to instances.
- Property filter, placeholder `Filter Instance by attribute or tag (case-sensitive)`, aria "Filter instances". Properties: Name, Instance ID, Instance state, Instance type, Availability Zone, Public IPv4 DNS, Public IPv4 address, Private IPv4 address, Elastic IP, Monitoring, Security group name, Key name, Platform details, VPC ID, Subnet ID, AMI ID, and every tag key (`tag:<key>`, convention).
- Preset filter from the URL (convention; the console uses `#Instances:instanceState=running`): each query parameter named like a filtering property becomes a `property = value` token, so `/ec2/instances?state=running` opens with "Instance state = running". Unknown parameters are ignored. Opening the list again without parameters (for example from the side navigation) clears the preset. The Dashboard's `Instances (running)` links here. The helper (`instances/url-filter-query.ts`) is not specific to instances.
- Pagination and Preferences: page size (10, 25, 50 instances) and the visible columns.
- Columns (all 17 are visible by default, as captured):

  | Column              | Value                                                                                                                                                                                    |
  | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Name                | The Name tag; editable in place (aria "Edit Name column"); saving writes the Name tag, an empty value removes it                                                                         |
  | Instance ID         | Link to the instance details                                                                                                                                                             |
  | Instance state      | `Running`, `Stopped`, `Pending`, `Stopping`, `Shutting-down`, `Terminated` with the state icon                                                                                           |
  | Instance type       | `t3.micro`                                                                                                                                                                               |
  | Status check        | `2/2 checks passed` (success), `Initializing` (pending), `1/2 checks passed` or `0/2 checks passed` (error), "-" when not running. The console counts 3 checks; see "Emulator behaviour" |
  | Availability Zone   | `us-east-1a`                                                                                                                                                                             |
  | Public IPv4 DNS     | `ec2-54-0-0-5.compute-1.amazonaws.com` or "-"                                                                                                                                            |
  | Public IPv4 address | `54.0.0.5` or "-"                                                                                                                                                                        |
  | Elastic IP          | The associated Elastic IP (DescribeAddresses) or "-"                                                                                                                                     |
  | IPv6 IPs            | Comma-separated, or "-"                                                                                                                                                                  |
  | Monitoring          | `disabled`, `enabled`, `pending`                                                                                                                                                         |
  | Security group name | The group names, comma-separated                                                                                                                                                         |
  | Key name            | Or "-"                                                                                                                                                                                   |
  | Launch time         | `2026/11/14 19:57 GMT+2`                                                                                                                                                                 |
  | Platform details    | `Linux/UNIX`                                                                                                                                                                             |
  | Managed             | `false`                                                                                                                                                                                  |
  | Operator            | The managing principal, or "-"                                                                                                                                                           |

- Empty state, verbatim: bold `No instances`, `You do not have any instances in this region`, button `Launch instances`.
- The list polls every second while an instance is `pending`, `stopping` or `shutting-down`, or a running instance's status checks are initializing (convention).

### Split panel

- Nothing selected (convention; the console's Instance alarm states, Service health and Health events cards are left out because their data does not exist): header `Select an instance`, text "Select an instance above to see its details." For several selected: header `<n> instances selected`, the same text.
- One selected: header `<instance id> (<name>)` (just the ID without a Name tag). Tabs Details, Status and alarms, Monitoring, Security, Networking, Storage, Tags: the detail page's tab components. The Details tab starts with the "Instance summary" section, as captured.

### Instance state (dropdown)

Items, as in the captured Actions menu: `Stop instance`, `Start instance`, `Reboot instance`, `Hibernate instance`, `Terminate (delete) instance`. Disabled without a selection. Enabled when every selected instance allows the action:

| Item                        | Enabled for                                                                   |
| --------------------------- | ----------------------------------------------------------------------------- |
| Stop instance               | pending, running                                                              |
| Start instance              | stopped                                                                       |
| Reboot instance             | running                                                                       |
| Hibernate instance          | running instances launched with hibernation (`HibernationOptions.Configured`) |
| Terminate (delete) instance | every state but shutting-down and terminated                                  |

A disabled item says what it needs (convention): "This action is available when the instance is <state>." or, for several, "This action is available when every selected instance is <state>."

Confirmation modals (convention), each listing the selected instance IDs:

- `Stop instance?` / `Stop instances?`: "Are you sure you want to stop these instances?" Buttons "Cancel", "Stop". Flash `Successfully initiated stopping of <ids>`.
- `Start instance?`: "Are you sure you want to start these instances?" "Start". Flash `Successfully initiated starting of <ids>`.
- `Reboot instance?`: "Are you sure you want to reboot these instances?" "Reboot". Flash `Successfully initiated rebooting of <ids>`.
- `Hibernate instance?`: "Are you sure you want to hibernate these instances? The contents of the instance memory (RAM) are saved to the root EBS volume." "Hibernate". Flash `Successfully initiated hibernation of <ids>`.
- `Terminate (delete) instance?`: warning "On an EBS-backed instance, the default action is for the root EBS volume to be deleted when the instance is terminated. Storage on any local drives will be lost." Typed confirmation, field label `To confirm termination, type "delete" in the field.`, button "Terminate (delete)". Flash `Successfully terminated (deleted) <ids>`. Termination protection gives the emulator's `OperationNotPermitted` message in a red flash.

### Actions (dropdown)

Disabled without a selection; the instance items need exactly one instance ("This action is available for one instance at a time.", convention) that is not terminated ("This action is not available for a terminated instance.", convention). Filter input `Filter actions` at the top, groups expandable, as captured. The menu and the Instance state menu open above the split panel, which would cover their lower items. Cloudscape supports one nesting level, so the console's "Instance settings" sub-groups (Protection and lifecycle management, Instance configuration, Metadata and tagging) are flattened in their order. Built items in the console's order:

- `Launch instances`, `Launch instance from template` (links), divider, the five Instance state items (as above), divider.
- **Instance settings:** `Attach to Auto Scaling Group` (disabled unless the instance is running, and for an instance of a group: "The instance is already part of an Auto Scaling group.", convention), `Change stop protection`, `Change termination protection`, `Change shutdown behavior`, `Change auto-recovery behavior`, `Change instance migration on reboot`, `Change instance type`, `Modify instance placement`, `Modify Capacity Reservation settings`, `Change credit specification`, `Change resource based naming options`, `Edit user data`, `Modify instance metadata options`, `Manage tags`. Change instance type, Modify instance placement, Modify Capacity Reservation settings and Edit user data are disabled unless the instance is stopped, with the captured reason "This action is available when the instance is stopped." Change credit specification is disabled for other types than t2, t3, t3a and t4g: "This action is available for burstable instance types, such as t3.micro." (convention).
- **Networking:** `Attach network interface`, `Detach network interface`, `Manage IP addresses`, `Associate Elastic IP address` (Playground's own item), `Disassociate Elastic IP address`, `Change source/destination check`, `Manage ENA Express`, `Manage ENA queues` and `Manage bandwidth` (both for stopped instances only).
- **Security:** `Change security groups`, `Modify IAM role`, `Get Windows password` (disabled for other platforms: "This action is available for Windows instances.", convention).
- **Image and templates:** `Create image` (link to the Create image page; enabled for a running or stopped instance, otherwise "This action is available when the instance is running or stopped."), `Create template from instance` (link to Create launch template with `fromInstanceId`), `Launch more like this` (link to the launch page with `fromInstanceId`).
- **Storage:** `Attach volume` (link), `Detach volume`.
- **Monitor and troubleshoot:** `Manage detailed monitoring`, `Manage CloudWatch alarms` (link to its page), `Get system log`, `Get instance screenshot`.

On a terminated instance only Manage tags and Launch more like this stay enabled. Left out: Migrate a server, Connect, Instance diagnostics, Elastic Disaster Recovery, CPU options and Nitro Enclaves (can be set at launch only), Connect RDS database, SQL High Availability, Allow tags in instance metadata (part of Modify instance metadata options), Replace root volume (the emulator changes nothing, see "Emulator behaviour"), CloudWatch agent, serial port, SSM Fleet Manager.

Modals (all convention; "Cancel" and a primary "Save" unless stated; each shows "Instance ID" first and ends with a green flash; a refused save keeps the modal open and shows the emulator's message inside it, below the fields):

- `Attach to Auto Scaling Group`: select `Auto Scaling group` with the desired and the maximum capacity and the Availability Zones of each group. A group at its maximum, or without the Availability Zone of the instance, is disabled with the reason. The text says that the desired capacity goes up by one and that the group can terminate the instance later. Primary `Attach`. Flash `Successfully attached <id> to Auto Scaling group <name>`. It calls the attach route of the Auto Scaling groups area.
- `Change stop protection`: checkbox "Stop protection" / "Enable". Flash `Successfully updated stop protection for <id>`.
- `Change termination protection`: checkbox "Termination protection" / "Enable". Flash `Successfully updated termination protection for <id>`.
- `Change shutdown behavior`: select "Shutdown behavior": `Stop`, `Terminate`. Flash `Successfully updated shutdown behavior for <id>`.
- `Change auto-recovery behavior`: checkbox "Instance auto-recovery" / "Default (On)". Flash `Successfully updated auto-recovery behavior for <id>`.
- `Change instance migration on reboot`: checkbox "Instance reboot migration" / "Default (On)". Flash `Successfully updated instance migration on reboot for <id>`.
- `Change credit specification`: checkbox "Credit specification" / "Unlimited mode". Flash `Successfully updated the credit specification for <id>`.
- `Modify instance placement`: select "Tenancy" (`Shared`, `Dedicated`, `Dedicated host`); for a Dedicated Host "Host ID" ("The available hosts with room for an instance of this type.", in the zone of the instance) and "Affinity" (`Off`, `Host`); select "Placement group" (`None` and the groups with their strategy); "Partition number" for a partition group ("EC2 chooses the partition when you leave it empty.", error "Enter a whole number from 1 to <n>."). An instance on a Dedicated Host keeps `Dedicated host` and cannot be in a placement group ("An instance on a Dedicated Host cannot be in a placement group."). Flash `Successfully modified the placement of <id>`.
- `Modify Capacity Reservation settings`: "Capacity Reservation setting" with `Open`, `None` and `Specify Capacity Reservation`, then "Capacity Reservation ID" with the reservations that can hold the instance. A setting without a choice of its own, such as `capacity-reservations-only`, leaves the radios open: "The current setting is <setting>. A choice here replaces it." (convention). Flash `Successfully modified the Capacity Reservation settings of <id>`.
- `Change resource based naming options`: select "Hostname type" (`IP name`, `Resource name`; disabled with "You can change the hostname type when the instance is stopped." while the instance runs) and, under "DNS Hostname", the launch page's captured checkboxes "Enable resource-based IPv4 (A record) DNS requests" and "Enable resource-based IPv6 (AAAA record) DNS requests". Flash `Successfully changed the resource based naming options of <id>`.
- `Manage bandwidth`: select "Instance bandwidth configuration" (the launch page's captured label): `Default`, `VPC`, `EBS`. Flash `Successfully changed the bandwidth configuration of <id>`.
- `Get Windows password`: key-values "Instance ID" and "Key pair associated with this instance", then "Private key" with "Upload private key file" (`.pem`) and a textarea, constraint "The key is used in this browser only. It is not sent or saved." Button "Decrypt password". Errors on the field: "Enter the private key contents, from "-----BEGIN RSA PRIVATE KEY-----" to the end line.", "Only RSA private keys in the .pem format work. This key has another type or a passphrase.", "The private key does not match the key pair of this instance." Then: "Password decrypted.", Instance ID, Private IP address, User name (`Administrator`) and Password with copy buttons. Without a password yet: "The password is not available yet. Wait a few minutes after the launch, then try again."; without a key pair: "The instance was launched without a key pair, so it has no password to decrypt."
- `Change instance type`: "Current instance type", then select "New instance type" with filtering, the types offered in the instance's Availability Zone (shared `/api/ec2/instance-types`) that have an architecture of the current type (EC2 refuses the others since release 1.0.1407), each with "<n> vCPU, <m> GiB Memory" as its description. Button "Apply". Flash `Successfully changed the instance type of <id> to <type>`.
- `Edit user data`: "Current user data" read-only, then "New user data" textarea (up to 16 KB), prefilled with the decoded current user data. Binary user data, such as a gzip archive, is not shown: "The current user data is not text, for example a gzip archive, so it is not shown here. Saving replaces it with the text you enter.", and `Save` waits for a text (convention). The emulator stores it base64-encoded, as AWS does. Flash `Successfully updated user data for <id>`.
- `Modify instance metadata options`: "Instance metadata service" checkbox Enable; "IMDSv2" radio `Optional` / `Required`; "Metadata response hop limit" (1-64); "Allow tags in instance metadata" checkbox Enable; "IPv6 endpoint" checkbox Enable. The last four are disabled while the service is off. Flash `Successfully modified instance metadata options for <id>`.
- `Manage tags`: the shared ManageTagsModal. Tags whose key starts with `aws:` (from a launch template or an Auto Scaling group) stand above the editor, read-only (convention): "Tags of AWS services", "AWS sets the tags whose key starts with aws:, so you cannot change or remove them." When the save is refused, the dialog stays open with the edited tags and shows the error inside. Closing it then loads the tags again.
- `Modify instance metadata options`, `Modify instance placement` and `Change resource based naming options` send only what the user changed. EC2 keeps the rest, except that a placement group sent without its partition number loses it, so the two go together.
- `Change source/destination check`: checkbox "Source / destination checking" / "Stop". It applies to the primary network interface. Flash `Successfully updated source/destination check for <id>`.
- `Change security groups`: "Associated security groups", the shared security group multiselect of the instance's VPC; at least one group. Applied with ModifyInstanceAttribute Groups to the groups the instance has at that moment, so a group that another client added after the dialog opened stays. Flash `Successfully changed security groups for <id>`.
- `Modify IAM role`: select "IAM role" listing the instance profiles (IAM ListInstanceProfiles) as "<profile name>" with the role names as description, plus "No IAM role". Next to it a refresh button and the link `Create new IAM role`, which opens Create role with EC2 chosen in a new tab. Button "Update IAM role". It associates, replaces or removes the profile. Flash `Successfully updated the IAM role of <id>`.
- `Manage detailed monitoring`: checkbox "Detailed monitoring" / "Enable", description "Sends the instance metrics to CloudWatch every minute instead of every 5 minutes." Button "Confirm". Also opened from the Monitoring tab. Flash `Successfully enabled detailed monitoring for <id>` (or disabled).
- `Get system log`: modal "Get system log" with the instance ID, the timestamp and the decoded console output in a monospace block; buttons "Download" (a `.log` file) and "Close".
- `Get instance screenshot`: modal "Get instance screenshot" with the JPEG; buttons "Refresh" and "Close".

#### Cross-area actions (convention, no capture)

These items act on another area's resource through that area's API, and refresh the instance queries and the other area's queries afterwards. Each modal has the same frame as above ("Instance ID" first, "Cancel" and the named primary button) and one select of the other area's resources; it preselects the only candidate when there is exactly one, and its empty text says why there is nothing to choose.

- `Attach network interface`: select "Network interface", the interfaces with status `available` in the instance's Availability Zone and VPC (`GET /api/ec2/network-interfaces`), each with its subnet and private IP as tags. Button "Attach" (`POST /api/ec2/network-interfaces/<eni>/attach`, the emulator picks the next device index). Flash `Successfully attached network interface <eni>`. Empty: "No available network interfaces in this Availability Zone and VPC". The emulator's interface limit per type (`AttachmentLimitExceeded`) shows as a red flash.
- `Detach network interface`: select "Network interface", the interfaces attached to the instance except the primary one (device index 0, which the emulator refuses), with "Device index <n>". Button "Detach" (no force). Flash `Successfully detached network interface <eni>`. Empty: "No secondary network interfaces are attached to this instance".
- `Manage IP addresses`: the network interfaces area's modal (see [ec2-network-security.md](ec2-network-security.md)). With several interfaces, a select "Network interface" comes first ("Changes apply to one network interface at a time."), the primary interface chosen.
- `Manage ENA Express`, `Manage ENA queues`: the network interfaces area's modals, with the same select.
- `Associate Elastic IP address`: select "Elastic IP address", the addresses without an association, then the link "Allocate Elastic IP address" and, when the primary interface has secondary addresses, the select "Private IP address". Button "Associate". Flash `Successfully associated the Elastic IP address with instance <id>`. Empty: "No free Elastic IP addresses".
- `Disassociate Elastic IP address`: select "Elastic IP address", the instance's associated addresses (`GET /api/ec2/elastic-ips`), labelled with the public IP and tagged with the allocation ID. Button "Disassociate". Flash `Elastic IP address disassociated successfully.` (the Elastic IP pages' text). The emulator leaves the instance without a public IP afterwards.
- `Attach volume`: a link to the Volumes area's Attach volume page with the instance chosen (`/ec2/volumes/attach?instanceId=<id>`).
- `Detach volume`: select "Volume", the volumes attached to the instance with their device and size. The root volume is offered only while the instance is stopped: the emulator would accept detaching the root volume of a running instance and leave it without block devices. Button "Detach" (`POST /api/ec2/volumes/<id>/detach`, no force). Flash `Successfully detached volume <id>.` (the Volumes area's text).

## Instance details (`/ec2/instances/:instanceId`)

- As captured, the page title heads the summary container: h1 `Instance summary for <instance id> (<name>)` with Info. Actions: refresh ("Refresh instance details"), Instance state, Actions (Connect left out). Description `Updated <age> ago`.
- Summary key-values in 3 columns, read row by row as captured (every key-value block of the tabs uses the same layout), each value with a copy button where it is an ID, an address or a name. Rows in the captured order: Instance ID · Public IPv4 address · Private IPv4 addresses · IPv6 address · Instance state · Public DNS · Hostname type (`IP name: <private dns>`) · Private IP DNS name (IPv4 only) · Answer private resource DNS name (`IPv4 (A)` when enabled, else "-") · Instance type (link to Instance types) · Elastic IP addresses · Auto-assigned IP address (`<ip> [Public IP]`, "-" when the public IP is an Elastic IP) · VPC ID · IAM role · Subnet ID · Auto Scaling group name (the `aws:autoscaling:groupName` tag) · IMDSv2 (`Required` / `Optional`) · Instance ARN · Managed · Operator. VPC and subnet IDs are plain text: Playground has no VPC console. Left out: AWS Compute Optimizer finding (no such service in the emulator).
- Tabs, verbatim and in order: Details · Status and alarms · Monitoring · Security · Networking · Storage · Tags. The split panel uses the same components.
- Not found (convention): warning "Instance not found", "The instance <id> does not exist." and "Go to Instances".

### Details tab

Three expandable sections, each with Info:

- `Instance details`: AMI ID · Monitoring · Platform details · AMI name · Termination protection (`Enabled` / `Disabled`) · Stop protection (`Enabled` / `Disabled`) · Launch time (`<detail date> (<age>)`) · AMI location · Instance reboot migration (`Default (On)` / `Disabled`) · Instance auto-recovery (`Default` / `Disabled`) · Lifecycle (`normal`, `spot`) · Stop-hibernate behavior (`Enabled` / `Disabled`) · AMI Launch index · Key pair assigned at launch · State transition reason · Credit specification (`standard` / `unlimited`, "-" for other types) · State transition message · Usage operation · Kernel ID · RAM disk ID · Owner · Enclaves Support · Boot mode · Current instance boot mode · Allow tags in instance metadata · Use RBN as guest OS hostname · Answer RBN DNS hostname IPv4. Left out: Allowed image (see "Emulator behaviour").
- `Host and placement group`: Host ID · Affinity · Placement group · Host resource group name · Tenancy · Placement group ID · Virtualization type · Reservation · Partition number · Number of vCPUs.
- `Capacity reservation`: Capacity Reservation ID (link) · Capacity Reservation setting (`Open`, `None`, or a link to the reservation it names).

### Status and alarms tab

- Container `Status checks` with Info. "Status checks detect problems that may impair <instance id> from running your applications."
- `System status` and `Instance status` (captured labels), each with its status icon: "System reachability check passed" / "Instance reachability check passed" (success), "Initializing" (pending, captured), "System reachability check failed" (error), "Insufficient data" (info), "-" when the instance is not running (convention except Initializing). From DescribeInstanceStatus only.
- `Actions` (captured button; its item from the EC2 User Guide): `Create status check alarm`, a link to Manage CloudWatch alarms with `?metric=StatusCheckFailed`. Disabled on a terminated instance. `Report instance status` is left out: it only sends feedback to AWS.
- Container `Metrics` with the time range control (1h default) and refresh: `Status check failed for system` · `Status check failed for instance` (captured titles).
- Table `Alarms`, description, verbatim: "Recently launched instances can take up to 5 minutes to display associated alarms." Search box, columns as captured: Name (link to the alarm in CloudWatch) · State · Description · Metric name · State reason. Empty, verbatim: "Instance has no associated alarms". Button `Manage CloudWatch alarms` (convention). An alarm belongs to the instance when its metric, or a metric of its math expression, has the instance's `InstanceId` dimension.
- Left out: Application status and its table (new in the console; the emulator never reports a result for an application status check), `Status check failed for application`, `Investigate with AI`, `Custom` range and the CloudWatch menus of the graphs.

### Monitoring tab (convention)

- Container `Monitoring`, description by the monitoring state: "Basic monitoring: Amazon EC2 sends the instance metrics to Amazon CloudWatch every 5 minutes." or "Detailed monitoring: Amazon EC2 sends the instance metrics to Amazon CloudWatch every minute." Actions: the shared time range control (1h default, 3h, 12h, 1d, 3d, 1w), refresh ("Refresh metrics") and `Manage detailed monitoring` (the Actions modal; disabled on a terminated instance).
- Graphs in 3 columns from the AWS/EC2 namespace by `InstanceId` (`GET /:instanceId/metrics`), each title with its unit as the console's widgets do: `CPU utilization (%)` (CPUUtilization, Average), `Status check failed (any) (count)`, `Status check failed (instance) (count)`, `Status check failed (system) (count)` (StatusCheckFailed, StatusCheckFailed_Instance and StatusCheckFailed_System, Maximum), `Network in (bytes)`, `Network out (bytes)`, `Network packets in (count)`, `Network packets out (count)`, `Disk reads (bytes)`, `Disk read operations (operations)`, `Disk writes (bytes)`, `Disk write operations (operations)`, `Metadata no token (count)` (Sum). The period follows the shared `metricTimeWindow` for the range.
- `Add to dashboard` (convention; the console's button adds the graphs to a CloudWatch dashboard): dialog `Add to dashboard` with `Dashboard` (`Create a new dashboard`, or an existing one) and `Dashboard name` for a new one. The 13 graphs go below the widgets the dashboard has, two in a row. Flash `Successfully added 13 graphs to dashboard <name>` with a link.
- Left out: CPU credit graphs (the emulator publishes none), EBS volume graphs and `View in CloudWatch`.

### Security tab

- `Security details`: IAM role · Owner ID · Launch time · Security groups (`<sg id> (<group name>)`, links to the security group).
- `Inbound rules` and `Outbound rules` tables (DescribeSecurityGroupRules for the instance's groups), filter `Filter rules`. Columns: Name · Security group rule ID · Port range · Protocol · Source (Destination for outbound) · Security groups · Description. Port range `22`, `0 - 65535`, `All`; Protocol `TCP`, `UDP`, `ICMP`, `All`; Source a CIDR, a prefix list ID or a group ID.

### Networking tab

- `Networking details` (convention name; the console's block has none): VPC ID · Subnet ID · Availability zone · Availability zone ID · Instance bandwidth configuration (the label of the launch page).
- `IP addresses`: Public IPv4 address · Private IPv4 addresses · IPv6 addresses · Secondary private IPv4 addresses.
- `Hostname and DNS`: Public DNS · Private IP DNS name (IPv4 only) · Public hostname type · Private hostname type · Answer private resource DNS name.
- `Network Interfaces (<n>)`, filter `Filter network interfaces`. Columns: Interface ID · Device index · Card index · Description · Public IPv4 address · Private IPv4 address · Private IPv4 DNS · IPv6 addresses · Attachment time · Interface owner · Attachment status · VPC ID · Subnet ID · Delete on terminate · Source / destination check · Security groups · Interface type (`Elastic network interface` for `interface`) · IPv4 prefixes · IPv6 prefixes · ENA Express · ENA Express UDP · ENA queues (`Default` until a number is set). Interface ID links to the network interface.
- `Elastic IP addresses (<n>)`, filter `Filter Elastic IP addresses`. Columns: Name · Allocated IPv4 address · Type (`Public IP`) · Address pool · Allocation ID. Empty, verbatim: "No Elastic IP addresses are associated with this instance".
- Left out: Outpost ID, Carrier IP addresses, the IP based name rows, RBN rows and Primary IPv6 address (no values in the emulator).

### Storage tab

- `Root device details`: Root device name · Root device type (`EBS`) · EBS optimization (`Enabled` / `Disabled`).
- `Block devices`, filter `Filter block devices`. Columns: Volume ID (link to the volume) · Device name · Volume size (GiB) · Volume State · Attachment status · Attachment time · Encrypted (`Yes` / `No`) · KMS key ID · Delete on termination (`Yes` / `No`). From the instance's mappings joined with DescribeVolumes.
- `Volume monitoring (<n>)` for an instance with volumes: the time range control (1h default), `Refresh volume metrics` and the graphs `Read throughput (KiB/s)` (captured), `Write throughput (KiB/s)`, `Read operations (Ops/s)` and `Write operations (Ops/s)` (convention), each with one line per volume. Left out of it: `Stalled I/O Check`, `Average read latency (ms/op)` and `Average write latency (ms/op)`, which the emulator has no metrics for, and `Alarm recommendations`, `Investigate with AI`, `Explore related` and the `Custom` range.
- Left out: EBS card index, Recent root volume replacement tasks (the emulator does not replace the volume).

### Tags tab

- Table `Tags (<n>)` with Key / Value and the button `Manage tags` (the shared modal). Empty: "No tags" / "There are no tags associated with this resource." (convention).

## Manage CloudWatch alarms (`/ec2/instances/:instanceId/alarms`, `?metric=`, `?alarm=`)

Built without a capture, from the EC2 User Guide pages "Create a CloudWatch alarm for an instance", "Create alarms that stop, terminate, reboot, or recover an instance" and "Create CloudWatch alarms for Amazon EC2 instances that fail status checks". Field names are the guide's; descriptions are conventions. Breadcrumbs `EC2 > Instances > <instance id> > Manage CloudWatch alarms`; "Cancel" and `Create` or `Update`.

- `Add or edit alarm`: tiles `Create an alarm` and `Edit an alarm`. Edit shows `Search for alarm`, a list of the instance's alarms. An alarm with metric math, an anomaly detection band, a percentile, another metric or "M out of N" datapoints shows the note "Edit this alarm in CloudWatch" with a button instead of the form.
- `Alarm notification`: a toggle, then `SNS topic` (`Create a new topic`, or an existing one) and `Topic name` for a new one. A new topic is created first and deleted again when the alarm is refused.
- `Alarm action`: a toggle, then `Action` (Recover, Stop, Terminate, Reboot) with a note on what the emulator does with it.
- `Alarm thresholds`: `Group samples by` (Average, Minimum, Maximum, Sum, Sample count) · `Type of data to sample` (the 13 metrics; `CPU utilization` at first) · `Alarm when` (>=, >, <=, <) · the threshold, labelled with the metric's unit (`Percent`, `Bytes`, `Count`) · `Consecutive period` · `Period` (1 and 5 minutes, 15 minutes, 1 and 6 hours, 1 day) · `Alarm name`, which starts as `awsec2-<instance id>-<comparison>-<metric>` and cannot change later. The periods can cover one day together, or seven days with periods of an hour or more (CloudWatch's limit).
- `Sample metric data`: the graph of the metric with the threshold as a line, a time range control (3h default) and `Add to dashboard`.
- Saving an edited alarm changes only what the user edited, on top of the alarm as it is at that moment: what the page does not show (its description, its treatment of missing data, its other actions, the actions of the OK and Insufficient data states) and what was changed elsewhere meanwhile stay, and an action that was removed elsewhere does not come back. Another metric drops the unit of the old one, because CloudWatch would find no data with it.
- Flash `Successfully created alarm <name> for <id>` (or updated), then the instance's page.

## Create image (`/ec2/instances/:instanceId/create-image`, convention)

Laid out like Create snapshot. The page file is `images/CreateImagePage.tsx`; it posts to `POST /api/ec2/images`.

- h1 `Create image` + Info, description "An image (also referred to as AMI) defines the programs and settings that are applied when you launch an EC2 instance. You can create an image from the configuration of an existing instance."
- Container `Image details`: `Instance ID` (read-only `<id> (<name>)`); `Image name` (constraint "Must be 3-128 characters. Valid characters are letters, numbers, spaces and ( ) [ ] . / - ' @ \_"); `Image description - optional` (textarea, "Maximum 255 characters"); checkbox `Reboot instance` (checked) "When selected, Amazon EC2 reboots the instance so that data is at rest when snapshots of the attached volumes are taken. This ensures data consistency." Unchecked sends `noReboot: true`.
- Table `Instance volumes` + Info, "During the image creation process, Amazon EC2 creates a snapshot of each of the above volumes.": Storage type (`EBS`), Device, Volume, Size, Volume type, Delete on termination, Encrypted; read-only. Empty `No volumes` / "This instance has no EBS volumes attached."
- `Tags - optional`: "A tag is a label that you assign to an AWS resource. The tags are applied to the image and to the snapshots that are created with it."
- `Cancel` / `Create image`. Flash "Currently creating AMI <ami id> from instance <instance id>. Check that the AMI status is 'Available' before deleting the instance or carrying out other actions related to this AMI.", then the instance detail.
- Left out: editing or adding volumes, instance store volumes, and the "Tag image and snapshots separately" choice.

## Instance types (`/ec2/instance-types`)

- Full-page table, multi selection as captured; the type name is a link that selects that type alone and opens the split panel (convention). Sorted by type (convention: the capture shows no sort). Header h1 `Instance types` with the counter `(<n>)`; "Last updated" text and refresh icon "Refresh instance types". `Instance type finder` is left out: GetInstanceTypesFromInstanceRequirements answers only since release 1.0.1407. `Actions` (its items are from the EC2 User Guide): `Download list CSV` saves the types that match the filter with every column (the file starts with the byte order mark), `Launch instance` opens the launch page with the one selected type (`?instanceType=`).
- Property filter, placeholder `Filter instance types by attribute`. 50 rows per page (page size 10, 25, 50, 100 in Preferences).
- Default columns, verbatim: Instance type · Free tier eligible · vCPUs · Architecture · Memory (GiB) · Storage (GB) · Storage type · Network performance · On-Demand Windows pricing · On-Demand Linux pricing. Storage (GB) shows "-" for 0, as the console does. Prices as the console words them: `0.0116 USD per Hour`.
- More columns in Preferences, named as the CSV export names them: Family, Current generation, On-Demand SUSE pricing, On-Demand RHEL pricing, On-Demand Ubuntu Pro pricing, Availability zones, Bare metal, Hypervisor, Cores, Threads per core, Sustained clock speed (GHz), GPUs, Maximum network interfaces, IPv6 support, Hibernation support, Burstable performance support, EBS optimization support, ENA support.
- Split panel: nothing selected, verbatim `Select an instance type` (convention text "Select an instance type above to see its details."); several selected, `<n> instance types selected` (convention). One selected (convention): header `<type>`, a note for types that come from the emulator only, then key-value groups in 3 columns: sections `Details` (Instance type, Family, Size, Free tier eligible, Current generation, Hypervisor, Bare metal, Availability zones), `Compute` (vCPUs, Architecture, Cores, Valid cores, Threads per core, Valid threads per core, Sustained clock speed (GHz), Memory (GiB), GPUs, FPGAs), `Networking` (Network performance, Maximum network interfaces, IPv4 addresses per interface, IPv6 addresses per interface, IPv6 support, ENA support, ENA Express support, Placement group strategies), `Storage` (Storage (GB), Storage type, Local instance storage, Storage disk count, Root device types, EBS optimization support, EBS encryption support, EBS baseline and maximum bandwidth, IOPS and throughput, maximum attachments), `Pricing` (the five On-Demand prices) and `Features` (Hibernation support, Burstable performance support, Auto recovery support, Reboot migration support, Dedicated host support).
- Types the catalog does not have show the emulator's values and "-" for every price and catalog-only field.
- Prices: eu-central-1 On-Demand list prices from the 2026-11-14 export, although Playground runs in us-east-1 (see [ec2.md](ec2.md) "Instance type catalog").

## Emulator behaviour (probed 2026-11-15)

- **Transitions:** start, stop, hibernate and terminate complete about 550 ms after the call and show on the next read; status checks go `initializing` then `ok` about 500 ms after running. Reboot returns at once with no visible change.
- **Status checks:** DescribeInstanceStatus reports System and Instance status with `reachability` details only; there is no attached EBS status, so the list counts 2 checks where the console counts 3.
- **Missing instance:** DescribeInstances with an unknown ID answers `InvalidInstanceID.Malformed` ("Invalid id"), even for well-formed IDs. The detail endpoint looks the instance up with an `instance-id` filter and answers 404 `InvalidInstanceID.NotFound` itself.
- **Termination:** terminated instances stay listed (with no security groups or network interfaces). Up to release 1.0.385 the root volume stayed `in-use` on the terminated instance although DeleteOnTermination is true, so `POST /api/ec2/instances/terminate` waits up to 10 s for `terminated`, then detaches and deletes every volume that had DeleteOnTermination true. On release 1.0.1111 (probed 2026-12-08) the instance is `terminated` within 500 ms and its DeleteOnTermination root volume is already gone, so that cleanup finds nothing left. Termination protection is enforced: `OperationNotPermitted`.
- **Termination and Multi-Attach volumes:** AWS deletes a Multi-Attach volume with the last instance that uses it, and the setting of that instance decides. The emulator deletes it with the first instance that has DeleteOnTermination on, although other instances still use it. So terminate first turns DeleteOnTermination off for each volume that an instance outside the selection still uses, and on again when the emulator refuses the call. The same protects the volume when a Spot request is cancelled with its instances, and when an Auto Scaling group or a warm pool is deleted. It cannot when the emulator ends an instance by itself: a fleet or a group that shrinks, an instance refresh, or the `Terminate` action of an alarm.
- **Hibernate:** works only for instances launched with `HibernationOptions.Configured` (encrypted root); otherwise `UnsupportedHibernationConfiguration`. The state reason stays `Client.UserInitiatedShutdown`.
- **AttachInstances:** raises the desired capacity of the group and tags the instance with `aws:autoscaling:groupName`. A stopped instance, an Availability Zone the group does not use, a group at its maximum and an instance that is already in a group answer ValidationError with a plain message.
- **ModifyInstanceAttribute:** instance type and user data only while stopped (`IncorrectInstanceState`); termination protection, shutdown behaviour, source/destination check and security groups work in any state and show on the next read. The source/destination check is an attribute of the network interface on AWS, and the instance shows the one of its primary interface. The emulator keeps a value for each, so Playground changes both, from the instance and from the network interface. Stop protection is enforced too: StopInstances answers `OperationNotPermitted`.
- **Credit specification:** t3 starts `unlimited`. DescribeInstanceCreditSpecifications answers `standard` for types without CPU credits too, so the API reads it for t2, t3, t3a and t4g only and answers null for the others.
- **Maintenance options** (auto-recovery, reboot migration) change one at a time, in any state.
- **Network interfaces:** DescribeInstances leaves out the prefixes and the ENA settings, so the detail endpoint reads them with DescribeNetworkInterfaces.
- **Allowed image:** DescribeInstanceImageMetadata and DescribeImages answer `ImageAllowed: true` for every AMI, also when no criterion of the Allowed AMIs setting matches.
- **Placement** changes only while stopped (`InvalidInstanceState` or `IncorrectInstanceState`). An empty group name takes the instance out of its placement group. Tenancy goes between `default` and `dedicated`; both can change to `host`, but from `host` there is no way back. The emulator accepts a host of another type, in another zone or without room, so the dialog lists only hosts that fit.
- **Hostname options:** the hostname type changes only while stopped; the two DNS record settings change in any state.
- **Bandwidth weighting** changes only while stopped, and is accepted for types that AWS refuses, such as t3.
- **Windows password:** GetPasswordData returns data for a Windows instance with an RSA key pair at once, encrypted with RSA PKCS#1 v1.5; Linux instances answer an empty string. Web Crypto has no PKCS#1 v1.5 decryption, so `windows-password.ts` does it. The private key never reaches the API.
- **Replace root volume:** CreateReplaceRootVolumeTask answers a task that turns `succeeded` about a second later, but the instance keeps its volume and block device mapping, for a restore to the launch state, from a snapshot and from an AMI. DeleteReplacedRootVolume deletes nothing. Not offered.
- **Metadata options and monitoring** change through `pending` / `disabling` states for about 500 ms.
- **IAM instance profiles:** associate, replace and disassociate work. The profile name is not validated; a second association answers `IncorrectState`.
- **Console output** is generated kernel and cloud-init text (3-4 KB, base64), Windows instances included. **Screenshots** are a JPEG of about 65 KB.
- **AWS/EC2 metrics (release 1.0.1111, probed 2026-12-08):** 13 metrics by `InstanceId` (also by `ImageId` and `InstanceType`), every value 0, units Percent, Bytes or Count. With basic monitoring there is one datapoint at launch, stamped at the start of its 5-minute period; with detailed monitoring (MonitorInstances) one per minute; the status check metrics come every minute while the instance runs. Nothing is published after stop. No CPU credit metrics. AWS/EBS has VolumeReadBytes, VolumeReadOps, VolumeWriteBytes and VolumeWriteOps by `VolumeId`, one datapoint per minute from 2 to 3 minutes after the launch, with basic monitoring too. An idle volume reports 0.
- **CreateImage** works from running and stopped instances; `NoReboot: false` causes no visible reboot. Details in [ec2-ebs-images.md](ec2-ebs-images.md).
- **Stopped instances keep their public IP** (AWS releases it).
- **RunInstances answers before the root volume exists:** the response's block device mappings are empty; the volume shows on the next DescribeInstances.
- **User data round trip:** ModifyInstanceAttribute UserData with the SDK's blob (raw bytes, base64-encoded by the SDK) reads back as the same text from DescribeInstanceAttribute userData.
- **Terminated instances accumulate:** the emulator keeps every terminated instance, so the list grows with test runs (AWS drops them after about an hour). The list sorts by Launch time, newest first, so live instances stay on the first page.

- **Alarm actions on an instance:** `arn:aws:automate:<region>:ec2:<action>` on an alarm with an `InstanceId` dimension really runs: Stop stops the instance and Terminate terminates it on the next whole minute after the alarm goes into ALARM. Recover and Reboot leave it running. The alarm's history has an Action item for each. Recover is accepted on any metric, where AWS takes it only on `StatusCheckFailed_System`. An SNS topic needs no extra policy for the notification.

## API (`/api/ec2/instances`)

| Method and path                                                                                                                                                                          | Answer                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /`                                                                                                                                                                                  | `{ instances }`: DescribeInstances + DescribeInstanceStatus + DescribeAddresses                     |
| `GET /instance-profiles`                                                                                                                                                                 | `{ instanceProfiles }` (IAM ListInstanceProfiles)                                                   |
| `POST /start`, `/stop`, `/hibernate`, `/reboot`, `/terminate` with `{ instanceIds }`                                                                                                     | 204; terminate also deletes the leftover DeleteOnTermination volumes                                |
| `GET /:instanceId`                                                                                                                                                                       | `{ instance }`: the details with attributes, image name, IAM role and Elastic IPs; 404 when missing |
| `GET` / `PUT /:instanceId/user-data` (`{ userData, loaded }`, plain text; the answer has `isBinary`; 409 when it changed)                                                                | `{ userData }` / 204                                                                                |
| `PUT /:instanceId/instance-type`, `/termination-protection`, `/shutdown-behavior`, `/source-dest-check`, `/security-groups`, `/metadata-options`, `/monitoring`, `/iam-instance-profile` | 204                                                                                                 |
| `PUT /:instanceId/stop-protection`, `/credit-specification`, `/maintenance-options`, `/placement`, `/hostname-options`, `/bandwidth`, `/capacity-reservation`                            | 204                                                                                                 |
| `GET /:instanceId/password-data`                                                                                                                                                         | `{ passwordData }`: the encrypted password as EC2 answers it, empty when there is none              |
| `GET /:instanceId/console-output`, `/screenshot`, `/security-group-rules`, `/block-devices`                                                                                              | `{ consoleOutput }`, `{ screenshot }`, `{ securityGroupRules }`, `{ blockDevices }`                 |
| `GET /:instanceId/metrics?startTime&endTime&period`                                                                                                                                      | `{ metrics }`: the 13 AWS/EC2 series (CloudWatch GetMetricData)                                     |
| `GET /:instanceId/volume-metrics?startTime&endTime&period`                                                                                                                               | `{ volumeMetrics }`: per volume the 4 AWS/EBS series, as KiB and operations per second              |
