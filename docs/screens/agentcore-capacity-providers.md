# Amazon Bedrock AgentCore: capacity provider screens

Capacity providers describe the EC2 infrastructure that agents run on. Shared chrome, side navigation and routes are in `agentcore.md`, the agents themselves in `agentcore-runtime.md`. Labels are verbatim from the capture unless they are listed under "Built without a capture".

## Captures used

Saved console page of 2026-11-20: `18-capacity-providers.html`. Only the list page without capacity providers was captured.

## Capacity providers (`/bedrock-agentcore/capacity-providers`)

- **Header**: h1 "Capacity providers (`<n>`)" with Refresh, Delete, Edit, Duplicate and "Create capacity provider" (primary). Description "Use capacity providers to define the EC2 infrastructure your agents run on. Specify instance types, networking, and storage - AWS handles provisioning and scaling automatically."
- After it, Playground says on every page and form of this area, and next to the field of the agent forms: "The emulator keeps capacity providers but starts no EC2 instances: an agent that uses one runs like any other agent."
- Search "Find capacity providers". Columns Name, Capacity provider ID (added: names repeat), Status, Last updated. Empty state "No capacity providers".
- While a status is Creating, Updating or Deleting, the pages refresh themselves, and Delete and Edit are disabled with the reason.

## Built without a capture

- **Create capacity provider** (`.../capacity-providers/create`), in containers:
  - "Capacity provider details": "Name" (a letter, then letters, numbers and underscores, 48 in all) and "Description - optional" (4096 characters).
  - "Permissions": the service role field of the other AgentCore forms. A new role trusts AgentCore and has no EC2 permissions.
  - "Instances": "Operating system" ("Linux (Arm64)", "Linux (x86_64)"), "Allowed instance types" (1 to 30, the types of the EC2 service that run the operating system; another operating system clears the choice), "Idle instance timeout - optional" and "Maximum lifetime - optional" (60 to 1,209,600 seconds).
  - "Network": "VPC", "Subnets", "Security groups".
  - "Storage": "Free space on the root volume - optional" (1 to 65,536 GiB) and "Persistent volumes - optional" (up to 5 rows with "Name", "Size (GiB)" and "Volume type").
  - An empty optional field is not sent, so the service uses its default.
- **Duplicate** opens the create form with `?duplicate=<id>`, filled with the settings of that capacity provider and the name `<name>_copy`. The form names the settings that it has no field for; the API copies them from the source.
- **Capacity provider details** (`.../capacity-providers/<id>`): header the name; actions Delete, Edit, Duplicate. "Capacity provider details": Capacity provider ID, ARN (copy), Status, Description, Service role (copy), Created, Last updated. "Infrastructure": the settings of the create form, and a line that names the stored settings that Playground does not show. Tables "Persistent volumes (`<n>`)" and "Agent versions (`<n>`)" with links to the agents.
- **Edit capacity provider**: a dialog with the description, the only setting that the service changes. It can be changed but not removed. After a change made elsewhere the API answers 409; the dialog keeps the typed text and names the description that the next save replaces.
- **Delete capacity provider**: the typed confirmation with the ID. It names the agents that have to be deleted first.
- **Agents**: the container "Capacity provider - optional" on the deploy and the update form, with "No capacity provider" first, and "Capacity provider" (link) on the agent details. When the agent was given another one elsewhere, the API answers 409, the form names the new one, and the next save replaces it. A newly chosen capacity provider that was deleted meanwhile is refused; a stored one that is gone blocks no other change.

## Left out

| Item                                                                                    | Reason                                                                                         |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Monitoring, SSH key pair, instance profile, Capacity Reservation, licenses, CPU options | No fields, and no effect without instances. Named on the details page and copied by Duplicate. |
| Encryption, IOPS and throughput of the volumes, instance store volumes                  | The same.                                                                                      |
| Mounting a volume in an agent                                                           | No field; an update of the agent keeps what is stored.                                         |
| Tags                                                                                    | The emulator takes tags at the creation but answers 400 when they are read or changed.         |

## Emulator behaviour

- **No instance starts.** Neither a capacity provider nor an agent that names one creates an EC2 instance or a launch template, and the agent answers as without it.
- **Create:** names match `[A-Za-z][A-Za-z0-9_]{0,47}` and are not unique. The role must exist and trust AgentCore (400). Subnets, security groups and instance types are not checked. Two volumes can have the same name, so the form refuses that itself. A volume without a type becomes `gp3`.
- **Statuses:** create, update and delete take about 3 seconds each (`CREATING`, `UPDATING`, `DELETING`). A change while the capacity provider is created or deleted answers 409.
- **Update** changes only the description, which cannot be emptied.
- **Delete** answers 400 while any version of an agent names the capacity provider. The versions go with their agent only, so taking the latest version off the capacity provider is not enough.
- **Agents:** the ARN of a capacity provider that does not exist is taken. UpdateAgentRuntime removes the capacity provider when it is not sent; the API therefore sends the stored one with every other change.
- **Agent versions** of an unknown capacity provider answer 403.
