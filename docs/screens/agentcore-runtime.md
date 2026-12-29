# Amazon Bedrock AgentCore: runtime (Overview, Agents)

Screens of the runtime area: the service home and the agents built on AgentCore Runtime. Shared chrome, side navigation, scope and the AgentCore emulator probe are in `agentcore.md`. Labels are verbatim from the console unless marked "(convention)". `docs/service-coverage/agentcore.md` records what is built.

## Captures used

Saved console pages of 2026-11-20:

| File               | Screen                                      |
| ------------------ | ------------------------------------------- |
| `01-overview.html` | Overview (`/bedrock-agentcore/home`)        |
| `02-agents.html`   | Agents, empty (`/bedrock-agentcore/agents`) |

The empty Agents page was saved again on 2026-12-28, after AWS had changed it.

The account had no agents, so the agent list with agents, the agent details and the endpoints were not captured: they are built from console conventions (see "Built without a capture"). "Create runtime" was saved on 2026-12-28.

## Overview

Route `/bedrock-agentcore/overview` (the console's `/bedrock-agentcore/home`). Breadcrumbs "Amazon Bedrock AgentCore" > "Overview". Document title `Overview | Amazon Bedrock AgentCore | us-east-1`.

Captured:

- No page title (h1). An h2 header "Welcome to AgentCore", then the text "Amazon Bedrock AgentCore is a modular set of capabilities to build, deploy and operate production-grade agents securely and scalably using any framework and model."
- Four containers in a 2-column grid (two rows), each with an h3 title, one line of text and a primary link:

| Title                    | Text                                                                                            | Link                          |
| ------------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------- |
| Build an agent           | Create a new agent with the harness, or deploy your own code to the runtime.                    | Create agent                  |
| Observe your agents      | Track latency, token usage, and errors in real time, and debug any session with full traces.    | View agent activity           |
| Evaluate your agents     | Measure quality with built-in and custom evaluators, from correctness to tool-calling accuracy. | Set up evaluator              |
| Explore all capabilities | Learn more about what you can do with AgentCore.                                                | Read the docs (external link) |

Playground keeps the header, the text and two cards side by side at the capture's width (6 of 12 columns), each linking to a Playground page:

- "Build an agent"; "Create agent" opens Agents (`/bedrock-agentcore/agents`).
- "Evaluate your agents": the text without custom evaluators ("Measure quality with built-in evaluators, from correctness to tool-calling accuracy."); "Set up evaluator" opens Evaluations (`/bedrock-agentcore/evaluations`, batch evaluations with built-in evaluators).
- Left out: "Observe your agents" (Observability is not built) and "Explore all capabilities" (an external documentation link).

## Agents

Route `/bedrock-agentcore/agents`. Breadcrumbs "Amazon Bedrock AgentCore" > "Agents". Document title `Agents | Amazon Bedrock AgentCore | us-east-1`.

### Empty (captured)

- Page title (h1) "Agents", no actions.
- One container: h2 "You don't have any agents yet", description "Choose how you want to build your first agent."
- Inside it, a 3-column grid of containers, each with an h3 title, a paragraph and a secondary link:
  - "Use a managed harness" / "Pick a model, write a prompt, and add tools. The harness runs the agent loop." / "Quick create agent"
  - "Bring your own code" / "Deploy an agent built with any framework on a serverless runtime." / "Create runtime agent"
  - "Customize a harness" / "Configure the model, tools, memory, skills, and permissions before you create, including your own IAM role." / "Create harness agent"
- Under the grid, on one line: "Setting up tools first?" and the link "Create a gateway".

Playground shows the same container. "Quick create agent" and "Create harness agent" both open "Create harness" (`agentcore-harness.md`), as the links of the saved page do. "Create runtime agent" opens the create form; "Create a gateway" opens Gateways (`/bedrock-agentcore/gateways`).

### With agents (built without a capture)

- Page title (h1) "Agents".
- Table "Harnesses" (`agentcore-harness.md`), then table "Agent runtimes" with the count in parentheses: the agents deployed from an image or code. Both show once there is one of either kind.
- Actions in order: refresh (icon), "Delete", "Create runtime agent" (primary).
- Single selection (radio, "Select <name>").
- Columns: "Name" (link to the agent), "ID", "Status", "Version", "Last updated".
- Text filter "Find agents"; "No matches" / "No agents match the filter." / "Clear filter". Pagination and the preferences cog ("Page size", "10 agents").
- Statuses (convention): "Ready" (success), "Creating", "Updating", "Deleting" (in progress), "Create failed", "Update failed", "Delete failed" (error). The list refreshes every 2 seconds while an agent is creating, updating or deleting.

## Create runtime

Route `/bedrock-agentcore/agents/create`, side navigation closed. Breadcrumbs "Agents" > "Create runtime". Document title `Create runtime | Amazon Bedrock AgentCore | us-east-1`. Labels are verbatim from the saved console page of 2026-12-28, except for the parts under "Not in the capture".

- Title (h1) "Create runtime" with Info, description "This workflow provides a streamlined process for deploying externally-developed runtimes on Amazon Bedrock AgentCore with enterprise-grade security and scalability."
- Container **"Runtime details"**:
  - "Name", filled in with `hosted_agent_<5 characters>`, "Valid characters are a-z, A-Z, 0-9 and _ (underscore). The name can have up to 48 characters."
  - "Runtime platform versions": "V1" (default) or "V2 - _recommended_".
  - "Compute type" with Info: "microVMs" (default) or "Instances - _new_". Instances and V2 exclude each other, as the text of "Instances" says.
  - Expandable "Additional details" (open): "Description - optional", "Description must be 0 to 4096 characters."
- Container **"Agent source"**:
  - "Source type" as tiles: "S3 Source" (default) and "ECR Container".
  - "S3 configuration": "Upload to S3" or "Choose from an existing S3 bucket" (default, as in the capture).
  - Choose from an existing S3 bucket: the warning about the Region of the bucket, "Language runtime version" (Python 3.14 to 3.10, Node.js 22; default Python 3.14), one row with "S3 URI" (`s3://bucket/`), "Object version", "View" and "Browse S3", then "Agent entry point" (one or two parts).
  - Upload to S3: the same warning, "Language runtime version", one row with "Destination folder" (`s3://bucket/`), "View" and "Browse S3", then "Upload agent file to destination folder" with "Choose file" and "File size must not exceed 250MB.", and "Agent entry point".
  - ECR Container: "Image URI", "The location of the container image to use for your agent.", placeholder "Enter image URI", with "View" (the repository in Amazon ECR) and "Browse images" beside it.
  - "Object version" is a select with the versions of the object. It is disabled until the URI names an object. "View" opens the object in S3.
- Expandable container **"Permissions"**, "Configure IAM permissions for resource access and encryption.":
  - "IAM permissions", "To access other AWS services and resources you need an IAM role. Choose a role with the right permissions."
  - Tile "Create default role" (default): "A new role will be created with the necessary permissions." and "Role name", filled in with `AmazonBedrockAgentCoreRuntimeDefaultServiceRole-<5 characters>`, "Maximum 64 characters. Use alphanumeric and +=,.@-_ characters."
  - Tile "Use another role": a select without a visible label, placeholder "Choose an existing role", of the roles of the account, those that trust `bedrock-agentcore.amazonaws.com` first, a refresh button and "Create new role" (opens IAM in a new tab).
  - (convention) On every AgentCore form a new role is created with the save and deleted again when the service refuses the save, so a second try starts over. It stays when a browser or a harness got the same role meanwhile. A role that could not be deleted, or that may exist after a lost answer, is named in the message.
- Expandable container **"Inbound Auth"**:
  - "Protocol": "HTTP" (default), "MCP", "A2A", "AG-UI", each with its port and path. Another protocol changes the port and the path below, but not one that was typed.
  - "Inbound Auth Type": "Use IAM permissions" (default) or "Use JSON Web Tokens (JWT)".
  - "JWT schema configuration" as tiles: "Quick create configurations with Cognito (recommended)" or "Use existing Identity provider configurations" (default, as in the capture). "Update agent" does not have it.
  - The limits of a token: audiences, clients ("E.g. Client-name-1") and scopes ("E.g. Client-scope-1") are lists of texts. "Custom claims" has the columns "Name" ("E.g. Client-name-1"), "String type", "Operator" and "Value" ("E.g. string-1") with "Add claim". "Allowed gateways" has rows of "ARN" or "Workload Identity", the text, and a bin, with "Add gateway" and "Add up to <n> more gateways" (10 at most).
  - An existing provider: "Discovery URL" with Info, the info alert "Specify at least one of the JWT additional configurations below.", and "JWT Authorization Configuration" with the checkboxes "Allowed audiences", "Allowed clients" (checked at first), "Allowed scopes", "Custom claims" and "Allowed gateways". Each shows its fields while it is checked. The only one that is checked is disabled, as in the capture.
  - Expandable "Additional configurations" (closed) with "Port configuration - _new_": "Port" (8000 to 12000), "Path" with "/" before it, and the toggle "Enable remote access". It adds rows of "Port" or "Port range", the text ("Enter port value") and a bin, with "Add port" and "You can add up to <n> more ports or port ranges." (5 at most). The first row holds the port of the agent.
- Expandable container **"Filesystem configuration - optional"** (closed until there is one) with "Add filesystem" and the columns "Filesystem type", "Mount path", "Source", "Action"; empty "No filesystems added." "Add filesystem" opens a panel over the right side of the page, below the top bar, with "Cancel" and "Save". While it or a panel of the other AgentCore forms is open, the form behind it can't be used, so nothing that the panel holds is lost or saved in the wrong place. The console leaves the form usable:
  - "Choose where your agent stores files across sessions."
  - "Filesystem type" with the limits per type: "Managed session storage - _preview_", "S3 bucket - _new_" (disabled for platform version V1: "Requires runtime platform version V2."), "S3 files", "Elastic File System (EFS)", each with a description.
  - "Mount path" with "/mnt/" before it, "Enter mount path", and the valid characters with "Character count: <n>/195".
- Expandable container **"Advanced configurations"**, "Configure security, environment variables and virtual machine lifecycle.":
  - "Security", "Select a security type": "Public" (default) or "VPC (Virtual Private Cloud)", which adds "VPC", "Subnets" and "Security groups" (1 to 16 each), each with a refresh button.
  - "Environment variables": "Key" / "Value - optional", both "Enter value", "Add new variable", "You can add up to <n> more variables out of 50."
  - "Lifecycle configurations": "Session idle timeout" (15 minutes) and "Runtime lifecycle" (8 hours), each a number with a unit, 1 minute to 14 days. The first cannot be longer than the second.
- Info alert about the default endpoint, then "Cancel" and "Create runtime". The form has no tags, as the console: they are on the page of the agent.
- **Instances** has "Capacity provider" ("Choose capacity provider", refresh, "View", and a link to create one) and no "Additional configurations", no "Security" and no "Filesystem configuration": the capacity provider has its own network. What was entered there before is not saved. An agent that runs on instances already keeps what it has stored.
- A container that holds a wrong field opens and stays open until the field is right.
- On success: flash "Agent <name> created." and the agent's details page, which refreshes until the status leaves "Creating".

Playground adds a sentence where the emulator does less: under "ECR Container", "Language runtime version", "Path", "Enable remote access" and "Filesystem configuration".

### Not in the capture

Built from console conventions:

- **Upload to S3:** the save uploads the file to `<destination folder>/<agent name>/<random ID>/<file name>`, so that it replaces no file of an older version. After the upload the form shows the file as one of an existing bucket: when the agent is refused, the next save does not upload it again.
- **Quick create:** the save creates a user pool with a prefix domain, a resource server and an app client for machine-to-machine authentication (`POST /api/cognito/user-pools/setup`), and puts the pool's discovery URL and the client into the agent. When the agent is refused, the pool is deleted again. After a lost answer it stays, and the message names it. Deleting the agent does not delete the pool.
- **Browse images:** a dialog with the account's tagged ECR images (`GET /api/bedrock-agentcore/container-images`), each with its push date.
- **Allowed gateways:** the field of an ARN suggests the account's gateways.
- **Custom claims:** the operators "Equals", or "Contains" and "Contains any of" for a string array.
- **Add filesystem:** the fields of an S3 bucket (the bucket and an optional prefix), and "Access point ARN" for the other two types. AWS can also browse the access points.
- The messages of wrong fields, and the units "minutes" and "hours" besides "seconds".

## Agent details (built without a capture)

Route `/bedrock-agentcore/agents/<agent runtime id>` (`?version=<n>` for an older version). Breadcrumbs "Agents" > "<name>" (the id until the agent has loaded). Document title `<id> | Amazon Bedrock AgentCore | us-east-1`.

- Title (h1) the agent name; actions "Delete", "Update agent", "Test agent" (primary).
- An older version shows an info alert "You are viewing version <n>. Version <latest> is the latest version." with the button "View latest version".
- Container "Agent details", with a "Version" select in its header (the versions that the service lists, the latest first and marked "(latest)", each with its date), key-value pairs in 3 columns: "Name", "Agent runtime ID", "Agent runtime ARN" (copy), "Status", "Version", "Description", "Service role" (copy), "Workload identity ARN" (copy), "Created", "Last updated".
- Container "Runtime configuration": "Image URI" (copy), or "Code" (copy), "Object version", "Language runtime version" and "Agent entry point"; "Network mode" and, for a VPC, "Subnets" and "Security groups"; "Runtime platform version", "Protocol", "Port", "Path", "Remote access" (the ports, or "Disabled"), "Session idle timeout", "Runtime lifecycle"; "Capacity provider" (link); "Inbound Auth" ("IAM permissions" or "JSON Web Tokens (JWT)" with its URL, audiences, clients, scopes, required claims and gateways).
- Table "Environment variables" (count): "Key", "Value"; empty "No environment variables" / "This version has no environment variables.".
- Table "Filesystems" (count) with the columns of the form, only for an agent that has some.
- Table "Endpoints" (count), description "The DEFAULT endpoint always serves the latest version.":
  - Actions: refresh (icon), "Delete", "Edit", "Add endpoint" (primary). Single selection; the DEFAULT row cannot be selected.
  - Columns: "Name", "Status", "Live version", "Target version", "Description", "Last updated". Refreshes every 2 seconds while an endpoint is creating, updating or deleting.
  - "Add endpoint" modal: "Endpoint name" (placeholder "Enter endpoint name", the agent name rule), "Description - optional" ("Up to 256 characters."), "Version" (select, latest first); "Cancel", "Add endpoint"; flash "Endpoint <name> added."
  - "Edit" modal "Edit endpoint <name>": "Version", "Description - optional"; "Cancel", "Save changes"; flash "Endpoint <name> updated." Only a changed field is sent, so a new description does not move the endpoint back to the version it had when the dialog opened. Clearing a stored description shows "A description can be changed but not removed."
  - "Delete" modal "Delete endpoint <name>?": "Delete the endpoint <name>? Clients that call it can no longer reach the agent."; "Cancel", "Delete"; flash "Endpoint <name> deleted."
- "Tags" (count), a closed section with "Manage tags" and a table with "Key" and "Value". The dialog "Manage tags" shows the tags of AWS services for reading, saves only what the user changed, and stays open with the error when a save is refused. Flash "Tags updated."
- "Delete" (agent): typed confirmation "Delete <name>?", "Delete the agent <name> and all its versions? You can't undo this action.", 'To confirm deletion, type the agent name or "delete".' (the field of the harness dialog), "Delete". When the emulator refuses because the agent still has endpoints besides DEFAULT, the dialog keeps the typed word, shows the warning "This agent has endpoints that must be deleted before the agent can be removed." with the endpoint names, and the button becomes "Delete endpoints and agent". On success: flash "Agent <name> deleted." and the Agents page, where the agent shows "Deleting" until it is gone. The Agents list's "Delete" uses the same dialog.

## Update agent (built without a capture)

Route `/bedrock-agentcore/agents/<agent runtime id>/update`, side navigation closed. Breadcrumbs "Agents" > "<name>" > "Update agent". Document title `Update agent | Amazon Bedrock AgentCore | us-east-1`.

- Title (h1) "Update <name>", description "Saving creates version <latest + 1>. The DEFAULT endpoint moves to the new version."
- The sections of "Create runtime" without the name, filled from the latest version. "Permissions" opens on "Use another role" with the current role. The VPC is the one of the stored subnets. Advertised scopes of a token are shown under the JWT fields and saved with them.
- Footer: "Cancel", "Update agent". Flash "Agent <name> updated to version <n>." and the details page.
- Only what the user changed is sent, environment variables one by one, so a setting that the form does not have and a change made elsewhere stay. Settings that make sense only together are saved as one unit: the source (image, or code location with runtime and entry point), the network with its VPC, the inbound authorization, the allowed ports, the file systems, the two session times, and the capacity provider. If a unit that the user changed was also changed elsewhere, the save is refused and "The agent changed since you opened this page" stands above the buttons. The unit stays as the user has it, the other fields show the new version, and the alert names every stored value that the next save replaces. That save goes through. The session idle timeout cannot be longer than the runtime lifecycle ("Enter at most the runtime lifecycle."), also when only one of the two is changed. A file system of a type that the form cannot add, such as a volume of a capacity provider, is listed and can be removed. A stored variable key with a space at its start or end stays as it is. Without a change nothing is sent and the details page opens. If the agent was deleted meanwhile: "Nothing was saved. It was deleted since you opened this page."

## Test agent (built without a capture)

Route `/bedrock-agentcore/agents/<agent runtime id>/test`. Document title `Test agent | Amazon Bedrock AgentCore | us-east-1`.

- Header "Test agent", "Send a request to an endpoint of the agent and read what it answers."; breadcrumbs "Agents" > `<agent>` > "Test agent".
- Alert: "The emulator runs the code of agents that are deployed as Python code from Amazon S3. Agents from a container image or with Node.js code answer with an error." It is a warning for such an agent. For an agent with a JSON Web Token authorizer it adds "It does not ask for the JSON Web Token that this agent expects."
- Container "Request": "Endpoint" (select, the endpoints with their live version), "Session ID" ("Requests with the same session ID belong to one session. It stays open until you end it or it times out, also when you leave this page.", 33 to 256 letters, numbers, hyphens and underscores, "New session" fills in a new one; neither can change while a request runs), "Payload" (JSON editor, "The JSON that your agent's code receives."). Buttons "Send" (primary), "Cancel" (while a request runs) and "End session" (enabled once a request with this session ID reached the agent's code, also when the code failed; it then fills in a new ID).
- **Cancel** ends the call from the API to the emulator, as does leaving the page. The answer area then says "You canceled the request" and that code which the agent has already started runs to its end: the emulator does not stop it, and it does not know the session before the code is done.
- Container "Answer" with the link "View logs in CloudWatch" (the log group of the endpoint): "Content type", "Size", "Session ID" and the answer, JSON indented with its numbers as the agent wrote them. An empty answer shows "The answer is empty." An answer that is not text shows "The answer is not text, so it is not shown." A failure shows the message of the emulator under "The agent did not answer".
- The answer is shown once it is complete; a stream is not shown while it arrives.

## Left out

| Item                                                   | Reason                                                                                                               |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Overview "Observe your agents" / "View agent activity" | Observability is not built (feature state, no emulator operations).                                                  |
| Overview "Explore all capabilities" / "Read the docs"  | An external documentation link, not a Playground page.                                                               |
| Delete one version                                     | `DeleteAgentRuntime` with a version works, but the console offers no such action for agents (convention); not built. |
| Create runtime: "Start with a template"                | The templates are AWS's own code, which Playground does not have.                                                    |
| Create runtime: "IAM for agents" (preview)             | A preview of AWS that the emulator does not have.                                                                    |
| Create runtime: "Privileged mode"                      | Not offered: the emulator starts no containers and no instances.                                                     |
| Create runtime: quick create of a capacity provider    | "Create capacity provider" is a page of its own.                                                                     |
| Create runtime: browse the access points               | Playground has no Amazon EFS and no S3 Files, so the ARN is typed.                                                   |
| Create runtime: volumes of a capacity provider         | The emulator starts no instances and mounts nothing. A stored one is listed and can be removed.                      |
| Create runtime: "VPC security" of an identity provider | Needs a private endpoint in Amazon VPC Lattice, which the emulator does not have.                                    |
| "Browse S3" for the .zip file and the folder           | Chooses a bucket. The key is typed.                                                                                  |
| Request headers and hooks of an agent                  | No fields; an update keeps what is stored.                                                                           |

## Emulator behaviour

Probed 2026-11-20 with the JS SDK (release 1.0.533), on top of the write probe in `agentcore.md`:

- **Release 1.0.1111 (probed 2026-12-08):** ECR reports `repositoryUri` as its registry listener (`127.0.0.1:9301/<name>`), which the image URI pattern refuses, so Playground builds the suggestions as `<account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>` from the repository ARN.
- **Names:** agent and endpoint names must match `[a-zA-Z][a-zA-Z0-9_]{0,47}` (400 `ValidationException` otherwise). A duplicate agent name answers 409 `ConflictException` ("an agent runtime named <name> already exists"); a duplicate endpoint name 409. The agent runtime id is `<name>-<10 characters>`; endpoint ids are `<name>-<10 characters>` too (DEFAULT: `DEFAULT-<10 characters>`).
- **Validation on create and update:** the container URI must match the ECR pattern `(([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com(\.cn)?|public\.ecr\.aws)/<repository>(:<tag>)?(@<digest>)?`; the image is never pulled. The role must exist and trust `bedrock-agentcore.amazonaws.com`, otherwise 400 "Role validation failed for '<arn>'. Please verify that the role exists and its trust policy allows assumption by this service". Environment variable keys are not checked. Protocols HTTP, MCP, A2A and AGUI are all accepted.
- **Source:** an agent from code needs an object that exists (400 otherwise) and an entry point of one or two parts. Python code runs when the agent is invoked, also a plain HTTP server on port 8080. A container image and Node.js code answer 424 ("this emulator starts no container", "holds no engine for it").
- **Invocation:** the code runs anew for each request, so nothing stays in its memory between two requests of a session. An answer of an entry point is `application/json`, a generator is one `text/event-stream` body, and an async generator is refused. An error in the code answers 424 `RuntimeClientError`; its traceback is in the log group `/aws/bedrock-agentcore/runtimes/<id>-<endpoint>`. The authorizer and the server protocol change nothing: every request goes to `/invocations`.
- **Platform version:** any text is stored, `V1` without one. The version changes nothing in how an agent runs.
- **Port and path:** the server of an agent is called at the stored port. The stored path is ignored: every request goes to `/invocations`. The emulator also stores port 8443, which AWS keeps for itself, so the form refuses it.
- **Allowed ports:** 1 to 5 entries, stored without a check for overlaps. No URL serves them.
- **File systems:** up to 5, each at `/mnt/<one folder>`. Two session storages, the same path twice and a bucket that does not exist are all accepted, so the form checks the first two.
- **Token limits:** claims and allowed gateways are stored. A gateway need not exist. An authorizer without any limit is accepted, which the form refuses.
- **Network and lifecycle:** unknown subnets answer 400. Both lifecycle times must be 60 to 1,209,600 seconds; the emulator does not check their order.
- **Statuses:** a new agent is `CREATING` for about half a second, then `READY`. `GetAgentRuntime` returns `lifecycleConfiguration` (900 and 28800 seconds) and `workloadIdentityDetails` (a workload identity named after the runtime id).
- **Update replaces the whole configuration:** fields left out of `UpdateAgentRuntime` (description, environment variables, protocol) are cleared on the new version, also the authorizer, the allowed headers, the file systems and the lifecycle. The API therefore reads the current version, puts the user's changes on top and sends everything else back as it is. Each update makes a new version (`UPDATING` > `READY`); a second update while `UPDATING` is accepted. Older versions stay readable with `agentRuntimeVersion` (an unknown version answers 404).
- **Endpoints:** their responses carry epoch-second dates where the SDK expects RFC 3339 strings ("RFC-3339 date-times must be expressed as strings"), so the control client rewrites them for `CreateAgentRuntimeEndpoint`, `GetAgentRuntimeEndpoint`, `ListAgentRuntimeEndpoints` and `UpdateAgentRuntimeEndpoint` (`agentcore-clients.ts`). The runtime operations answer RFC 3339 strings. `CREATING` and `UPDATING` last about 3 seconds; an update while `CREATING` answers 409 "The endpoint is currently being modified by another operation. Current status: CREATING. Wait and try again." A new endpoint without a version targets the latest version; an unknown version answers 404. An update keeps the version or the description that it is not sent, and refuses an empty description (400). `liveVersion` follows `targetVersion` once the endpoint is `READY`. The DEFAULT endpoint moves to each new version by itself (`UPDATING`, target = the new version, then live).
- **Versions:** `ListAgentRuntimeVersions` answers every version of an agent, in the order they were made.
- **The emulator lets DEFAULT be updated and deleted** (AWS manages it); Playground does not offer either.
- **Delete:** an agent with endpoints besides DEFAULT answers 409 "This agent has endpoints that must be deleted before the agent can be removed."; once those are deleted (they answer 404 at once) the agent can be deleted right away. A deleted agent stays listed and readable as `DELETING` for about 3 seconds, then answers 404.
