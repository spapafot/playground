# Amazon Bedrock AgentCore: identity and memory screens

The identity-memory area of AgentCore: Outbound Auth, Memory, Knowledge Bases (KB) and Evaluations. Shared chrome, side navigation, routes and the emulator's general behaviour are in `agentcore.md`. Labels are verbatim from the captures unless marked "(convention)" or listed under "Built without a capture".

## Captures used

Saved console pages of 2026-11-20: `10-outbound-auth.html`, `11-memory.html`, `05-knowledge-bases.html`, `14-batch-evaluations.html`. `15-evaluation-configurations.html` and `16-evaluators.html` were read for the tab names only. No create, detail or edit page was captured.

## Outbound Auth (`/bedrock-agentcore/outbound-auth`)

From `10-outbound-auth.html` (console URL `/bedrock-agentcore/identity`).

- **Header:** "Outbound Auth", "Info".
- **How it works** (expanded container), two columns:
  - **Inbound Auth.** "Create and Integrate:" "Create an Inbound Auth that authenticates and authorizes the caller to get access to an agent, tool, runtime, or Gateway. You can configure using either IAM or JSON web tokens (for example, OAuth tokens) from your identity provider." "Invoke:" "Provide the OAuth2 JWT access token associated with the user you're representing."
  - **Outbound Auth.** "Create and Integrate:" "Create an Outbound Auth using either an API key or an OAuth client that allows a runtime or Gateway access to downstream resources. You can use the Outbound Auth ARN in your runtime code." "Invoke:" "No action required."
- **Table "Outbound Auth (`<n>`)"**, "Info". Actions in order: Delete, Edit, Add Outbound Auth (primary, a menu). Playground adds the icon-only Refresh first (convention); its "Add Outbound Auth" menu offers "OAuth client" only (built without a capture: the console's menu items were not captured; API keys are left out). Filter placeholder "Find Outbound Auth". The console's "Last 24 hours" date range picker belongs to the metric columns and is left out.
  - Columns: Name, ARN, Type, Provider, Total fetches, Error rate, Last updated (UTC`<offset>`), Created date (UTC`<offset>`). Playground leaves out Total fetches and Error rate (CloudWatch metrics the emulator does not record).
  - Empty state: "No Outbound Auth available", button "Add Outbound Auth".
- **Consent portals (`<n>`)**: Delete, Edit, Create portal; "A managed hosted page where end users grant OAuth consent to the third-party providers a gateway uses. Create one only when a gateway uses 3-legged OAuth (3LO) that requires user consent, not for API key or 2-legged OAuth (2LO) authentication."; filter "Find consent portals"; columns Name, Status, Gateway, Consent portal URL, Last updated, Created date; empty "No consent portals." Left out (see "Left out").
- **KMS key (Token vault) - optional**, button Edit: "Your token vault is encrypted by default with a key that AWS owns and manages for you at a token vault level. To choose a different key, customize your encryption settings." Key-value pairs: "Key type" ("AWS managed key"), "Last updated" (for example "July 26, 2026, 18:19 (UTC+03:00)", minutes, no seconds).

## Memory (`/bedrock-agentcore/memory`)

From `11-memory.html`.

- **Header:** "Memory", "Info". The console's dismissible notice ("Amazon Bedrock AgentCore Memory may securely transmit data across Regions within your geography for processing. ...") is left out: the emulator runs in one Region.
- **How it works**, three steps:
  1. "Create a memory resource": "Create Memory to help agents learn over time. Memory stores short-term events and long-term memory records (if configured), allowing agents to remember conversations and provide personalized responses." Button "Create memory".
  2. "Integrate it within an agent to invoke": "Integrate the memory within your agent code using the memory ARN to retain context, knowledge, and user preferences across sessions."
  3. "Assess performance using observability": "Monitor metrics, sessions, traces, and spans to see how your memory resource is performing." The links ("Learn more about enabling observability for a specific resource or at the account level.", "View observability dashboard") are left out: Playground has no Observability page.
- **Table "Memory (`<n>`)"**, "Info". Actions in order: Edit, Delete, Create memory (primary); Refresh first (convention). Filter placeholder "Find resources". Single selection (convention: Edit and Delete act on one memory).
  - Columns: Memory ID, Status, Managed by, Events created, Create events error rate, Create events latency (avg.), Records retrieved, Retrieve records error rate, Retrieve records latency (avg.), Strategy, Event expiration (days), Description, Creation time (UTC`<offset>`), Last updated (UTC`<offset>`). Playground leaves out the six metric columns.
  - Empty state: "No memories found".

## Knowledge Bases (KB) (`/bedrock-agentcore/knowledge-bases`)

From `05-knowledge-bases.html`. The page lists the same bedrock-agent knowledge bases as the Bedrock console; Playground reads them from `GET /api/bedrock/knowledge-bases` and links to Bedrock's pages by path.

- **Header:** "Knowledge Bases (KB)".
- **How it works**, "Info", three steps:
  1. "Create a KB": "Create a KB using either a Managed KB with native connectors, parsing, vector storage, and embeddings, or bring your own vector store for greater control over indexing and retrieval. Connect data sources and keep them synchronized to ensure they are retrieval ready." Button "Create Managed KB".
  2. "Integrate it within agents through Gateway": "Use your KB within any application or add it as an AgentCore Gateway target to make it available to your agents. Leverage strategies like Agentic Retrieval to access relevant information from your data and support complex, multi-step workflows."
  3. "Assess performance": "Test your KB to validate retrieval quality pre-deployment, then monitor retrieval metrics, sessions, traces, and spans to understand the performance, latency, and reliability of your KB from development through production." (The "View observability" link is left out.)
- **Table "Knowledge Bases (KB)"** (no counter): actions Test, Use with Amazon Quick, Create Managed KB (primary); description "View and manage your KBs. Select up to 5 KBs to test retrieval strategies."; filter placeholder "Find KB".
  - Columns: Name, Status, Type, Data sources, Creation time, Last sync date, Last sync warnings.
  - Empty state: "No Knowledge Base" / "No Knowledge Base to display", button "Create Managed KB".
- Playground keeps "Create Managed KB" (the empty state's button is primary, as captured) (Bedrock's `/bedrock/knowledge-bases/create-knowledge-base-managed`) and the names link to `/bedrock/knowledge-bases/<id>`. Test and Use with Amazon Quick are left out, as in Bedrock, so the table has no selection and the description keeps its first sentence only.

## Evaluations (`/bedrock-agentcore/evaluations`)

From `14-batch-evaluations.html`.

- **Header:** "Evaluations". The cross-Region notice and the "Transaction Search required for trace delivery" alert (a CloudWatch setting) are left out.
- **How it works:** the console has three steps in three columns; Playground keeps the first, in the first of three columns, "Create a batch evaluation": "Create a batch evaluation to assess built-in or custom evaluator scores for agent traces. Compare results to assess performance over variations." Button "Create batch evaluation". "Create an evaluation configuration" and "View results in AgentCore Observability" are left out.
- **Tabs:** Batch evaluation, Evaluation configurations, Custom evaluators. Playground shows "Batch evaluation" only.
- **Table "Batch evaluation (`<n>`)"**, "Info". Actions in order: Delete, Compare, Create batch evaluation (primary); Refresh first (convention). Filter placeholder "Find batch evaluation". Multi selection.
  - Columns: Name, Description, Evaluators, Status, Creation time (UTC`<offset>`), Updated time (UTC`<offset>`).
  - Empty state: "No batch evaluations available".

## Built without a capture

Console conventions (DESIGN.md "Page patterns"); labels follow the AgentCore API and the AWS documentation.

- **Add OAuth client** (`/bedrock-agentcore/outbound-auth/oauth-clients/create`), from "Add Outbound Auth". Containers:
  - "OAuth client details": "Name" (constraint "Up to 128 characters: letters, numbers, hyphens (-) and underscores (_)."), "Provider" (Select: Google, GitHub, Slack, Salesforce, Microsoft, Atlassian, LinkedIn, Custom provider).
  - "Client credentials": "Client ID", "Client secret" (a password field; "Stored in AWS Secrets Manager. AgentCore never shows it again."), "Tenant ID - optional" for Microsoft.
  - "Provider configuration" for Custom provider: "Configuration type" radio "Discovery URL" ("Discovery URL", placeholder `https://<issuer>/.well-known/openid-configuration`) or "Manual configuration" ("Issuer", "Authorization endpoint", "Token endpoint").
  - Footer: Cancel, "Add OAuth client".
- **OAuth client details** (`.../oauth-clients/<name>`): header the name; actions Delete, Edit. "OAuth client details": Name, ARN (copy), Type ("OAuth client"), Provider, Status, Client ID, Discovery URL or Issuer / Authorization endpoint / Token endpoint, Callback URL (only when returned), Client secret ARN (copy), Client secret JSON key (only for a secret that the user keeps), Created date, Last updated. The secret itself is never shown.
- **Edit OAuth client** (`.../oauth-clients/<name>/edit`): the create form with the name read-only. Footer: Cancel, "Save changes". The client ID, the secret and the provider are saved together, with the date of the client that the form was opened with: after a change made elsewhere the API answers 409, the form puts the user's changes on top of the new client and the next save goes through. A form without a change sends nothing. The client secret must be entered again, except for a secret that the user keeps in Secrets Manager ("You keep this secret in `<ARN>`. Leave this empty to go on using it. ...") and for a client that signs in without one. A stored provider that the form does not offer (such as Okta) is one more option and keeps its authorization server. Settings of a custom provider without a field are kept and named: "This client also has settings that this form cannot change: ... Saving keeps them."
- **Edit KMS key (Token vault)** (modal): radio "Use an AWS managed key" / "Use a customer managed key", "AWS KMS key ARN" for the second. Footer: Cancel, "Save changes". A refused save is shown in the dialog. When the key was changed since the dialog opened, the dialog names the new key and the next save replaces it.
- **Create memory** (`/bedrock-agentcore/memory/create`):
  - "Memory details": "Name" (constraint "Start with a letter. Up to 48 letters, numbers and underscores (_)."), "Description - optional", "Short-term memory (raw event) expiration" (days, constraint "Between 7 and 365 days.").
  - "Long-term memory extraction strategies - optional": one row per strategy, "Add strategy" / "Remove"; each row "Strategy type" (Semantic, Summarization, User preferences), "Strategy name", "Namespace", "Description - optional". A new row starts with the type's default namespace (`/strategies/{memoryStrategyId}/actors/{actorId}`, plus `/sessions/{sessionId}` for Summarization).
  - "Execution role - optional": checkbox "Use an execution role", then the shared service role field (roles that trust `bedrock-agentcore.amazonaws.com` first).
  - Footer: Cancel, "Create memory".
- **Memory details** (`/bedrock-agentcore/memory/<memory id>`): header the name; actions Delete, Edit. "Memory details": Name, Memory ID (copy), ARN (copy), Status, Description, Event expiration (days), Execution role, Managed by, Creation time, Last updated, Failure reason (only when set). Table "Long-term memory strategies (`<n>`)": Name, Strategy ID, Type, Namespaces, Status, Description, Last updated; empty "No strategies" / "This memory stores short-term events only.". The page refreshes itself while the memory is Creating, Updating or Deleting.
- **Edit memory** (`.../<memory id>/edit`): Description, Short-term memory expiration and the strategy rows (existing rows keep their type and name; their description and namespace can change; rows can be removed and added). The save sends one UpdateMemory with only the changes: the added, modified and deleted strategies and the changed description or expiration. A form without a change sends nothing. A namespace, like a description, can be changed but not removed. Custom and episodic strategies have no row; the form names them and keeps them. When a changed strategy was deleted elsewhere, the API answers 409, its row goes and the next save sends the other changes. Footer: Cancel, "Save changes".
- **Create batch evaluation** (`/bedrock-agentcore/evaluations/batch-evaluations/create`):
  - "Batch evaluation details": "Name" (letters, numbers and underscores, as memory names), "Description - optional".
  - "Evaluators": Multiselect of the built-in evaluators (`Builtin.Correctness`, `Builtin.Faithfulness`, `Builtin.Helpfulness`, `Builtin.ResponseRelevance`, `Builtin.Conciseness`, `Builtin.Coherence`, `Builtin.InstructionFollowing`, `Builtin.Refusal`, `Builtin.GoalSuccessRate`, `Builtin.ToolSelectionAccuracy`, `Builtin.ToolParameterAccuracy`, `Builtin.Harmfulness`, `Builtin.Stereotyping`), "Choose 1 to 10 evaluators.".
  - "Data source" (CloudWatch Logs): "Service names" (one per line, at least one), "Log group names - optional", "Log group name prefixes - optional", "Session IDs - optional" (one per line each).
  - Footer: Cancel, "Create batch evaluation".
- **Batch evaluation details** (`.../batch-evaluations/<id>`): header the name; actions Stop (while Pending or In progress), Delete. "Batch evaluation details": Name, Batch evaluation ID (copy), ARN (copy), Status, Description, Creation time, Updated time. "Evaluators (`<n>`)" list. "Data source": Service names, Log group names, Log group name prefixes, Session IDs. "Results" (sessions completed, in progress, failed, ignored, total; one row per evaluator with its average score) only when the emulator returns them; "Errors" when `errorDetails` is set. The page refreshes itself until the evaluation finishes.
- **Delete** everywhere: the console's typed confirmation ("To confirm deletion, type "delete" in the field.").

## Left out

| Item                                                                                                                                        | Reason                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outbound Auth: API key providers                                                                                                            | `ListApiKeyCredentialProviders` is a stub (501): an API key could be added but never listed.                                                            |
| Outbound Auth: Total fetches, Error rate, the date range                                                                                    | CloudWatch metrics; the emulator records none.                                                                                                          |
| Outbound Auth: built-in vendors without their own configuration (Okta, Auth0, Cognito, Dropbox, ... through `includedOauth2ProviderConfig`) | Not built: they need an issuer and endpoints per vendor; Custom provider covers the same case.                                                          |
| Outbound Auth: Consent portals                                                                                                              | Needs a gateway with 3LO targets (tools area); `ListConsentPortals` answers an empty list, create was not probed.                                       |
| Outbound Auth: workload identities                                                                                                          | Not in the capture. Create, list, get, update and delete work in the emulator: a gap for a later wave.                                                  |
| Memory: the six metric columns                                                                                                              | CloudWatch metrics; the emulator records none.                                                                                                          |
| Memory: memory records                                                                                                                      | `ListMemoryRecords` and `RetrieveMemoryRecords` are stubs.                                                                                              |
| Memory: events, sessions and actors                                                                                                         | They work on the data plane, but nothing in Playground writes events and the console's memory pages were not captured; a read-only view is a later gap. |
| Memory: custom and episodic strategies, KMS key, tags                                                                                       | Custom strategies need model and prompt overrides; tags cannot be read back (`ListTagsForResource` is a stub).                                          |
| Knowledge Bases: Test, Use with Amazon Quick                                                                                                | Retrieval testing is not built (as in Bedrock); Amazon Quick is another product.                                                                        |
| Evaluations: Evaluation configurations, Custom evaluators tabs                                                                              | `ListOnlineEvaluationConfigs` and `ListEvaluators` are stubs.                                                                                           |
| Evaluations: Compare                                                                                                                        | Needs evaluation results; the emulator returns none.                                                                                                    |
| Evaluations: time range filter                                                                                                              | The emulator refuses the SDK's timestamps in `filterConfig.timeRange` (400 "invalid timestamp: failed to parse int").                                   |
| Evaluations: How it works steps 2 and 3, Transaction Search alert                                                                           | Evaluation configurations and Observability are not built.                                                                                              |

## Emulator behaviour

Release 1.0.533, probed with the JS SDK on 2026-11-20.

- **OAuth2 credential providers:** names match `[a-zA-Z0-9\-_]+`, at most 128 characters. A duplicate name answers 400 `ValidationException` ("Credential provider with name: `<name>` already exists"), not 409. Create answers 201 `READY` with the client secret stored in Secrets Manager (`clientSecretArn`); a built-in vendor gets its discovery URL filled in (Google, GitHub, Slack, Microsoft with the tenant). No callback URL is returned. A configuration member that does not match the vendor answers 400 "Provided configuration does not match selected type". Update can change the vendor. It replaces the whole configuration: a member of a custom provider that is not sent (response types, token exchange, token refresh, client authentication method, private endpoint, ...) is cleared, and an update without a secret stores an empty one. Every update sets a new `lastUpdatedTime`. Get, update and delete of a missing name answer 404.
- **Token vault:** `default` uses `ServiceManagedKey`. `SetTokenVaultCMK` accepts any KMS key ARN (the key is not checked) and switching back to `ServiceManagedKey` works.
- **Memories:** names match `[a-zA-Z][a-zA-Z0-9_]{0,47}` (no hyphens), as do strategy names. `eventExpiryDuration` above 365 answers 400 (the SDK documents 7 to 3650) while 3 is accepted; the forms keep to 7, and a stored lower value stays as long as it is not touched. Create answers 202 `CREATING`, `ACTIVE` about a second later. `ListMemories` returns only id, ARN, status and dates, so the list reads each memory. Strategies without namespaces get the default ones. UpdateMemory answers 202 `UPDATING`, `ACTIVE` about a second later; a deleted strategy shows `DELETING` until then; a second update while `UPDATING` is accepted. Descriptions (memory and strategy) take up to 4096 characters; an empty one answers 400 (length at least 1), so a description cannot be cleared. Namespaces match `[a-zA-Z0-9\-_\/]*(\{[a-zA-Z][a-zA-Z0-9]*\}[a-zA-Z0-9\-_\/]*)*` and cannot be empty; a strategy takes one namespace. An update that names a strategy that is gone answers 404 and changes nothing. The execution role is not checked. Delete answers 202 `DELETING` and the memory is gone about a second later.
- **Batch evaluations (data plane):** names match `[a-zA-Z][a-zA-Z0-9_]{0,47}`; names do not have to be unique. At most 10 evaluators; ids match `Builtin.<name>`, `ThirdParty.<a>.<b>` or a custom evaluator id, and an unknown `Builtin.` id is accepted. `serviceNames` needs at least one entry (any characters); log group names and prefixes match `[.\-_/#A-Za-z0-9]+`; session ids are not checked; the description takes up to 200 characters. `PENDING` > `IN_PROGRESS` (about 3 s) > `COMPLETED` (about 6 s), without evaluation results. Stop answers `STOPPING`, `STOPPED` about 3 s later. Delete answers 409 unless the evaluation is `COMPLETED`, `COMPLETED_WITH_ERRORS`, `FAILED` or `STOPPED`. Every date is an epoch number although the SDK expects RFC 3339 strings; the shared data client rewrites them for the five batch evaluation commands (`agentcore-clients.ts`). `filterConfig.timeRange` is refused (see "Left out"). The data plane needs no role: the evaluation completes without reading any log group.
- **Dates of memories and OAuth2 providers** are epoch numbers by model; the shared control client rewrites dates only for `ListBrowsers`, so these parse as they are.
