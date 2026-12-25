# Amazon Bedrock AgentCore: evaluator screens

The tab "Custom evaluators" of Evaluations (`/bedrock-agentcore/evaluations`) and its pages. The page itself and its tab "Batch evaluation" are in `agentcore-identity-memory.md`; shared chrome, side navigation and routes are in `agentcore.md`. Labels are verbatim from the captures unless marked "(convention)" or listed under "Built without a capture".

## Captures used

Saved console page of 2026-11-20: `16-evaluators.html`. No create, details or edit page was captured.

## Custom evaluators (`/bedrock-agentcore/evaluations?tab=evaluators`)

From `16-evaluators.html`.

- **Table "Evaluators (`<n>`)"**: Refresh, Edit, Delete, "Create custom evaluator" (primary). Search "Find evaluators". Columns Name, Type, Status, Description, Creation time. Empty state "No evaluators available".
- Under the title, Playground says: "The emulator keeps evaluators, but its evaluations call no model or function and give no scores."
- The built-in evaluators have no link, and Edit and Delete are disabled for them with the reason. Edit is also disabled for an evaluator that an enabled evaluation configuration uses.

## Built without a capture

- **Create custom evaluator** (`/bedrock-agentcore/evaluations/evaluators/create`):
  - "Evaluator details": "Name" (a letter, then letters, numbers and underscores, 48 in all), "Description - optional" (200 characters), "Evaluation level" (Session, Trace, Tool call), "Evaluator type" (tiles "LLM as a judge", "Code-based").
  - LLM as a judge: "Judge" with "Instructions" (at least one placeholder of the level), "Model" (the models of Amazon Bedrock or an ID), "Maximum tokens - optional", "Temperature - optional" and "Top P - optional" (0 to 1); "Scale" with "Rating scale" (Numerical, Categorical) and the rows "Rating levels": Value (numerical only), Label, "Definition - optional", with "Add level" and Remove.
  - Code-based: "Lambda function" (the functions of Lambda or an ARN) and "Timeout - optional" (1 to 300 seconds; the service uses 60).
  - Footer: Cancel, "Create custom evaluator".
- **Evaluator details** (`.../evaluators/<id>`): header the name; actions Delete, Edit. "Evaluator details": Evaluator ID, ARN (copy), Status, Type, Evaluation level, Description, Creation time, Last updated, In use. "Judge" (Model, Maximum tokens, Temperature, Top P, Instructions) with the table "Rating scale (`<n>`)", or "Lambda function" (Function ARN, Timeout). Settings that the form does not have are named.
- **Edit evaluator** (`.../evaluators/<id>/edit`): the fields of the create form without the name and the type. The save sends only the changed settings, and the API lays them over the stored configuration, which the service replaces as a whole. After a change made elsewhere the API answers 409; the form then shows the current settings with the user's changes on top, and the next save goes through. A form without a change sends nothing. A model that is not one of Amazon Bedrock and a scale of another kind have no fields and stay as they are.
- **Delete evaluator**: the typed confirmation. It says when an enabled evaluation configuration uses the evaluator.

## Left out

| Item                               | Reason                                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Tags                               | The service takes tags when an evaluator is created, but answers 400 when they are read or changed afterwards. |
| Details of the built-in evaluators | GetEvaluator answers 404 for them.                                                                             |

## Emulator behaviour

- **Evaluators:** names match `[a-zA-Z][a-zA-Z0-9_]{0,47}`; a duplicate answers 409. Create answers `ACTIVE` at once. A description has 1 to 200 characters and cannot be emptied. The ten built-in evaluators are listed with the type `Builtin` and are locked.
- **Configuration:** UpdateEvaluator keeps the description and the level that it is not sent, but takes `evaluatorConfig` only as a whole. The model ID is not checked. The Lambda function has to exist (400 "Lambda function not found: ..."). Labels have 1 to 100 characters, numerical values start at 0.
- **Placeholders of the instructions:** at least one of `{context}`, `{available_tools}`, `{actual_tool_trajectory}`, `{expected_tool_trajectory}`, `{assertions}`, and for the levels Trace and Tool call also `{user_message}`, `{assistant_turn}`. An unknown placeholder answers 400 with the names of all.
- **Locked evaluators:** while an enabled evaluation configuration uses an evaluator, an update answers 409 "is referenced by an active online evaluation configuration and cannot be modified.". Delete works. The name of a deleted evaluator stays taken for a moment.
- Only the `Evaluate` call of the data plane runs a code-based evaluator, and it gives no rating for a judge. Batch evaluations and evaluation configurations run neither.
