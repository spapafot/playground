# Amazon Bedrock AgentCore: evaluation configuration and evaluator screens

The tabs "Evaluation configurations" and "Custom evaluators" of Evaluations (`/bedrock-agentcore/evaluations`) and their pages. The page itself and its tab "Batch evaluation" are in `agentcore-identity-memory.md`; shared chrome, side navigation and routes are in `agentcore.md`. Labels are verbatim from the captures unless marked "(convention)" or listed under "Built without a capture".

## Captures used

Saved console pages of 2026-11-20: `15-evaluation-configurations.html`, `16-evaluators.html`. No create, details or edit page was captured.

## Evaluation configurations (`/bedrock-agentcore/evaluations?tab=evaluation-configurations`)

From `15-evaluation-configurations.html`.

- **Table "Evaluation configurations (`<n>`)"**: Refresh, Edit, Delete, "Enable/Disable", "Create evaluation configuration" (primary). Search "Find evaluation configurations". Columns Name, Status, Created. Empty state "No evaluations available". The link "View dashboard" (CloudWatch) is left out.
- Playground adds the column "Execution status" (Enabled, Disabled), and the button reads "Enable" or "Disable" for the selected configuration.
- Under the title, Playground says: "The emulator keeps evaluation configurations but samples no traces, so they give no scores."
- While the status is Creating, Updating or Deleting, the list and the details page refresh themselves, and the actions are disabled with the reason.

## Custom evaluators (`/bedrock-agentcore/evaluations?tab=evaluators`)

From `16-evaluators.html`.

- **Table "Evaluators (`<n>`)"**: Refresh, Edit, Delete, "Create custom evaluator" (primary). Search "Find evaluators". Columns Name, Type, Status, Description, Creation time. Empty state "No evaluators available".
- Under the title, Playground says: "The emulator keeps evaluators, but its evaluations call no model or function and give no scores."
- The built-in evaluators have no link, and Edit and Delete are disabled for them with the reason. Edit is also disabled for an evaluator that an enabled evaluation configuration uses.

## Built without a capture

- **Create evaluation configuration** (`/bedrock-agentcore/evaluations/evaluation-configurations/create`):
  - "Configuration details": "Name" (as evaluators), "Description - optional" (200 characters), checkbox "Enable the configuration after it is created" (on).
  - "Data source": "Service name" (one), "Log groups" (Names, Name prefixes) with "Log group names" ("Enter one per line. Each log group must exist.") or "Log group name prefixes", one per line.
  - "Evaluators": the picker of the batch evaluation form, 1 to 10.
  - "Filters and sampling": "Sampling percentage" (0.01 to 100, starts at 10), "Session timeout - optional" (1 to 1440 minutes; the service uses 15), "Filters - optional" (up to 5 rows: Key with letters, numbers and `.` `_` `-`, Operator, Value type with Text, Number and "True or false", Value).
  - "Permissions": the service role field.
  - Footer: Cancel, "Create evaluation configuration".
- **Evaluation configuration details** (`.../evaluation-configurations/<id>`): header the name; actions Edit, Delete, Enable or Disable. "Configuration details": Configuration ID, ARN (copy), Status, Execution status, Description, Service role ARN, Created, Last updated, Results log group. "Data source and evaluators": Service name, Log group names, Log group name prefixes, Evaluators (custom ones with a link), Sampling percentage, Session timeout. Table "Filters (`<n>`)": Key, Operator, Value. The failure reason of the service shows above them.
- **Edit evaluation configuration** (`.../evaluation-configurations/<id>/edit`): the fields of the create form without the name and the checkbox. The save sends only the changed settings, and the API lays them over the stored rule and data source, which the service replaces as a whole. After a change made elsewhere the API answers 409; the form then shows the current settings with the user's changes on top, and the next save goes through. The alert "The evaluation configuration changed since you opened this page" names every stored value that the next save replaces. A stored value that the form would refuse, such as a filter with an empty value, does not block another change, also when it was added elsewhere while the form was open. A form without a change sends nothing. Insights and their clustering have no field; the form names them and keeps them.
- **Enable, Disable**: at once, without a dialog, and only the execution status is sent.
- **Create custom evaluator** (`/bedrock-agentcore/evaluations/evaluators/create`):
  - "Evaluator details": "Name" (a letter, then letters, numbers and underscores, 48 in all), "Description - optional" (200 characters), "Evaluation level" (Session, Trace, Tool call), "Evaluator type" (tiles "LLM as a judge", "Code-based").
  - LLM as a judge: "Judge" with "Instructions" (at least one placeholder of the level), "Model" (the models of Amazon Bedrock or an ID), "Maximum tokens - optional", "Temperature - optional" and "Top P - optional" (0 to 1); "Scale" with "Rating scale" (Numerical, Categorical) and the rows "Rating levels": Value (numerical only), Label, "Definition - optional", with "Add level" and Remove.
  - Code-based: "Lambda function" (the functions of Lambda or an ARN) and "Timeout - optional" (1 to 300 seconds; the service uses 60).
  - Footer: Cancel, "Create custom evaluator".
- **Evaluator details** (`.../evaluators/<id>`): header the name; actions Delete, Edit. "Evaluator details": Evaluator ID, ARN (copy), Status, Type, Evaluation level, Description, Creation time, Last updated, In use. "Judge" (Model, Maximum tokens, Temperature, Top P, Instructions) with the table "Rating scale (`<n>`)", or "Lambda function" (Function ARN, Timeout). Settings that the form does not have are named.
- **Edit evaluator** (`.../evaluators/<id>/edit`): the fields of the create form without the name and the type. The save sends only the changed settings, and the API lays them over the stored configuration, which the service replaces as a whole. After a change made elsewhere the API answers 409; the form then shows the current settings with the user's changes on top, and the next save goes through. The alert "The evaluator changed since you opened this page" names every stored value that the next save replaces. When the evaluator was given the other type elsewhere, a form with a changed judge or function keeps its type and saves all of its settings. A stored value that the form would refuse, such as a rating level with a blank label, does not block another change, as on the page above. A form without a change sends nothing. A model that is not one of Amazon Bedrock and a scale of another kind have no fields and stay as they are.
- **Delete evaluator**: the typed confirmation. It says when an enabled evaluation configuration uses the evaluator.

## Left out

| Item                               | Reason                                                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Tags of both                       | The service takes tags when one is created, but answers 400 when they are read or changed afterwards. |
| Details of the built-in evaluators | GetEvaluator answers 404 for them.                                                                    |

## Emulator behaviour

- **Evaluation configurations:** names as those of evaluators; a duplicate answers 409. Create, update and delete take about 3 seconds each (`CREATING`, `UPDATING`, `DELETING`); a change meanwhile answers 409. Exactly one service name, at most 5 filters. The role has to exist and trust the service; the evaluators are not checked. Since release 1.0.1407 every named log group has to exist, on each save that sends the data source (400 "One or more specified log groups do not exist"); a prefix may match none. The SDK documents that exactly one of `logGroupNames` and `logGroupNamePrefixes` is needed, but the emulator stores none and both, so Playground checks it. A filter with an empty text and more than 10 evaluators are stored. The service names the log group of the results.
- **Update:** `rule` and `dataSourceConfig` are replaced as a whole, everything else is kept when it is not sent. A description cannot be emptied. The date of the last update moves when an update starts and not again when it is done.
- **Evaluators:** names match `[a-zA-Z][a-zA-Z0-9_]{0,47}`; a duplicate answers 409. Create answers `ACTIVE` at once; a deleted evaluator stays listed as `DELETING` for about 3 seconds. A description has 1 to 200 characters and cannot be emptied. The ten built-in evaluators are listed with the type `Builtin` and are locked.
- **Configuration:** UpdateEvaluator keeps the description and the level that it is not sent, but takes `evaluatorConfig` only as a whole. The model ID is not checked. The Lambda function has to exist (400 "Lambda function not found: ..."). Labels have 1 to 100 characters, numerical values start at 0. A blank label and a scale without levels are stored.
- **Placeholders of the instructions:** at least one of `{context}`, `{available_tools}`, `{actual_tool_trajectory}`, `{expected_tool_trajectory}`, `{assertions}`, and for the levels Trace and Tool call also `{user_message}`, `{assistant_turn}`. An unknown placeholder answers 400 with the names of all.
- **Locked evaluators:** while an enabled evaluation configuration uses an evaluator, an update answers 409 "is referenced by an active online evaluation configuration and cannot be modified.". Delete works, and the configuration goes on naming the evaluator: the details page and the edit form show it as "`<id>` (deleted)". The name of a deleted evaluator stays taken for a moment.
- Only the `Evaluate` call of the data plane runs a code-based evaluator, and it gives no rating for a judge. Batch evaluations and evaluation configurations run neither.
