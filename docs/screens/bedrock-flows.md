# Amazon Bedrock: Flows

The Flows area of the Bedrock console (see `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour).

## Captures

`29-flows.html` (the empty list) and `30-create-flow.html` (the "Create flow" dialog), see `bedrock.md`. Every other screen is **built without a capture**: section, button and field names in bold come from the console steps in the AWS documentation ("Build an end-to-end generative AI workflow with Amazon Bedrock Flows" and the pages under it); everything else is a convention of the console's other pages.

## Routes

| Route                                      | Page            |
| ------------------------------------------ | --------------- |
| `/bedrock/flows`                           | Flows           |
| `/bedrock/flows/:flowId`                   | Flow details    |
| `/bedrock/flows/:flowId/versions/:version` | Version details |

API (`/api/bedrock`): `GET`/`POST /flows`, `GET`/`PATCH`/`DELETE /flows/:id`, `POST /flows/:id/duplicate`, `POST /flows/:id/run`, `GET`/`POST /flows/:id/versions`, `GET`/`DELETE /flows/:id/versions/:version`, `GET`/`POST /flows/:id/aliases`, `PATCH`/`DELETE /flows/:id/aliases/:aliasId`, `GET`/`PUT /flows/:id/tags`.

## Flows

- H1 "Flows" (Info), "Connect Amazon Bedrock Prompts, Agents, Knowledge Base, Guardrails and other AWS services to create, test and deploy user-defined generative AI workflows."
- Expandable container "How it works": "Create a flow" / "Create your flow by adding, connecting, and configuring nodes in the canvas. Alternatively, get started quickly with Flows templates", "Test the flow" / "Validate the performance of your flow using the test window.", "Use the flow" / "Use the flow in your application by pointing an alias to the version of the flow that you want the application to use." Playground has no canvas and no link to the templates, so its first step ends after "nodes".
- **Table** "Flows (0)": Name, Status, Description, Last updated; "Find flows"; empty state "No flows" with "Create flow".
- **Actions:** "Duplicate", "Delete" (both for the selected flow), "Create flow" (primary). Delete asks to type "**delete**". "Duplicate" asks for a name (convention) and copies the working draft, not the versions, the aliases and the tags.

## Create flow

A dialog:

1. "Name" (placeholder "Enter name", filled with `new-flow-<5 letters or digits>`): "Valid characters are a-z, A-Z, 0-9 and _ (underscore). The name can have up to 50 characters." Hyphens are allowed as well, as in the suggested name.
2. "Description - optional" (placeholder "Enter description"): "The description can have up to 200 characters."
3. "Service role name": "Create and use a new service role" (`AmazonBedrockExecutionRoleForFlows_<suffix>`) or "Use an existing service role".
4. Expandable section "Additional Configurations" with the container "KMS key selection" (the one of "Create prompt").
5. "Cancel", "Create flow" (primary).

## Flow details

- "**Flow details**" with "**Edit**": a dialog with the name, the description and the service role, button "**Save changes**". Only what changed is sent.
- "Working draft": what Bedrock found wrong with the draft, the nodes, the connections and the definition as JSON.
- "**Versions**": Version, Status, Creation time; "Delete" (type "**delete**") and "**Publish version**" (only while the draft is prepared). A version opens "Version details" with its nodes and connections.
- "**Aliases**": Alias name, Alias ID, Associated version, Description, Last updated; "Delete" (type "**delete**"), "Edit" and "**Create alias**". The dialog has the name, the description, "**Create a new version and associate it to this alias**" and "**Use an existing version to associate this alias**". The edit dialog has the button "**Save**". When the version of an alias was changed elsewhere, the save is refused, the dialog names the stored version, and the next save replaces it.
- Tags. Header action "**Delete**": also deletes every version and alias.

## Emulator behaviour

- `CreateFlow` takes a role and a KMS key that do not exist, and a name that is in use.
- `UpdateFlow` replaces the whole draft: a description, KMS key or definition that is left out is gone, so the API reads the draft first and sends the rest back. An empty description is refused; it is left out instead.
- Every `UpdateFlow` sets the status back to `NotPrepared`, also one that changes only the description. A flow that is not prepared cannot run or be published, so the API prepares it after each save. `PrepareFlow` takes about a second and ends in `Prepared` or `Failed`.
- A broken definition is stored. `GetFlow` answers the messages about it only after a failed prepare and leaves out the warnings of a prepared flow; `ValidateFlowDefinition` has both, so the API uses that.
- `ListFlowVersions` includes `DRAFT`, and `ListFlowAliases` the test alias `TSTALIASID`. Playground shows neither. The number of a deleted version is not used again.
- A version or a flow that an alias uses cannot be deleted (409). For a flow, `skipResourceInUseCheck` deletes its versions and aliases as well.
- `UpdateFlowAlias` drops a description and a concurrency setting that are left out; the API sends them back.
