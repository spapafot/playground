# Amazon Bedrock AgentCore: runtime (Overview, Agents)

Screens of the runtime area: the service home and the agents built on AgentCore Runtime. Shared chrome, side navigation, scope and the AgentCore emulator probe are in `agentcore.md`. Labels are verbatim from the console unless marked "(convention)". `docs/service-coverage/agentcore.md` records what is built.

## Captures used

Saved console pages of 2026-11-20:

| File               | Screen                                      |
| ------------------ | ------------------------------------------- |
| `01-overview.html` | Overview (`/bedrock-agentcore/home`)        |
| `02-agents.html`   | Agents, empty (`/bedrock-agentcore/agents`) |

The account had no agents, so the agent list with agents, the create form, the agent details and the endpoints were not captured: they are built from console conventions (see "Built without a capture").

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
- Inside it, a 2-column grid of containers, each with an h3 title, a paragraph and a secondary link:
  - "Use a managed harness" / "Pick a model, write a prompt, and add tools. The harness runs the agent loop." / "Start with harness"
  - "Bring your own code" / "Deploy an agent built with any framework on a serverless runtime." / "Deploy your code"
- Under the grid, on one line: "Setting up tools first?" and the link "Create a gateway".

Playground shows the same container. "Start with harness" opens "Create harness" (`agentcore-harness.md`), "Deploy your code" opens the create form; "Create a gateway" opens Gateways (`/bedrock-agentcore/gateways`).

### With agents (built without a capture)

- Page title (h1) "Agents".
- Table "Harnesses" (`agentcore-harness.md`), then table "Agent runtimes" with the count in parentheses: the agents deployed from an image or code. Both show once there is one of either kind.
- Actions in order: refresh (icon), "Delete", "Deploy your code" (primary).
- Single selection (radio, "Select <name>").
- Columns: "Name" (link to the agent), "ID", "Status", "Version", "Last updated".
- Text filter "Find agents"; "No matches" / "No agents match the filter." / "Clear filter". Pagination and the preferences cog ("Page size", "10 agents").
- Statuses (convention): "Ready" (success), "Creating", "Updating", "Deleting" (in progress), "Create failed", "Update failed", "Delete failed" (error). The list refreshes every 2 seconds while an agent is creating, updating or deleting.

## Deploy your code (built without a capture)

Route `/bedrock-agentcore/agents/create`, side navigation closed. Breadcrumbs "Agents" > "Deploy your code". Document title `Deploy your code | Amazon Bedrock AgentCore | us-east-1`.

- Title (h1) "Deploy your code", description "Deploy an agent built with any framework on a serverless runtime." (the capture's card text).
- Container "Agent details":
  - "Agent name", placeholder "Enter agent name", constraint "Up to 48 characters. Start with a letter and use letters, numbers and underscores (_)."
  - "Description - optional", placeholder "Enter description", constraint "Up to 1,200 characters."
- Container "Agent source":
  - "Source type": "Container image" ("An image in Amazon ECR. The emulator starts no containers, so the agent is stored but cannot answer.", default) or "Code in Amazon S3" ("A .zip file with the code of the agent. The emulator runs Python code, but not Node.js code.").
  - Code: "S3 URI" (the shared S3 field with "Browse S3", "Format: s3://<bucket>/<path>/<file>.zip"), "Object version - optional", "Runtime" (Python 3.14 to 3.10, Node.js 22; default Python 3.13) and "Entry point" ("For example main.py, or opentelemetry-instrument main.py.", one or two parts).
  - Image: "Container image URI", description "The Amazon ECR image the runtime runs. Choose a tagged image from your repositories or enter a URI.", placeholder "Enter or choose an image URI", constraint "Format: <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>". The suggestions are the account's tagged ECR images (`GET /api/bedrock-agentcore/container-images`), each with its repository and push date; "No tagged images in Amazon ECR" when there are none.
- Container "Permissions", description "The service role the agent runtime assumes to reach other AWS resources.": the shared service role field, "Create and use a new service role" (name `AmazonBedrockAgentCoreRuntimeRole_<suffix>`) or "Use an existing service role" (roles that trust `bedrock-agentcore.amazonaws.com` first). On every AgentCore form a new role is created with the save and deleted again when the service refuses the save, so a second try starts over. It stays when a browser or a harness got the same role meanwhile. A role that could not be deleted, or that may exist after a lost answer, is named in the message.
- Container "Network and protocol":
  - "Network mode": "Public" ("The agent runtime reaches the internet and public AWS endpoints.", default) or "VPC" ("The agent runtime reaches the resources in your VPC."), which adds "VPC", "Subnets" and "Security groups" (1 to 16 each).
  - "Server protocol": "HTTP" ("Requests to /invocations on port 8080."), "MCP" ("A Model Context Protocol server at /mcp on port 8000."), "A2A" ("Agent-to-agent requests at / on port 9000."), "AG-UI" ("Agent-user interaction events at /invocations on port 8080."). Default "HTTP". The paths and ports are the SDK's documented defaults.
- Container "Inbound Auth": "Use IAM permissions" (default) or "Use JSON Web Tokens (JWT)" with the fields of a gateway: "Discovery URL", "Allowed audiences", "Allowed clients", "Allowed scopes".
- Container "Session lifecycle", description "How long a session of the agent is kept.": "Idle session timeout" (900) and "Maximum lifetime" (28800), "In seconds, 60 or more." The values are the service's defaults.
- Container "Capacity provider - optional", description "The EC2 infrastructure that the agent runs on, instead of the one of AgentCore.": "Capacity provider" (select, "No capacity provider" first), see `agentcore-capacity-providers.md`.
- Container "Environment variables - optional", description "Key-value pairs the agent reads at startup.": attribute editor "Key" / "Value", placeholders "Enter key" / "Enter value", "Add environment variable", "Remove", empty "No environment variables.", "You can add up to <n> more environment variables." (50 at most).
- Container "Tags - optional": the shared tag editor ("Add new tag").
- Footer: "Cancel", "Deploy agent".
- Errors after the first submit: "Enter an agent name.", "Start with a letter and use only letters, numbers and underscores, up to 48 characters.", "The description can have up to 1,200 characters.", "Enter a container image URI.", "Enter an Amazon ECR image URI such as <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>.", the role field's own errors, "Enter the S3 URI of a .zip file, such as s3://bucket/agent.zip.", "Enter an entry point.", "Enter up to two parts, separated by a space.", "Choose a VPC.", "Choose at least one subnet.", "Choose at least one security group.", "Enter a whole number of 60 or more.", "Enter a key.", "Keys must be unique.", "Use up to 100 characters.".
- On success: flash "Agent <name> created." and the agent's details page, which refreshes until the status leaves "Creating".

## Agent details (built without a capture)

Route `/bedrock-agentcore/agents/<agent runtime id>` (`?version=<n>` for an older version). Breadcrumbs "Agents" > "<name>" (the id until the agent has loaded). Document title `<id> | Amazon Bedrock AgentCore | us-east-1`.

- Title (h1) the agent name; actions "Delete", "Update agent", "Test agent" (primary).
- An older version shows an info alert "You are viewing version <n>. Version <latest> is the latest version." with the button "View latest version".
- Container "Agent details", with a "Version" select in its header (the versions that the service lists, the latest first and marked "(latest)", each with its date), key-value pairs in 3 columns: "Name", "Agent runtime ID", "Agent runtime ARN" (copy), "Status", "Version", "Description", "Service role" (copy), "Workload identity ARN" (copy), "Created", "Last updated".
- Container "Runtime configuration": "Container image URI" (copy), or "Code" (copy), "Object version", "Runtime" and "Entry point"; "Network mode" and, for a VPC, "Subnets" and "Security groups"; "Server protocol", "Idle session timeout", "Maximum lifetime"; "Capacity provider" (link); "Inbound Auth" ("IAM permissions" or "JSON Web Tokens (JWT)" with its URL, audiences, clients, scopes and required claims).
- Table "Environment variables" (count): "Key", "Value"; empty "No environment variables" / "This version has no environment variables.".
- Table "Endpoints" (count), description "The DEFAULT endpoint always serves the latest version.":
  - Actions: refresh (icon), "Delete", "Edit", "Add endpoint" (primary). Single selection; the DEFAULT row cannot be selected.
  - Columns: "Name", "Status", "Live version", "Target version", "Description", "Last updated". Refreshes every 2 seconds while an endpoint is creating, updating or deleting.
  - "Add endpoint" modal: "Endpoint name" (placeholder "Enter endpoint name", the agent name rule), "Description - optional" ("Up to 256 characters."), "Version" (select, latest first); "Cancel", "Add endpoint"; flash "Endpoint <name> added."
  - "Edit" modal "Edit endpoint <name>": "Version", "Description - optional"; "Cancel", "Save changes"; flash "Endpoint <name> updated." Only a changed field is sent, so a new description does not move the endpoint back to the version it had when the dialog opened. Clearing a stored description shows "A description can be changed but not removed."
  - "Delete" modal "Delete endpoint <name>?": "Delete the endpoint <name>? Clients that call it can no longer reach the agent."; "Cancel", "Delete"; flash "Endpoint <name> deleted."
- Table "Tags" (count): "Key", "Value", with "Manage tags". The dialog "Manage tags" shows the tags of AWS services for reading, saves only what the user changed, and stays open with the error when a save is refused. Flash "Tags updated."
- "Delete" (agent): typed confirmation "Delete <name>?", "Delete the agent <name> and all its versions? You can't undo this action.", 'To confirm deletion, type "delete" in the field.', "Delete". When the emulator refuses because the agent still has endpoints besides DEFAULT, the dialog keeps the typed word, shows the warning "This agent has endpoints that must be deleted before the agent can be removed." with the endpoint names, and the button becomes "Delete endpoints and agent". On success: flash "Agent <name> deleted." and the Agents page, where the agent shows "Deleting" until it is gone. The Agents list's "Delete" uses the same dialog.

## Update agent (built without a capture)

Route `/bedrock-agentcore/agents/<agent runtime id>/update`, side navigation closed. Breadcrumbs "Agents" > "<name>" > "Update agent". Document title `Update agent | Amazon Bedrock AgentCore | us-east-1`.

- Title (h1) "Update <name>", description "Saving creates version <latest + 1>. The DEFAULT endpoint moves to the new version."
- The create form's containers without the agent name, filled from the latest version: "Agent details" (description), "Agent source", "Permissions" ("Use an existing service role" with the current role), "Network and protocol", "Inbound Auth", "Session lifecycle", "Capacity provider - optional", "Environment variables - optional". The VPC is the one of the stored subnets. Required claims and advertised scopes of a token are shown under the JWT fields and saved with them.
- Footer: "Cancel", "Update agent". Flash "Agent <name> updated to version <n>." and the details page.
- Only what the user changed is sent, environment variables one by one, so a setting that the form does not have and a change made elsewhere stay. Settings that make sense only together are saved as one unit: the source (image, or code location with runtime and entry point), the network with its VPC, the inbound authorization, the two session times, and the capacity provider. If a unit that the user changed was also changed elsewhere, the save is refused and "The agent changed since you opened this page" stands above the buttons. The unit stays as the user has it, the other fields show the new version, and the alert names every stored value that the next save replaces. That save goes through. The idle session timeout cannot be longer than the maximum lifetime ("Enter at most the maximum lifetime."), also when only one of the two is changed. A stored variable key with a space at its start or end stays as it is. Without a change nothing is sent and the details page opens. If the agent was deleted meanwhile: "Nothing was saved. It was deleted since you opened this page."

## Test agent (built without a capture)

Route `/bedrock-agentcore/agents/<agent runtime id>/test`. Document title `Test agent | Amazon Bedrock AgentCore | us-east-1`.

- Header "Test agent", "Send a request to an endpoint of the agent and read what it answers."; breadcrumbs "Agents" > `<agent>` > "Test agent".
- Alert: "The emulator runs the code of agents that are deployed as Python code from Amazon S3. Agents from a container image or with Node.js code answer with an error." It is a warning for such an agent. For an agent with a JSON Web Token authorizer it adds "It does not ask for the JSON Web Token that this agent expects."
- Container "Request": "Endpoint" (select, the endpoints with their live version), "Session ID" ("Requests with the same session ID belong to one session. It stays open until you end it or it times out, also when you leave this page.", 33 to 256 letters, numbers, hyphens and underscores, "New session" fills in a new one; neither can change while a request runs), "Payload" (JSON editor, "The JSON that your agent's code receives."). Buttons "Send" (primary), "Cancel" (while a request runs) and "End session" (enabled once a request with this session ID reached the agent's code, also when the code failed; it then fills in a new ID).
- **Cancel** ends the call from the API to the emulator, as does leaving the page. The answer area then says "You canceled the request" and that code which the agent has already started runs to its end: the emulator does not stop it, and it does not know the session before the code is done.
- Container "Answer" with the link "View logs in CloudWatch" (the log group of the endpoint): "Content type", "Size", "Session ID" and the answer, JSON indented with its numbers as the agent wrote them. An empty answer shows "The answer is empty." An answer that is not text shows "The answer is not text, so it is not shown." A failure shows the message of the emulator under "The agent did not answer".
- The answer is shown once it is complete; a stream is not shown while it arrives.

## Left out

| Item                                                       | Reason                                                                                                               |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Overview "Observe your agents" / "View agent activity"     | Observability is not built (feature state, no emulator operations).                                                  |
| Overview "Explore all capabilities" / "Read the docs"      | An external documentation link, not a Playground page.                                                               |
| Delete one version                                         | `DeleteAgentRuntime` with a version works, but the console offers no such action for agents (convention); not built. |
| Request headers, file systems, hooks and ports of an agent | No fields; an update keeps what is stored.                                                                           |

## Emulator behaviour

Probed 2026-11-20 with the JS SDK (release 1.0.533), on top of the write probe in `agentcore.md`:

- **Release 1.0.1111 (probed 2026-12-08):** ECR reports `repositoryUri` as its registry listener (`127.0.0.1:9301/<name>`), which the Container image URI pattern refuses, so Playground builds the suggestions as `<account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>` from the repository ARN.
- **Names:** agent and endpoint names must match `[a-zA-Z][a-zA-Z0-9_]{0,47}` (400 `ValidationException` otherwise). A duplicate agent name answers 409 `ConflictException` ("an agent runtime named <name> already exists"); a duplicate endpoint name 409. The agent runtime id is `<name>-<10 characters>`; endpoint ids are `<name>-<10 characters>` too (DEFAULT: `DEFAULT-<10 characters>`).
- **Validation on create and update:** the container URI must match the ECR pattern `(([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com(\.cn)?|public\.ecr\.aws)/<repository>(:<tag>)?(@<digest>)?`; the image is never pulled. The role must exist and trust `bedrock-agentcore.amazonaws.com`, otherwise 400 "Role validation failed for '<arn>'. Please verify that the role exists and its trust policy allows assumption by this service". Environment variable keys are not checked. Protocols HTTP, MCP, A2A and AGUI are all accepted.
- **Source:** an agent from code needs an object that exists (400 otherwise) and an entry point of one or two parts. Python code runs when the agent is invoked, also a plain HTTP server on port 8080. A container image and Node.js code answer 424 ("this emulator starts no container", "holds no engine for it").
- **Invocation:** the code runs anew for each request, so nothing stays in its memory between two requests of a session. An answer of an entry point is `application/json`, a generator is one `text/event-stream` body, and an async generator is refused. An error in the code answers 424 `RuntimeClientError`; its traceback is in the log group `/aws/bedrock-agentcore/runtimes/<id>-<endpoint>`. The authorizer and the server protocol change nothing: every request goes to `/invocations`.
- **Network and lifecycle:** unknown subnets answer 400. Both lifecycle times must be 60 or more; the emulator does not check the upper limit or their order.
- **Statuses:** a new agent is `CREATING` for about half a second, then `READY`. `GetAgentRuntime` returns `lifecycleConfiguration` (900 and 28800 seconds) and `workloadIdentityDetails` (a workload identity named after the runtime id).
- **Update replaces the whole configuration:** fields left out of `UpdateAgentRuntime` (description, environment variables, protocol) are cleared on the new version, also the authorizer, the allowed headers, the file systems and the lifecycle. The API therefore reads the current version, puts the user's changes on top and sends everything else back as it is. Each update makes a new version (`UPDATING` > `READY`); a second update while `UPDATING` is accepted. Older versions stay readable with `agentRuntimeVersion` (an unknown version answers 404).
- **Endpoints:** their responses carry epoch-second dates where the SDK expects RFC 3339 strings ("RFC-3339 date-times must be expressed as strings"), so the control client rewrites them for `CreateAgentRuntimeEndpoint`, `GetAgentRuntimeEndpoint`, `ListAgentRuntimeEndpoints` and `UpdateAgentRuntimeEndpoint` (`agentcore-clients.ts`). The runtime operations answer RFC 3339 strings. `CREATING` and `UPDATING` last about 3 seconds; an update while `CREATING` answers 409 "The endpoint is currently being modified by another operation. Current status: CREATING. Wait and try again." A new endpoint without a version targets the latest version; an unknown version answers 404. An update keeps the version or the description that it is not sent, and refuses an empty description (400). `liveVersion` follows `targetVersion` once the endpoint is `READY`. The DEFAULT endpoint moves to each new version by itself (`UPDATING`, target = the new version, then live).
- **Versions:** `ListAgentRuntimeVersions` answers every version of an agent, in the order they were made.
- **The emulator lets DEFAULT be updated and deleted** (AWS manages it); Playground does not offer either.
- **Delete:** an agent with endpoints besides DEFAULT answers 409 "This agent has endpoints that must be deleted before the agent can be removed."; once those are deleted (they answer 404 at once) the agent can be deleted right away. A deleted agent stays listed and readable as `DELETING` for about 3 seconds, then answers 404.
