# Amazon Bedrock AgentCore: policy screens

Policy engines, their policies and the gateways that use them. Shared chrome, side navigation and routes are in `agentcore.md`, the gateways themselves in `agentcore-tools.md`. Labels are verbatim from the capture unless marked "(convention)" or listed under "Built without a capture".

## Captures used

Saved console pages of 2026-11-20: `17-policy.html` and the Policy page of the second set, the list page without policy engines. Saved console pages of 2026-12-28: the dialogs "Create policy engine" and "Delete policy engine", the list with a policy engine, and the page "Create policies" without a policy in its three views. The details pages and a filled in policy were not captured.

## Policy (`/bedrock-agentcore/policy`)

- **Header**: h1 "Policy" with Info, and the description "Policy provides real-time control over agent behavior and tool access through AgentCore Gateway. Define access to enforce attribute-based authorization and guardrail policies to evaluate inputs for risks like prompt injection."
- Under it, Playground says on every Policy page and form: "The emulator keeps policy engines and policies but enforces none of them: a gateway lets every call through, whatever its policies say."
- **How it works**: "Create Policy engine" (button "Create policy engine") and "Associate and enforce Policy engine to a Gateway" (button "Associate Gateway"), with the texts of the console. The third step, "Assess policy enforcement decisions", leads to Observability and is left out.
- **Table "Policy engines (`<n>`)"** with Info: Refresh, Delete, "Associate Gateway", "Create policy engine" (primary). Description "Policy engines are collections of policies that are evaluated together to authorize an agent's interactions with tools." Search "Find policy engines". Columns Name, Policy engine ID (added: names repeat), Description, Status, Last updated date. Empty state "No policy engines available" with "Create policy engine".
- The console shows two notices above the title, about data that leaves the Region and about guardrail policies, and the button "View traces". Playground leaves the three out.
- While a status is Creating, Updating or Deleting, the pages refresh themselves, and the actions are disabled with the reason.

### Dialog "Create policy engine"

Each of the buttons "Create policy engine" opens it. "Create a policy engine and then you can create multiple policies within it."

- "Name", filled in with "PolicyEngine\_" and a suffix. "Must start with a letter. Valid characters are a-z, A-Z, 0-9, and \_ (underscore). The name can have up to 48 characters."
- "Description - _optional_", "Description must be 1 to 4096 characters. Character count: `<n>`/4096"
- "Additional settings" (closed): "Tags - _optional_", an addition of Playground. The console has the KMS key here.
- Cancel, "Create policy engine". Playground goes on to the details page, the console to "Create policies".
- A failure shows inside the dialog.

### Dialog "Delete policy engine `<name>`"

- "Are you sure you want to delete policy engine **`<name>`**?" Playground adds the ID, because names repeat.
- Warning "Once you delete, you cannot restore this policy engine."
- Playground names the policies that have to be deleted first and the gateways that will go on naming the policy engine.
- "Type 'delete' and click Confirm to delete policy engine `<name>`", placeholder "delete". Cancel, Confirm.

## Built without a capture

- **Policy engine details** (`.../policy/<id>`): header the name; actions Delete, Edit. "Policy engine details": Policy engine ID, ARN (copy), Status, Description, KMS key, Created date, Last updated date. Then the tables "Policies" and "Associated gateways", and the tags.
- **Edit policy engine**: a dialog with the description, the only setting that the service changes. It can be changed but not removed. After a change made elsewhere the API answers 409; the dialog keeps the typed text, shows the description that is stored now, and the next save replaces it.
- **Table "Policies (`<n>`)"**: Refresh, Edit, Delete, "Create policy" (primary). Columns Name, Description, Enforcement mode, Status, Last updated date.
- **Create policy** (`.../policy/<id>/policies/create`), one policy at a time (see "Left out" for the console's page): "Policy details" with "Name", "Description - optional" and "Enforcement mode" (Active, Log only); "Policy statement" with "Cedar statement" (35 to 10,000 characters). The field says to name a gateway as the resource, that the emulator refuses only a statement for any resource, and that it checks nothing else.
- **Policy details** (`.../policies/<policy id>`): header the name; actions Delete, Edit. "Policy details": Policy ID, ARN (copy), Status, Enforcement mode, Description, Created date, Last updated date. "Policy statement" with Copy.
- **Edit policy** (`.../policies/<policy id>/edit`): the fields of the create form, the name read-only. The save sends only the changed settings. After a change made elsewhere the API answers 409; the form then shows the current settings with the user's changes on top and names every stored value that the next save replaces. A form without a change sends nothing.
- **Associate Gateway**: a dialog with "Policy engine", "Gateway" and "Enforcement mode" ("Log only", "Enforce"). A gateway takes one policy engine; the dialog names the one that it replaces. The policy engine and its mode are one unit: when the gateway was given another one or another mode elsewhere, the API answers 409, the dialog names the new one, and the next save replaces it. A policy engine that was deleted meanwhile is refused. "Edit enforcement mode" opens the same dialog for a gateway of the policy engine, with the mode that the gateway has now; a save without a change sends nothing.
- **Disassociate**: a dialog. It takes away only the policy engine that it names: when the gateway has another one by then, it says so and does nothing.
- **Table "Associated gateways (`<n>`)"**: Refresh, "Edit enforcement mode", Disassociate, "Associate Gateway". Columns Gateway name, Enforcement mode, Status.
- **Gateway details**: the fields "Associated policy engine" (link, or "`<id>` (deleted)") and "Policy engine enforcement mode" of the console. Playground adds an info alert when the gateway has a policy engine: nothing is enforced, with the button "Disassociate policy engine". It also takes away a policy engine that was deleted.

## Left out

| Item                                                 | Reason                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Assess policy enforcement decisions", "View traces" | Observability is not built, and the emulator makes no decisions.                                                                                                                                                                              |
| The page "Create policies for `<name>` (`<n>`)"      | The console collects several policies in the views "Prompt", "Form" and "Code" ("No policies have been defined", "Add") and creates them at once, with "View examples" and a preview. Playground creates one policy from its Cedar statement. |
| Guardrail policies                                   | A stored statement of that kind is shown and kept in its own language.                                                                                                                                                                        |
| The generation of policies from text                 | The emulator ends every generation as failed.                                                                                                                                                                                                 |
| Validation mode                                      | The emulator checks no statement, so the choice has no effect.                                                                                                                                                                                |
| KMS key of a new policy engine                       | The console has it under "Additional settings" ("Customize encryption settings (advanced)"). The details show the key of a policy engine that has one.                                                                                        |

## Emulator behaviour

- **Nothing is enforced.** A gateway with a policy engine in the mode ENFORCE lets a tool call through whether a policy permits it, a policy forbids it, no policy matches or the policy engine has no policies.
- **Policy engines:** names match `[A-Za-z][A-Za-z0-9_]{0,47}` and are not unique. Create, update and delete take about 3 seconds each (`CREATING`, `UPDATING`, `DELETING`). A description cannot be emptied. Delete answers 409 while there are policies, but works while a gateway names the policy engine. The date of the last update moves with other actions too, so a save is compared by the description.
- **Policies:** a name is unique over all policy engines (409). A statement has 35 to 10,000 characters. A text that is not Cedar is taken and becomes `ACTIVE`; only a Cedar statement for any resource (a bare `resource`) is refused (400). A change while the policy settles answers 409. A description cannot be emptied.
- **Policy generation:** StartPolicyGeneration takes the request and ends as `GENERATE_FAILED`.
- **Gateways:** UpdateGateway takes the ARN of a policy engine that does not exist, and removes the policy engine when it is not sent. The API therefore sends the stored one with every other change.
