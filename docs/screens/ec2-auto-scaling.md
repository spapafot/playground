# EC2 Auto Scaling screen specs

Auto Scaling groups of the EC2 service: the list, the create wizard, the group detail page and the dynamic scaling policy form. Shared chrome, routes and the capture list are in `ec2.md`. Labels are verbatim from the real console unless marked "(convention)": that text was not in a capture and follows console conventions or the Auto Scaling API.

Captures used (saved console pages of 2026-11-14):

- `Create Auto Scaling group` (7:25:53 PM): step 1 "Choose launch template or configuration" with nothing chosen yet. The wizard is its own app: the content sits in the `srcdoc` of `iframe#asg-frame`, the breadcrumbs in the outer document.

Not captured (built from console conventions):

- The Auto Scaling groups list, its split panel, its empty state and the Delete and Edit dialogs.
- Step 1 after a launch template is chosen (the version select and the template summary), and wizard steps 2 to 7.
- The group detail page with every tab, the Edit group size dialog and the Create dynamic scaling policy page.
- Flash texts, not-found states and empty states.

Capture values that are account data (the Region, account and role names) are not copied.

## Auto Scaling groups (`/ec2/auto-scaling-groups`, convention)

- Full-page table, header h1 `Auto Scaling groups` with counter `(n)` and Info.
- Header buttons in order: refresh (aria "Refresh Auto Scaling groups"), `Actions`, primary `Create Auto Scaling group`. `Launch configurations` and `Launch templates` are left out (launch configurations are not built; Launch Templates is in the side nav).
- `Actions`: `Edit` (opens the Edit group size dialog), `Attach instances`, `Start instance refresh`, `Delete`. They need a selected group. The dialogs are described with the detail page.
- PropertyFilter, placeholder `Search your Auto Scaling groups`; properties Name, Launch template/configuration, Status, Availability Zones. Pagination and Preferences (page size, wrap lines, column visibility).
- Single selection. Columns: Name (link to the detail page), Launch template/configuration, Instances, Status, Desired capacity, Min, Max, Availability Zones, Creation time. All visible by default.
  - Launch template/configuration: `<template name> | Version <Default, Latest or n>`, the name a link to the launch template; `-` for none. A group with a mixed instances policy shows the template of the policy and `Mixed instances policy` below it (convention).
  - Instances: the number of instances the group lists.
  - Status: `Updating capacity...` (in progress) while an instance is Pending or Terminating or the group has fewer or more instances than its desired capacity (instances in Standby do not count); `Delete in progress` when the group reports it; otherwise `-`.
  - Availability Zones: `us-east-1a, us-east-1b`. Creation time: the detail date format (`Sun Nov 15 2026 10:00:00 GMT+0200 (...)`).
- Empty state: `No Auto Scaling groups`, "You don't have any Auto Scaling groups in this Region.", button `Create Auto Scaling group`.
- The list polls every second while a group is updating its capacity.
- **Split panel:** nothing selected: `Select an Auto Scaling group` / "Select an Auto Scaling group to see its details."; one group selected: header `<group name>` with the same tabs as the detail page.

### Delete Auto Scaling group (convention)

- Modal `Delete Auto Scaling group`: "Are you sure you want to delete the Auto Scaling group <name>?" and "Deleting the group terminates its <n> instance(s)." (when it has instances); field `To confirm deletion, type delete in the field.`; buttons `Cancel` / `Delete`.
- Playground deletes with ForceDelete, so the group's instances are terminated with it, then deletes the instances' DeleteOnTermination root volumes, which older releases of the emulator leave `in-use` on terminated instances. ForceDelete also ends the instances of a warm pool, which DescribeAutoScalingGroups does not list. A Multi-Attach volume that an instance outside the group still uses is kept, as for a terminate (see `ec2-instances.md`).
- Flash `Successfully deleted Auto Scaling group <name>.`

### Edit group size (convention)

- Modal `Edit group size` for the list's `Edit` and the detail page's Group details `Edit`. Fields `Desired capacity`, `Min desired capacity` ("Equal or less than desired capacity"), `Max desired capacity` ("Equal or greater than desired capacity"); buttons `Cancel` / `Update`.
- Errors: "Enter a whole number of 0 or more.", "Min desired capacity must be equal or less than desired capacity.", "Max desired capacity must be equal or greater than desired capacity."
- UpdateAutoScalingGroup with MinSize, MaxSize and DesiredCapacity. Auto Scaling alone decides which instances a scale-in ends: Playground never terminates one itself, so an instance that a termination hook holds keeps running and one that goes back to the warm pool stays usable. It only deletes the root volumes that older releases of the emulator leave behind on the instances this scale-in ended. Flash `Successfully updated Auto Scaling group <name>.`

## Create Auto Scaling group (`/ec2/auto-scaling-groups/create`)

Cloudscape Wizard. The console's steps, verbatim: `Step 1 Choose launch template or configuration`, `Step 2 Choose instance launch options`, `Step 3 - optional Integrate with other services`, `Step 4 - optional Configure group size and scaling`, `Step 5 - optional Add notifications`, `Step 6 - optional Add tags`, `Step 7 Review`. Buttons `Cancel`, `Previous`, `Next`, `Skip to review` (convention) and on the last step `Create Auto Scaling group` (convention). Breadcrumbs `EC2 > Auto Scaling groups > Create Auto Scaling group`.

### Step 1: Choose launch template or configuration (captured)

- Title `Choose launch template or configuration` + Info, description "Specify a launch template that contains settings common to all EC2 instances that are launched by this Auto Scaling group. If you currently use launch configurations, you might consider migrating to launch templates."
- Container h2 `Name`: field `Auto Scaling group name`, description "Enter a name to identify the group.", constraint "Must be unique to this account in the current Region and no more than 255 characters." Errors (convention): "Enter a name for the Auto Scaling group.", "The name must be no more than 255 characters.", "An Auto Scaling group with this name already exists."
- Container h2 `Launch template` + Info. `Switch to launch configuration` is left out (launch configurations are not built).
  - Field `Launch template`, description "Choose a launch template that contains the instance-level settings, such as the Amazon Machine Image (AMI), instance type, key pair, and security groups."; select placeholder `Select a launch template`; refresh button (aria `Refresh Launch template`); link `Create a launch template` (opens Create launch template). Error (convention): "Choose a launch template."
  - After a template is chosen (convention): field `Version` with the options `Default (<n>)`, `Latest (<n>)` and every version number (with its description); default `Default`. Then key-value pairs `Description`, `Launch template` (name and ID), `AMI ID`, `Security groups`, `Security group IDs`, `Key pair name`, `Instance type`, `Request Spot Instances` (`Yes` / `No`), `Date created`; `-` for what the version leaves out. The launch template lookups are the area's own (DescribeLaunchTemplates, DescribeLaunchTemplateVersions).
  - A link with `?launchTemplateId=<id>&version=<n>` opens the wizard with that template and version chosen (convention). Without `version` it is `Default`; a template or a version that does not exist leaves its select empty, and `Next` asks for it ("Choose a launch template.", "Choose a version.").

### Step 2: Choose instance launch options (convention)

- Description "Choose the VPC network environment that your instances are launched into, and customize the instance types and purchase options."
- Container `Instance type requirements` + Info: "You can keep the same instance attributes or instance type from your launch template, or you can choose to override the launch template by specifying different instance attributes or manually adding instance types." Key-value pairs `Launch template`, `Version`, `Instance type` from the template. `Override launch template` is left out (mixed instances policies are not built).
- Container `Network` + Info: "For most applications, you can use multiple Availability Zones and let EC2 Auto Scaling balance your instances across the zones. The default VPC and default subnets are suitable for getting started quickly."
  - `VPC`: "Choose the VPC that defines the virtual network for your Auto Scaling group." The shared VPC select, the default VPC preselected.
  - `Availability Zones and subnets`: "Define which Availability Zones and subnets your Auto Scaling group can use in the chosen VPC." Multiselect, placeholder `Select Availability Zones and subnets`; options `<zone> | <subnet id>` with the subnet's name and `<CIDR> Default` for default subnets. Error "Choose at least one Availability Zone and subnet."
  - `Availability Zone distribution` is left out (only the default balanced strategy).

### Step 3: Integrate with other services - optional (convention)

- Description "Use a load balancer to distribute network traffic across multiple servers. You can also customize health check replacements."
- Container `Load balancing` + Info: "Use the options below to attach your Auto Scaling group to an existing load balancer."
  - Tiles `No load balancer` ("Traffic to your Auto Scaling group will not be fronted by a load balancer.") and `Attach to an existing load balancer` ("Choose from your existing load balancers."). `Attach to a new load balancer` is left out.
  - With an existing load balancer: h3 `Attach to an existing load balancer`, "Select the load balancers that you want to attach to your Auto Scaling group." Field `Existing load balancer target groups`, "Only instance target groups that belong to the same VPC as your Auto Scaling group are available for selection."; multiselect placeholder `Select target groups`, options `<name> | <protocol>` with the load balancer names as description (DescribeTargetGroups, `instance` targets in the chosen VPC). Error "Choose at least one target group." Classic Load Balancers are left out.
- VPC Lattice integration options and Application Recovery Controller zonal shift are left out (not in the emulator's Auto Scaling).
- Container `Health checks` + Info: "Health checks increase availability by replacing unhealthy instances. When you use multiple health checks, all are evaluated, and if at least one fails, instance replacement occurs."
  - `EC2 health checks`: `Always enabled`.
  - `Additional health check types - optional`: checkbox `Turn on Elastic Load Balancing health checks` (badge `Recommended`), "Elastic Load Balancing monitors whether instances are available to handle requests. When it reports an unhealthy instance, EC2 Auto Scaling can replace it on its next periodic check." Checked sends HealthCheckType ELB, otherwise EC2. The VPC Lattice and EBS health checks are left out.
  - `Health check grace period`: "This time period delays the first health check until your instances finish initializing. It doesn't prevent an instance from terminating when placed into a non-running state."; number field with `seconds`, default 300. Error "Enter a whole number of 0 or more."
- `Additional settings` (group metrics collection, default instance warmup) is left out of the wizard: both are on the group's detail page.

### Step 4: Configure group size and scaling - optional (convention)

- Description "Define your group's desired capacity and scaling limits. You can optionally add automatic scaling to adjust the size of your group."
- Container `Group size` + Info: "Set the initial size of the Auto Scaling group. After creating the group, you can change its size to meet demand, either manually or by using automatic scaling." Field `Desired capacity`, "Specify your group size.", default 1. `Desired capacity type` is left out (always units).
- Container `Scaling` + Info: "You can resize your Auto Scaling group manually or automatically to meet changes in demand."
  - h3 `Scaling limits`: "Set limits on how much your desired capacity can be increased or decreased." `Min desired capacity` ("Equal or less than desired capacity", default 1) and `Max desired capacity` ("Equal or greater than desired capacity", default 1). Errors as in Edit group size.
  - h3 `Automatic scaling - optional`: tiles `No scaling policies` ("Your Auto Scaling group will remain at its initial size and will not dynamically resize to meet demand.") and `Target tracking scaling policy` ("Choose a CloudWatch metric and target value and let the scaling policy adjust the desired capacity in proportion to the metric's value.").
  - Target tracking fields (shared with Create dynamic scaling policy):
    - `Scaling policy name`, default `Target Tracking Policy`. Errors "Enter a scaling policy name." / "A scaling policy with this name already exists." (the emulator replaces a policy of the same name).
    - `Metric type` + Info, "Monitored metric that determines if resource utilization is too low or high. If using EC2 metrics, consider enabling detailed monitoring for better scaling performance."; options `Average CPU utilization` (ASGAverageCPUUtilization, default), `Average network in (bytes)` (ASGAverageNetworkIn), `Average network out (bytes)` (ASGAverageNetworkOut), `Application Load Balancer request count per target` (ALBRequestCountPerTarget). The last needs `Target group`: a chosen target group that an Application Load Balancer uses; the API builds the ResourceLabel `app/<lb name>/<lb id>/targetgroup/<tg name>/<tg id>`. Without such a target group the option is disabled.
    - `Target value`, default 50. Error "Enter a number greater than 0."
    - `Instance warmup` + Info, `seconds`, default 300. Error "Enter a whole number of 0 or more."
    - checkbox `Disable scale in to create only a scale-out policy`.
- Container `Instance maintenance policy` + Info: "Control how the availability of your group changes while it replaces instances." (built without a capture, labels from the AWS guide)
  - Tiles: `No instance maintenance policy` (default; "When the group rebalances, new instances launch first. In every other case, instances launch and terminate at the same time."), `Launch before terminating` ("A new instance must be provisioned before an existing one is terminated. Favors availability over cost savings."), `Terminate and launch` ("New instances are provisioned while the existing ones are terminated. Favors cost savings over availability."), `Custom policy` ("Set how far the group may go below and above its desired capacity.").
  - `Set healthy percentage`, with `Min` ("0 to 100 percent") and `Max` ("100 to 200 percent"). `Launch before terminating` fixes `Min` at 100, `Terminate and launch` fixes `Max` at 100. The defaults are 90 and 110. A choice keeps what was typed for another one. Errors "Enter a whole number from 0 to 100.", "Enter a whole number from 100 to 200.", "Enter at most 100 more than the minimum."
  - The console's `View capacity during replacements based on your desired capacity` is left out.
- `Additional capacity settings` are left out. The `Additional settings` (scale-in protection, group metrics) are on the group's detail page.

### Step 5: Add notifications - optional (convention)

- Description "Send notifications to SNS topics whenever Amazon EC2 Auto Scaling launches or terminates the EC2 instances in your Auto Scaling group."
- Button `Add notification`; each click adds a container `Notification <n>` with `Remove`:
  - `SNS topic`: select of the existing topics, placeholder `Select an SNS topic`, refresh button (aria `Refresh SNS topics`), link `Create a topic` (opens Create topic of Amazon SNS). Errors "Choose an SNS topic.", "The group already has a notification for this topic."
  - `Event types`: "Notify subscribers whenever instances", checkboxes `Launch`, `Terminate`, `Fail to launch`, `Fail to terminate`, all checked. Error "Choose at least one event type."

### Step 6: Add tags - optional (convention)

- Description "Add tags to help you search, filter, and track your Auto Scaling group across AWS. You can also choose to automatically add these tags to instances when they are launched."
- Container `Tags (n)`: rows `Key`, `Value - optional` and checkbox `Tag new instances` (checked for a new row; sent as PropagateAtLaunch); buttons `Add tag` and `Remove`; "You can add up to <n> more tags." Errors from the shared tag validation ("Enter a tag key.", "Tag keys must be unique.").

### Step 7: Review (convention)

- One container per step, `Step 1: Choose launch template or configuration` to `Step 6: Add tags`, each with `Edit` (goes back to that step), listing the chosen values.
- `Create Auto Scaling group`: CreateAutoScalingGroup with LaunchTemplate {Id, Version `$Default` / `$Latest` / n}, VPCZoneIdentifier, TargetGroupARNs, HealthCheckType, HealthCheckGracePeriod, Min/Max/DesiredCapacity, InstanceMaintenancePolicy and Tags; then PutScalingPolicy for a target tracking policy and PutNotificationConfiguration per topic. When one of these is refused, Playground deletes the new group again. Flash `Successfully created Auto Scaling group <name>.` and back to the list. A failure stays on the review step with a red flash.

## Auto Scaling group detail (`/ec2/auto-scaling-groups/:name`, convention)

- Header h1 `<group name>` + Info, buttons refresh (aria "Refresh Auto Scaling group") and `Delete` (the Delete dialog above). Not found: `Auto Scaling group not found`, "The Auto Scaling group <name> does not exist.", `Go to Auto Scaling groups`.
- Tabs `Details`, `Activity`, `Automatic scaling`, `Instance management`, `Instance refresh`, `Monitoring`, `Tags`.
- The page polls every second while the group is updating its capacity.

### Details

Every container has an `Edit` button (aria `Edit <container in lower case>`) that opens a dialog with `Cancel` / `Update`. Flash `Successfully updated Auto Scaling group <name>.` A save sends only what the user changed since the dialog opened, so it undoes nothing that changed elsewhere; subnets, target groups and suspended processes go as added and removed ones. The dialogs for the group size, notifications, lifecycle hooks, the warm pool and scheduled actions work in the same way. When a save fails, the dialog stays open and shows the error inside, below its fields (convention). Two equal success messages do not stack. Creating a notification for a topic that got one meanwhile, or a second warm pool, fails with `AlreadyExistsFault`.

- `Edit launch template`: the launch template and version fields of wizard step 1. In a group with a mixed instances policy only the template of the policy changes, and the dialog says so: "This group uses a mixed instances policy. Only the launch template in the policy changes. The instance types, weights and purchase options stay as they are." `Update` without a change closes the dialog and sends nothing.
- `Edit network`: `Availability Zones and subnets` of the group's VPC. A group with Availability Zones only gets a note, "This group has Availability Zones but no subnets of its own. Its instances start in the default subnets of the default VPC.", and these subnets are chosen at first: subnets replace the zones of a group, so a zone would be lost otherwise. `Edit load balancing` has the same note. `Edit load balancing`: `Existing load balancer target groups` of the same VPC. `Edit health checks`: the health check fields of wizard step 3.
- `Edit instance maintenance policy` (built without a capture): the fields of wizard step 4. The two percentages count together, so the save is refused when the policy changed elsewhere since the dialog opened: "The instance maintenance policy of <name> changed since you opened this page. Nothing was saved. Open the page again to see the current state." `Update` without a change closes the dialog and sends nothing.
- `Edit advanced configurations`: `Termination policies` ("The policies apply in the order in which you choose them."; `Default`, `Allocation strategy`, `Oldest launch template`, `Oldest launch configuration`, `Closest to next instance hour`, `Newest instance`, `Oldest instance`; a Lambda function that another tool set shows its ARN and stays), `Suspended processes` + Info ("A suspended process does not run until you remove it here."; the nine processes with what each does), `Maximum instance lifetime - optional` (days, 1 to 365, empty for none; a lifetime that is no whole number of days shows decimals and stays until the user types another one), `Default cooldown`, checkbox `Turn on the default instance warmup` with `Default instance warmup`, checkboxes `Turn on Capacity Rebalancing` and `Enable instance scale-in protection`, `Deletion protection` (`None`, `Prevent force deletion`, `Prevent all deletion`).

- `Group details` with `Edit` (Edit group size): `Auto Scaling group name`, `Desired capacity`, `Minimum capacity`, `Maximum capacity`, `Status`, `Date created`, `Amazon Resource Name (ARN)` (copyable).
- `Launch template`: `Launch template` (name link to the launch template, with its ID), `Version`, `Description`, `AMI ID`, `Instance type`, `Key pair name`, `Security group IDs`, `Request Spot Instances`, `Date created`. A group without a template shows `-`. For a group with a mixed instances policy, `Mixed instances policy` follows with `Instance types`, `On-Demand base capacity`, `On-Demand percentage above base` and `Spot allocation strategy`.
- `Network`: `Availability Zones`, `Subnet ID` (one per line).
- `Load balancing`: `Load balancer target groups` (names, links to the target group), `Classic Load Balancers` (`-`).
- `Health checks`: `Health check type` (`EC2`, `EC2, ELB`), `Health check grace period` (`300 seconds`).
- `Instance maintenance policy` (built without a capture): `Replacement behavior` (the tile of the wizard, told from the percentages: a minimum of 100 is `Launch before terminating`, otherwise a maximum of 100 is `Terminate and launch`), `Minimum healthy percentage`, `Maximum healthy percentage` (`90%`, or `-`).
- `Advanced configurations`: `Default cooldown` (`300 seconds`), `Termination policies`, `Suspended processes`, `Maximum instance lifetime`, `Default instance warmup`, `Capacity rebalance` (`On` / `Off`), `Instance scale-in protection` (`On` / `Off`), `Deletion protection`.

### Activity

- Table `Activity notifications (n)`: `Send to` (the topic's name, a link to the topic), `On instance action` (`Launch, Terminate`). `Actions` (`Edit`, `Delete`) and `Create notification`, with the fields of wizard step 5 in a dialog; an edit keeps the topic. A `Test notification` that another tool set has no checkbox, but the dialog names it and keeps it. Empty: `No notifications` / "This Auto Scaling group sends no notifications."
- Table `Activity history (n)`: `Status` (Successful, Failed, Cancelled, In progress, with status icons), `Description`, `Cause`, `Start time`, `End time` (DescribeScalingActivities, newest first). Empty: `No activities` / "There are no activities for this Auto Scaling group."

### Automatic scaling

- `Dynamic scaling policies (n)` with `Create dynamic scaling policy`. One container per policy (DescribePolicies) with `Policy type` (`Target tracking scaling`, `Step scaling`, `Simple scaling`), `Enabled or disabled?`, and:
  - `Execute policy when`: "As required to maintain Average CPU utilization at 50", or the link to the alarm with "breaches the alarm threshold: CPUUtilization > 70".
  - `Take the action`: "Add or remove capacity units as required", "Remove 2 capacity units", "Set to 3 capacity units", "Add 20 percent of group", or one line per step ("Add 1 capacity units when 70 <= CPUUtilization < 85").
  - `Instances need` ("300 seconds to warm up before including in metric"), or for simple scaling `And then wait` ("300 seconds before allowing another scaling activity").
  - Target tracking only: `Scale in` (`Enabled` / `Disabled`), `CloudWatch alarms` (links).
  - Empty: `No dynamic scaling policies` / "This Auto Scaling group has no dynamic scaling policies."
- `Actions` of a policy (aria `Actions for <policy>`): `Edit`, `Enable` or `Disable`, `Execute`, `Delete`. A target tracking policy and a disabled policy cannot be executed.
- `Execute policy` dialog: a step scaling policy asks for `Metric value` and `Breach threshold` (the alarm's threshold), which pick the step. Flash `Successfully executed scaling policy <name>.`
- `Predictive scaling policies (n)` with `Create predictive scaling policy`, "The emulator makes the forecasts, but it never scales the group from them." One container per policy with `Scale based on forecast` (`On`, `Off, forecast only`), `Metrics` (`Custom metrics` for a policy without a predefined metric pair), `Target utilization`, `Pre-launch instances`, `Maximum capacity` ("Keep to the maximum capacity of the group", "Up to 10 percent above the forecast capacity"). Empty: `No predictive scaling policies` / "This Auto Scaling group has no predictive scaling policies."
  - `Actions` (aria `Actions for <policy>`): `Edit` (off for custom metrics), `Delete`.
  - `Forecast for the next 48 hours` (expandable, loads when opened): the graphs `Load forecast` and `Capacity forecast`. Empty: `No forecast yet` / "A forecast needs 24 hours of metric data. The emulator loses its metrics when it restarts."
- Table `Scheduled actions (n)`: `Name`, `Start time`, `End time`, `Recurrence` (cron expression or `Once`), `Time zone`, `Desired capacity`, `Min`, `Max`. `Actions` (`Edit`, `Delete`) and `Create scheduled action`. Empty: `No scheduled actions` / "This Auto Scaling group has no scheduled actions."
- `Create scheduled action` / `Edit scheduled action` dialog: `Name` (fixed in an edit); `Desired capacity`, `Min`, `Max` ("Provide at least one value. The group keeps the values you leave empty."); `Recurrence` (`Once`, `Every 5 minutes`, `Every 30 minutes`, `Every hour`, `Every day`, `Every week`, `Cron` with `Cron expression`, whose error names the wrong field: ""99" is not a valid minute. Use 0-59."); `Time zone` (the browser's at first); `Start time` (required for `Once`, in the future); `End time - optional` (not for `Once`). Times are in the chosen time zone.

### Create dynamic scaling policy (`/ec2/auto-scaling-groups/:name/scaling-policies/create`, convention)

- h1 `Create dynamic scaling policy`, breadcrumbs `Auto Scaling groups > <name> > Create dynamic scaling policy`. Container `Dynamic scaling policy`: `Policy type`, then the fields of the type. Buttons `Cancel` / `Create`. Flash `Successfully created scaling policy <name>.` and back to the group.
- `Target tracking scaling`: the target tracking fields of step 4. The `Target group` choices are the group's own target groups.
- `Step scaling` and `Simple scaling`: `Scaling policy name`; `CloudWatch alarm` ("Choose an alarm that can scale capacity whenever its state changes to In alarm.", refresh, link `Create a CloudWatch alarm`); `Take the action` (`Add`, `Remove`, `Set to`; `capacity units` or `percent of group`, with `Minimum change - optional`).
  - Simple: the amount beside the action, `And then wait` (seconds).
  - Step: one row per step, "<amount> when <lower> <= <metric> < <upper>" with values of the metric. The first step starts at the alarm's threshold and each step starts where the one before it ends, so there are no gaps. `Add step` (up to 20), `Instance warmup`.
- `Edit dynamic scaling policy` (`.../scaling-policies/:policyName/edit`): the same form with a fixed type and name, and `Update`. A policy with a customized metric cannot be edited, and neither can one whose steps add and remove capacity, because the form has one action for all steps: the page says "This policy can't be edited here" with the reason and a link to the group. Another alarm moves the steps with its threshold; an alarm that fires on the other side turns them around, so no step is lost. When more alarms run the policy, the form names them ("Other alarms also run this policy: <names>. An edit leaves them as they are."); a new alarm takes the place of the one in the form only. An edit that stops halfway is undone. The times can stay empty. A policy that no alarm runs, for example after its alarm was deleted, can be saved without one: its steps are not shown then, because they start at the threshold ("Choose a CloudWatch alarm to change the steps: they start at its threshold. Without one, their bounds and amounts stay as they are.").

### Create predictive scaling policy (`/ec2/auto-scaling-groups/:name/predictive-scaling-policies/create`, convention)

- h1 `Create predictive scaling policy`. Buttons `Cancel` / `Create`. Flash `Successfully created scaling policy <name>.` and back to the group.
- `Policy details`: `Policy name`; toggle `Scale based on forecast` (off at first), "With this off, the policy only makes forecasts. The emulator saves this setting, but it never scales the group from a forecast."
- `Metrics and target utilization`: `Metrics` (`CPU utilization`, `Network in (bytes)`, `Network out (bytes)`, `Application Load Balancer request count` with `Target group`), `Target utilization` (40 at first).
- `Capacity`: `Pre-launch instances` (0-3600 seconds, 300 at first); checkbox `Increase the maximum capacity when the forecast is close to it or above it`, and with it `Buffer above the forecast capacity` (0-100 percent, 10 at first).
- `Edit predictive scaling policy` (`.../predictive-scaling-policies/:policyName/edit`): the same form with a fixed name, and `Update`.
- Left out: custom metrics, and separate load and scaling metrics.

### Instance management

- Table `Instances (n)` with multiple selection: `Instance ID` (link to the instance), `Lifecycle`, `Instance state` (Playground: the EC2 state from DescribeInstances, with the EC2 state icons), `Instance type`, `Launch template/configuration`, `Availability Zone`, `Health status`, `Protected from` (`Scale-in` or `-`). Empty: `No instances` / "This Auto Scaling group has no instances."
- `Actions` for the selected instances (up to 20 for the first three):
  - `Detach` and `Set to Standby` (all InService): a dialog with the checkbox `Launch new instances to replace them`. Without it "The desired capacity goes down by <n>." Instances in standby do not count: when only those are detached, there is no checkbox and the capacity stays as it is.
  - `Set to InService` (all Standby), `Set scale-in protection`, `Remove scale-in protection`: at once, with a flash that names the instances.
- `Attach instances`: dialog with `Instances`, the running instances in the group's Availability Zones that no Auto Scaling group has. Errors "Choose at least one instance.", "The group has room for <n> instances. Raise its max desired capacity first." A chosen instance that is gone meanwhile stays in the field with its ID until the user removes it. Flash `Successfully attached <n> instance(s) to Auto Scaling group <name>.`
- Table `Lifecycle hooks (n)`: `Name`, `Lifecycle transition` (`Instance launch`, `Instance terminate`), `Default result`, `Heartbeat timeout`, `Notification metadata`. `Actions` (`Edit`, `Delete`) and `Create lifecycle hook`. Dialog fields `Lifecycle hook name` (letters A-Z and a-z, digits, `-`, `_` and `/`), `Lifecycle transition`, `Heartbeat timeout` (30 to 7200 seconds, 3600 at first), `Default result` (`ABANDON`, `CONTINUE`), `Notification metadata - optional`. Empty: `No lifecycle hooks` / "This Auto Scaling group has no lifecycle hooks." The notification target of a hook is left out: the console does not offer it either.
- Container `Warm pool`: `Create warm pool`, or the settings with `Edit` and `Delete` and the table `Warm pool instances (n)` (`Instance ID`, `Lifecycle`, `Instance type`, `Availability Zone`). Dialog fields `Warm pool instance state` (`Stopped`, `Running`, `Hibernated`), `Minimum warm pool size`, `Maximum prepared capacity - optional` (empty: the group's max desired capacity), checkbox `Reuse on scale in: return instances to the warm pool`. Empty: `No warm pool` / "A warm pool keeps instances prepared, so a scale out is faster."

### Instance refresh

- Table `Instance refreshes (n)`: `Instance refresh ID`, `Status`, `Complete` (percent), `Instances to update`, `Status reason`, `Start time`, `End time`. It polls every second during a refresh. Empty: `No instance refreshes` / "An instance refresh replaces the instances of the group in steps."
- `Actions`: `Cancel`, `Roll back` (needs a refresh to another launch template, and a group that uses a numbered version). Both apply to the refresh in progress.
- `Start instance refresh` (one at a time): `Minimum healthy percentage` and `Maximum healthy percentage` (those of the instance maintenance policy, or 90 and 100), `Instance warmup - optional`, `Enable skip matching`, `Update launch template` with the launch template fields of wizard step 1, and with it `Enable auto rollback`. Checkpoints and the other preferences are left out.

### Monitoring

- Container `Auto Scaling group metrics` with the time range buttons, a refresh button (aria `Refresh metrics`) and `Enable` or `Disable` (EnableMetricsCollection, DisableMetricsCollection). Description "Group metrics collection is on: CloudWatch gets the size of the group every minute." or "Group metrics collection is off."
- Graphs of the AWS/AutoScaling metrics: `Minimum group size (count)`, `Maximum group size (count)`, `Desired capacity (count)`, `In service instances (count)`, `Pending instances (count)`, `Standby instances (count)`, `Terminating instances (count)`, `Total instances (count)`. Before the first data: `No group metrics` / "Enable group metrics collection to see graphs of the group's size."
- The Amazon EC2 metrics of the group are left out; each instance has them on its own page.

### Tags

- Table `Tags (n)`: `Key`, `Value`, `Tag new instances` (`Yes` / `No`), "A new tag reaches only the instances that the group launches from now on." `Edit` opens the dialog `Edit tags` with the tag fields of wizard step 6 (CreateOrUpdateTags, DeleteTags).

## Emulator behaviour

- **Timing:** a new group lists its instances as `Pending` at once and `InService` about 650 ms later. Scale-out is the same; scale-in marks instances `Terminating` in the same call and drops them about 850 ms later.
- **Scale-in really terminates instances** and deletes their root volumes, and also a Multi-Attach volume that another instance still uses. Auto Scaling chooses the instance, so Playground cannot keep that volume. The same goes for an instance refresh and a smaller warm pool. ForceDelete terminates every instance of the group, which is gone from DescribeAutoScalingGroups at once. Without ForceDelete, a group with instances answers `ResourceInUseFault`; Playground always sends ForceDelete.
- **Instances terminated outside the group are replaced** within a few seconds: the group marks them `Unhealthy` and launches new ones.
- **Availability Zones:** t3.micro launches in us-east-1a and us-east-1b. The wizard does not filter subnets by instance type offerings.
- **Launched instances** get the propagated tags and `aws:autoscaling:groupName`, the template's settings and the subnet's VPC default security group when the template names none.
- **Target groups:** the group's instances are registered in its target groups; DescribeLoadBalancerTargetGroups reports `InService`.
- **Default instance warmup and maximum instance lifetime** read back as -1 and 0 after they are turned off; Playground shows `-`.
- **Notifications** reach the topic for real (a test message, launches, terminations). The emulator accepts a topic that does not exist, so Playground reads the topic first.
- **Target tracking creates two CloudWatch alarms**, which go away with the policy. For step and simple scaling the alarm must exist: Playground adds the policy to the alarm's actions, and takes it out when the policy is deleted.
- **Predictive scaling** forecasts for real: each hour gets the mean load of that hour of the day in the CloudWatch data. With less than 24 hours of data every value is `NaN`. The capacity is the load divided by the target value, inside the group's limits. `ForecastAndScale` is saved, but nothing scales the group. The AWS namespaces take no data from outside, so only a policy with custom metrics can have a forecast at once.
- **Predictive policies are hardly checked:** a target value of 0, a request count without its target group and more than 3600 seconds of lead time are accepted, so Playground refuses them. One policy takes one metric specification.
- **PutScheduledUpdateGroupAction** clears what a call leaves out, so an edit sends the current settings along with the changed ones. PutLifecycleHook and PutWarmPool keep what is left out.
- **PutScalingPolicy** replaces a policy of the same name and enables it again, so Playground refuses a taken name. An edit sends the current settings along with the changed ones. A time that is not set stays unset: the policy then uses the one of the group.
- **An alarm on a metric math expression** lists empty dimensions, and PutMetricAlarm refuses them next to `Metrics`, so Playground leaves them out when it links a policy.
- **Scheduled actions run for real.** An action that runs once leaves the list afterwards. A recurring one reports its next run as the start time. Two actions of a group cannot start at the same time (`AlreadyExistsFault`), and a start in the past is refused.
- **Lifecycle hooks hold the instance for real** (`Pending:Wait`, `Terminating:Wait`) until the timeout ends or a program calls CompleteLifecycleAction. PutLifecycleHook keeps the metadata when it is left out and refuses an empty text, so metadata cannot be removed.
- **Warm pools** launch and stop their instances within a few seconds. Playground deletes a pool with ForceDelete; it is gone about 3 seconds later. A Multi-Attach volume that an instance outside the pool still uses is kept.
- **Instance refresh** replaces instances in steps, about 20 seconds for two instances at 50 percent. RollbackInstanceRefresh answers `IrreversibleInstanceRefreshFault` when the group uses `$Default` or `$Latest`. Auto rollback without a new launch template is refused.
- **Instance maintenance policy:** an instance refresh without percentages of its own follows it: with 100 and 150 a new instance is in service before an old one ends. Percentages in the refresh win over the policy. The replacement of an unhealthy instance ignores it: the new instance launches while the old one terminates. Other updates of the group keep the policy. -1 for both percentages removes it, and a read then answers -1 for both. The emulator refuses percentages that are more than 100 apart and accepts a maximum below 100, which the API refuses.
- **Attaching an instance** raises the desired capacity. Standby and detach lower it unless the instance is replaced. An instance in standby no longer counts in it, so detaching one with ShouldDecrementDesiredCapacity lowers it a second time and terminates another instance. Playground never sends that.
- **Group metrics** have data within a few seconds after collection is turned on.
- **Deletion protection** is enforced.
- **Large numbers:** a time or a size above 2147483647 answers `MalformedInput` with the text "Unknown". The API reference names no maximum, so the fields have none, and Playground says "Auto Scaling could not read one of the values. If you entered a very large number, enter a smaller one."
- **Validation:** min greater than max, desired outside min-max, and no subnet are refused with `ValidationError`; an unknown launch template ID is accepted. A duplicate name answers `AlreadyExistsFault`, UpdateAutoScalingGroup of a missing group `ValidationError` "AutoScalingGroup name not found". DescribeAutoScalingGroups of a missing name returns an empty list, which Playground answers with 404.
- **Mixed instances policy:** a group that is sent a launch template loses its policy, and a policy that is sent replaces the old one as a whole. So the API reads the policy, changes its template and sends it all back. A read answers the ID and the name of a template, a write takes only one of them. An instance refresh to a launch template leaves the group with the template and the old policy side by side, so the refresh gets the changed policy too.
- **CreateLaunchConfiguration** is refused (`UnsupportedOperation`): groups take launch templates only. The instance maintenance policy is stored and read back; Playground does not show it.
