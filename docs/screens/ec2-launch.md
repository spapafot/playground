# EC2 Launch screen specs

Launch an instance (also "Launch instance from template" and "Launch more like this"), Create launch template and Modify template (Create new version). The launch template list and detail pages are in `ec2-launch-templates.md`; shared chrome, routes and cross-area emulator facts are in `ec2.md`; `docs/service-coverage/ec2.md` records what is built. Labels are verbatim from the real console unless marked "(convention)".

## Captures used

All git-ignored; account values are replaced by placeholders such as `<ami id>`.

- Saved console pages of 2026-11-14: Launch an instance (7:56:52, Ubuntu selected; 8:00:24, Amazon Linux 2023 selected, Recents tab, the key pair modal open), Create launch template (7:18:11 and 7:18:45, identical; 7:26:09 with Auto Scaling guidance on).
- An older set, `ec2/02` (Launch instance) and `18` (Create launch template): the same labels.
- Capture tip: these pages sit in the `srcdoc` of `iframe#instance-lx-react-frame` (not `compute-react-frame`). Take the iframe with the longest `srcdoc`.

## Not captured (built from console conventions)

- Every open dropdown: the AMI and instance type option lists, Architecture, Volume type, the Advanced details selects, the SSH source select and the template and version selects. Option layouts copy the selected option, which is in the DOM.
- The Network settings edit mode, the storage "Advanced" view, the "Add additional tags" editor, the "Create new key pair" modal, the Preview code modal, the Browse more AMIs view (Playground uses a modal with the AMI Catalog browser), the launch result page, validation messages, the Source template container of "Launch instance from template" and the Modify template (Create new version) page.
- The Recents tab content.

## Launch an instance (`/ec2/instances/launch`)

Breadcrumbs `EC2 > Instances > Launch an instance`; side navigation closed. Query parameters prefill the form: `?imageId=` selects the AMI (a public, an own or a shared one), `?fromInstanceId=` is "Launch more like this", `?launchTemplateId=&version=` is "Launch instance from template" (an empty `launchTemplateId` asks for a template), `?hostId=` is "Launch instance(s) onto host": the tenancy, the host, a type with room on it and the AMI build for that type.

- Header h1 `Launch an instance` + Info; description "Amazon EC2 allows you to create virtual machines, or instances, that run on the AWS Cloud. Quickly get started by following the simple steps below."
- Layout: the sections on the left, the Summary panel on the right, sticky while the page scrolls (convention for the console's floating panel).

### Source template (launch from template only, convention)

- Container h2 `Source template`. `Launch template` select ("Select a launch template", options `<name>` with the ID as tag) and `Source template version` select (options `<n> (Default)` and `<n>`, with the version description). Choosing a version fills every section from the template data; the "Launch instance" request then sends `LaunchTemplate { Id, Version }` plus only the fields the user changed afterwards.
- Errors (convention): "Select a launch template.", and at once for a link to something that is gone: "The launch template `<id>` does not exist in this Region. Select another one." and "Version `<n>` of the launch template does not exist. Select another one." Nothing launches before the settings of the chosen version are in the form. Modify template and the source template of Create launch template show the same errors.

### Launch more like this (convention)

- Every setting of the instance is copied except its storage and its additional network interfaces, as in the console, and its IPv6 addresses and prefixes, which the emulator refuses in a launch. Settings that the form has no field for go into the launch as they are.
- An instance that changed after the page loaded is not copied: "The instance <instance ID> changed since you opened this page. Nothing was saved. Open the page again to see the current state." The same goes for Create template from instance.
- Info alert above the sections: "The settings are those of <instance ID>. Its storage, its additional network interfaces and its IPv6 addresses and prefixes are not copied."

### Name and tags

- Container h2 `Name and tags` + Info. `Name`, placeholder `e.g. My Web Server`, and the link `Add additional tags`.
- Add additional tags (convention): an attribute editor with `Key`, `Value - optional` and `Resource types` (multiselect of `Instances`, `Volumes`, `Network interfaces`), "Add new tag", "Remove", "You can add up to <n> more tags." The Name row is the first row and goes to `Instances` by default. The editor opens by itself when the tags of a template or an instance are more than a name for the instances. The `Name` field is the Name tag of the instances: a Name tag that only volumes or network interfaces have is not shown there and stays as it is. One key can have a value for each resource type: "Tag keys must be unique for each resource type."

### Application and OS Images (Amazon Machine Image)

- Container h2 `Application and OS Images (Amazon Machine Image)` + Info; text "An AMI contains the operating system, application server, and applications for your instance. If you don't see a suitable AMI below, use the search field or choose **Browse more AMIs**."
- Search input, placeholder `Search our full catalog including 1000s of application and OS images`; Enter opens Browse more AMIs with the typed text as its search.
- Tabs `Recents` (only when the browser has recently launched AMIs, kept in `localStorage` `playground.ec2.recentImages`, newest first, at most 8) and `Quick Start`.
- An AMI that comes from a link, a template or an instance is looked up by its ID, so an own AMI shows its name and sizes the root volume. One that cannot be found shows a warning (convention), and no other AMI is chosen in the place of the one of a link: "The AMI `<id>` does not exist in this Region, or you have no permission to use it. Select another AMI." The same shows for an ID in a link that is no AMI ID. A disabled AMI shows "The AMI `<id>` is disabled, so it can't launch instances. Enable it on the AMIs page or select another AMI.": a link does not select it, and the one of a template or an instance stays selected with the error "The AMI is disabled. Select another AMI." when the user launches.
- Quick Start tiles: only the OS families the emulator has: `Amazon Linux`, `Ubuntu`, `Windows`, `Red Hat` and `SUSE Linux`. A tile selects the newest AMI of its family, except Amazon Linux 2023 without the minimal builds, RHEL 10 and the SUSE server without SAP. Left out: macOS and Debian (no such AMIs). Then the `Browse more AMIs` tile, "Including AMIs from AWS, Marketplace and the Community", which opens a modal (convention) with the AMI Catalog browser: each result's "Select" picks the AMI and closes the modal; the footer has only "Cancel".
- `Amazon Machine Image (AMI)` select. Options are the AMI Catalog products of the chosen OS family, in the captured layout: label = product title, tag `Free tier eligible`, description `<ami id> (64-bit (x86), uefi-preferred) / <ami id> (64-bit (Arm), uefi)`, tags `Virtualization: hvm` · `ENA enabled: true` · `Root device type: ebs`.
- Below the select: `Description` (the AMI description, a blank line, the AMI name), then a row `Architecture` (select, only when the product has x86 and Arm variants; plain text otherwise), `Boot mode`, `AMI ID`, `Creation Date` (`YYYY-MM-DD`), `Username` (`ubuntu` for Ubuntu, `Administrator` for Windows, `ec2-user` for the others) and the badge `Verified provider` for Amazon AMIs.
- Default (convention): the newest Amazon Linux 2023 x86_64 AMI.

### Instance type

- Container h2 `Instance type` + Info. "Get advice" is left out.
- `Instance type` select with filtering and virtual scrolling (about 1,400 options), filtered to the AMI's architecture, previous generations hidden unless `All generations` is on. Default `t3.micro`. A type of a link that does not exist leaves the select empty: "The instance type `<name>` does not exist in this Region. Select another one."
- Option layout as captured: label `t3.micro`, tag `Free tier eligible`, then tags `Family: t3` · `2 vCPU` · `1 GiB Memory` · `Current generation: true` · `On-Demand SUSE base pricing: 0.012 USD per Hour` · `On-Demand RHEL base pricing: ...` · `On-Demand Linux base pricing: ...` · `On-Demand Ubuntu Pro base pricing: ...` · `On-Demand Windows base pricing: ...`. Types the console export does not have show `-` for each price.
- Toggle `All generations`; link `Compare instance types` (Instance types page, new tab); "Additional costs apply for AMIs with pre-installed software".
- Error (convention): "Select an instance type."

### Key pair (login)

- Container h2 `Key pair (login)` + Info; "You can use a key pair to securely connect to your instance. Ensure that you have access to the selected key pair before you launch the instance."
- `Key pair name - required`: select (placeholder `Select`, options the key pairs with their type as tag), refresh (aria `Refresh Key pair name`), link `Create new key pair`.
- Create new key pair (convention, the fields as in the modal below): modal `Create key pair`, "Cancel" / "Create key pair"; the private key downloads and the new key is selected.
- Error (convention), on every form: "The key pair <name> does not exist. Select a key pair or create a new one." when the key copied from an instance, a template or a source version is not in the key pairs list.

**Key pair modal** (captured): launching with no key pair opens `Select an existing key pair or create a key pair`:

- "We noticed that you didn't select a key pair. If you want to be able to connect to your instance it is recommended that you create one or select an existing one."
- Tiles `Existing key pair` / `Create new key pair` (selected) / `Proceed without key pair`.
- Existing (convention): `Key pair name` select.
- Create: `Key pair name` ("Key pairs allow you to connect to your instance securely.", placeholder `Enter key pair name`, constraint "The name can include up to 255 ASCII characters. It can't include leading or trailing spaces."), `Key pair type` tiles `RSA` ("RSA encrypted private and public key pair") / `ED25519` ("ED25519 encrypted private and public key pair"), `Private key file format` radios `.pem` ("For use with OpenSSH") / `.ppk` ("For use with PuTTY"), warning "When prompted, store the private key in a secure and accessible location on your computer. **You will need it later to connect to your instance.**"
- Buttons `Cancel` / `Launch instance`: creates the key (download) or takes the chosen one, then launches.

### Network settings

Read-only view (captured), container h2 `Network settings` + Info with `Edit`:

- `Network` `<vpc id>`, `Subnet` `No preference (Default subnet in any availability zone)` or the subnet, `Auto-assign public IP` `Enable` / `Disable`. The captured note "Additional charges apply when outside of free tier allowance" is left out (no free tier).

Edit mode (convention), button `Cancel` in the header returns to the read-only view and keeps the choices:

- `VPC - required` (VPC select), `Subnet` (`No preference (Default subnet in any availability zone)` or a subnet of the VPC), with a refresh button and the link `Create new subnet` (the VPC form in a new tab), `Auto-assign public IP` (`Enable` / `Disable`, default from the subnet).
- Subnet error (convention): "The instance type <type> is not offered in <zone>, the zone of this subnet. Choose a subnet in <zones>." With No preference, the API picks a default subnet in a zone that offers the type.

Firewall (both views, captured):

- `Firewall (security groups)` + Info: "A security group is a set of firewall rules that control the traffic for your instance. Add rules to allow specific traffic to reach your instance."
- Tiles `Create security group` (default) / `Select existing security group`.
- Create: "We'll create a new security group called '**launch-wizard-<n>**' with the following rules:" (the lowest free n in the VPC), checkboxes `Allow SSH traffic from` ("Helps you connect to your instance", on, with a source select `Anywhere` `0.0.0.0/0` or `Custom` (convention) plus a CIDR input), `Allow HTTPS traffic from the internet` and `Allow HTTP traffic from the internet` ("To set up an endpoint, for example when creating a web server"). A Windows AMI has `Allow RDP traffic from` (port 3389) in the place of the SSH rule (built without a capture).
- Warning while a rule uses 0.0.0.0/0, dismissible: "Rules with source of 0.0.0.0/0 allow all IP addresses to access your instance. We recommend setting security group rules to allow access from known IP addresses only."
- Existing (convention): `Common security groups` multiselect (the VPC's groups), error "Select at least one security group."
- The new group's description (convention): `launch-wizard-<n> created <ISO time>`.
- `Compare security group rules`, next to the existing groups: a modal (convention) with one table of their rules, Security group · Direction · Type · Protocol · Port range · Source or destination · Description.

Advanced network configuration (expandable, in edit mode and in the template forms). The heading, `Add network interface` and the template's empty text are captured, the fields are conventions:

- Empty: "No network interfaces are currently included in this template. Add a network interface to include it in the launch template." in a template, "The instance gets one network interface with the settings above. Add a network interface to set its details." in a launch.
- Each `Network interface <n>` with `Remove`: `Network interface` (`New interface` or an available interface of the VPC), `Description`, `Subnet` and `Security groups` (from the second interface on: the first has those of the form), `Primary IP` ("Automatically assigned"), `Secondary IP` (a number of addresses), `Interface type` (`ENA`, `EFA with ENA`, and `EFA-only` from the second one on), `ENA Express`, `ENA Express UDP` (once ENA Express is on), `ENA queues` (`Default (<n>)` and the powers of 2 up to the type's maximum; off for a type with a fixed number) and `Delete on termination`.
- An existing first interface brings its own subnet, groups and addresses, so the note "The subnet, the security groups and the addresses are those of <interface id>, which is network interface 1." replaces those fields.
- The other interfaces offer only subnets and existing interfaces of the first one's zone, and take its subnet by default, also when the first one is an existing interface. The launch and the template forms send the subnet that they show, so a template with an existing first interface and another one without a subnet does not go through unchanged, even when the user changes nothing. Without security groups of their own they get the default group of the VPC. Another first interface clears the chosen subnets. An existing first interface that cannot be found asks for a subnet: "The subnet of <interface id> is not known. Choose a subnet." With several interfaces, `Auto-assign public IP` is off: "An instance with several network interfaces gets no public IP at launch."
- `Add network interface` stops at the limit of the instance type: "<type> supports up to <n> network interfaces."
- Errors: "Enter an IPv4 address, such as 172.31.0.10.", "The address must be in the subnet's range, <CIDR>.", "Enter a number from 1 to <n>, or leave the field empty.", and on the number of instances "Launch 1 instance: an existing network interface or a primary IP address works only once."
- A template that sets security groups without a network interface: the button and the public IP are off, with "The launch template sets security groups without a network interface. A launch from it cannot set up network interfaces or the public IP."

### Configure storage

- Container h2 `Configure storage` + Info, link `Advanced`.
- Simple view (captured): `1x` `[size]` `GiB` `[volume type]` "Root volume, 3000 IOPS, Not encrypted" (the IOPS part only for gp3, io1 and io2).
- `Add new volume` (captured) adds a line "EBS volume, 3000 IOPS, Not encrypted" (convention) with `Remove`, on the first free device name from /dev/sdf to /dev/sdp.
- An AMI with data volumes of its own shows (convention) "The AMI also has <device> (<n> GiB). The emulator does not create the data volumes of an AMI: add a volume to get one." A volume of the form or the template can use the device name of such a volume, and takes its place in the note.
- Advanced view (convention): `Volume 1 (AMI Root)` with `Size (GiB)`, `Volume type` (`gp3`, `gp2`, `io1`, `io2`, `standard`; st1 and sc1 cannot be root volumes), `IOPS`, `Throughput`, `Delete on termination` (Yes / No), `Encrypted` (Encrypted / Not encrypted) and, when encrypted, `KMS key` (empty is the default key). The size must be at least the AMI's root snapshot size. A size that nobody changed follows the AMI when another one is chosen, and a typed one stays unless it is too small for the next AMI.
- The other volumes are `Volume <n> (Custom)`, with `Remove`, `Device name` and `Snapshot` (`Don't use a snapshot` or an own snapshot, which raises the size to its own) before the same fields, and all volume types. Errors (convention): "Enter a device name.", "Enter a device name such as /dev/sdf or xvdf.", "Another volume of this instance uses the device name." (/dev/sdf and /dev/xvdf are the same device). An error in a field that only the advanced view has opens that view.
- Left out: the free tier alert, the backup information and `File systems`. The console mounts a file system with a command in the user data. The emulator runs user data in a simulated guest that answers `mount: command not found`, also for an S3 file system with a mount target in the subnet of the instance, so nothing would be mounted.

### Advanced details (expandable, collapsed)

The fields in the console's order. Selects show `Select` until chosen, except where the capture shows a default. The dropdown options are conventions unless marked "captured":

| Field                              | Options                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `IAM instance profile`             | the instance profiles (IAM); refresh; link `Create new IAM profile` (opens Create role with EC2 chosen in a new tab)                                                                                                                                                                                                                                                                                                      |
| `Hostname type`                    | `IP name` / `Resource name`. Empty reads "Use the setting of the subnet" (convention): the console fills in the subnet's value                                                                                                                                                                                                                                                                                            |
| `DNS Hostname`                     | captured checkboxes `Enable resource-based IPv4 (A record) DNS requests` and `Enable resource-based IPv6 (AAAA record) DNS requests`                                                                                                                                                                                                                                                                                      |
| `Instance auto-recovery`           | `Default` / `Disabled`                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Shutdown behavior`                | `Stop` (default) / `Terminate`                                                                                                                                                                                                                                                                                                                                                                                            |
| `Stop - Hibernate behavior`        | `Enable` / `Disable`; Enable turns root volume encryption on, with the info (convention) "To enable hibernation, the root volume is encrypted." A launch from a template or like an instance with hibernation starts with the encryption on. A new version starts as stored: "Hibernation needs an encrypted root volume." while the stored one is not encrypted                                                          |
| `Termination protection`           | `Enable` / `Disable` (enforced by the emulator)                                                                                                                                                                                                                                                                                                                                                                           |
| `Stop protection`                  | `Enable` / `Disable`                                                                                                                                                                                                                                                                                                                                                                                                      |
| `Detailed CloudWatch monitoring`   | `Enable` / `Disable`                                                                                                                                                                                                                                                                                                                                                                                                      |
| `Credit specification`             | `Standard` / `Unlimited`, with the captured "Additional charges apply" under Unlimited. Burstable types only                                                                                                                                                                                                                                                                                                              |
| `Placement group`                  | the placement groups; link `Create new placement group` (new tab)                                                                                                                                                                                                                                                                                                                                                         |
| `EBS-optimized instance`           | `Enable` / `Disable`. On and fixed for a type that is EBS-optimized by default: "The instance type is EBS-optimized by default."                                                                                                                                                                                                                                                                                          |
| `Instance bandwidth configuration` | `Default` / `VPC` / `EBS`                                                                                                                                                                                                                                                                                                                                                                                                 |
| `Purchasing option`                | captured radio buttons `None` ("If you don't select a purchasing option, your instance launches as an On-Demand Instance by default") `Interruptible Capacity Reservations` ("Launch instances for your interruptible Capacity Reservations") and `Spot instances` ("Request Spot Instances at the Spot price, capped at the On-Demand price"). `Capacity Blocks` (convention) only for the types that are sold as blocks |
| `Capacity reservation`             | `None` / `Open` / `Specify Capacity Reservation` (convention), then `Capacity Reservation ID` with the reservations that can hold the instance                                                                                                                                                                                                                                                                            |
| `Tenancy`                          | `Shared - Run a shared hardware instance` / `Dedicated - Run a dedicated instance` / `Dedicated host - Launch this instance on a Dedicated Host`; the last one adds `Tenancy host ID` with the hosts that have room for the type                                                                                                                                                                                          |
| `Nitro Enclave`                    | `Enable` / `Disable`                                                                                                                                                                                                                                                                                                                                                                                                      |
| `CPU options`                      | captured "Configure CPUs for your instance to optimize performance and save on licensing costs.", `Use default CPU options` / `Specify CPU options`, then `Core count` and `Threads per core` with the values the type offers. `Default active vCPUs` (or `Active vCPUs`) and `Total vCPUs` below                                                                                                                         |
| `Nested virtualization`            | `Enabled` / `Disabled`; captured "Nested virtualization is not supported with the selected instance type."                                                                                                                                                                                                                                                                                                                |
| `AMD SEV-SNP`                      | `Enabled` / `Disabled`, shown only for a type that supports it (convention)                                                                                                                                                                                                                                                                                                                                               |
| `Metadata accessible`              | `Enabled` (default) / `Disabled`                                                                                                                                                                                                                                                                                                                                                                                          |
| `Metadata IPv6 endpoint`           | `Enabled` / `Disabled`                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Metadata version`                 | `V1 and V2 (token optional)` / `V2 only (token required)` (default), with the captured V2 note                                                                                                                                                                                                                                                                                                                            |
| `Metadata response hop limit`      | number 1-64, default 2                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Allow tags in metadata`           | `Enable` / `Disable`                                                                                                                                                                                                                                                                                                                                                                                                      |
| `User data - optional`             | "Upload a file with your user data or enter it in the field.", `Choose file`, a textarea and `User data has already been base64 encoded`. A file that is not UTF-8 text, such as a gzip archive, is entered in base64 with the checkbox on and "`<file>` is not a text file, so its content is entered in base64." (convention)                                                                                           |

- **Support of the instance type:** a field the chosen type does not support is off, with "<field> is not supported with the selected instance type." Choosing another type clears the settings it does not support, and the CPU counts.
- **`Customize Spot Instance options`** (convention, an expandable part under Spot instances): `Maximum price (per instance/hour)`, `Request type` (`One-time` / `Persistent`), `Valid to` (persistent only, in UTC) and `Interruption behavior` (`Terminate`, and `Stop` and `Hibernate` for a persistent request). Errors: "Enter a price in dollars above 0, such as 0.05.", "Enter a date and a time.", "Enter a time in the future."
- **Capacity reservation** (convention): off for Spot Instances. The two purchasing options for reserved capacity need a reservation of their kind. RunInstances answers every mismatch with "not enough capacity", so the form names it: "Select a Capacity Reservation.", "The Capacity Reservation cannot hold this instance. Select another one.", "The Capacity Reservation is in <zone>. Select a subnet in that zone.", "The Capacity Reservation needs the tenancy <tenancy>." and, under the number of instances, "The Capacity Reservation has room for <n> more instances." Another instance type clears the reservation. Without a subnet the launch goes to a default subnet in the zone of the reservation. The preference `capacity-reservations-only` is left out, because the emulator does not enforce it.
- **Dedicated Host** (convention): "Select a Dedicated Host.", "The Dedicated Host cannot hold this instance. Select another one.", "The Dedicated Host is in <zone>. Select a subnet in that zone.", "A Spot Instance cannot run on a Dedicated Host.", "An instance on a Dedicated Host cannot be in a placement group." and, under the number of instances, "The Dedicated Host has room for <n> more instances." Without a subnet the launch goes to a default subnet in the zone of the host. A template checks only that a host is chosen, without Spot and placement group.
- **Launch from a template:** Network shows the VPC of the template's subnet or of its existing first network interface, else the default VPC. A launch can change a setting of the template but not take it away. An info alert (convention) names the settings the form cleared: "A launch can change the settings of its template but not remove them. The template still sets: <fields>." A volume can be taken away: the request names its device with `NoDevice`, because EC2 takes the template's volumes when a launch sends none.

Left out: Domain join directory, RAM disk ID, Kernel ID, License configurations and the "Enable IP name IPv4 (A record) DNS requests" checkbox, which has no setting in RunInstances.

### Summary

- `Number of instances` + Info, number input (1 to 20, the emulator's max-instances).
- `Software Image (AMI)`: the AMI name, truncated, plus the ID; `Virtual server type (instance type)`; `Firewall (security group)`: `New security group` or the group names; `Storage (volumes)`: `<n> volume(s) - <total> GiB`.
- Buttons `Cancel`, `Launch instance` (primary), `Preview code`. The Free tier paragraph is left out (no free tier).
- Preview code (convention): modal `Preview code` with the equivalent AWS CLI commands against the emulator (`--endpoint-url https://127.0.0.1:9297`): create-security-group and authorize-security-group-ingress when a group is created, then `run-instances --cli-input-json` with the request the API would send. Copy button.

### Launch result (convention)

- Success alert `Success` / "Successfully initiated launch of instance (<instance id>)" (several: "instances (<id>, <id>)"), each ID linking to the instance.
- Expandable `Launch log` (expanded): `Initializing requests`, `Creating security groups`, `Creating security group rules`, `Launch initiation`, each `Succeeded` or `Skipped`.
- Buttons `View all instances` and `Launch another instance`.
- Submit with an invalid field: the first field with an error takes the focus. A closed section (Advanced details, a volume, a network interface, the Edit view of Network settings) opens for it and stays open. The template forms do the same.
- Failure: the form stays, an error alert at the top shows the emulator's message and takes the focus, and a security group created for this launch is deleted again.

## Create launch template (`/ec2/launch-templates/create`, `?imageId=`, `?fromInstanceId=`)

The same section components in template mode. Breadcrumbs `EC2 > Launch templates > Create launch template`. The instance action `Create template from instance` opens it with `fromInstanceId` and the settings of the instance (convention). If they cannot be read, the form stays empty and a warning names the reason.

- Header h1 `Create launch template`; description "Creating a launch template allows you to create a saved instance configuration that can be reused, shared and launched at a later time. Templates can have multiple versions."
- Container `Launch template name and description` (full width; the template contents and the Summary sit side by side below it):
  - `Launch template name - required`, placeholder `MyTemplate`, constraint "Must be unique to this account. Max 128 chars. No spaces or special characters like '&', '*', '@'." Error (convention): "Enter a name of 3 to 128 characters: letters, digits and ( ) . / - _"
  - `Template version description`, placeholder `A prod webserver for MyApp`, constraint "Max 255 chars".
  - `Auto Scaling guidance` + Info, "Select this if you intend to use this template with EC2 Auto Scaling", checkbox "Provide guidance to help me set up a template that I can use with EC2 Auto Scaling".
  - In the container footer, expandable `Template tags`: "No template tags are currently applied to this template. Add a template tag to apply it to the launch template.", "Add new tag", "You can add up to 50 more tags."
  - In the container footer, expandable `Source template`: "You can optionally specify a source template if you would like to create a template from another existing template", `Launch template name` ("Select a launch template", refresh) and (convention) `Source template version`. Choosing one fills the form.
- H3 `Launch template contents`: "Specify the details of your launch template below. Leaving a field blank will result in the field not being included in the launch template."
- Every field offers `Don't include in launch template`, which is the default: the AMI tiles start with a `Don't include in launch template` tile; selects have it as first option; the hop limit input has it as placeholder.
- Instance type: as in the launch form, default `Don't include in launch template`.
- Key pair: `Key pair name` with `Don't include in launch template` and `Create new key pair`.
- Network settings: `Subnet` (`Don't include in launch template` or a subnet; "When you specify a subnet, a network interface is automatically added to your template."), `Availability Zone` (`Don't include in launch template` or a zone; disabled when a subnet is chosen), `Firewall (security groups)` tiles `Select existing security group` (default) / `Create security group`, `Security groups` multiselect ("Select security groups"), `Compare security group rules` and `Advanced network configuration` as in the launch. Choosing a subnet adds network interface 1. Left out: "Enable additional zones".
- Storage (volumes): "No volume details are currently included in this template. Add a new volume to include it in the launch template" and `Add new volume`, which adds the root volume (device from the AMI, `/dev/xvda` without one) and then more volumes as in the launch form's advanced view, each with `Remove`.
- `Resource tags` + Info: "No resource tags are currently included in this template. Add a resource tag to include it in the launch template.", the tag editor with Resource types.
- Advanced details: the launch form's fields, each with `Don't include in launch template`.
- Summary: `Software Image (AMI)`, `Virtual server type (instance type)`, `Firewall (security group)`, `Storage (volumes)`, `-` when not included; buttons `Cancel`, `Create launch template`. Success (convention): flash "Successfully created <name> (<lt id>)." and the template's detail page.
- Validation: at least one field must be included (convention: "Include at least one setting in the launch template.", in an alert at the top that takes the focus), because the emulator answers `MalformedInput` to empty data.
- Failure: the form stays, and an error alert at the top shows the message of the API and takes the focus. The same on Modify template.

Auto Scaling guidance on (captured 7:26:09):

- The AMI section becomes `Application and OS Images (Amazon Machine Image) - required` and loses the `Don't include in launch template` tile; an AMI is required (convention error "Select an AMI.").
- "Not applicable for EC2 Auto Scaling" under Availability Zone and Shutdown behavior; "Not applicable for Amazon EC2 Auto Scaling." under Stop - Hibernate behavior.

## Modify template (Create new version) (`/ec2/launch-templates/:launchTemplateId/create-version`, `?sourceVersion=`) (convention)

- Breadcrumbs `EC2 > Launch templates > <lt id> > Modify template (Create new version)`; h1 `Modify template (Create new version)`.
- Container `Launch template name and description`: the template name read-only, `Template version description`, `Auto Scaling guidance`, and `Source template version` (the template's versions, default the default version) that refills the form.
- The template sections as on Create launch template. Button `Create template version`; success flash "Successfully created version <n> of <name>." and the template's detail page.
- The new version has every setting of its source, also those that the form has no field for (license configurations, IPv6 addresses, instance store devices and so on), with the changes of the user. The API merges them: a source version in the EC2 call would bring back a field set to `Don't include in launch template`, and would lose the hidden settings of a changed volume or interface. A template made from another one or from an instance works the same way.
- A change that contradicts a hidden setting is refused with the reason: a subnet next to security groups given by name, and another private IP address for an interface that lists its addresses one by one.
- Info alert above the sections, also on Launch from template and on Create launch template with a source: "The source also has settings without a field in this form, which stay as they are: `<EC2 name>`; `<EC2 name> of <device>`; `<EC2 name> of network interface <n>`." A choice that takes the place of such a setting (another placement group for a partition number, a volume on a device that the source keeps empty) adds "Your changes leave out these settings of the source: ...". A launch names what it cannot take out of its template as kept.
- Listed IP addresses and prefixes belong to the subnet they were stored with. With another subnet or an existing network interface they are dropped, and Network settings says "Your changes leave out addresses that the source lists: `<addresses>` of network interface `<n>`. They belong to the subnet or the network interface that you replaced."
- Create launch template from an instance says "The settings are those of `<instance ID>`. Its private IP addresses, its IPv6 addresses and its prefixes are not copied, because they belong to the one instance."

## API

`source` is what a form started from: `{ launchTemplateId, version, settings }` or `{ instanceId, settings, loaded }`, where `settings` is the form as it was filled and `loaded` is the answer of `instance-data` that filled it. The API reads the source again and changes only what differs between `settings` and what the form sends.

`/api/ec2/launch-templates`:

| Method and path                                                                                   | Answer                                                                                                |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `GET /`                                                                                           | `{ launchTemplates }`: ID, name, default and latest version, created, created by, tags                |
| `GET /:launchTemplateId`                                                                          | `{ launchTemplate }`: the summary plus `versions` (newest first, each with its `data`); 404 when gone |
| `POST /` `{ launchTemplateName, versionDescription?, source?, data, tags, createSecurityGroup? }` | 201 `{ launchTemplate }`; 409 for a taken name                                                        |
| `POST /:launchTemplateId/versions` `{ data, versionDescription?, source?, createSecurityGroup? }` | 201 `{ launchTemplateVersion }`                                                                       |
| `PUT /:launchTemplateId/default-version` `{ versionNumber }`                                      | 204                                                                                                   |
| `DELETE /:launchTemplateId/versions/:versionNumber`                                               | 204; 400 for the default version                                                                      |
| `DELETE /:launchTemplateId`                                                                       | 204                                                                                                   |

Template tags use the shared `GET` / `PUT /api/ec2/tags/:launchTemplateId`. `data` is one flat settings object (camelCase, every field optional): image, instance type, key, security groups, subnet, Availability Zone, public IP, primary and additional network interfaces, placement group, tenancy, root volume, additional volumes, tag specifications, IAM profile, shutdown behaviour, hibernation, termination and stop protection, monitoring, hostname options, auto-recovery, CPU credits, EBS optimization, bandwidth weighting, Spot options, Nitro Enclave, CPU options, metadata options and base64 user data. A subnet, a public IP choice or `primaryInterface` is written as network interface 0, as the console does; it then carries the subnet and the security groups.

`/api/ec2/launch`:

| Method and path                                                            | Answer                                                                                          |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `GET /instance-data/:instanceId`                                           | `{ data }`: what "Launch more like this" copies                                                 |
| `POST /` `{ count, settings, source?, pickSubnet?, createSecurityGroup? }` | 201 `{ launch: { instanceIds, securityGroupId, steps } }`                                       |
| `POST /preview` (same body)                                                | `{ preview }`: the CreateSecurityGroup, AuthorizeSecurityGroupIngress and RunInstances requests |

The launch: a DryRun RunInstances ("Initializing requests"), CreateSecurityGroup and AuthorizeSecurityGroupIngress when asked, RunInstances. Any failure after the group was created deletes the group and answers the emulator's error.

## Emulator behaviour (probed 2026-11-15)

- **DryRun** answers 412 `DryRunOperation` for a valid request and checks the instance type's zones (`Unsupported`), but not the key name, the AMI or the security groups.
- **Unknown key names are accepted** by a real RunInstances, so the forms check the key name against the key pairs list.
- **Zones:** t3.micro is offered only in us-east-1a and us-east-1b. Without a subnet the emulator takes the us-east-1a default subnet, so the API picks a default subnet in a zone that offers the type.
- **Tags:** instance, volume and network interface tags in `TagSpecifications` are applied, also from a launch template.
- **Storage:** every block device mapping becomes a volume, also from a launch template. The volumes show on a later DescribeInstances, about half a second after RunInstances. A size under the snapshot's answers `InvalidBlockDeviceMapping`; the limits of a volume type (125 GiB for st1) and an unknown snapshot are not checked, so the form checks the first. A KMS key that does not exist, or `alias/aws/ebs`, lets RunInstances succeed and leaves an instance without volumes.
- **Overrides of a launch template** replace whole members of RunInstances: one changed volume sends all volumes (a removed one with `NoDevice`), a change of a volume's type, IOPS or throughput sends all three as the form shows them, and a changed tenancy sends the placement group and the zone too. Network interfaces next to an instance-level subnet or security groups are refused, also when one side comes from the template. So a launch from a template with a network interface sends all network settings as interface 0, together with a new security group or the picked subnet.
- **Data volumes of an AMI** are not created at launch, unlike in AWS: only the root volume and the mappings of the request or the template become volumes.
- **User data size:** the limit of 16,384 bytes counts the base64 text, where AWS counts the bytes before encoding. So 12,289 to 16,384 bytes are refused with `InvalidParameterValue` "User data accepts at most 16384 bytes", in RunInstances, launch templates and ModifyInstanceAttribute. The forms keep the limit of AWS and show the emulator's message.
- **Volumes without a type:** a data volume becomes gp2, and the root volume takes the type of the AMI. The forms show that type for a template that stores none.
- **Public IP:** `NetworkInterfaces[0].AssociatePublicIpAddress=false` launches without a public IP; default subnets map one otherwise. With several interfaces, `true` is refused and none is assigned by default.
- **Network interfaces at launch:** the number is checked against the instance type, and all must be in one zone. The interface type, ENA Express, the number of ENA queues and the number of secondary addresses are not checked against the type, so the form does. `PrivateIpAddresses` is ignored: only `PrivateIpAddress` and `SecondaryPrivateIpAddressCount` work. IPv6 addresses and prefixes answer 501.
- **Tenancy** `dedicated` is honoured (Placement.Tenancy), and so is `host` with a host ID. RunInstances drops `Affinity`, so only the placement dialog of an instance offers it. Without a subnet the instance starts in the first zone, also when its host is in another one.
- **Spot** through `InstanceMarketOptions` launches an instance with the lifecycle `spot` and its Spot request. The emulator does not compare the maximum price with the Spot price, and accepts a one-time request with the `stop` behavior, which AWS refuses; the form does not offer that.
- **Settings the instance type does not support:** bandwidth weighting, nested virtualization, Nitro Enclaves and CPU credits are accepted on any type, so the form checks them with DescribeInstanceTypes. CPU options are checked: both counts are needed, and the core count must be one of the type's valid cores. The valid cores of the console's instance type export differ from the emulator's for some types, so the form offers the emulator's.
- **Hibernation** needs an encrypted root: otherwise `UnsupportedHibernationConfiguration` "For hibernation, the root device volume must be encrypted."
- **Launch templates:** names are 3-128 letters, digits and `()./-_` (`InvalidParameterValue` otherwise); a taken name gives `InvalidLaunchTemplateName.AlreadyExistsException` (409); empty data gives `MalformedInput`. A template's network interface 0 (subnet, groups, public IP) and Placement zone are honoured by RunInstances. The default version cannot be deleted (`InvalidParameterValue`). GetLaunchTemplateData answers every setting of an instance, with its network interface, its private addresses and its zone. A template from that answer is refused at launch, so Playground leaves these out, and asks for as many secondary addresses instead. Default CPU counts and tags with the prefix `aws:` are left out too.
