# Amazon Bedrock AgentCore: capacity provider screens

Capacity providers describe the EC2 infrastructure that agents run on. Shared chrome, side navigation and routes are in `agentcore.md`, the agents themselves in `agentcore-runtime.md`. Labels are verbatim from the capture unless they are listed under "Built without a capture".

## Captures used

Saved console page of 2026-11-20: `18-capacity-providers.html`, the list page without capacity providers. Saved console pages of 2026-12-28: "Create capacity provider" with every section open, and its panels "Add volume" and "Choose instance types". The details page, the dialogs and the list with entries were not captured.

## Capacity providers (`/bedrock-agentcore/capacity-providers`)

- **Header**: h1 "Capacity providers (`<n>`)" with Refresh, Delete, Edit, Duplicate and "Create capacity provider" (primary). Description "Use capacity providers to define the EC2 infrastructure your agents run on. Specify instance types, networking, and storage - AWS handles provisioning and scaling automatically."
- After it, Playground says on every page and form of this area, and next to the field of the agent forms: "The emulator keeps capacity providers but starts no EC2 instances: an agent that uses one runs like any other agent."
- Search "Find capacity providers". Columns Name, Capacity provider ID (added: names repeat), Status, Last updated. Empty state "No capacity providers".
- While a status is Creating, Updating or Deleting, the pages refresh themselves, and Delete and Edit are disabled with the reason.

## Create capacity provider (`.../capacity-providers/create`)

- **"Capacity provider detail"**
  - "Name", filled in with "capacity_provider_" and a suffix. "Enter a unique name for this capacity provider.", "Valid characters are letters, digits, and underscores. Must start with a letter. Maximum 48 characters."
  - "Operating system", a list: "Linux (64-bit x86)" (chosen) and "Linux (64-bit Arm)" (built without a capture). "Choose the operating system of your EC2 instance. This determines which software and applications are compatible with your environment." Another operating system clears the instance types.
  - "Allowed instance types" (c6a.large chosen), "Include EC2 instance types that meet your workload requirements.", placeholder "Choose instance types", "Max is 30.", with the types of the EC2 service that run the operating system. The button "Choose instance types" opens the panel.
  - "Security", "Configure network access and security for your EC2 instances.": "VPC" ("Choose a VPC to control network access and security for EC2 instances.", placeholder "Select a VPC", Refresh). "Subnets" and "Security groups" show once a VPC is chosen (built without a capture).
  - "Additional details": "Description - _optional_" (placeholder "Enter description", "Maximum 4,096 characters.").
- **"Storage configurations (`<n>`)"**: Delete, Edit, "Add volume" (up to 5). "Configure EBS (Elastic Block Store) volumes that attach to your EC2 instances for persistent storage. The volume(s) will be created when this capacity provider is created." Table with Name, Type, Source ("New volume", or the ID of the snapshot). The form starts with one volume.
- **"Service access"**
  - "Instance profile - _optional_", "An instance profile is an IAM container that attaches an IAM role to your compute instance, granting the permissions needed to access AWS resources.": the profiles of the EC2 service, or a typed ARN. The console chooses between an existing and a new role here.
  - "Infrastructure role", "This role is used to manage EC2 instances on your behalf.": "Use an existing service role", "Create a new service role" (chosen), then "Service role", filled in with "AmazonBedrockAgentCoreCapacityProviderDefaultRole\_" and a suffix. The new role trusts AgentCore and has no EC2 permissions.
- **"Advanced configurations"**, "Configure capacity reservation, SSH key, and the lifecycle of the instances." The console names the license specification in place of the lifecycle.
  - "Capacity reservation preference", "Define how your instances access compute capacity.": "Use on-demand" (chosen, "Instances run in on-demand capacity and do not use capacity reservations."), "Use reservation if available, otherwise use on-demand" ("Instances can run in any open capacity reservation with matching attributes.") and "Use reserved only" ("Instances only run in capacity reservations. If capacity isn't available, the instance fails to launch."). "Use reserved only" shows "Capacity Reservation ID - _optional_" (the active ones of the EC2 service, or a typed ID) and "Resource group ARN - _optional_" (both built without a capture), of which one is taken. A copy of a capacity provider without a preference also has "Service default".
  - "SSH key - _optional_", "Use an SSH key to enable remote access to your instances. Choose an existing key or create new." (link in a new tab): switch "Use SSH key", which shows "Key pair name" (built without a capture).
  - "Nested virtualization - _optional_", "Allow your instances to run hypervisors such as KVM.": switch "Enable nested virtualization".
  - "Free disk space", "Specify the disk space guaranteed to be available to your agents on each instance. The operating system is stored separately and doesn't count against this amount.", placeholder "8", "Minimum is 2 GiB, maximum is 65,000 GiB. Defaults to 8 GiB."
  - "Instance lifecycle", "Control how long your instances stay active and when they're automatically terminated.": "Idle instance timeout" (15 minutes, "Specify the duration of inactivity after which an instance is automatically stopped.", "Enter a valid duration up to 20160 minutes.") and "Instance max lifetime" (8 hours, "Specify the maximum duration for an instance before it is permanently terminated.", "Enter a valid duration up to 336 hours.").
  - "Monitoring and root volume - _optional_" is an addition of Playground for settings that the console does not offer. It is closed until something in it is set or wrong: "Monitoring" ("Service default", "Basic", "Detailed"), "Root volume type", "IOPS - _optional_", "Throughput - _optional_", "Encryption" and "AWS KMS key".
- Information at the end: "Once created, only the description for this capacity provider can be edited."
- An empty optional field is not sent, so the service uses its default.

### Panel "Volume: `<name>`"

"Add volume" opens it with a name, 14 GiB, 125 MiB/s and 3000 IOPS filled in, and "Edit" with the values of the volume.

- "Name", "Valid characters are a-z, A-Z, 0-9, \_ (underscore) and - (hyphen). The name can have up to 48 characters." Names are unique in the form.
- "Volume type", "Choose the volume type to match your workload requirements for optional performance and cost.": "General purpose SSD (gp3)" and the other EBS types (their names are built without a capture).
- "Volume source": "New volume" ("Creates a blank volume with no existing data.") and "Restore from a snapshot" ("Creates a volume with restoring data from a snapshot."), which shows "Snapshot ID" (built without a capture).
- "Volume size" in GiB, "Specify the storage capacity for this volume.", "Maximum is 65,536 GiB."
- "Throughput" in MiB/s, "Specify how much data transfers to and from this volume per second.", "Value must be between 125 - 2,000." Only for gp3.
- "IOPS", "Specify input/output operations per second to control volume performance. Higher values enable faster read/write speeds for agents.", "Value must be between 3,000 - 80,000." for gp3, 100 to 64,000 for io1 and 100 to 256,000 for io2.
- "Encryption" ("Service default (encrypted)", "Encrypted", "Not encrypted"), an addition of Playground.
- "KMS key - _optional_", "The data for this volume is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings.": checkbox "Use custom KMS key", which shows "AWS KMS key" (an ARN, not an alias).
- Cancel, "Add volume" ("Save changes" for a volume of the form, built without a capture).
- Another type removes IOPS and throughput, and a note at the type names what was removed unless it was the default. Encryption, key and snapshot stay. A value that does not fit the type, as a copy can have one, shows until it is emptied.

### Panel "Choose instance types"

"Filter instance types by CPU, memory, architecture, and network performance." Table "Matching instance types (`<chosen>`/`<all>`)" with a checkbox for each type, search "Find resources" and 10 types on a page. Columns Instance type, CPU (vCPU), Memory (MiB), Architecture, Network performance. Cancel, "Choose instance types". Playground says "Choose up to 30 instance types.", the limit of the service; the console says 5.

## Built without a capture

- **Duplicate** opens the create form with `?duplicate=<id>`, filled with the settings of that capacity provider and the name `<name>_copy`. A volume that is renamed keeps its settings. The form names the settings that it has no field for, and sends them as they were read. The copy needs nothing more of the source, so it also works when the source was deleted meanwhile.
- **Capacity provider details** (`.../capacity-providers/<id>`): header the name; actions Delete, Edit, Duplicate. "Capacity provider details": Capacity provider ID, ARN (copy), Status, Description, Infrastructure role (copy), Created, Last updated. "Infrastructure": the settings of the create form, and a line that names the stored settings that Playground does not show. "Root volume". Tables "Storage configurations (`<n>`)" with every setting of a volume and "Agent versions (`<n>`)" with links to the agents.
- **Edit capacity provider**: a dialog with the description, the only setting that the service changes. It can be changed but not removed. After a change made elsewhere the API answers 409; the dialog keeps the typed text and names the description that the next save replaces.
- **Delete capacity provider**: the typed confirmation with the ID. It names the agents that have to be deleted first.
- **Agents**: the field "Capacity provider" on "Create runtime" and "Update agent", which the compute type "Instances" shows, and "Capacity provider" (link) on the agent details. When the agent was given another one elsewhere, the API answers 409, the form names the new one, and the next save replaces it. A newly chosen capacity provider that was deleted meanwhile is refused; a stored one that is gone blocks no other change.

## Left out

| Item                                                            | Reason                                                                                         |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Instance store volumes, license specifications, propagated tags | No fields, and no effect without instances. Named on the details page and copied by Duplicate. |
| A new role for the instance profile                             | Playground makes only the infrastructure role. An instance profile is made in IAM.             |
| Mounting a volume in an agent                                   | No field; the agent forms list a stored volume and keep it.                                    |
| Tags                                                            | The emulator takes tags at the creation but answers 400 when they are read or changed.         |

## Emulator behaviour

- **No instance starts.** Neither a capacity provider nor an agent that names one creates an EC2 instance or a launch template, and the agent answers as without it.
- **Create:** names match `[A-Za-z][A-Za-z0-9_]{0,47}` and are not unique. The role must exist and trust AgentCore (400). Subnets, security groups and instance types are not checked. Two volumes can have the same name, so the form refuses that itself. A volume without a type becomes `gp3`.
- **Additional settings** are stored as they are sent. The emulator checks only how a value looks: a key pair, an instance profile, a KMS key, a snapshot or a reservation does not have to exist, IOPS (100 to 256,000) and throughput (125 to 2,000) are taken for every volume type, and so are a KMS key together with "not encrypted" and every combination of the Capacity Reservation settings.
- **Statuses:** create, update and delete take about 3 seconds each (`CREATING`, `UPDATING`, `DELETING`). A change while the capacity provider is created or deleted answers 409.
- **Update** changes only the description, which cannot be emptied.
- **Delete** answers 400 while any version of an agent names the capacity provider. The versions go with their agent only, so taking the latest version off the capacity provider is not enough.
- **Agents:** the ARN of a capacity provider that does not exist is taken. UpdateAgentRuntime removes the capacity provider when it is not sent; the API therefore sends the stored one with every other change.
- **Agent versions** of an unknown capacity provider answer 403.
