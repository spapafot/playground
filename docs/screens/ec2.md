# EC2 screen specs

Shared chrome, routes and the instance type catalog for the EC2 service (Wave 4). Each area has its own spec with the screens' labels (see "Area specs"). Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/ec2.md` records what is built.

## Captures

The saved pages are kept private. They hold account IDs, ARNs, resource names and session tokens: never copy a value from them into the repo, write `<account id>`, `<instance id>` and so on instead.

- **Main set** (saved console pages of 2026-11-14): 49 SingleFile captures plus `instancetypes.csv` (see "Instance type catalog"). The file name is the browser title and the time, for example `Volumes ｜ EC2 ｜ <region> (11_14_2026 7：21：35 PM).html` (full-width `｜` and `：`).

  | Area               | Captures (time, PM)                                                                                                                                                                                                                                                              |
  | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Instances          | Instances (8:00:49, 8:01:03, populated); Instance details (7:57:44, 7:58:19, 7:58:34, 7:58:45, 7:58:55, 7:59:14: the detail tabs); Connect to instance (7:59:31 to 7:59:58, left out)                                                                                            |
  | Launch             | Launch an instance (7:56:52, 8:00:24)                                                                                                                                                                                                                                            |
  | Instance types     | InstanceTypes (7:17:54)                                                                                                                                                                                                                                                          |
  | Launch templates   | Launch templates (7:19:21); Create launch template (7:18:11, 7:18:45, 7:26:09)                                                                                                                                                                                                   |
  | Images             | AMI Catalog (7:21:13)                                                                                                                                                                                                                                                            |
  | EBS                | Volumes (7:21:35); Create volume (7:22:03); Create snapshot (7:22:26); Snapshots (7:22:38)                                                                                                                                                                                       |
  | Network & Security | SecurityGroups (7:28:21); SecurityGroup (7:28:50); ModifyInboundSecurityGroupRules (7:28:39); ModifyOutboundSecurityGroupRules (7:29:01); Allocate Elastic IP address (7:28:00); Create key pair (7:26:40); Create network interface (7:26:54); Create placement group (7:27:06) |
  | Load balancing     | Load balancers (7:23:22); Compare and select load balancer (7:23:36); Create application / network / gateway / classic load balancer (7:23:46, 7:24:03, 7:24:13, 7:24:25); Target groups (7:24:36); Step 1 Create target group (7:24:44); Create trust store (7:25:24)           |
  | Auto Scaling       | Create Auto Scaling group (7:25:53)                                                                                                                                                                                                                                              |
  | Settings           | Settings (7:29:20)                                                                                                                                                                                                                                                               |
  | Capacity           | Reserved Instances (2)                                                                                                                                                                                                                                                           |

- **Older set `ec2/01-21`** (saved console pages of 2026-11-14): empty Instances list, Launch instance, empty Volumes and Snapshots with their create forms, Security groups list, inbound and outbound rules, both edit-rules pages, Create security group, empty Key pairs and Create key pair, empty Network interfaces and Create network interface (expanded), Launch templates landing page and Create launch template, empty Elastic IPs and Allocate Elastic IP address, and an access-limited Dashboard. Use them for empty states; the main set wins where both exist.

**Extraction tip:** in the main set the page content sits in the `srcdoc` attribute of `iframe#compute-react-frame` (HTML-escaped: `&quot;`, `&lt;`). Only the side navigation, the breadcrumbs and the top bar are in the outer document. The files are 5-9 MB on one line: extract with a small Node script kept outside the repo, never read one whole.

## Shared chrome

### Console side navigation (verbatim, admin capture)

Header "EC2" (links to the EC2 home), then:

- Dashboard · AWS Global View · Events
- **Instances** (expandable section, expanded): Instances · Instance Types · Launch Templates · Spot Requests · Savings Plans · Reserved Instances · Dedicated Hosts · Capacity Reservations · UltraServers (badge "New") · Capacity Manager (badge "New")
- **Images**: AMIs · AMI Catalog
- **Elastic Block Store**: Volumes · Snapshots · Lifecycle Manager
- **Network & Security**: Security Groups · Elastic IPs · Placement Groups · Key Pairs · Network Interfaces
- **Load Balancing**: Load Balancers · Target Groups · Trust Stores
- **Auto Scaling**: Auto Scaling Groups
- divider, Settings

The sections are Cloudscape `section` items (expandable, all expanded). Link texts are title case in the side nav ("Instance Types") but sentence case in page titles ("Instance types").

### Playground side navigation

Header "EC2", then Dashboard; Instances: Instances, Instance Types, Launch Templates, Spot Requests, Reserved Instances, Dedicated Hosts, Capacity Reservations; Images: AMIs, AMI Catalog; Elastic Block Store: Volumes, Snapshots; Network & Security: Security Groups, Elastic IPs, Placement Groups, Key Pairs, Network Interfaces; Load Balancing: Load Balancers, Target Groups, Trust Stores; Auto Scaling: Auto Scaling Groups; divider; Settings. Defined in `apps/web/src/services/ec2/ec2-service.ts`. The service name links to the Instances list (`homePath`).

Left out:

| Item                                          | Why                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| AWS Global View, Events                       | Cross-Region and scheduled-event views; the emulator runs one Region and has no events |
| Savings Plans, UltraServers, Capacity Manager | Billing and capacity products the emulator does not model                              |
| Lifecycle Manager                             | Amazon Data Lifecycle Manager is a separate service the emulator does not have         |

Trust Stores stays: the probe confirmed that trust stores work on the emulator.

### Breadcrumbs and titles

- Breadcrumb root "EC2", then the list ("Instances", "Volumes", ...), then the resource ID or name, then the sub-page. Every crumb but the last is a link. Form pages end with the action: "EC2 > Instances > Launch an instance", "EC2 > Security Groups > sg-... > Edit inbound rules".
- Browser title: `<page> | EC2 | us-east-1`, for example `Instances | EC2 | us-east-1`, `Instance details | EC2 | us-east-1`. The console's titles are `<page> | EC2 | <region>`; some captured titles are internal names ("InstanceTypes", "SecurityGroups", "SecurityGroup", "ModifyInboundSecurityGroupRules"), which Playground writes as "Instance types", "Security Groups", the group ID, and "Edit inbound rules" (convention).
- Form pages open with the side navigation closed (`closesNavigation`).
- Lists show details of the selected row in a split panel at the bottom (`useSplitPanel` from `apps/web/src/shell/split-panel.tsx`).
- Dates: lists "2026/11/14 19:57 GMT+2"; detail pages "Sat Nov 14 2026 19:57:27 GMT+0200 (Eastern European Standard Time)", the browser's own date text, plus the age in parentheses on Launch time: "(less than a minute)", "(1 minute)", "(3 minutes)". Helpers in `apps/web/src/services/ec2/ec2-format.ts`.
- States: capitalised first letter, as captured: "Running", "Shutting-down", "In-use" (`Ec2StateIndicator`).
- Property filter placeholder on the Instances list: "Filter Instance by attribute or tag (case-sensitive)". Each list passes its own placeholder to `useEc2Collection`.

## Routes

All paths come from `apps/web/src/services/ec2/ec2-paths.ts`. Each area folder has `<area>-routes.ts`; `ec2-service.ts` concatenates them in this order, and inside each file static segments come before parameters.

| Path                                                                                            | Page (file in the area folder)                                                                  | Title                                                                | Area                |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------- |
| `/ec2/dashboard`                                                                                | `Ec2DashboardPage`                                                                              | Dashboard                                                            | dashboard           |
| `/ec2/instances/launch` (`?imageId`, `launchTemplateId`, `version`, `fromInstanceId`, `hostId`) | `LaunchInstancePage`                                                                            | Launch an instance                                                   | launch              |
| `/ec2/instances`                                                                                | `InstanceListPage`                                                                              | Instances                                                            | instances           |
| `/ec2/instances/:instanceId`                                                                    | `InstanceDetailPage`                                                                            | Instance details                                                     | instances           |
| `/ec2/instances/:instanceId/alarms` (`?metric`, `alarm`)                                        | `ManageAlarmsPage`                                                                              | Manage CloudWatch alarms                                             | instances           |
| `/ec2/instances/:instanceId/create-image`                                                       | `CreateImagePage` (in the images folder)                                                        | Create image                                                         | instances           |
| `/ec2/instance-types`                                                                           | `InstanceTypeListPage`                                                                          | Instance types                                                       | instance-types      |
| `/ec2/launch-templates`                                                                         | `LaunchTemplateListPage`                                                                        | Launch templates                                                     | launch-templates    |
| `/ec2/launch-templates/create` (`?imageId`, `?fromInstanceId`)                                  | `CreateLaunchTemplatePage`                                                                      | Create launch template                                               | launch-templates    |
| `/ec2/launch-templates/:launchTemplateId`                                                       | `LaunchTemplateDetailPage`                                                                      | the template ID                                                      | launch-templates    |
| `/ec2/spot-requests`, `/create-fleet` (`?launchTemplateId`), `/:requestId`                      | `SpotRequestListPage`, `CreateSpotFleetPage`, `SpotRequestDetailPage`                           | Spot Requests, Create Spot Fleet request, the ID                     |
| `/ec2/spot-requests/pricing-history`, `/placement-score`                                        | `SpotPricingHistoryPage`, `SpotPlacementScorePage`                                              | Pricing history, Spot placement score                                |
| `/ec2/reserved-instances`                                                                       | `ReservedInstancesListPage`                                                                     | Reserved Instances                                                   |
| `/ec2/dedicated-hosts`, `/allocate`, `/:hostId`                                                 | `DedicatedHostListPage`, `AllocateDedicatedHostPage`, `DedicatedHostDetailPage`                 | Dedicated Hosts, Allocate Dedicated Host, the ID                     |
| `/ec2/capacity-reservations`, `/create`, `/:capacityReservationId`                              | `CapacityReservationListPage`, `CreateCapacityReservationPage`, `CapacityReservationDetailPage` | Capacity Reservations, Create Capacity Reservation, the ID           |
| `/ec2/capacity-reservations/purchase-capacity-block`                                            | `PurchaseCapacityBlockPage`                                                                     | Purchase Capacity Blocks for ML                                      |
| `/ec2/amis`                                                                                     | `AmiListPage`                                                                                   | AMIs                                                                 | images              |
| `/ec2/ami-catalog`                                                                              | `AmiCatalogPage`                                                                                | AMI Catalog                                                          | images              |
| `/ec2/amis/:imageId`                                                                            | `AmiDetailPage`                                                                                 | the AMI ID                                                           | images              |
| `/ec2/amis/:imageId/copy`, `/:imageId/permissions`                                              | `CopyAmiPage`, `EditAmiPermissionsPage`                                                         | Copy AMI, Edit AMI permissions                                       | images              |
| `/ec2/volumes`, `/create`, `/:volumeId`                                                         | `VolumeListPage`, `CreateVolumePage`, `VolumeDetailPage`                                        | Volumes, Create volume, the volume ID                                | volumes             |
| `/ec2/snapshots`, `/create`, `/:snapshotId`                                                     | `SnapshotListPage`, `CreateSnapshotPage`, `SnapshotDetailPage`                                  | Snapshots, Create snapshot, the ID                                   | snapshots           |
| `/ec2/security-groups`, `/create`, `/:groupId`                                                  | `SecurityGroupListPage`, `CreateSecurityGroupPage`, `SecurityGroupDetailPage`                   | Security Groups, Create security group, the group ID                 | security-groups     |
| `/ec2/security-groups/:groupId/inbound-rules`                                                   | `EditInboundRulesPage`                                                                          | Edit inbound rules                                                   | security-groups     |
| `/ec2/security-groups/:groupId/outbound-rules`                                                  | `EditOutboundRulesPage`                                                                         | Edit outbound rules                                                  | security-groups     |
| `/ec2/elastic-ips`, `/allocate`, `/:allocationId`                                               | `ElasticIpListPage`, `AllocateElasticIpPage`, `ElasticIpDetailPage`                             | Elastic IP addresses, Allocate Elastic IP address, the allocation ID | elastic-ips         |
| `/ec2/placement-groups`, `/create`                                                              | `PlacementGroupListPage`, `CreatePlacementGroupPage`                                            | Placement groups, Create placement group                             | placement-groups    |
| `/ec2/key-pairs`, `/create`, `/import`                                                          | `KeyPairListPage`, `CreateKeyPairPage`, `ImportKeyPairPage`                                     | Key pairs, Create key pair, Import key pair                          | key-pairs           |
| `/ec2/network-interfaces`, `/create`, `/:networkInterfaceId`                                    | `NetworkInterfaceListPage`, `CreateNetworkInterfacePage`, `NetworkInterfaceDetailPage`          | Network interfaces, Create network interface, the ID                 | network-interfaces  |
| `/ec2/load-balancers`                                                                           | `LoadBalancerListPage`                                                                          | Load balancers                                                       | load-balancers      |
| `/ec2/load-balancers/create`                                                                    | `CreateLoadBalancerPage`                                                                        | Compare and select load balancer                                     | load-balancers      |
| `/ec2/load-balancers/create/application`                                                        | `CreateApplicationLoadBalancerPage`                                                             | Create application load balancer                                     | load-balancers      |
| `/ec2/load-balancers/create/network`                                                            | `CreateNetworkLoadBalancerPage`                                                                 | Create network load balancer                                         | load-balancers      |
| `/ec2/load-balancers/create/gateway`                                                            | `CreateGatewayLoadBalancerPage`                                                                 | Create gateway load balancer                                         | load-balancers      |
| `/ec2/load-balancers/create/classic`                                                            | `CreateClassicLoadBalancerPage`                                                                 | Create classic load balancer                                         | load-balancers      |
| `/ec2/load-balancers/:loadBalancerName` (`?type=classic` for a Classic Load Balancer)           | `LoadBalancerDetailPage`                                                                        | the name                                                             | load-balancers      |
| `/ec2/target-groups`, `/create`, `/:targetGroupName`                                            | `TargetGroupListPage`, `CreateTargetGroupPage`, `TargetGroupDetailPage`                         | Target groups, Create target group, the name                         | target-groups       |
| `/ec2/trust-stores`, `/create`, `/:trustStoreName`                                              | `TrustStoreListPage`, `CreateTrustStorePage`, `TrustStoreDetailPage`                            | Trust stores, Create trust store, the name                           | trust-stores        |
| `/ec2/auto-scaling-groups`, `/create`, `/:autoScalingGroupName`                                 | `AutoScalingGroupListPage`, `CreateAutoScalingGroupPage`, `AutoScalingGroupDetailPage`          | Auto Scaling groups, Create Auto Scaling group, the name             | auto-scaling-groups |
| `/ec2/settings`                                                                                 | `Ec2SettingsPage`                                                                               | Settings                                                             | settings            |

`/ec2` redirects to `/ec2/instances`. Classic Load Balancers have no ARN and their own API, so their links carry `?type=classic` (`ec2Paths.loadBalancer(name, { classic: true })`). Each area's builder may reword its titles to match its captures.

API: every area is mounted at `/api/ec2/<area>` (`apps/api/src/services/ec2/routes.ts`) and receives the client getters `ec2`, `elbv2` (Application, Network and Gateway Load Balancers), `elb` (Classic Load Balancers), `autoScaling`, `iam` and `cloudWatch` (the instance Monitoring tab) (provider keys `ec2`, `ec2-elbv2`, `ec2-elb`, `ec2-autoscaling`, `ec2-iam`, `ec2-cloudwatch`). EC2 and ELB answer 400 for missing and conflicting resources; `apps/api/src/emulator/errors.ts` maps names ending in `NotFound` or `NotFoundException` and `InvalidPlacementGroup.Unknown` to 404, and `VolumeInUse`, `InvalidIPAddress.InUse`, `ResourceInUse`, `DependencyViolation`, names ending in `.Duplicate` or starting with `Duplicate`, and `InvalidLaunchTemplateName.AlreadyExistsException` to 409. The lead's shared endpoints:

- `GET /api/ec2/network/vpcs`, `/subnets?vpcId=`, `/availability-zones`, `/security-groups?vpcId=` (lookup fields only).
- `GET` and `PUT /api/ec2/tags/:resourceId` (`{ tags: [{ key, value }], loaded? }`). The PUT makes the set the given one and only sends what changed. With `loaded`, the tags that the page showed, a tag that another client added or changed since then stays. When EC2 refuses a new tag, the deleted ones are put back.
- `GET /api/ec2/instance-types` (see below).

## Edits

These rules hold for every edit and delete of the EC2 areas in Playground:

- **A save sends only what the user changed**, compared with what the page showed. A dialog with one setting offers its save button only for a changed value. EC2 takes some lists only as a whole (security groups, rules, launch permissions): the request carries the list that the page showed as well, and the API applies the difference to the current one.
- **409 `ChangedSinceOpened`** when that is not possible, because EC2 replaces the whole setting (user data, Allowed AMIs) or the edited entry itself changed: "`<subject>` changed since you opened this page. Nothing was saved. Open the page again to see the current state." (convention).
- **A change of several EC2 calls is undone when one of them is refused**, newest step first, and only what the request itself added or removed. The answer is the error of the refused call. When an undo step fails too, the message also says what stayed. A first step that is final, such as a purchase or the cancellation of a Spot request, is not undone: the message starts with what is done.
- **A failed save reads the data again**, so the page or the dialog shows the current state when it is opened again.

## Area specs

Each builder writes its area's spec with the captured labels, a "built without a capture" list and its own "Emulator behaviour" section:

- `ec2-instances.md`: Instances list and split panel, instance details, instance state and actions, Instance types.
- `ec2-network-security.md`: Security Groups, Key Pairs, Elastic IPs, Network Interfaces, Placement Groups.
- `ec2-ebs-images.md`: Volumes, Snapshots, AMIs, AMI Catalog, Settings.
- `ec2-launch.md`: Launch an instance, launch from a template, Launch more like this.
- `ec2-capacity.md`: Capacity Reservations, Capacity Blocks, Dedicated Hosts and Reserved Instances.
- `ec2-spot.md`: Spot Requests, Create Spot Fleet request, pricing history and Spot placement score.
- `ec2-launch-templates.md`: Launch templates list, create, detail and versions, Dashboard.
- `ec2-load-balancing.md`: Load balancers, Target groups, Trust stores.
- `ec2-auto-scaling.md`: Auto Scaling groups.
- `ec2-recycle-bin.md`: Recycle Bin and its retention rules.

## Instance type catalog

- **Source:** `instancetypes.csv`, the console's Instance types table exported as CSV on 2026-11-14 in eu-central-1: 1,172 types, 52 columns. It holds public catalog data only.
- **Generator:** `node scripts/data/build-instance-types.mjs "<path to instancetypes.csv>"` writes `apps/api/src/services/ec2/instance-types/instance-types-catalog.json` (committed, about 520 kB, in `.prettierignore`). It keeps 50 columns (drops "Availability zones" and "Free Trial available"), turns all-number columns into numbers and true/false columns into booleans (`-` in those becomes null), and keeps text columns as the console words them ("0.012 USD per Hour", "Up to 5 Gigabit", "-").
- **API:** `GET /api/ec2/instance-types` answers `{ instanceTypes, counts }`. The emulator's offerings decide the list (DescribeInstanceTypeOfferings by region); offerings by Availability Zone give each type's `availabilityZones`. A type in the catalog gets its specs and prices from it (`source: 'catalog'`); any other type gets the emulator's DescribeInstanceTypes values and null prices (`source: 'emulator'`). The merged list is cached per emulator session and sent gzip-compressed (about 2 MB of JSON, 100 kB on the wire).
- **Counts** from the probe and the live run of 2026-11-15 (emulator v1.0.364): the emulator offers 1,437 types; all 1,172 CSV types are among them, so 265 types come from the emulator only and no catalog type is left out. On release 1.0.1111 (live run of 2026-12-08) it offers 1,401: still all 1,172 CSV types, and 229 from the emulator only.
- **Availability Zones:** offerings differ per zone. Since release 1.0.1502 the current types are offered in all six zones, and 42 types of the first generations, such as t1.micro, in all but us-east-1f. Up to 1.0.1407 it was the other way round. Each type's `availabilityZones` lists its zones; the launch form and the subnet and zone pickers should respect them (`AvailabilityZoneSelect` takes `zoneNames`).
- **Price caveat:** the prices are eu-central-1 On-Demand list prices of 2026-11-14, shown as captured, although Playground runs in us-east-1. They are for orientation only; the emulator charges nothing. Every EC2 page that shows amounts or speaks of charges says so in Playground's own words: "The emulator bills nothing."

## Emulator behaviour

Probed on 2026-11-15 against the running emulator, which is newer than the v1.0.364 source baseline (some operations listed as stubs there are implemented). Each area spec repeats what matters for its screens. Cross-area facts:

- **Release 1.0.1111 (probed 2026-12-08):** CreateImage, CopyImage, DeregisterImage (with DeleteAssociatedSnapshots), DescribeImageAttribute and ModifyImageAttribute launch permissions work (see `ec2-ebs-images.md`). CloudWatch now has AWS/EC2 metrics: about 2 s after RunInstances, ListMetrics shows CPUUtilization, DiskReadBytes, DiskReadOps, DiskWriteBytes, DiskWriteOps, MetadataNoToken, NetworkIn, NetworkOut, NetworkPacketsIn, NetworkPacketsOut, StatusCheckFailed, StatusCheckFailed_Instance and StatusCheckFailed_System by InstanceId, with values of 0 (cadence in `ec2-instances.md`). New instances get a public `3.0.0.x` address and an `ec2-3-0-0-x.compute-1.localhost` name.
- **Timing:** almost every state change (instances, volumes, snapshots, ENIs, load balancers, Auto Scaling) completes 500-650 ms after the call and shows on the next read. Lists poll about once a second while a resource is in a transitional state.
- **Default network:** one default VPC (`172.31.0.0/16`) with a default subnet in each of us-east-1a, us-east-1b and us-east-1c, a `default` security group (all egress, all ingress from itself), a main route table and no internet gateway. Instances still get a public address (`3.0.0.x` since release 1.0.1111, `54.0.0.x` before).
- **AMIs:** 62 Amazon AMIs (Amazon Linux 1/2/2023/2027 preview, ECS-optimized, Bottlerocket, one Windows Server 2022). `Owners=self` lists the AMIs made with CreateImage and CopyImage. Amazon AMIs can be copied but not deregistered or shared (`AuthFailure`).
- **Instance types:** an unknown type gives `InvalidParameterValue`; a type not offered in the subnet's zone gives `Unsupported`, naming the zones that have it.
- **DryRun works:** a valid request answers HTTP 412 `DryRunOperation`.
- **Deletes:** deleted resources answer NotFound and drop out of lists. Terminated instances stay listed, as on AWS. Before release 1.0.1111 their root volumes were left `in-use` on them, even with DeleteOnTermination, and Playground's terminate endpoint deletes those volumes itself; 1.0.1111 deletes them with the instance.
- **Tags:** CreateTags works on every resource, also on key pairs (`key-`) and security group rules (`sgr-`).
- **Not available:** There are no CPU credit metrics for burstable instances. ModifyInstanceCpuOptions works since release 1.0.1407, for a stopped instance (Playground sets the CPU options at launch only). Stub operations: ModifySnapshotAttribute, DescribeSnapshotAttribute, GetEbsDefaultKmsKeyId. Auto Scaling stubs: ExecutePolicy, DeletePolicy, DescribeAutoScalingInstances, CreateOrUpdateTags, scheduled actions and Suspend/Resume.
- **Broken:** CreateVolume from a snapshot always answers `InvalidSnapshot.NotFound`.
- **Validation the emulator skips:** gp3 IOPS limits, device names on AttachVolume, the Elastic IP limit, and the existence of the IAM instance profile in AssociateIamInstanceProfile. Since release 1.0.1407 RunInstances refuses a profile and a key pair that do not exist, and DeletePlacementGroup a group that is in use. Detaching the root volume of a running instance is accepted and leaves the instance without block device mappings, so Playground disables it.
- **Error codes:** EC2 and ELB answer HTTP 400 with dotted names. See the mapping to 404 and 409 under "Routes".
