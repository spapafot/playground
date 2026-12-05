# EC2 load balancing screen specs

Load balancers (Application, Network, Gateway and Classic), target groups and trust stores, under the EC2 side navigation's "Load Balancing" section. Auto Scaling groups have their own builder and spec section. Shared EC2 chrome, routes and captures: `docs/screens/ec2.md`.

Extracted on 2026-11-15 from these saved console pages of 2026-11-14. The content of every load balancing capture sits in the `srcdoc` of `iframe#elb_polaris-frame` (not `compute-react-frame`). Labels are verbatim from the real console. Text marked "(convention)" was not in the captures and comes from console conventions or the ELB APIs, so it is not verbatim.

- Load balancers (7:23:22, empty list)
- Compare and select load balancer (7:23:36)
- Create application load balancer (7:23:46), Create network load balancer (7:24:03), Create gateway load balancer (7:24:13), Create classic load balancer (7:24:25)
- Target groups (7:24:36, empty list)
- Step 1 Create target group (7:24:44)
- Create trust store (7:25:24)

Not captured (built from console conventions):

- Every populated list: the cell formats of State, Availability Zones, Security groups, Date created and Load balancer.
- Every detail page: load balancer (all four types), target group, trust store, with their tabs.
- The type chooser's diagrams, the Actions menus opened, every modal (delete, edit security groups, edit attributes, manage tags, add listener, add rule, register targets, edit health checks, update CA bundle).
- Create target group steps 2 "Register targets" and 3 "Review and create".
- The subnet select that appears under a checked Availability Zone, the "Add instances" picker of the Classic form, flash texts and not-found states.

Capture limitations, not features: the captures show account values (account ID, VPC and security group IDs); none are copied.

## Load balancers list (`/ec2/load-balancers`, captured empty)

- Full-page table, h1 "Load balancers" with the counter "(n)" or "(selected/total)". Multi selection; the selection checkbox header is "Load balancers selected".
- Actions, in order: refresh icon button (aria-label "Refresh Load balancers"), "Actions" (aria-label "Actions for load balancers"), primary "Create load balancer". The console's primary is a split button ("Create load balancer options"); Playground's is a plain button that opens the type chooser (convention).
- Actions menu, verbatim from the captured row menu, in order: Edit IP address type, Edit subnets, Manage instances, Edit health check settings, Manage listeners, Edit security groups, Edit load balancer attributes, Manage tags, Delete load balancer. Playground builds, for exactly one selected load balancer: "Edit security groups" (Application, Network created with security groups, Classic), "Edit load balancer attributes", "Manage tags" (not Classic, see "Emulator behaviour") and "Delete load balancer". The other items are left out: the IP address type cannot change (only IPv4 works), and listeners, instances and health checks are edited on the detail page.
- Property filter, placeholder "Filter load balancers", aria-label "Filter load balancers by property or value".
- Columns in order: Name | State | Type | Scheme | IP address type | VPC ID | Availability Zones | Security groups | DNS name | ARN | Date created.
  - Name: link to the detail page; Classic links add `?type=classic`.
  - State (convention): status indicator "Active", "Provisioning", "Active impaired", "Failed"; Classic load balancers have no state, "-".
  - Type: the API value, "application", "network", "gateway", "classic".
  - Scheme: "internet-facing" or "internal". IP address type: "ipv4" (Classic "-").
  - Availability Zones (convention): "2 Availability Zones". Security groups (convention): the group IDs, "-" for none.
  - DNS name: plain text with a copy button, never a link (see "Emulator behaviour"). ARN: text with a copy button; Classic "-".
  - Date created (convention): the EC2 list format "2026/11/14 19:57 GMT+2".
- Empty state, verbatim: bold "No load balancers", "You don’t have any load balancers in us-east-1", button "Create load balancer".
- Split panel: header "0 load balancers selected" when nothing is selected (verbatim), the name for one, "n load balancers selected" for several (convention). One selection shows the detail page's tabs.
- Delete (convention): modal "Delete load balancer", text "Are you sure you want to delete the load balancer `<name>`? Deleting it also deletes its listeners. You can't undo this action.", field `To confirm deletion, type "confirm" in the field.`, buttons "Cancel", "Delete". Flash "Successfully deleted load balancer `<name>`".

## Compare and select load balancer type (`/ec2/load-balancers/create`, captured)

- h1 "Compare and select load balancer type", description "A complete feature-by-feature comparison along with detailed highlights is also available." ("Learn more" is left out).
- Container h2 "Load balancer types": three columns, each an h3 with Info, the description and a "Create" button (aria-labels "Create Application Load Balancer", "Create Network Load Balancer", "Create Gateway Load Balancer"):
  - "Application Load Balancer": "Choose an Application Load Balancer when you need a flexible feature set for your applications with HTTP and HTTPS traffic. Operating at the request level, Application Load Balancers provide advanced routing and visibility features targeted at application architectures, including microservices and containers."
  - "Network Load Balancer": "Choose a Network Load Balancer when you need ultra-high performance, TLS offloading at scale, centralized certificate deployment, support for UDP, and static IP addresses for your applications. Operating at the connection level, Network Load Balancers are capable of handling millions of requests per second securely while maintaining ultra-low latencies."
  - "Gateway Load Balancer": "Choose a Gateway Load Balancer when you need to deploy and manage a fleet of third-party virtual appliances that support GENEVE. These appliances enable you to improve security, compliance, and policy controls."
- Expandable section "Classic Load Balancer - previous generation" (collapsed): h3 "Classic Load Balancer" with Info, "Classic Load Balancers are the previous generation of load balancers from ELB. We recommend that you migrate to a current generation load balancer.", "Create" (aria-label "Create Classic Load Balancer"). The "Migrate your Classic Load Balancer" link and the diagrams are left out.

## Create forms (shared parts)

All four forms are one page each (not wizards), with the side navigation closed. The browser title is the lower-case one of the capture ("Create application load balancer"), the last breadcrumb repeats the h1 ("Create Application Load Balancer"); the type chooser's breadcrumb is "Compare and select load balancer type". Footer: "Cancel", primary "Create load balancer". "Preview code" and the "Creation workflow and status" / "Server-side tasks and status" containers are left out. On success Playground opens the new load balancer's detail page with the flash "Successfully created load balancer: `<name>`" (convention).

- Intro: h1 with Info and the captured paragraph, then a collapsed container-style expandable section "How ... Load Balancers work" with the captured numbered steps.
- **Basic configuration** (h2):
  - "Load balancer name". Description "Name must be unique within your AWS account and can't be changed after the load balancer is created." Constraint "Accepts: a-z, A-Z, 0-9, and hyphen (-). Can't begin or end with hyphen. 1-32 total characters; Count: n/32". Errors (convention): "Enter a load balancer name.", "Use only a-z, A-Z, 0-9 and hyphens, and don't begin or end with a hyphen.", "A load balancer with this name already exists." (409).
  - "Scheme" with Info, description "Scheme can't be changed after the load balancer is created." Tiles "Internet-facing" (bullets "Serves internet-facing traffic.", "Has public IP addresses.", "DNS name resolves to public IPs.", "Requires a public subnet.") and "Internal" (bullets "Serves internal traffic.", "Has private IP addresses.", "DNS name resolves to private IPs."; the ALB adds "Compatible with the IPv4 and Dualstack IP address types."). Not on the Gateway form.
  - "Load balancer IP address type" with Info and the captured description; radio "IPv4" - "Includes only IPv4 addresses." The captured "Dualstack" and "Dualstack without public IPv4" are left out: the emulator's default subnets have no IPv6 CIDR, so they are refused. Not on the Classic form.
- **Network mapping** (h2 with Info), description "The load balancer routes traffic to targets in the selected subnets, and in accordance with your IP address settings." (Classic: "... your network settings.").
  - "VPC" with Info and the form's captured description (`VpcSelect`, the default VPC preselected). "Create VPC" and "IP pools" are left out.
  - "Availability Zones and subnets" with Info and the captured description. While the VPC and its subnets load, "Loading Availability Zones" (convention). One checkbox per zone, bold label "<zone> (<zone ID>)" as captured ("us-east-1a (use1-az1)"), disabled with "No subnets in this zone" (convention) when the VPC has none there; a checked zone shows a "Subnet" select of the VPC's subnets in that zone (convention), with the first one chosen. Minimum zones: Application 2 ("Select at least two Availability Zones and a subnet for each zone."), Network, Gateway and Classic 1. Errors (convention): "Select at least two Availability Zones.", "Select at least one Availability Zone.", "Choose a subnet."
- **Security groups** (h2 with Info) and the form's captured description: field "Security groups" (Network: "Security groups - recommended" and the captured long description) with `SecurityGroupMultiselect` (placeholder "Select security groups"; the console's is "Select up to 16 security groups"), the VPC's `default` group preselected, and a "Create security group" link that opens the Security Groups form in a new tab. Application and Classic need at least one group (convention error "Select at least one security group."); Network may have none. Not on the Gateway form.
- **Listeners and routing** (h2 with Info), description "A listener is a process that checks for connection requests using the port and protocol you configure. The rules that you define for a listener determine how the load balancer routes requests to its registered targets." One container per listener titled "Listener `<protocol>:<port>`" with "Remove" (aria-label "Remove listener `<protocol>:<port>` on row `<n>`", disabled for the only listener), then "Add listener" and "You can add up to `<n>` more listeners." (Application and Network: 50 listeners; Classic: 100).
- **Load balancer tags - optional** (h2), description "Consider adding tags to your load balancer. Tags enable you to categorize your AWS resources so you can more easily manage them. The 'Key' is required, but 'Value' is optional. For example, you can have Key = production-webserver, or Key = webserver, and Value = production." Empty "No tags associated with this load balancer.", "Add new tag", "You can add up to `<n>` tags."
- **Summary** (h2), description "Review and confirm your configurations." One column per section with the captured lines: "Basic configuration" ("Name: -", "Scheme: Internet-facing", "IP address type: IPv4"), "Network mapping" ("VPC: <vpc>", "Availability Zones and subnets: -" or one line per zone), "Security groups" (the group names and IDs), "Listeners and routing" ("HTTP:80 | Forward to target group" or the target group name), "Tags" ("-" or "key: value" lines), "Attributes" ("Certain default attributes will be applied to your load balancer. You can view and edit them after creating the load balancer."). The per-section "Edit" buttons and "Estimate cost" are left out.

### Create Application Load Balancer (`/ec2/load-balancers/create/application`)

- Intro: "The Application Load Balancer distributes incoming HTTP and HTTPS traffic across multiple targets such as Amazon EC2 instances, microservices, and containers, based on request attributes. When the load balancer receives a connection request, it evaluates the listener rules in priority order to determine which rule to apply, and if applicable, it selects a target from the target group for the rule action."
- Listener fields: "Protocol" select "HTTP" (HTTPS is left out: there are no certificates), "Port" (constraint "1-65535", default 80). "Default action" with Info, description "The default action is used if no other rules apply. Choose the default action for traffic on this listener." "Routing action" tiles: only "Forward to target groups" (the captured "Redirect to URL" and "Return fixed response" are left out). "Forward to target group" with Info, description "Choose a target group and specify routing weight or create target group." and the field "Target group" (select "Select a target group", refresh button "Refresh Target groups"; HTTP and HTTPS target groups of the VPC plus Lambda target groups). Errors (convention): "Choose a target group.", "Enter a port from 1 to 65535.", "Each listener needs its own port."
- Left out: "Weight" / "Percent" / "Add target group" (one target group per listener), "Target group stickiness", "Listener tags - optional", "Optimize with service integrations" (CloudFront + WAF, WAF, Global Accelerator).

### Create Network Load Balancer (`/ec2/load-balancers/create/network`)

- Intro: "The Network Load Balancer distributes incoming TCP and UDP traffic across multiple targets such as Amazon EC2 instances, microservices, and containers. When the load balancer receives a connection request, it selects a target based on the protocol and port that are specified in the listener configuration, and the routing rule specified as the default action."
- Listener fields: "Protocol" select TCP (default), UDP, TCP_UDP (TLS is left out: no certificates), "Port", then "Forward to target group" with Info and "Target group" (target groups with the same protocol in the VPC). Left out as for the Application form, plus "Optimize with service integrations" (Global Accelerator).

### Create Gateway Load Balancer (`/ec2/load-balancers/create/gateway`)

- Intro: "When you create a Gateway Load Balancer, you can deploy, scale, and manage third-party virtual appliances that support GENEVE (RFC 8926) such as firewalls and other security systems in the cloud. Gateway Load Balancers use Gateway Load Balancer endpoints to securely exchange traffic across VPC boundaries. Traffic to and from a Gateway Load Balancer endpoint is configured using route tables."
- Sections: Basic configuration (name and IP address type), Network mapping, "IP listener routing" (h2 with Info, description "The IP listener for your Gateway Load Balancer checks for connection requests and forwards them to the specified target group. For successful delivery, ensure that your route table has an entry to your Gateway Load Balancer endpoint through the Amazon VPC console."), Load balancer tags, Summary.
- "Default action" with Info, description "Only target groups with GENEVE protocol are available for use with Gateway Load Balancers.": a disabled "Forward to" select, then "Select a target group" (GENEVE target groups of the VPC), the refresh button and "Create target group". Summary "IP listener routing": "All IP packets across all ports", "Forward to target group", "Target group: <name or ->". "Listener tags - optional" is left out.

### Create Classic Load Balancer (`/ec2/load-balancers/create/classic`)

- Intro: "The Classic Load Balancer distributes incoming application traffic across multiple EC2 instance targets in multiple Availability Zones. This increases the fault tolerance of your applications. Elastic Load Balancing detects unhealthy instances and routes traffic only to healthy instances."
- Listener fields: "Listener protocol" and "Instance protocol" (HTTP, TCP; HTTPS and SSL are left out: no certificates), "Listener port", "Instance port" (default 80). Container title "Listener HTTP:80", subtitle "Instance HTTP:80".
- "Health checks" (h2 with Info, description "Your load balancer automatically performs health checks to test the availability of all registered instances. Traffic is only routed to healthy instances, which is determined on their response to the health check."): group "Ping target" ("The health check ping is sent using the protocol and port you specify. If using HTTP/HTTPS protocol, you must also provide the destination path.") with "Ping protocol" (HTTP, HTTPS, TCP, SSL), "Ping port" (80), "Ping path" ("/index.html", HTTP and HTTPS only). Expandable "Advanced health check settings" with "Restore defaults": "Response timeout" ("Time to wait for EC2 instances to respond to health checks.", "seconds", "2-60 seconds. Must be less than the health check interval.", default 2 as captured), "Interval" ("Amount of time between health checks sent to EC2 instances.", "5-300 seconds. Must be greater than the health check response timeout.", default 5), "Unhealthy threshold" select 2-10 (default 2, "Number of consecutive health check failures before declaring an EC2 instance unhealthy."), "Healthy threshold" select 2-10 (default 10, "Number of consecutive health check successes before declaring an EC2 instance healthy.").
- "Instances (n)" (h2) with "Remove" and "Add instances", description "You can add instances to register as targets of the load balancer. Alternatively, after your load balancer is created, you can add it to an Amazon EC2 Auto Scaling group to ensure you maintain the correct number of instances to handle the load for your application. For maximum fault tolerance, we recommend maintaining approximately equivalent numbers of instances in each Availability Zone." Columns Instance ID, Name, State, Security groups, Zone, Public IPv4 address, Subnet ID, Launch time; empty "No instances added". "Add instances" opens a modal "Add instances" (convention) with the VPC's running and stopped instances, multi selection, "Cancel" / "Confirm".
- "Attributes" (h2), description "Creating your load balancer using the console gives you the opportunity specify additional features at launch. You can also find and adjust these settings in the load balancer’s “Attributes” section after your load balancer is created.": checkbox "Enable cross-zone load balancing" (on) with the captured description, checkbox "Enable connection draining" (on) with its description, "Timeout (draining interval)" ("seconds", "Valid values: 1-3600 (integers only)", default 300).
- Summary adds "Health checks" ("HTTP:80/index.html", "Timeout: 2 seconds", "Interval: 5 seconds", "Unhealthy threshold: 2", "Healthy threshold: 10"), "Instances" ("No instances added yet" or the IDs) and "Attributes" ("Cross-zone load balancing: On", "Connection draining: On", "Connection draining timeout: 300 seconds").

## Load balancer details (`/ec2/load-balancers/:name`, `?type=classic`; convention)

- h1 the name. Actions: refresh, "Actions" with the list's items for this load balancer.
- "Details" container (key-value pairs, 3 columns): Load balancer type ("Application", "Network", "Gateway", "Classic"), Status, Scheme, Load balancer IP address type, VPC, Availability Zones (one line per zone: "<subnet> <zone>"), Hosted zone, Date created (the EC2 detail format), Load balancer ARN (copy; not Classic), DNS name (copy, plain text).
- Tabs for Application, Network and Gateway: "Listeners and rules", "Network mapping", "Security" (not Gateway), "Attributes", "Tags". The console's Monitoring, Integrations, Capacity and Resource map tabs are left out.
  - **Listeners and rules**: table "Listeners and rules (n)" with Protocol:Port, Default action ("Forward to target group: <name>"), Rules (Application), ARN. Actions "Delete" (modal "Delete listener") and "Add listener" (modal "Add listener" with Protocol, Port and "Forward to target group"; the Gateway form has no protocol or port and allows one listener). Application: selecting a listener shows "Listener rules (n)" with Priority, Conditions ("Path pattern is /api/*"), Actions, plus "Add rule" (modal: "Priority" 1-50000, "Path pattern", "Forward to target group") and "Delete rule". The default rule is listed last and cannot be deleted. Other rule conditions show read-only.
  - **Network mapping**: VPC and a table "Mappings" (Zone, Subnet, IPv4 address "Assigned by AWS").
  - **Security**: table "Security groups (n)" (Security group ID link, Name, Description) and "Edit" (modal "Edit security groups"). A Network Load Balancer created without security groups shows the info "Security groups can't be added to a Network Load Balancer that was created without them." and no Edit.
  - **Attributes**: key-value pairs and "Edit" (modal "Edit load balancer attributes"). Application: Deletion protection, Idle timeout, HTTP/2, Drop invalid header fields. Network and Gateway: Deletion protection, Cross-zone load balancing.
  - **Tags**: Key/Value table and "Manage tags" (modal "Manage tags", Save).
- Classic tabs: "Listeners" (Load balancer protocol, Load balancer port, Instance protocol, Instance port; "Add listener", "Delete"), "Network mapping", "Security" (Edit), "Health checks" (Ping target, Timeout, Interval, Unhealthy threshold, Healthy threshold; "Edit" modal "Edit health check settings"), "Target instances" (Instance ID, Name, Zone, Health status, Description; "Manage instances" modal to register, "Deregister"), "Attributes" (Cross-zone load balancing, Connection draining, Connection draining timeout, Idle timeout; "Edit"), "Tags" (read-only, see "Emulator behaviour").
- Not found: "Load balancer not found", "The load balancer `<name>` does not exist.", "Go to Load balancers".

## Target groups list (`/ec2/target-groups`, captured empty)

- h1 "Target groups" with Info and the counter. Actions: refresh (aria-label "Refresh Target groups"), "Actions" (aria-label "Actions for target groups"), primary "Create target group".
- Actions menu, verbatim: Delete, Register targets, Edit health check settings, Edit target group attributes, Manage tags. Playground builds all but "Register targets", which lives on the detail page's Targets tab. Delete (convention): modal "Delete target group", "Are you sure you want to delete the target group `<name>`?", "Cancel", "Delete"; a group that a listener uses answers 409 ("Target group ... is currently in use by a listener or a rule").
- Property filter "Filter target groups" (aria-label "Filter target groups by property or value").
- Columns: Name | ARN | Port | Protocol | Target type | Load balancer | VPC ID. Load balancer (convention): the load balancer names as links, "None associated" when there are none. Port and Protocol "-" for Lambda groups.
- Empty state, verbatim: "No target groups", "You don’t have any target groups in us-east-1", "Create target group".
- Split panel: "0 target groups selected" (verbatim), the name, or "n target groups selected"; one selection shows the detail tabs.

## Create target group (`/ec2/target-groups/create`, step 1 captured)

Cloudscape wizard; steps verbatim: "Step 1" "Create target group"; "Step 2 - recommended" "Register targets"; "Step 3" "Review and create". Buttons: "Cancel", "Next" (step 1); "Cancel", "Previous", "Next" (step 2); "Cancel", "Previous", "Create target group" (step 3).

### Step 1 (captured)

- Description "A target group can be made up of one or more targets. Your load balancer routes requests to the targets in a target group and performs health checks on the targets."
- **Settings - immutable**: "Choose a target type and the load balancer and listener will route traffic to your target. These settings can't be modified after target group creation."
  - "Target type", "Indicate what resource type you want to target. Only the selected resource type can be registered to this target group." Tiles: "Instances" ("Supports load balancing to instances in a VPC. Integrate with Auto Scaling Groups or ECS services for automatic management." Suitable for: ALB NLB GWLB), "IP addresses" ("Supports load balancing to VPC and on-premises resources. Facilitates routing to IP addresses and network interfaces on the same instance. Supports IPv6 targets." ALB NLB GWLB), "Lambda function" ("Supports load balancing to a single Lambda function. ALB required as traffic source." ALB), "Application Load Balancer" ("Allows use of static IP addresses and PrivateLink with an Application Load Balancer. NLB required as traffic source." NLB). Two tiles per row as captured; the console's colored "Suitable for" badges are a plain line "Suitable for: ALB, NLB, GWLB" (a Cloudscape badge inside a tile takes the tile's text color and is unreadable).
  - "Target group name", "Name must be unique per Region per AWS account.", constraint "Accepts: a-z, A-Z, 0-9, and hyphen (-). Can't begin or end with hyphen. 1-32 total characters; Count: n/32".
  - "Protocol" ("Protocol for communication between the load balancer and targets.") select HTTP, HTTPS, TCP, TLS, UDP, TCP_UDP, GENEVE (Application Load Balancer targets: TCP only) and "Port" ("Port number where targets receive traffic. Can be overridden for individual targets during registration.", "1-65535", default 80; GENEVE 6081). Not shown for Lambda.
  - "IP address type", "Only targets with the indicated IP address type can be registered to this target group." Radio "IPv4" ("Each instance has a default network interface (eth0) that is assigned the primary private IPv4 address. The instance’s primary private IPv4 address is the one that will be applied to the target.") and "IPv6" ("Each instance you register must have an assigned primary IPv6 address. This is configured on the instance’s default network interface (eth0)."). Instances and IP addresses only.
  - "VPC", "Select the VPC with the instances that you want to include in the target group. Only VPCs that support the IP address type selected above are available in this list." Not for Lambda.
  - "Protocol version" (HTTP and HTTPS): "HTTP1" ("Send requests to targets using HTTP/1.1. Supported when the request protocol is HTTP/1.1 or HTTP/2."), "HTTP2" ("Send requests to targets using HTTP/2. Supported when the request protocol is HTTP/2 or gRPC, but gRPC-specific features are not available."), "gRPC" ("Send requests to targets using gRPC. Supported when the request protocol is gRPC.").
- **Health checks**: "The associated load balancer periodically sends requests, per the settings below, to the registered targets to test their status." "Health check protocol" (HTTP and HTTPS groups: HTTP, HTTPS; the others: TCP, HTTP, HTTPS), "Health check path" ('Use the default path of "/" to perform health checks on the root, or specify a custom path if preferred.', "Up to 1024 characters allowed."). Expandable "Advanced health check settings" with "Restore defaults": "Health check port" (radio "Traffic port" / "Override" with a port field), "Healthy threshold" (5, "2-10"), "Unhealthy threshold" (2, "2-10"), "Timeout" (5 seconds, "2-120"), "Interval" (30 seconds, "5-300"), "Success codes" ("200"; HTTP and HTTPS) with the captured descriptions. Lambda groups have no health checks in Playground (the emulator creates them disabled).
- **Attributes**: "Certain default attributes will be applied to your target group. You can view and edit them after creating the target group."
- **Tags - optional**: "Consider adding tags to your target group. Tags enable you to categorize your AWS resources so you can more easily manage them." Empty "No tags associated with the resource."
- Left out: "Target optimizer - optional" (Off / On), "Create VPC".

### Step 2 and step 3 (convention)

- Step 2 for Instances: "Available instances (n)" (the VPC's running and stopped instances: Instance ID, Name, State, Security groups, Zone, Private IPv4 address, Subnet ID), "Ports for the selected instances" (the group's port) and "Include as pending below"; then "Review targets" with "Targets (n)" (Instance ID, Name, Port, Zone, Remove) and "Remove all pending". IP addresses: "IP address" and "Ports" with "Include as pending below". Lambda function and Application Load Balancer: "Register targets after the target group is created." (registering them is left out).
- Step 3: the step 1 values and the pending targets, read-only, with "Edit" links back to each step.
- On create: the detail page and "Successfully created target group: `<name>`".

## Target group details (`/ec2/target-groups/:name`, convention)

- h1 the name. Actions: refresh and "Actions" (Edit health check settings, Edit target group attributes, Manage tags, Delete).
- "Details": Target type, Protocol : Port, Protocol version, VPC, IP address type, Load balancer, ARN (copy), then the counts Total targets, Healthy, Unhealthy, Unused, Initial, Draining.
- Tabs: "Targets" (Registered targets: Instance ID or IP address, Name, Port, Zone, Health status, Health status details; "Deregister" and "Register targets" (modal, instance and IP groups)), "Health checks" (the settings; "Edit"), "Attributes" (Deregistration delay, Stickiness, Slow start duration, Load balancing algorithm for HTTP and HTTPS groups; Deregistration delay for the others; "Edit"), "Tags" ("Manage tags").
- Health status labels: "Healthy", "Unhealthy", "Unused", "Initial", "Draining", "Unavailable", with the reason description ("Target registration is in progress", "Target is not in use by a load balancer" and so on). The list polls every second while a target is initial and every 5 seconds while one is draining.

## Trust stores list (`/ec2/trust-stores`, convention)

- h1 "Trust stores" with the counter. Actions: refresh, "Delete" (single selection; modal "Delete trust store"), primary "Create trust store".
- Property filter "Filter trust stores". Columns: Name, Trust store ARN, Status ("Active", "Creating"), Number of CA certificates, Total revoked entries. The emulator returns no dates, so the console's Created and Last modified are left out.
- Empty: "No trust stores", "You don’t have any trust stores in us-east-1", "Create trust store".

## Create trust store (`/ec2/trust-stores/create`, captured)

- h1 "Create trust store" with Info, "A trust store contains certificates and certificate authorities that you trust to identify clients. Certificate revocation lists can be added to trust stores."
- **Trust store configuration**: "Trust store name" (placeholder "Enter trust store name", "Name must be unique within each region and can't be changed after the trust store is created.", "A maximum of 32 alphanumeric characters including hyphens are allowed. The name must not begin or end with a hyphen. Count: n/32"). "Certificate authority bundle", "Choose the location where your certificate authority (CA) PEM formatted file is currently stored. The ELB service will get the file once. This URI isn't saved in the trust store configuration.": "S3 URI" (placeholder "s3://bucket/prefix/object", "Format: s3://bucket/prefix/object"), "Object version - optional" (a text field instead of the console's "Choose a version" select; convention). "Create S3 bucket", "View" and "Browse S3" are left out.
- **Trust store tags - optional**: "Tags can help you manage, identify, organize, search for and filter resources." Empty "No tags associated with this resource."
- Footer "Cancel", "Create trust store". Left out: "Revocations - optional" (DescribeTrustStoreRevocations and the revocation operations are stubs), "Resource sharing - optional" (no AWS RAM), "Server-side tasks and status".
- Errors (convention): "Enter a trust store name.", "Enter an S3 URI such as s3://bucket/prefix/object.", and the emulator's own messages for a missing or invalid bundle.

## Trust store details (`/ec2/trust-stores/:name`, convention)

- h1 the name. Actions: refresh, "Actions" (Update CA bundle, Manage tags, Delete trust store).
- "Details": Trust store name, Status, Trust store ARN (copy), Number of CA certificates, Total revoked entries.
- Tabs: "Associations" (Resource ARN; empty "No associations", "This trust store is not used by any listener."), "Tags".
- "Update CA bundle" (modal): "S3 URI", "Object version - optional", "Cancel", "Update". The CA bundle download is left out (GetTrustStoreCaCertificatesBundle is a stub).

## API (`/api/ec2/load-balancers`, `/target-groups`, `/trust-stores`)

- Load balancers: `GET /` (Application, Network, Gateway and Classic in one list), `POST /` (Application, Network, Gateway with their listeners), `POST /classic`, `GET /instances` (the instance lookup of the pickers). Application, Network and Gateway under `/elbv2/:name` (detail, listeners, rules, attributes, security groups, tags, delete); Classic under `/classic/:name` (detail, listeners, health check, instances, instance health, attributes, security groups, tags, delete). The fixed `elbv2` and `classic` segments keep a load balancer named "classic" from clashing with a route.
- Target groups: `GET /`, `POST /` (with targets), `/:name` detail and delete, `/targets` (health), register and deregister, `/health-check`, `/attributes`, `/tags`.
- Trust stores: `GET /`, `POST /` (S3 URI), `/:name` detail and delete, `/ca-bundle`, `/associations`, `/tags`.

## Emulator behaviour

Probed on 2026-11-15 (the EC2 probe plus this area's own probe).

- **DNS names:** Application and Classic load balancers get `127.0.0.1:<port>` as their DNS name, a port inside the emulator container that the host cannot reach (connection refused). Network and Gateway load balancers get `<name>-<hex>.elb.us-east-1.amazonaws.com`. Playground shows the DNS name as plain text with a copy button, never as a link.
- **States:** load balancers go provisioning -> active about 650 ms after create; lists poll every second while one is provisioning. Deleted load balancers and target groups are gone at once.
- **Validation that matches AWS:** an Application Load Balancer needs subnets in two zones; duplicate names (`DuplicateLoadBalancerName`, `DuplicateTargetGroupName`, Classic `DuplicateAccessPointName`) and duplicate listener ports (`DuplicateListener`) are refused (409); an HTTPS or TLS listener without a certificate is a `ValidationError`; a Network listener cannot forward to an HTTP target group (`IncompatibleProtocols`); dualstack needs subnets with an IPv6 CIDR, which the default subnets lack; deletion protection is enforced (`OperationNotPermitted`); a target group in use by a listener cannot be deleted (`ResourceInUse`, 409); security groups cannot be set on a Network Load Balancer created without one.
- **Target health:** no real health checking. A target is `unused` (`Target.NotInUse`) while no listener uses the group, `initial` (`Elb.RegistrationInProgress`) for about 630 ms after registration, then `healthy`. Deregistered targets stay `draining` for the deregistration delay (300 seconds by default).
- **Classic Load Balancers:** create, describe, listeners (create and delete), ConfigureHealthCheck, register and deregister instances, attributes (cross-zone, connection draining, idle timeout), ApplySecurityGroupsToLoadBalancer, attach/detach subnets, AddTags and DescribeTags work. **RemoveTags is a stub (501)**, so the Classic Tags tab is read-only and tags are set in the create form only. RegisterInstancesWithLoadBalancer accepts unknown instance IDs, and DescribeInstanceHealth always answers `OutOfService` "Instance registration is still in progress.". A missing Classic load balancer is `AccessPointNotFound` (404).
- **Rules:** CreateRule with path-pattern and host-header conditions, DeleteRule and DescribeRules work; the default rule has priority "default".
- **Attributes:** DescribeLoadBalancerAttributes and ModifyLoadBalancerAttributes work for every attribute tried (deletion protection, idle timeout, HTTP/2, cross-zone); target group attributes (deregistration delay, stickiness) and ModifyTargetGroup health check settings work and show on the next read.
- **Trust stores:** CreateTrustStore reads the S3 bundle (CREATING -> ACTIVE in about 530 ms, NumberOfCaCertificates 1); a garbage bundle is `InvalidCaCertificatesBundle`, a missing object `CaCertificatesBundleNotFound`. ModifyTrustStore, DescribeTrustStoreAssociations (always empty: an association needs an HTTPS listener with mutual TLS, and there are no certificates), tags and delete work. GetTrustStoreCaCertificatesBundle and DescribeTrustStoreRevocations are stubs.
