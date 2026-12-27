# Amazon Bedrock AgentCore: optimizations screens

The A/B tests of a gateway. Shared chrome, side navigation and routes are in `agentcore.md`, the gateways and configuration bundles in `agentcore-tools.md`, the evaluation configurations in `agentcore-evaluations.md`. Labels are verbatim from the capture unless marked "(convention)" or listed under "Built without a capture".

## Captures used

Saved console pages of 2026-11-20: `19-optimizations-insights.html`, `20-optimizations-recommendations.html` and `21-optimizations-ab-tests.html`. Only the list pages without entries were captured.

## Optimizations (`/bedrock-agentcore/optimizations`)

- **Header**: h1 "Optimizations". The console has the tabs "Insights", "Recommendations" and "A/B Tests". Playground builds only A/B tests, so there are no tabs.
- **Box "Create an A/B test"**: "A/B tests validate performance between a control and variant of your agentic application. Specify control and variant candidates." The console goes on with ", view evaluation results, and deploy the winning configuration bundle."; Playground says instead that the emulator keeps A/B tests, but splits no traffic between the variants and computes no results. The same sentence is on the details page and on both forms.
- **Table "A/B Tests (`<n>`)"** with Info: Refresh, Delete, "Create A/B test" (primary). Search over the name, the ID and the description. Columns Name, Description, Status, "Execution status" (added: a test that was stopped is still Active) and Creation time. Empty state "No A/B tests available". The console's column "Evaluators" is left out: the list names no evaluation, so it would need two reads for each row.
- While a status is Creating, Updating or Deleting, the pages refresh themselves, and the actions are disabled with the reason.

## Built without a capture

- **Create A/B test** (`.../optimizations/ab-tests/create`), footer Cancel, "Create A/B test":
  - "A/B test details": "Name" (a letter, then letters, numbers and underscores, 48 in all; the service stores it in lower case), "Description - optional" (200 characters), checkbox "Start the A/B test after it is created" (off).
  - "Traffic": "Gateway" (a select), "Target path - optional" (500 characters) and "Traffic for the treatment (%)" (1 to 99). The hint names the share of the control, which is the rest.
  - "Variants": Control and Treatment side by side, each with a type, "Gateway target" or "Configuration bundle". A target is chosen from the gateway; another gateway empties the choice. A configuration bundle needs a version too: the newest first, marked "(latest)", each with its date and commit message. The service also stores a target and a bundle for one variant, which the SDK or the CLI can send. The documentation names one or the other, so the forms offer the third type, "Gateway target and configuration bundle", only for a variant that is stored so.
  - "Evaluation": checkbox "Use one evaluation configuration for both variants" (on), and one select, or one for each variant.
  - "Permissions": the service role field, with a new role by default. A new role trusts AgentCore and has no permissions of its own.
- **A/B test details** (`.../ab-tests/<id>`): header the name; actions Start, Pause, Stop, Edit, Delete. Start is offered for a test that was not started, is paused or was stopped, Pause for a running one, Stop for a running or a paused one. "A/B test details": A/B test ID, ARN (copy), Description, Status, Execution status, Service role ARN, Gateway (link), Target path ("Every path" without one), Created, Last updated, Start time, Stop time. Table "Variants": Variant, Type, Candidate (link; the target and the bundle, each on its line, for a variant with both), Traffic, Evaluation configuration (link). A gateway, target, bundle or evaluation configuration that was deleted shows as "`<name>` (deleted)" without a link, and so do the targets of a deleted gateway.
- **Edit A/B test** (`.../ab-tests/<id>/edit`): the fields of the create form, the gateway read-only. The save sends only the changed settings. The variants with their traffic are one unit, and so are the target path, the evaluation, the role, the name and the description each. When one of the sent units was changed elsewhere, the API answers 409; the form then shows the current settings with the user's changes on top and names every stored value that the next save replaces. A test that was started or stopped meanwhile is no conflict. A form without a change sends nothing. A target, bundle, evaluation configuration or service role that was deleted stays shown, with "(deleted)", and blocks nothing. The same goes for a variant or an evaluation that is stored without its target or configuration, until the user changes that unit.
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
