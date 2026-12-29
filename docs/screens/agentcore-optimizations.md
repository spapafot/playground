# Amazon Bedrock AgentCore: optimizations screens

The A/B tests of a gateway. Shared chrome, side navigation and routes are in `agentcore.md`, the gateways and configuration bundles in `agentcore-tools.md`, the evaluation configurations in `agentcore-evaluations.md`. Labels are verbatim from the capture unless marked "(convention)" or listed under "Built without a capture".

## Captures used

Saved console pages of 2026-11-20: `19-optimizations-insights.html`, `20-optimizations-recommendations.html` and `21-optimizations-ab-tests.html`. Only the list pages without entries were captured.

Saved console pages of 2026-12-28: the three steps of "Create A/B test". The second one is saved for configuration bundles, also filled in, and for gateway targets. The third one is saved for configuration bundles.

## Optimizations (`/bedrock-agentcore/optimizations`)

- **Header**: h1 "Optimizations". The console has the tabs "Insights", "Recommendations" and "A/B Tests". Playground builds only A/B tests, so there are no tabs.
- **Box "Create an A/B test"**: "A/B tests validate performance between a control and variant of your agentic application. Specify control and variant candidates." The console goes on with ", view evaluation results, and deploy the winning configuration bundle."; Playground says instead that the emulator keeps A/B tests, but splits no traffic between the variants and computes no results. The same sentence is on the details page and on both forms.
- **Table "A/B Tests (`<n>`)"** with Info: Refresh, Delete, "Create A/B test" (primary). Search over the name, the ID and the description. Columns Name, Description, Status, "Execution status" (added: a test that was stopped is still Active) and Creation time. Empty state "No A/B tests available". The console's column "Evaluators" is left out: the list names no evaluation, so it would need two reads for each row.
- While a status is Creating, Updating or Deleting, the pages refresh themselves, and the actions are disabled with the reason.

## Create A/B test (`/bedrock-agentcore/optimizations/ab-tests/create`)

A wizard with the steps "Define A/B test details", "Define control and variant" and "Review and create". Footer Cancel, Previous, Next, and "Create" on the last step. Breadcrumbs "Optimizations", "A/B Tests" (the console has a tab of that name; here it leads to the same page), "Create A/B test".

- **Step 1**
  - "A/B test details": "A/B test name", filled with `exp_` and 12 hexadecimal digits. The console's hint allows hyphens; the service refuses them, so Playground states the rule of the service (a letter first, then letters, numbers and underscores, 48 in all, stored in lower case). Checkbox "Enable this A/B test once created" (on). The console adds "When enabled, the created A/B test will begin to route traffic."; Playground says that the test is running then, because the emulator routes nothing. Expandable "Additional configurations - optional" with "Description", placeholder "Enter description". The console allows 150 characters, Playground the 200 of the service.
  - Expandable container "Permissions" (open): "IAM Permissions", "Specifies the permissions for this ab-test and the AWS resources that the gateway can access.", with the service role field: "Create and use a new service role" (default) or "Use an existing service role". The suggested name is `AmazonBedrockAgentCoreAbTestBaseServiceRole_<suffix>`. A new role trusts AgentCore and has no permissions of its own.
- **Step 2**
  - "A/B test type", two tiles: "Select from configuration bundles" (default), "Specify configuration bundles, branches, and versions as the A/B test control and variant.", and "Select from gateway targets". The console's text for the second one names runtime endpoints and third-party agents; Playground says "Specify gateway targets as the A/B test control and variant.", because the emulator has other kinds of targets. Another type empties both variants.
  - **Configuration bundles**: containers "Gateway", "Configuration bundles" and "Evaluation configuration". The rows "Control configuration bundle" and "Variant configuration bundle" have "Configuration bundle", "Branch", "Version", "Traffic weight (%)" and "View". A branch can be chosen after the bundle, a version after the branch: the newest first, marked "(latest)", each with its date and commit message. A version without a branch is under "No branch". One evaluation configuration serves both variants. "Configuration bundles" has Info.
  - **Gateway targets**: "Conditions" in the first container, then "Gateway and targets" and "Evaluation configurations". The console adds conditions with "Add filter"; the service has one filter, so Playground shows "Target path - optional" (500 characters) there. The rows "Control target" and "Variant target" have "Target", "Traffic weight (%)" and "View". Another gateway empties the choice. The console's "Target type" (runtime targets or third-party agent targets) is left out: the emulator's gateways have neither. Each variant has its own evaluation configuration, "Control evaluation configuration" and "Variant evaluation configuration".
  - The weights start at 80 and 20, from 1 to 99. They add up to 100: a valid weight sets the other one.
  - The gateway and the evaluation configurations have a refresh button (added), "View" and "Create new"; these and the links in the descriptions open in a new tab.
  - Below a chosen evaluation configuration, "Evaluators" lists their names, without the prefix of the ones that AWS provides ("Correctness"). A disabled one can't be chosen: "Evaluation configuration is disabled". Without a choice: "Please select an evaluation configuration."
- **Step 3**, without "Edit" buttons: "Previous" leads back.
  - "Step 1: A/B test details", 2 columns: "A/B test name", "Description" ("-" without one), "Run A/B test upon creation" ("Enable" or "Disable"), "Permissions" (the name of the role; for an existing role a link that opens it in IAM, in a new tab).
  - "Step 2: Define control and variant", 3 columns: "Gateway", "Control configuration bundle" and "Variant configuration bundle" ("`<name>` (`<branch>` - Version `<version ID>`)"), "Traffic weight" ("80% control, 20% variant"), "Evaluation configuration". The resources are links that open in a new tab.
  - Two gateway targets (built without a capture): "Control gateway target" and "Variant gateway target", also "Target path" ("Every path" without one) and an evaluation configuration for each variant.

## Built without a capture

- **A/B test details** (`.../ab-tests/<id>`): header the name; actions Start, Pause, Stop, Edit, Delete. Start is offered for a test that was not started, is paused or was stopped, Pause for a running one, Stop for a running or a paused one. "A/B test details": A/B test ID, ARN (copy), Description, Status, Execution status, Service role ARN, Gateway (link), Target path ("Every path" without one), Created, Last updated, Start time, Stop time. Table "Variants": Variant, Type, Candidate (link; the target and the bundle, each on its line, for a variant with both), Traffic, Evaluation configuration (link). A gateway, target, bundle or evaluation configuration that was deleted shows as "`<name>` (deleted)" without a link, and so do the targets of a deleted gateway.
- **Edit A/B test** (`.../ab-tests/<id>/edit`): one page with the containers "A/B test details", "Traffic", "Variants", "Evaluation" and "Permissions", the gateway read-only. Each variant has its own type, "Gateway target" or "Configuration bundle", because the SDK or the CLI can store a target against a bundle. They can also store both for one variant; the form offers this third type, "Gateway target and configuration bundle", only for a variant that is stored so. "Traffic for the variant (%)" names the share of the control, which is the rest. Checkbox "Use one evaluation configuration for both variants", and one select, or one for each variant. The save sends only the changed settings. The variants with their traffic are one unit, and so are the target path, the evaluation, the role, the name and the description each. When one of the sent units was changed elsewhere, the API answers 409; the form then shows the current settings with the user's changes on top and names every stored value that the next save replaces. A test that was started or stopped meanwhile is no conflict. A form without a change sends nothing. A target, bundle, evaluation configuration or service role that was deleted stays shown, with "(deleted)", and blocks nothing. The same goes for a variant or an evaluation that is stored without its target or configuration, until the user changes that unit.
- **Start, Pause, Stop** send the execution status that the page showed. When it was changed elsewhere, the API answers 409 and the page shows the new one.
- **Delete**: the typed confirmation, on the list and on the details page.

## Left out

| Item                   | Reason                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Tab "Recommendations"  | The emulator runs no language model: every recommendation ends with a fixed text instead of a better prompt or tool description. |
| Tab "Insights"         | The emulator does not implement the insights operations.                                                                         |
| "How it works"         | Its steps lead to recommendations, gateway rules and dynamic routing, which the emulator does not have or do.                    |
| Results of an A/B test | The emulator computes none.                                                                                                      |
| Tags of an A/B test    | The emulator takes tags at the creation but cannot show or change them.                                                          |

## Emulator behaviour

- **No effect:** a running A/B test divides no traffic. Every call goes to the target that it names. There are never results, a current run or error details.
- **Names** match `[a-zA-Z][a-zA-Z0-9_]{0,47}`, are stored in lower case, are unique (409) and can be changed. A description has 1 to 200 characters, so it can be changed but not removed.
- **Variants:** exactly one `C` and one `T1`, with whole weights from 1 to 99 that add up to 100. The gateway, the targets, the configuration bundles and the evaluation configurations are not checked: the emulator takes ones that do not exist. The API of Playground reads the gateway first, so a create for a gateway that is gone answers 404. A stored variant can lack its candidate, or have a target and a configuration bundle. An update that sends only one of the two removes the other.
- **Service role:** since release 1.0.1407 a create, and an update that sends a role, need one that exists and trusts `bedrock-agentcore.amazonaws.com` (400 "Unable to assume the provided IAM role. ..."). A test whose role was deleted later can still be started and changed in every other setting. Before, any role was taken.
- **Filter:** at most one target path of 1 to 500 characters. An empty list is refused, but a filter without the list removes the path.
- **Update** changes only what it gets, and replaces the variants, the filter and the evaluation as a whole. It is not refused while another update settles. Create and update take about 3 seconds each (`CREATING`, `UPDATING`).
- **Execution status:** RUNNING, PAUSED and STOPPED are taken in any order, also RUNNING after STOPPED. The start date is that of the first start.
- **Delete** works at once in every status.
- **Tags:** ListTagsForResource answers 403 for an A/B test.
