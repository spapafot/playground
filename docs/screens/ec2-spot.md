# EC2 Spot Requests screen specs

Spot Fleet requests, Spot Instance requests, the pricing history and the Spot placement score. Shared chrome, routes and cross-area emulator facts are in `ec2.md`; `docs/service-coverage/ec2.md` records what is built. Labels are verbatim from the real console unless marked "(convention)".

## Captures used

- The saved console pages of the empty Spot Requests list with its Actions menu, and of `Create Spot Fleet request` (2026-11-14).
- The details page, the dialogs, the pricing history and the placement score are **built without a capture**.

## Spot Requests (`/ec2/spot-requests`)

### List

- Full-page table, header `Spot Requests` with the counter `(n)` and Info. Buttons in order: refresh icon, `Pricing history`, `Actions`, primary `Create Spot Fleet request`.
- Fleets and Spot Instance requests share the list. Single selection. Columns: `Request ID` (link) · `Request type` (`fleet`, `instance`) · `Instance type` · `State` · `Capacity` (`<fulfilled> of <target>` for a fleet, the instance link for an instance request) · `Status` · `Persistence` (`maintain` or `request`, `persistent` or `one-time`) · `Created`.
- Sorted by Created, the newest first, because cancelled requests stay in the list.
- Empty state: `No Spot Requests`, "You currently have no Spot Fleet requests in this Region.", button `Create Spot Fleet request`.
- `Actions`: `Calculate Spot Placement Score` (needs no selection) · `View details` · `Modify target capacity` · `Cancel request` · `Manage tags` (convention).
- `Modify target capacity` is enabled for an active fleet that maintains its capacity. `Cancel request` is enabled until the request is cancelled, and once more for a fleet that left its instances running.

### Details (`/ec2/spot-requests/:requestId`, convention)

- h1 the request ID, refresh and `Actions`. The page follows the request until it settles.
- Tab `Description`: Request ID · Request type · State · Status · Status message · Persistence · Instance type · Interruption behavior · Created. A fleet adds Total target capacity · Fulfilled capacity · Allocation strategy · IAM fleet role · Launch template · Launch template version · AMI ID · Subnets · Request valid from · Request valid until · Terminate instances at expiration · Maximum cost per hour (USD). An instance request adds Instance ID · AMI ID · Availability Zone · Platform · Maximum price per hour (USD) · Request valid until.
- Tab `Instances` (fleet): Instance ID · Instance type · Spot request ID · Health. Tab `History` (fleet): Timestamp · Event type · Status · Instance ID · Description, the newest first. Tab `Tags` with `Manage tags`.
- A maintained fleet below its target shows the note "The fleet is below its target capacity" with the way to fill it (see "Emulator behaviour").
- Not found: `Spot request not found`.

### Dialogs (convention)

| Dialog                   | Fields and rules                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Modify target capacity` | Reads the fleet again when it opens and sends only what changed. `New target capacity` (0 to 10,000), `Terminate instances` (checked, unless the fleet keeps its excess capacity): ends the instances above the new capacity, or leaves them running. `Submit`, enabled for a change, and for the same capacity while the fleet is below its target |
| `Cancel Spot request`    | `Terminate instances` (checked), otherwise they keep running. Confirm `Confirm`, dismiss `Close`. The request stays in the list as cancelled                                                                                                                                                                                                        |

## Create Spot Fleet request (`/ec2/spot-requests/create-fleet`)

- h1 `Create Spot Fleet request`. The query `?launchTemplateId=&version=` opens it with that template chosen.
- `Launch parameters`: radio group `Manually configure launch parameters` ("Select an AMI and configure optional parameters.", the default) and `Use a launch template` ("Use a launch template to quickly set instance launch parameters.").
  - By hand: `AMI` with `Search for AMI` (the AMI catalog as a dialog; the default is Amazon Linux 2023) · `Key pair name - optional` with `Create new key pair` · `Security groups` (at least one) · `EBS-optimized` · `Monitoring` · `User data - optional`.
  - From a template: `Launch template` and its version. A version without an AMI is refused.
- `Additional request details`: `IAM fleet role` (the roles that Spot Fleet can assume, by default `aws-ec2-spot-fleet-tagging-role`, which is created when it does not exist) · `Request valid until` (convention, in UTC) · `Terminate the instances when the request expires`.
- `Target capacity`: `Total target capacity` (1 to 10,000, and 0 for a maintained fleet) with the unit `instances` or `vCPUs` · `Maintain target capacity` · `Set maximum cost for Spot Instances`.
- `Network`: `Network` (the VPC) · `Availability Zone` (the subnets of the VPC, "No preference (balance across all Availability Zones)" without a choice). Launch parameters set by hand need a choice outside the default VPC.
- `Instance type requirements`: `Instance types`, only those that run the chosen AMI. With a launch template they are optional and replace its instance type.
- `Allocation strategy`: `Price capacity optimized (recommended)` · `Capacity optimized` · `Diversified across all pools`.
- `Tags - optional` for the request. `Your fleet request at a glance`: Total target capacity · Instance types · Spot pools (each instance type in each chosen subnet).
- Buttons `Cancel`, `JSON config` (downloads `config.json`, which `aws ec2 request-spot-fleet --spot-fleet-request-config file://config.json` reads), `Launch`. Flash `Successfully created the Spot Fleet request <id>`, then the details page.

## Spot Instance pricing history (`/ec2/spot-requests/pricing-history`, convention)

A dialog in the console, a page here so that it can be linked. `Instance type`, `Platform` (`Linux/UNIX`, `Windows`), `Date range` (1 day, 1 week, 1 month, 3 months) and a line per Availability Zone in USD per hour.

## Spot placement score (`/ec2/spot-requests/placement-score`, convention)

- `Compute requirements`: `Target capacity` with the unit `instances` or `vCPUs` · `Instance types` · `Regions to evaluate` (1 to 10) · `Provide placement scores per Availability Zone`. Button `Calculate placement scores`.
- `Placement scores`: Region · Availability Zone ID · Placement score (`<n>/10`), the best first.

## Left out

- On-Demand base capacity and attribute-based instance types: the emulator refuses both.
- For launch parameters set by hand: EBS volumes, instance store, tenancy, public IP address, IAM instance profile and instance tags, which a fleet of the emulator ignores. A launch template can carry volumes.
- `Create Spot Blueprints` (writes infrastructure templates), `Initiate interruption` and `Create advanced experiments` (experiments of AWS Fault Injection Service), and `Spot savings summary` (billing data).

## Emulator behaviour

- A fleet is `submitted`, then `active` within a second with its instances running. A change of its capacity goes through `modifying`, a cancellation with its instances through `cancelled_terminating`. A cancelled fleet that kept its instances is `cancelled_running` and can be cancelled again to end them.
- Cancelling a fleet with its instances keeps a Multi-Attach volume that an instance outside the fleet still uses, as for a terminate (see `ec2-instances.md`). When a lower target capacity ends instances, the emulator deletes such a volume: the fleet chooses the instance, so Playground cannot keep it.
- A maintained fleet does not replace an instance that ends. ModifySpotFleetRequest with the same target capacity fills it again.
- `ValidUntil`, `TerminateInstancesWithExpiration` and `SpotMaxTotalPrice` are stored but have no effect. OnDemandTargetCapacity above 0 answers 501, and `InstanceRequirements` is refused.
- `TargetCapacityUnitType: vcpu` is stored, but the fleet still counts instances. WeightedCapacity works, so Playground sends the vCPUs of each type as its weight.
- Every strategy except `diversified` takes the first pool for all instances. Without a subnet they all start in us-east-1a.
- A launch specification uses its AMI, type, key pair, security groups, subnet, user data, monitoring and EBS optimization. A launch template also applies its volumes, but not its instance profile, tenancy, metadata options, tags or network interface settings.
- The fleet role must exist and trust `spotfleet.amazonaws.com`. Playground attaches the AWS managed policy `AmazonEC2SpotFleetTaggingRole` to the default role, and removes a role that it created for a fleet that was refused. An existing default role that does not trust the service is left alone, and the form says so.
- The Spot Instance requests of a fleet are listed on their own and do not name their fleet. A request stays `active` after its instance was terminated, and a persistent one starts no new instance. CancelSpotInstanceRequests has no choice for the instances, so Playground terminates the instance itself.
- DescribeSpotPriceHistory has one price per day and zone, for Linux/UNIX and Windows only. GetSpotPlacementScores answers per Region or per zone.
