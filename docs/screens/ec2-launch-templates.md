# EC2 Launch templates list and detail, and Dashboard screen specs

Labels are verbatim from the real console unless marked "(convention)". The Create launch template form, launching from a template and Create new version are in `ec2-launch.md`. `docs/service-coverage/ec2.md` records what is built.

## Captures used

- Two saved console pages of 2026-11-14 with the same labels (`ec2/17-launch-templates-landing.html` and a later copy): the Launch templates landing page of an account without templates. The content sits in the `srcdoc` of `iframe#instance-lx-react-frame`.
- `ec2/21-dashboard-access-limited.html` (a saved console page of 2026-11-14): the EC2 Dashboard. Its content sits in the `srcdoc` of `iframe#dashboard-react-frame`, not `iframe#compute-react-frame`. The saved page could not read alarms, health events or costs, so those widgets show "Access denied" or "Unable to load".

## Not captured (built from console conventions)

- Launch templates: the populated list (columns, filter, Actions menu, split panel), the template detail page with its version view, every dialog (delete template, set default version, delete template version, manage tags) and the flash texts.
- Dashboard: the loading and error states of each widget, and counts above 1.

## Launch templates (`/ec2/launch-templates`)

### Landing page (captured, no templates)

Shown instead of the table once the list has loaded empty, as the console does.

- Dark header band (the console's service landing header): eyebrow `Compute`; h1 `EC2 launch templates`; a large light subtitle `Streamline, simplify and standardize instance launches`; then `Use launch templates to automate instance launches, simplify permission policies, and enforce best practices across your organization. Save launch parameters in a template that can be used for on-demand launches and with managed services, including EC2 Auto Scaling and EC2 Fleet. Easily update your launch parameters by creating a new launch template version.`
- Main column, h2 `Benefits and features`, then a container with three h3 sections in two columns:
  - `Streamline provisioning`: `Minimize steps to provision instances. With EC2 Auto Scaling, updates to a launch template can be automatically passed to an Auto Scaling group.`
  - `Simplify permissions`: `Create shorter, easier to manage IAM policies.`
  - `Governance`: `Ensure best practices are used across your organization.`
  - Each ends with an external `Learn more` link to the AWS documentation (the links point to docs.aws.amazon.com, public pages).
- Right column, pulled up into the band: container h2 `New launch template` with the primary button `Create launch template` (to `/ec2/launch-templates/create`), then container h2 `Documentation` with external links `Documentation` and `API reference`.

### List (convention)

- Full-page table, header `Launch templates` with the counter `(n)` and Info. Actions in order: refresh icon `Refresh launch templates`, `Actions` dropdown, primary `Create launch template`.
- Property filter, placeholder `Filter launch templates`; properties Launch template ID, Launch template name, Created by, Owner.
- Single selection. Columns: `Launch template ID` (link to the detail page) · `Launch template name` · `Default version` · `Latest version` · `Create time` (the EC2 list format, "2026/11/15 10:02 GMT+2") · `Created by` (the creator's ARN) · `Owner` (the account ID, taken from the creator's ARN; DescribeLaunchTemplates has no owner field). Default sort: Create time, newest first.
- Actions, disabled without a selection: `Launch instance from template` (to the launch page with `launchTemplateId`), `Modify template (Create new version)` (to the Create new version form from the default version), `Delete template`, `Manage tags`, `Create Spot Fleet` and `Create Auto Scaling group` (each opens its form with `launchTemplateId`).
- Split panel: header `<launch template ID> (<name>)`; `Launch template details` (Launch template ID, Launch template name, Default version, Latest version, Owner, Create time, Created by) and a `Versions` table (Version, Version description, Create time, Created by; the default version is marked "(Default)"). Nothing selected: `Select a launch template`.

### Dialogs (convention)

- `Delete launch template`: "Are you sure that you want to delete the launch template **`<name>`** (`<id>`) and all of its versions?", typed confirmation `To confirm deletion, type delete in the field.`, buttons `Cancel` / `Delete`. Flash `Successfully deleted launch template <name>.` The detail page returns to the list.
- `Set default version`: "Set version **`<n>`** as the default version of **`<name>`**? Launches that do not name a version use the default version.", buttons `Cancel` / `Set as default version`. Flash `Successfully set version <n> as the default version of <name>.`
- `Delete template version`: "Are you sure that you want to delete version **`<n>`** of **`<name>`**?", buttons `Cancel` / `Delete`. Flash `Successfully deleted version <n> of <name>.` Disabled for the default version, with the reason `The default version cannot be deleted.`
- `Manage tags`: the shared EC2 Manage tags dialog on the template ID.

## Launch template details (`/ec2/launch-templates/:launchTemplateId`) (convention)

- h1 `<launch template ID> (<name>)`. Actions: refresh icon `Refresh launch template`, `Delete template`, `Actions` dropdown: `Launch instance from template`, `Modify template (Create new version)`, `Set default version`, `Delete template version`, `Manage tags`, `Create Spot Fleet`, `Create Auto Scaling group`. The version items act on the version chosen below; the items that open a form pass it on (`version`, `sourceVersion`).
- Container `Launch template details`: Launch template ID (copy), Launch template name, Default version, Owner.
- Container `Launch template version details`, with a `Version` select in its header (`<n> (Default)` for the default version; the default version is chosen first). Key-value pairs: Version, Version description, Date created, Created by. Then tabs:
  - `Instance details`: AMI ID (link to the AMI), Instance type, Key pair name, Security groups, Security group IDs, Availability Zone, Subnet ID, Auto-assign public IP, Placement group, Tenancy, Tenancy host ID (link to the host).
  - `Storage`: table Device name · Snapshot · Size (GiB) · Volume type · IOPS · Throughput · Encrypted · Delete on termination. Empty `No volumes`.
  - `Resource tags`: table Key · Value · Resource types. Empty `No resource tags`.
  - `Network interfaces`: table Device index · Network interface ID · Description · Subnet ID · Security group IDs · Auto-assign public IP · Primary IP · Secondary IPs · Interface type · ENA Express · ENA queues · Delete on termination. Empty `No network interfaces`.
  - `Advanced details`: IAM instance profile, Hostname type, Resource-based IPv4 (A record) DNS requests, Resource-based IPv6 (AAAA record) DNS requests, Instance auto-recovery, Shutdown behavior, Stop - Hibernate behavior, Termination protection, Stop protection, Detailed CloudWatch monitoring, Credit specification, EBS-optimized instance, Instance bandwidth configuration, Purchasing option, Spot Instance options (`Maximum price: 0.05 USD, Persistent, Valid to: <date>, On interruption: Stop`), Nitro Enclave, CPU options (`1 core, 2 threads per core`), Nested virtualization, AMD SEV-SNP, Metadata accessible, Metadata version, Metadata response hop limit, Allow tags in metadata, Metadata IPv6 endpoint, User data (decoded, monospace), Other settings (one line for each stored setting without a place on this page: `KernelId: <value>`, `NoDevice of <device>: true`, `Addresses of device index <n>: <addresses>`).
- Values the version does not include show "-" (the create form's "Don't include in launch template"). Booleans read `Enabled` / `Disabled`; Shutdown behavior `Stop` / `Terminate`; Metadata version `V1 and V2 (token optional)` / `V2 only (token required)`; Purchasing option `Spot instances` for a spot market type.
- Not found: the shared not-found state with a link back to the list.

## Dashboard (`/ec2/dashboard`)

The captured dashboard has no h1 page header and no breadcrumbs; it starts with the Resources container. Playground keeps the missing h1 and shows the shell's breadcrumbs "EC2 > Dashboard" (convention). Browser title `Dashboard | EC2 | us-east-1`, as captured with the Region.

### Layout

The captured grid, columns of 12:

- Left, 8 columns: **Resources** across the whole width, then a 6 + 6 grid: Launch instance, Instance alarms, Scheduled events and Migrate a server on the left; Service health and Zones on the right.
- Right, 4 columns: EC2 cost, Account attributes, Explore AWS, Additional information.

Playground keeps that grid with the widgets it can fill: left 8 columns with Resources, then Launch instance and Instance alarms (6) and Zones (6); right 4 columns with Account attributes. On narrow windows the columns stack (Cloudscape Grid `xs`/`default` breakpoints).

### Resources

- Container, header h2 `Resources`. Header actions: `Resource settings` (icon button; left out, it picks the Regions EC2 Global View counts) and refresh icon button `Refresh resources`.
- Text: `You are using the following Amazon EC2 resources in the US East (N. Virginia) Region:` (captured with another Region).
- Counters in a 3-column grid without gutters, each a link around a box with a 1px `#eaeded` border, 2px radius and 8px padding: the underlined label on the left, the count floated right (not underlined). The console uses its secondary link variant, which its theme underlines; Playground's underlined variant is the primary one. In the captured order:

  | Label                   | Link (Playground)              | Count                                                             |
  | ----------------------- | ------------------------------ | ----------------------------------------------------------------- |
  | `Instances (running)`   | `/ec2/instances?state=running` | instances in state `running`                                      |
  | `Auto Scaling Groups`   | `/ec2/auto-scaling-groups`     | DescribeAutoScalingGroups                                         |
  | `Capacity Reservations` | `/ec2/capacity-reservations`   | DescribeCapacityReservations, without those that ended            |
  | `Dedicated Hosts`       | `/ec2/dedicated-hosts`         | DescribeHosts, without released hosts                             |
  | `Elastic IPs`           | `/ec2/elastic-ips`             | DescribeAddresses                                                 |
  | `Instances`             | `/ec2/instances`               | instances that are not terminated                                 |
  | `Key pairs`             | `/ec2/key-pairs`               | DescribeKeyPairs                                                  |
  | `Load balancers`        | `/ec2/load-balancers`          | ELBv2 (application, network, gateway) plus Classic Load Balancers |
  | `Placement groups`      | `/ec2/placement-groups`        | DescribePlacementGroups, without `deleted` groups                 |
  | `Security groups`       | `/ec2/security-groups`         | DescribeSecurityGroups                                            |
  | `Snapshots`             | `/ec2/snapshots`               | DescribeSnapshots owned by self                                   |
  | `Volumes`               | `/ec2/volumes`                 | DescribeVolumes                                                   |

- The console links `Instances (running)` to the Instances list filtered by `instanceState=running`. Playground's list presets its property filter from query parameters named like its filtering properties, so the link is `/ec2/instances?state=running` and opens with the token "Instance state = running" (see `ec2-instances.md`).
- Loading (convention): a small spinner in place of each count. Error (convention): a red alert with the emulator's message and "Retry" instead of the counters.

### Launch instance

- Container, header h2 `Launch instance`, description `To get started, launch an Amazon EC2 instance, which is a virtual server in the cloud.`
- Primary button `Launch instance` to `/ec2/instances/launch`. The console makes it a split button whose menu (`More options`) holds console extras; Playground has a plain button.
- Left out: the `Migrate a server` button (AWS Application Migration Service).
- Footer: `Note: Your instances will launch in the US East (N. Virginia) Region` (captured with another Region).

### Instance alarms (contents built without a capture)

- Container, header h2 `Instance alarms`, button `View in CloudWatch` to the CloudWatch alarm list.
- The number of alarms that watch an instance, by state: `In alarm` · `OK` · `Insufficient data`. Refreshed every 10 seconds, like the CloudWatch pages.
- h4 `Instances in alarm`: a link to each instance with an alarm in the In alarm state, or "-".

### Zones

- Table (`variant` container in Playground; the console stacks it under Service health), header h2 `Zones`, columns `Zone name` · `Zone ID`, from the shared `GET /api/ec2/network/availability-zones`.
- Footer link `Enable additional Zones`, to the Settings Zones tab (`/ec2/settings?tab=zones`), as the console links its Zones tab.
- Empty (convention): `No zones`.

### Account attributes

- Container, header h2 `Account attributes`, refresh icon button `Refresh account attributes`.
- h4 `Default VPC` and the VPC ID under it, or "-" without a default VPC. The console makes the heading an external link to the VPC console; Playground has no VPC console, so it is plain text.
- h4 `Settings`, then underlined links, each to its Settings tab (`/ec2/settings?tab=<tab>`): `Data protection and security` (`data-protection`) · `Allowed AMIs` (`allowed-images`) · `Managed resources` (`managed-resources`) · `Zones` (`zones`) · `EC2 Serial Console` (`serial-console`) · `Default credit specification` (`credit-specification`). The console's `Zones` link opens EC2 Global View; Playground links its own Settings page, which has a Zones tab. Left out: `EC2 console preferences`, which Playground's Settings page does not have.

### Left out

`Scheduled events`, `Migrate a server`, `Service health`, `EC2 cost`, `Explore AWS` and `Additional information`: the emulator has no scheduled events, no AWS Health, no billing, and the last two are links to AWS marketing and documentation pages.

## API (`/api/ec2/dashboard`)

- `GET /api/ec2/dashboard` answers `{ resourceCounts: { runningInstances, instances, autoScalingGroups, elasticIps, keyPairs, loadBalancers, placementGroups, securityGroups, snapshots, volumes } }`. Every count runs in parallel and pages through its list with the SDK paginators where the API pages.
- `GET /api/ec2/dashboard/account-attributes` answers `{ accountAttributes: { defaultVpcId } }` from DescribeAccountAttributes `default-vpc` (null when it says `none`).

## Emulator behaviour

Probed on 2026-11-15:

- DescribeAccountAttributes answers `default-vpc` (`vpc-00000000000000001`), `max-instances` 20, `max-elastic-ips` 5, `supported-platforms` VPC and `vpc-max-elastic-ips` 5. The Elastic IP limit is not enforced.
- Terminated instances stay in DescribeInstances, so `Instances` counts only the instances that are not terminated, as the dashboard count of `GET /api/services` does.
- Root volumes stay `in-use` on terminated instances unless Playground's terminate endpoint deleted them, so they count as volumes until they are deleted.
- Deleted placement groups disappear instead of turning `deleted`.
- Launch templates: DescribeLaunchTemplates has no owner, so the Owner column and field come from the account in `CreatedBy` (`arn:aws:iam::000000000000:root`). Deleting the default version is refused (`InvalidParameterValue`), so the menus disable it; deleting the latest version lowers the latest version number. A deleted template answers `InvalidLaunchTemplateId.NotFound` (404), so the delete leaves the deleted template's own query alone instead of refetching it.
