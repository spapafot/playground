# Amazon Bedrock AgentCore: harnesses and Playground

The shared chrome, the side navigation and the routes are in `agentcore.md`. A harness is an agent that AgentCore runs from a model, a prompt and tools. Labels are verbatim from the console for the Playground; every other screen is built without a capture, from console conventions and the SDK's inputs.

## Captures used

A saved console page of 2026-11-20: `03-playground.html`, the Playground of an account without harnesses. The card "Use a managed harness" of the Agents page is in `agentcore-runtime.md`.

Saved console pages of 2026-12-28: the Playground with a harness chosen, "Configs" with all its sections, and the open menu "New session". They show no prompt, no answer and no tool request.

## Playground

Route `/bedrock-agentcore/harnesses/playground`, the console's path. Document title `Playground | Amazon Bedrock AgentCore | us-east-1`. Breadcrumbs "Agents" > "Playground".

Captured, centred in one container without a page title:

- "Welcome to Playground" (h2), "Create a new Harness or select an existing Harness to test", "Create new Harness" (primary), "Or", then a select "Select a Harness" beside "Test Harness" (disabled until a harness is selected).

### Chat

`?harness=<harness id>`. The console has no page title here. One frame that fills the window; the labels are captured where nothing else is said.

- **Top row:** select "Harness" (another choice opens that harness), "Session ID" ("Enter session ID"), menu "New session", and a menu with "Hide configs" or "Show configs" and "View harness" (its entries are built without a capture).
  - The session ID is empty until the first prompt gives it a new one. An ID that is entered goes on with that session, and the chat shows only what is said from then on. "Use 33 to 100 characters."
  - "Keep current session active and create new session" ("The prior session will automatically stop based on the lifecycle configuration you have set. Additional usage costs will apply."), "Stop current session and create new session" ("The prior session will stop now (but can be re-activated if re-invoked). No further usage costs will be incurred."), which is disabled until the harness has answered. Flash "Session <id> stopped." A session that is gone already counts as stopped.
- **Left:** the icon button "Copy chat" and the readings "Input", "Output", "Total" and "Latency" of the last answer, "---" before the first one.
- **Prompt:** "Write a prompt (Enter = send, Shift+Enter = new line, Arrow Up/Down = history, Esc = clear)". The arrows go through the prompts that were sent from this page while the field is empty or shows one of them; in a typed text they move the caret.
- **"Configs"** on the right, with a close button. It starts with the settings of the harness, "Model & system prompt" open and the other sections closed. A change counts for the next prompts of this chat and is not saved in the harness. A wrong value opens all sections, is shown at its field, and nothing is sent.
  - "Model & system prompt": "Model" (Info), a card with the name and the ID and the button "Change model", which opens Bedrock's "Select model"; "System prompt".
  - "Tools": the tools with a remove button, and "Add tool". What it offers is built without a capture: browsers, the code interpreter and your gateways.
  - "Skills": "Add skill", with the fields of the harness form (built without a capture).
  - "Parameters": "Inference parameters" with "Temperature" ("Available range: 0.0-2.0"), "Top P" ("Available range: 0.0-1.0") and "Max. tokens" ("Min. input: 1"); "Additional parameters" with "Add parameter" (a name and a value, which is JSON or text; built without a capture). They are disabled while the harness has a model of another provider.
  - "Invocation limits": "Max iterations" ("Maximum number of iterations the Harness can perform"), "Timeout duration" ("Maximum time allowed for the Harness to complete an invocation", "Maximum: 86400 seconds"), "Max tokens" ("Maximum number of output tokens per invocation", "E.g. 16,384").

The messages and answers are built without a capture:

- An empty chat shows what the emulator does: it runs no language model, and of the settings only the model, the tools and the numbers of tokens change its answers.
- The messages ("You") and answers (`<harness name>`), with "<n> input tokens, <n> output tokens" under each answer.
- A tool request shows "The harness asks for the tool <name>." with its input. The prompt field then gives way to "Result of <tool>" ("The emulator runs no tool for a harness. Enter what the tool returns.") and "Send result".
- What a Lambda hook decided shows between the parts of an answer: "Hook <name> (<event>): allowed" or "Hook <name> (<event>): denied - <reason>". A tool request that a hook denied asks for no result, as the harness goes on by itself.
- Only the new message is sent, as the service keeps the conversation of a session. A failure shows under "The harness did not answer", and the prompt stays in the field. After each answer the keyboard focus is in the field for the next prompt.

## Harnesses table

On the Agents page, above "Agent runtimes", once there is a harness or an agent:

- Table "Harnesses" with the count. Actions: refresh (icon), "Delete", "Create harness" (primary). Single selection. Columns "Name" (link), "ID", "Status", "Version", "Last updated". Filter "Find harnesses". It refreshes every 2 seconds while a harness is changing.
- "Delete" (also on the details page): typed confirmation "Delete <name>?", "Delete the harness <name> and all its versions? You can't undo this action.", for a harness with a managed memory the checkbox "Also delete the managed memory" ("The service made the memory <memory id> for this harness. It stays, with everything in it, unless you delete it too."). Flash "Harness <name> deleted.", with "The memory <memory id> stays, with everything in it." when it was not deleted.

## Create harness and Edit

Routes `/bedrock-agentcore/harnesses/create` and `/bedrock-agentcore/harnesses/<harness id>/edit`, side navigation closed. Breadcrumbs "Agents" > "Create harness", or "Agents" > `<name>` > "Edit".

- **Harness details:** "Harness name" (create only; "Up to 40 characters. Start with a letter and use letters, numbers and underscores (_)."), "Model" (the text models and the system inference profiles of Amazon Bedrock, or an entered ID), "System prompt - optional".
- **Tools and memory:** "Tools - optional" (multiselect in groups: the built-in browser and your browsers, the built-in code interpreter, your gateways, and "Other tools of this harness"), "Memory": "Managed memory" (default), "Existing memory" with "Memory resource", or "No memory". Each choice says what happens to the memory: on Edit, "The memory <memory id> stays, with everything in it." under the two that take a managed memory away; the flash says it again. The service cannot manage such a memory again, so "Managed memory" makes a new one. While an earlier memory of a harness with this name is there, an alert "The memory <memory id> is still there" offers "Use this memory", which chooses it as the existing memory.
- **Skills:** "Instructions in Amazon S3 that the agent gets with its prompt." A block "Skill <n>" with "Remove" for each, "Add skill", and "No skills." without one. "S3 URI" with "Browse S3" and the permission it needs: a new service role gets `s3:GetObject` on the objects under the URI and `s3:ListBucket` on their bucket (inline policy `AgentCoreHarnessSkillRead-<id>`), an existing role is never changed, and the field names both permissions and their resources. IAM can't name an S3 URI with `*`, `?` or `${`, so with a new role each such skill says "A new service role can't get permission for an S3 URI with *, ? or ${. Enter another S3 URI or use an existing service role.", also one that is stored. A stored skill of another source is shown as text and kept.
- **Hooks:** "Lambda functions that decide about a step. They answer {"decision": "allow"} or {"decision": "deny"}." A block "Hook <n>" with "Remove" for each, "Add hook" (up to 20), and "No hooks." without one. "Hook name" (unique, up to 64 characters), "Event" ("Before an invocation", "After an invocation", "Before a tool call"), "Lambda function" (from the list or an ARN), "Function timeout" (60, from 1 to 900 seconds) and "Without a decision" ("Deny the step", the default, or "Allow the step"). The emulator runs no hook after a tool call, so the form doesn't offer that event. A stored hook of that event, of an SNS topic or of an EventBridge event bus is shown as text and kept, with the reason why it doesn't run.
- **Network:** "Network mode" "Public" (default) or "VPC" with the VPC, subnets and security groups, as on the form of an agent. Under "Network mode": "The emulator keeps these settings, but it runs no harness in a VPC."
- **Permissions:** the shared service role field; new roles are named `AmazonBedrockAgentCoreHarnessRole_<suffix>`.
- **Limits:** "Maximum iterations" (75), "Maximum tokens - optional", "Timeout" (3600, in seconds). The numbers are the service's defaults.
- Footer "Cancel", "Create harness" / "Save changes". Flash "Harness <name> created." / "Harness <name> updated." and the details page.
- Edit sends only what the user changed, tools one by one. The system prompt, the model, the memory, the skills, the hooks and the network are one value each and are compared with the harness as it is now: when one of them changed since the page was opened, nothing is saved, the alert "The harness changed since you opened this page" names every stored value that the next save replaces, and the next save goes through. A new service role gets permission to read the skills that the form shows, so they are compared then as well: a skill that was added elsewhere appears in the form, and the next save lets the role read it too. A tool that was also added elsewhere is not added twice. The maximum of tokens can be changed but not removed. A harness with a model of another provider shows which one it is; a model of Amazon Bedrock takes its place.

## Harness details

Route `/bedrock-agentcore/harnesses/<harness id>`. Actions "Delete", "Edit", "Test Harness" (primary, opens the chat).

- **Harness details:** "Name", "Harness ID", "Harness ARN" (copy), "Status", "Version", "Service role" (copy), "Created", "Last updated", "Failure reason".
- **Agent loop:** "Model", "Memory", "Allowed tools", "Maximum iterations", "Maximum tokens", "Timeout", "Truncation", "System prompt".
- **Tools (n)** table: "Name", "Type", "Resource".
- **Skills (n)** table: "Source", "Location", "API key". **Hooks (n)** table: "Name", "Event", "Target type", "Target", "Function timeout", "Without a decision". Both show every kind, and say what the emulator does not use when there is one.
- **Network:** "Network mode", in a VPC also "Subnets" and "Security groups".

## Left out

| Item                                                                                                      | Reason                                                                                                 |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Playground: "Endpoint"                                                                                    | `ListHarnessEndpoints` is a stub (501), so there is nothing to choose.                                 |
| Playground: "Session shell"                                                                               | A harness runs from a container image, and the emulator starts no container: each command answers 424. |
| Playground: "Model/API source"                                                                            | Only models of Amazon Bedrock answer (424 for the others).                                             |
| Playground: "View observability"                                                                          | Playground has no AgentCore observability pages.                                                       |
| Endpoints of a harness                                                                                    | `ListHarnessEndpoints` is a stub (501).                                                                |
| Tags                                                                                                      | The emulator refuses tags on a harness: "tagging is not supported for this resource type".             |
| Older versions                                                                                            | They can be read, but a harness always runs its latest version without endpoints.                      |
| Environment variables, session times, file systems, authorizer, truncation, allowed tools, model settings | No fields; an update keeps what is stored.                                                             |
| Adding inline functions and remote MCP servers                                                            | No fields; those that a harness has are listed, kept, and can be removed.                              |
| Skills from a Git repository, a path or AWS                                                               | The emulator keeps them but never reads them.                                                          |
| Hooks that call an SNS topic or an event bus                                                              | The emulator keeps them but sends nothing.                                                             |
| Hooks after a tool call                                                                                   | The emulator keeps them but never runs them.                                                           |

## Emulator behaviour

- **Update keeps what is not sent.** Each update makes a new version. The model, the tools, the system prompt and the memory are replaced as a whole when they are sent, so Playground reads the harness first. An empty prompt and an empty tool list are accepted; a token limit cannot be taken away again.
- **Statuses:** `CREATING` and `UPDATING` for a moment, then `READY`. A name that exists answers 409.
- **Managed memory** is a memory named `harness_<name>`. It appears on the Memory page, and it stays when the harness gets another memory or is deleted without it.
- **Answers:** no language model runs. The answer opens with "No language model runs in this emulator." and may add the value of a sum in the message or what a tool returned. With a tool, the first message always gets a tool request, whose input is made from the tool's schema.
- **A tool without a name is never used,** so Playground names each tool that it adds after its resource (`orders-a1b2c3d4e5`), or `browser` and `code_interpreter`.
- **Errors:** an invocation of a harness with a model of another provider answers 424, which Playground shows as 400 with the emulator's reason. A harness that was made without a model gets a default model (since release 1.0.1407; before, it stayed without one and each invocation answered 400 "No model is configured for this harness."). An error can also arrive in the stream, after the status 200; the SDK throws the one that is the first event before it answers with the stream.
- **Skills** in Amazon S3 are read into the prompt of an invocation, before the first hook runs. The service role needs `s3:ListBucket` on the bucket (since release 1.0.1407) and `s3:GetObject` on every object under the URI; without one of them each invocation fails, and the message names the permission and the resource. The emulator fills in no `s3:prefix`, so a listing that a policy allows for the folder only is refused. Skills from a Git repository, a path or AWS are kept and never read, and so is one whose bucket does not exist. A folder may have any character: IAM refuses those above U+00FF in the text of a policy, so Playground writes them as `\u` escapes.
- **Hooks:** Lambda functions run, also without `lambda:InvokeFunction` in the service role. A denied invocation has no text and ends with the stop reason `hook_stopped`; a denied tool call goes on without the tool. A function that fails or does not exist counts as its "Without a decision" setting. Nothing is sent to SNS topics and event buses, a hook after a tool call (`afterToolCall`) never runs, and nothing reports either.
- **Network:** a subnet or a security group that does not exist is accepted. An update that sends only the network sets the session times back to their defaults and drops the file systems, so Playground sends the stored ones along.
- **Settings of one invocation:** the model with its parameters, the system prompt, the tools, the skills and the limits of `InvokeHarness` take the place of those of the harness, each as a whole; an empty list takes them away. The maximum number of tokens cuts the answer (stop reason `max_tokens`), of the model as well as of the invocation. The temperature (up to 2), top P, additional parameters, iterations and timeout are accepted and change nothing. An unknown model answers like a known one.
- **Sessions** end with `StopRuntimeSession` on the runtime that the service keeps for the harness; that runtime is not in the list of agent runtimes.
