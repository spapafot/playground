# Amazon Bedrock AgentCore: evaluation configuration and evaluator screens

The tabs "Evaluation configurations" and "Custom evaluators" of Evaluations (`/bedrock-agentcore/evaluations`) and their pages. The page itself and its tab "Batch evaluation" are in `agentcore-identity-memory.md`; shared chrome, side navigation and routes are in `agentcore.md`. Labels are verbatim from the captures unless marked "(convention)" or listed under "Built without a capture".

## Captures used

Saved console pages of 2026-11-20: `15-evaluation-configurations.html`, `16-evaluators.html`. Saved console pages of 2026-12-28: the create form of an evaluation configuration (with an agent endpoint and with a log group prefix), the details page of a configuration and its delete dialog, and the create form of a custom evaluator (custom prompt, customized parameters, multiple dimensions, custom code). Not captured: the list of log groups in the create form, the edit pages, and the details page of an evaluator.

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

## Create evaluation configuration (`/bedrock-agentcore/evaluations/evaluation-configurations/create`)

Description "Create a new online evaluation configuration.", then the limitation of the emulator. Every section can be collapsed and starts open.

- **"Evaluation configuration details"**
  - "Evaluation name", filled in with "evaluation_quick_start_" and a suffix. "Must start with a letter (a-z, A-Z) and contain only letters, numbers, and underscores. Maximum 48 characters."
  - Checkbox "Enable this evaluation configuration once created" (on), "This resource will be activated once created." The console goes on to say that it begins to evaluate and costs money, which is not so in the emulator.
  - "Additional configurations - _optional_": "Description" (placeholder "Enter evaluation description", "Maximum 200 characters.") and "Session idle timeout \*" (5, "minutes" behind the field, "Specify a duration between 1 and 60 minutes.").
- **"Select evaluators (`<n>` selected)"**, "Select one or more AWS AgentCore built-in or custom evaluators to add to this configuration."
  - "AWS AgentCore built-in evaluators (`<n>` selected)", "Built-in evaluators use predefined prompt templates and models that have been optimized for common evaluation scenarios.": the groups "Response quality evaluators", "Task completion evaluators", "Component level evaluators" and "Safety evaluators", each with "(`<n>` selected)" and checkboxes in two columns. A checkbox has the name in words ("Goal success rate" for `Builtin.GoalSuccessRate`) and the description. The service tells no group, so Playground takes it from the level: Trace, Session, Tool call. A group without evaluators is not shown.
  - "Custom evaluators (`<n>` selected)", "Select an existing custom evaluator or create a new custom evaluator" (link in a new tab): search "Find evaluators", columns Name, Type, Description. Empty state "No evaluators available".
  - Playground adds "Other evaluators of this configuration" when a stored configuration names evaluators that the service does not list, such as a deleted one.
- **"Input data source"**
  - Tiles "Data source": "Select a Cloudwatch log group" ("Refer to Cloudwatch log groups if you are using an external agent") and "Define with a Cloudwatch log group prefix" ("Select log groups with a shared prefix naming pattern.").
  - "Cloudwatch log group prefix": one field for each prefix (placeholder "Enter Cloudwatch log group prefix"), "Use letters, numbers, periods (.), hyphens (-), underscores (\_), forward slashes (/), and number signs (#).", button "Add Cloudwatch log group prefix", "You can add `<n>` more Cloudwatch log group prefixes" (5 in all).
  - "Cloudwatch log group": the same fields for whole names (built without a capture).
  - "Service name", "Service name from agent observability configuration. This should match the service.name resource attribute in your agent traces.", placeholder "Enter service name", "Format: ${agentName}.${endpointName}".
- **"Filters and sampling"**, "Define filter criteria and sampling rates for traces to evaluate."
  - "Filter traces": "Add filter", "You can add `<n>` more filters" (5 in all). The fields of a filter are built without a capture: Key with letters, numbers and `.` `_` `-`, Operator, Value type with Text, Number and "True or false", Value.
  - "Sampling rate", "Define the percentage of traces from the data source that this evaluation will operate on": a slider from 0.01% to 100% with a number field and "%" (10).
- **"Permissions"**, "Configure IAM permissions for resource access.": "IAM runtime role" with the tiles "Create default role" and "Use another role". The new role is named "AgentCoreEvalRole-" and a suffix.
- Footer: Cancel, "Create evaluation configuration". Success: "Evaluation `<id>` created successfully".

## Evaluation configuration details (`.../evaluation-configurations/<id>`)

- Header the name. Actions Delete, Edit, "Disable evaluation" or "Enable evaluation". The failure reason of the service shows under the header.
- **"General Information"** in three columns, each read from the top:
  - Evaluation name, Status (Enabled or Disabled, or the status of a change that is not done), Evaluation ID, IAM role (the ARN, a link to IAM), Service names.
  - Description, Output data source (a link to the log group), CloudWatch log groups (links) or CloudWatch log group prefixes.
  - Session timeout, Sampling percentage, ARN (copy), Creation date, Last updated date.
- **"Evaluators (`<n>`)"**: search "Find evaluators", columns Name, Description, Type. A custom evaluator is a link.
- **"Filters (`<n>`)"** with Key, Operator and Value, only when there are filters (built without a capture).
- **"Delete evaluation configuration"** dialog: 'This action will permanently delete the evaluation configuration "`<name>`".', 'To avoid accidental deletions, we ask you to provide additional written consent. To confirm this delete, type "confirm".', Cancel, Delete. The console also says what happens to the results, which the emulator does not have.

## Create custom evaluator (`/bedrock-agentcore/evaluations/evaluators/create`)

- **"Custom evaluator details"**
  - "Evaluator name", filled in with "evaluator_quick_start_" and a suffix, with the same rule as above.
  - Tiles "Custom evaluator definition", "Select how to define this custom evaluator": "Custom prompt" ("Specify the custom prompt.") and "Custom code" ("Define this custom evaluator using a Lambda resource.").
  - "Additional configurations - _optional_": "Description" (placeholder "Enter description", "Maximum 200 characters.").
- **"Custom evaluator definition"** of a custom prompt
  - A box with two columns. Left: "Instruction", "Write a tailored prompt to provide instructions to the model judge for this evaluator.", "`<n>`/5000 characters"; Playground adds the placeholders that the level knows. Right: "Configurations" with "Model" ("Choose the foundation model to use for evaluation", placeholder "Select model") and "Inference parameters" with "Reset": "Randomness and diversity" (switches "Set temperature", "Set top P") and "Length" ("Set max. output tokens"). The fields that a switch opens are built without a capture.
  - "Evaluation level": Session ("Evaluates the entire conversation session"), Trace ("Evaluates each individual trace", chosen), Tool call ("Evaluates every tool call").
  - "Scale type": "Define scale as numeric values", "Define scale as string values".
  - "Scale definitions": rows with Value (numeric only), Label and Definition and a bin button, "Add another scale definition", "you can add `<n>` more scale definitions" (10 in all).
- **"Custom evaluator definition"** of custom code
  - "Lambda ARN", "Select the location of the Lambda function defining the schema for this evaluator", placeholder "arn:aws:lambda:region:account:function:function-name". It offers the functions of Lambda.
  - "Lambda runtime timeout", "Maximum time to wait for your Lambda function to complete.": checkbox "Enable Lambda runtime timeout" ("Maximum time to wait for your Lambda function to complete. If the function doesn't respond within this time, the evaluation will fail."). The field for the seconds (1 to 300) is built without a capture.
  - "Evaluation level" as above.
- Footer: Cancel, "Create custom evaluator".

## Built without a capture

- **Edit evaluation configuration** (`.../evaluation-configurations/<id>/edit`): the fields of the create form without the name and the checkbox. The save sends only the changed settings, and the API lays them over the stored rule and data source, which the service replaces as a whole. After a change made elsewhere the API answers 409; the form then shows the current settings with the user's changes on top, and the next save goes through. The alert "The evaluation configuration changed since you opened this page" names every stored value that the next save replaces. A stored value that the form would refuse, such as a filter with an empty value or a session timeout over 60 minutes, does not block another change, also when it was added elsewhere while the form was open. A form without a change sends nothing. Insights and their clustering have no field; the form names them and keeps them.
- **Enable, Disable**: at once, without a dialog, and only the execution status is sent.
- **Evaluator details** (`.../evaluators/<id>`): header the name; actions Delete, Edit. "Custom evaluator details": Evaluator ID, ARN (copy), Status, Type, Evaluation level, Description, Creation time, Last updated, In use. "Custom evaluator definition" (Model, Max. output tokens, Temperature, Top P, Instruction) with the table "Scale definitions (`<n>`)", or "Custom evaluator definition" (Lambda ARN, Lambda runtime timeout). Settings that the form does not have are named.
- **Edit evaluator** (`.../evaluators/<id>/edit`): the fields of the create form without the name and the type. The save sends only the changed settings, and the API lays them over the stored configuration, which the service replaces as a whole. After a change made elsewhere the API answers 409; the form then shows the current settings with the user's changes on top, and the next save goes through. The alert "The evaluator changed since you opened this page" names every stored value that the next save replaces. When the evaluator was given the other type elsewhere, a form with a changed judge or function keeps its type and saves all of its settings. A stored value that the form would refuse, such as a scale definition with a blank label, does not block another change, as on the page above. A form without a change sends nothing. A model that is not one of Amazon Bedrock and a scale of another kind have no fields and stay as they are.
- **Delete evaluator**: the typed confirmation. It says when an enabled evaluation configuration uses the evaluator.

## Left out

| Item                                                                             | Reason                                                                                                |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Tags of both                                                                     | The service takes tags when one is created, but answers 400 when they are read or changed afterwards. |
| Details of the built-in evaluators                                               | GetEvaluator answers 404 for them.                                                                    |
| "Insight evaluators", "Third-party evaluators"                                   | The emulator lists none. A configuration that has insights keeps them.                                |
| "Define with an agent endpoint", "Data source" on the details page               | Playground has no field that finds the log group and the service name of an agent.                    |
| "Output data source" on the create form, "Output namespace"                      | Playground cannot choose where the results go. The emulator writes none.                              |
| "Enable Observability"                                                           | The emulator has no observability of AgentCore.                                                       |
| "Load template", "Clear"                                                         | The emulator gives no templates of the built-in evaluators.                                           |
| "Customized evaluator parameters", "Dimensions", "Set stop sequences", "KMS key" | Playground has no fields for them. Stop sequences of a stored evaluator stay.                         |

## Emulator behaviour

- **Evaluation configurations:** names as those of evaluators; a duplicate answers 409. Create, update and delete take about 3 seconds each (`CREATING`, `UPDATING`, `DELETING`); a change meanwhile answers 409. Exactly one service name, at most 5 filters. The role has to exist and trust the service; the evaluators are not checked. Since release 1.0.1407 every named log group has to exist, on each save that sends the data source (400 "One or more specified log groups do not exist"); a prefix may match none. The SDK documents that exactly one of `logGroupNames` and `logGroupNamePrefixes` is needed, but the emulator stores none and both, so Playground checks it. A filter with an empty text and more than 10 evaluators are stored. The service names the log group of the results.
- **Update:** `rule` and `dataSourceConfig` are replaced as a whole, everything else is kept when it is not sent. A description cannot be emptied. The date of the last update moves when an update starts and not again when it is done.
- **Evaluators:** names match `[a-zA-Z][a-zA-Z0-9_]{0,47}`; a duplicate answers 409. Create answers `ACTIVE` at once; a deleted evaluator stays listed as `DELETING` for about 3 seconds. A description has 1 to 200 characters and cannot be emptied. The ten built-in evaluators are listed with the type `Builtin` and are locked.
- **Configuration:** UpdateEvaluator keeps the description and the level that it is not sent, but takes `evaluatorConfig` only as a whole. The model ID is not checked. The Lambda function has to exist (400 "Lambda function not found: ..."). Labels have 1 to 100 characters, numerical values start at 0. A blank label and a scale without levels are stored.
- **Placeholders of the instructions:** at least one of `{context}`, `{available_tools}`, `{actual_tool_trajectory}`, `{expected_tool_trajectory}`, `{assertions}`, and for the levels Trace and Tool call also `{user_message}`, `{assistant_turn}`. An unknown placeholder answers 400 with the names of all.
- **Locked evaluators:** while an enabled evaluation configuration uses an evaluator, an update answers 409 "is referenced by an active online evaluation configuration and cannot be modified.". Delete works, and the configuration goes on naming the evaluator: the details page and the edit form show it as "`<id>` (deleted)". The name of a deleted evaluator stays taken for a moment.
- Only the `Evaluate` call of the data plane runs a code-based evaluator, and it gives no rating for a judge. Batch evaluations and evaluation configurations run neither.
