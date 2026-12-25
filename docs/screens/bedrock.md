# Amazon Bedrock screen specs

Amazon Bedrock (Wave 4). Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/bedrock.md` records what is built. AgentCore has its own spec, `agentcore.md`.

This file holds the shared chrome, the side navigation, the routes, the scope and the emulator behaviour. Each area's screens are in their own file:

| Area            | Spec                           | Screens                                                                      |
| --------------- | ------------------------------ | ---------------------------------------------------------------------------- |
| catalog         | `bedrock-catalog.md`           | Overview, Model catalog and model details, Chat / Text playground, Tokenizer |
| inference       | `bedrock-inference.md`         | Inference profiles, Prompt routers, Batch inference                          |
| customization   | `bedrock-customization.md`     | Custom models (models and jobs), Settings                                    |
| knowledge-bases | `bedrock-knowledge-bases.md`   | Knowledge Bases (KB), data sources, sync, test                               |
| flows           | `bedrock-flows.md`             | Flows, versions, aliases                                                     |
| prompts         | `bedrock-prompt-management.md` | Prompt Management                                                            |
| safeguards      | `bedrock-safeguards.md`        | Guardrails, Automated Reasoning                                              |
| build-assess    | `bedrock-build-assess.md`      | Data Automation                                                              |
| build-assess    | `bedrock-evaluations.md`       | Evaluations                                                                  |

## Captures

The captures are git-ignored: they hold the account ID, the signed-in user, resource names and ARNs. Never copy a value from them into the repo; write `<account>`, `<name>`, `<model arn>` and `<id>` instead. Extract labels with a small Node script kept outside the repo; never read a capture whole. Bedrock pages are a hash-routed single-page app (`/bedrock/home#/<page>`): the side nav, breadcrumbs and content are all in the outer document.

Saved console pages of 2026-11-20. Three pages were denied at first and saved again in `admin/bedrock/` (`01-quotas.html`, `02-custom-models-jobs.html`, `03-guardrails.html`); use those instead.

| File                                           | Screen                                                                      | Console URL                                       |
| ---------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------- |
| `01-overview.html`                             | overview                                                                    | `#/`                                              |
| `02-quickstart.html`                           | quickstart                                                                  | `#/quickstart`                                    |
| `03-model-catalog-serverless.html`             | model catalog serverless                                                    | `#/model-catalog`                                 |
| `04-model-catalog-marketplace.html`            | model catalog marketplace                                                   | `#/model-catalog`                                 |
| `05-api-keys-short-term.html`                  | api keys short term                                                         | `#/api-keys`                                      |
| `06-api-keys-long-term.html`                   | api keys long term                                                          | `#/api-keys`                                      |
| `07-quotas.html`                               | quotas (use `admin/bedrock/01-quotas.html` instead)                         | `#/model-quotas`                                  |
| `08-compare-models.html`                       | compare models                                                              | `#/compare-models`                                |
| `09-playground.html`                           | playground                                                                  | `#/playground`                                    |
| `10-playground-select-model.html`              | playground select model                                                     | `#/playground`                                    |
| `11-tokenizer.html`                            | tokenizer                                                                   | `#/tokenizer`                                     |
| `12-inference-profiles-system.html`            | inference profiles system                                                   | `#/inference-profiles`                            |
| `13-inference-profiles-application.html`       | inference profiles application                                              | `#/inference-profiles`                            |
| `14-create-application-inference-profile.html` | create application inference profile                                        | `#/create-inference-profile`                      |
| `15-batch-inference.html`                      | batch inference                                                             | `#/batch-inference`                               |
| `16-create-batch-inference.html`               | create batch inference                                                      | `#/batch-inference/create`                        |
| `17-provisioned-throughput.html`               | provisioned throughput                                                      | `#/provisioned-throughput`                        |
| `18-custom-models.html`                        | custom models                                                               | `#/model-customization/custom-models`             |
| `19-custom-models-jobs.html`                   | custom models jobs (use `admin/bedrock/02-custom-models-jobs.html` instead) | `#/model-customization/custom-models`             |
| `20-prompt-routers-configured.html`            | prompt routers configured                                                   | `#/prompt-routers`                                |
| `21-prompt-routers-default.html`               | prompt routers default                                                      | `#/prompt-routers`                                |
| `22-imported-models.html`                      | imported models                                                             | `#/import-models`                                 |
| `23-import-model.html`                         | import model                                                                | `#/import-models/create`                          |
| `24-marketplace-deployments.html`              | marketplace deployments                                                     | `#/marketplace-deployments`                       |
| `25-knowledge-bases.html`                      | knowledge bases                                                             | `#/knowledge-bases`                               |
| `26-create-managed-knowledge-base.html`        | create managed knowledge base                                               | `#/knowledge-bases/create-knowledge-base-managed` |
| `27-automated-reasoning-policies.html`         | automated reasoning policies                                                | `#/automated-reasoning/policies`                  |
| `28-create-automated-reasoning-policy.html`    | create automated reasoning policy                                           | `#/automated-reasoning/policies/create`           |
| `29-flows.html`                                | flows                                                                       | `#/flows`                                         |
| `30-create-flow.html`                          | create flow                                                                 | `#/flows`                                         |
| `31-prompt-management.html`                    | prompt management                                                           | `#/prompt-management`                             |
| `32-create-prompt.html`                        | create prompt                                                               | `#/prompt-management`                             |
| `33-guardrails.html`                           | guardrails (use `admin/bedrock/03-guardrails.html` instead)                 | `#/guardrails`                                    |
| `34-create-guardrail.html`                     | create guardrail                                                            | `#/guardrails/create`                             |
| `35-prompt-optimization.html`                  | prompt optimization                                                         | `#/prompt-optimization`                           |
| `36-data-automation-overview.html`             | data automation overview                                                    | `#/bda/how-it-works`                              |
| `37-data-automation-projects.html`             | data automation projects                                                    | `#/bda/project`                                   |
| `38-data-automation-blueprints-sample.html`    | data automation blueprints sample                                           | `#/bda/blueprint`                                 |
| `39-data-automation-blueprints-custom.html`    | data automation blueprints custom                                           | `#/bda/blueprint/private`                         |
| `40-agents-classic.html`                       | agents classic                                                              | `#/agents`                                        |
| `41-evaluations.html`                          | evaluations                                                                 | `#/eval/evaluation`                               |
| `42-settings.html`                             | settings                                                                    | `#/settings`                                      |
| `43-model-access.html`                         | model access                                                                | `#/modelaccess`                                   |

Feature states, not permission gaps (not built as working features): the Custom models Jobs tab's red "Unknown Operation" banner (still there as administrator; the jobs table rendered empty), the Guardrails organization section (the Organizations Bedrock policy is disabled), and Model access (a retirement notice).

Not opened in the console: the Evaluations RAG tab, data-automation libraries, later guardrail wizard steps, the prompt-optimization create form, imported-model jobs, fine-tune, configure prompt router, purchase provisioned throughput, generate API keys, and submit use case.

## Shared chrome

- **Document title:** the console reads `<page> | Amazon Bedrock | <region>` on most pages ("Overview", "Model Catalog", "Cross-region inference" for inference profiles, "Batch Inference", "Custom models", "Prompt Routers", "Guardrails", "Create Guardrails", "Data Automation overview", "Data Automation Projects", "Agents Classic", "Settings"), `Knowledge Base | AmazonBedrock | <region>` and `Evaluation Jobs List | AmazonBedrock | <region>` (sic), and only `Amazon Bedrock | <region>` on the Bedrock playground, tokenizer, create forms and Automated Reasoning. Playground builds `<page> | Amazon Bedrock | us-east-1` everywhere, with the console's page segment where it has one.
- **Breadcrumbs:** "Amazon Bedrock" > `<page>`, then `<resource>` and the form or tab name. Playground's root crumb "Amazon Bedrock" links to the Overview.
- **Service:** id `bedrock`, base path `/bedrock`, home page `/bedrock/overview`, Services menu category "Machine Learning" (the console's), icon `Arch_Artificial-Intelligence/Arch_Amazon-Bedrock`. The dashboard card counts knowledge bases.

## Side navigation

Captured verbatim (the same on every Bedrock page):

- Title "Amazon Bedrock", then a "bedrock-runtime endpoint" link.
- **Discover:** Overview, Quickstart (New), Model catalog, API keys.
- **Labs:** Quotas (New), Compare models (New).
- **Test:** Playground, Tokenizer.
- **Infer:** Inference profiles, Batch inference, Provisioned Throughput.
- **Tune:** Custom models, Prompt router models, Imported models, Marketplace model deployments.
- **Build:** AgentCore, Knowledge Bases (KB), Flows, Automated Reasoning, Guardrails, Prompt Management, Advanced Prompt Optimization (New), Data Automation, Agents (classic).
- **Assess:** Evaluations.
- **Configure and learn:** Settings (New), Model access.
- Then "User guide" and "Bedrock Service Terms" (external).

Playground keeps the same section groups with only what works against the emulator: **Discover** Overview, Model catalog; **Test** Playground (the Bedrock playground), Tokenizer; **Infer** Inference profiles, Batch inference; **Tune** Custom models, Prompt router models; **Build** AgentCore (a link to Playground's AgentCore, added with AgentCore), Knowledge Bases (KB), Automated Reasoning, Guardrails, Prompt Management, Data Automation; **Assess** Evaluations; **Configure and learn** Settings. The "New" badges, the endpoint link and the external links are left out.

## Scope

Left out, with the reason (see "Emulator behaviour" for the probes):

| Console item                                                 | Why                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quickstart                                                   | Static code samples, no emulator data.                                                                                                                                                                                                                                                                                                                                           |
| API keys                                                     | Generates IAM credentials; excluded by decision.                                                                                                                                                                                                                                                                                                                                 |
| Quotas                                                       | Service Quotas lists 0 Bedrock quotas in the emulator.                                                                                                                                                                                                                                                                                                                           |
| Compare models                                               | Console marketing data (benchmarks), not in the emulator.                                                                                                                                                                                                                                                                                                                        |
| Provisioned Throughput                                       | Only "Purchase Provisioned Throughput" can fill the list; excluded by decision.                                                                                                                                                                                                                                                                                                  |
| Imported models                                              | `ListImportedModels` and `ListModelImportJobs` are stubs (501).                                                                                                                                                                                                                                                                                                                  |
| Marketplace model deployments, Model catalog Marketplace tab | Need a SageMaker / Marketplace subscription the emulator does not model.                                                                                                                                                                                                                                                                                                         |
| Advanced Prompt Optimization                                 | Not built yet.                                                                                                                                                                                                                                                                                                                                                                   |
| Model access                                                 | A retirement notice (feature state).                                                                                                                                                                                                                                                                                                                                             |
| Guardrails organization section                              | The Organizations Bedrock policy is disabled (feature state).                                                                                                                                                                                                                                                                                                                    |
| "Submit use case details", "Diagnose"                        | Console-only actions.                                                                                                                                                                                                                                                                                                                                                            |
| Agents (classic)                                             | `CreateAgent` answers 403 `AccessDeniedException` "Amazon Bedrock Agents is in Maintenance Mode. New agent creation is not available for accounts without prior service usage", so the list can never fill; `UpdateAgent` and every action group, alias, version and collaborator operation are stubs too. The console's own banner says Agents Classic closes to new customers. |
| Knowledge base "Test" (retrieval)                            | `Retrieve` on a managed knowledge base answers 424 `DependencyFailedException` ("a knowledge base with no vector store"); it works only on vector knowledge bases, which need an S3 Vectors index created elsewhere.                                                                                                                                                             |
| Custom model "Deploy" and deployments                        | `UpdateCustomModelDeployment` and `DeleteCustomModelDeployment` are stubs, so a deployment could never be removed.                                                                                                                                                                                                                                                               |
| Guardrails "Account-level enforcement"                       | Put, List and Delete of enforced guardrail configurations work, but the console section sits with the organization policy, which is a feature state.                                                                                                                                                                                                                             |

## Playground routes

Top-level pages (`apps/web/src/services/bedrock/bedrock-paths.ts`); each area spec lists its own create, detail and edit routes. Ids that can hold `:` or `/` (model ids, ARNs) are one URL-encoded path segment.

| Route                          | Page                                                | Area              |
| ------------------------------ | --------------------------------------------------- | ----------------- |
| `/bedrock/overview`            | Overview                                            | catalog           |
| `/bedrock/model-catalog`       | Model catalog                                       | catalog           |
| `/bedrock/playground`          | Chat / Text playground                              | catalog           |
| `/bedrock/tokenizer`           | Tokenizer                                           | catalog           |
| `/bedrock/inference-profiles`  | Inference profiles (`?tab=system` or `application`) | inference         |
| `/bedrock/batch-inference`     | Batch inference                                     | inference         |
| `/bedrock/prompt-routers`      | Prompt Routers (`?tab=configured` or `default`)     | inference         |
| `/bedrock/custom-models`       | Custom models                                       | customization     |
| `/bedrock/settings`            | Settings                                            | customization     |
| `/bedrock/knowledge-bases`     | Knowledge Bases (KB)                                | knowledge-bases   |
| `/bedrock/guardrails`          | Guardrails                                          | safeguards        |
| `/bedrock/automated-reasoning` | Automated Reasoning                                 | safeguards        |
| `/bedrock/prompt-management`   | Prompt Management                                   | prompt-management |
| `/bedrock/data-automation`     | Data Automation                                     | build-assess      |
| `/bedrock/evaluations`         | Evaluations                                         | build-assess      |

API routes are under `/api/bedrock`, one prefix set per area (`apps/api/src/services/bedrock/routes.ts`): shared `/model-options`, `/service-roles`, `/s3-buckets`; catalog `/foundation-models`, `/runtime`; inference `/inference-profiles`, `/prompt-routers`, `/batch-inference-jobs`; customization `/custom-models`, `/customization-jobs`, `/invocation-logging`; knowledge-bases `/knowledge-bases`; safeguards `/guardrails`, `/automated-reasoning-policies`; prompt-management `/prompts`; build-assess `/data-automation`, `/evaluation-jobs`.

## Shared form pieces

- **Select model** (`components/ModelSelectorModal.tsx`, `SelectionList.tsx`, `ModelSelectField.tsx`), captured in `10-playground-select-model.html` and `2026-11-21/bedrock/02-playground-select-model.html`. A large modal, header "Select model":
  - **Top row:** a search field "Find available models and inference" (placeholder and label), then the multiselects "Input" and "Output" (labels inside the border, placeholder "Choose options"), each about 160px wide. Playground's search matches the model name, ID and provider and the name or ID of a system profile that routes to the model (convention).
  - **"1. Categories":** a select showing "Serverless model providers", then a bordered list box (`role="listbox"` named by the heading) with one option per provider: the provider's logo and name. The modal opens on Amazon, selected (blue border). Playground's select offers only "Serverless model providers", and a grey tile with the provider's initials stands in for each logo (the logos are the providers' trademarks).
  - **"2. Models":** a list box of the provider's models (group "Models with access"): the name (a popover trigger) and version, then "Input:", "Output:" and "Max input:" in bold. Playground shows the name, "Input:" and "Output:"; the emulator's catalog has no version or input limit, and the name popover is not captured.
  - **"3. Inference":** a select, disabled until a model is chosen, over a bordered box with "Select a model to show inference options." in italics. After a model is chosen (built without a capture), Playground's select offers "On-demand" (when the model supports it) and the system inference profiles that route to the model, picks on-demand or the first profile, and the box shows "Inference" and "Model ID", or "Inference profile" and "Inference profile ID".
  - **Footer:** "Cancel" (link) and "Apply" (primary, disabled until a model and an inference option are chosen).
- **Service role** (`components/ServiceRoleField.tsx`, convention from the console's forms): "Create and use a new service role" (creates a role that trusts `bedrock.amazonaws.com`, through `POST /api/bedrock/service-roles`) or "Use an existing service role". Bedrock refuses a role that does not exist, so a new role is made just before the save. When the save is refused, the new role is deleted again (`DELETE /api/bedrock/service-roles/<name>`, which refuses a role that Playground did not make); when that fails, the error names the role that stayed.
- **Tags** (`components/bedrock-tags.ts`): Bedrock takes only letters from A to Z, digits, spaces and `. _ : / = + - @` in keys and values. Every form says so under the row.
- **S3 location** (`components/S3LocationField.tsx`): an S3 URI input and "Browse S3", which picks a bucket (convention; the console browses prefixes too).

## Built without a capture

Listed in each area spec. Across the service: every resource detail page, every delete dialog, every empty state with data missing in the capture, the playground's chat turn and configurations panel, the "Select model" inference column after a model is chosen, the configure prompt router form, the fine-tuning job form, and the guardrail wizard steps after step 1.

## Emulator behaviour

Release 1.0.533 (commit `ec5f6fb`, 2026-11-19). An operation is a stub when its `src/ops/<op>.rs` holds `//! SCAFFOLDED, NOT IMPLEMENTED:`; it answers 501 `NotImplemented`, which Playground maps to `UNSUPPORTED`.

### Release 1.0.1111 (probed 2026-12-08)

- The catalog has 123 foundation models and 94 system inference profiles (15 on 1.0.553). The Claude 3 foundation models are gone (Anthropic starts at Claude Haiku 4.5), while their `us.` inference profiles remain; a batch job or customization naming a removed model answers "The provided model identifier is invalid."

### Source scan (release 1.0.1341)

| Crate                     | Operations | Stubs                                                                                                                                                                                                                                                                                                                                       |
| ------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bedrock` (control plane) | 133        | 30: DeleteCustomModelDeployment, DeleteImportedModel, DeleteMarketplaceModelEndpoint, ListAutomatedReasoningPolicyTestResults, ListImportedModels, ListModelImportJobs, UpdateCustomModelDeployment, UpdateProvisionedModelThroughput, ArchiveProject, UpdateProject, and every data retention storage and trusted access program operation |
| `bedrock-runtime`         | 11         | none                                                                                                                                                                                                                                                                                                                                        |
| `bedrock-agent`           | 86         | 28: every agent action group, alias, version, collaborator and knowledge base association operation, UpdateAgent and the VPC configuration operations                                                                                                                                                                                       |
| `bedrock-agent-runtime`   | 35         | 3: CheckIngestedDocumentAcl, GenerateQuery, GetIngestedDocumentAcl                                                                                                                                                                                                                                                                          |
| `bedrock-data-automation` | 27         | none                                                                                                                                                                                                                                                                                                                                        |

### Read-only probe (2026-11-20)

- `ListFoundationModels` returns 121 models from many providers (the console listed 206). No paging.
- `ListInferenceProfiles` `SYSTEM_DEFINED` returns 15 profiles (`us.` prefixes, each routing to us-east-1 and us-west-2); `APPLICATION` is empty.
- `ListPromptRouters` `default` returns 3 routers (for example "Nova Prompt Router", `default-prompt-router/amazon.nova:1`); `custom` is empty.
- Every other list is empty: custom models, customization jobs, invocation jobs, provisioned throughput, evaluation jobs, marketplace endpoints, automated reasoning policies, copy jobs, custom model deployments, guardrails, enforced guardrail configurations, knowledge bases, agents, data automation projects and blueprints. `ListBlueprints` with `resourceOwner` `SERVICE` is empty too, so the console's sample blueprints have no emulator equivalent.
- `GetModelInvocationLoggingConfiguration` answers with no configuration. `GetUseCaseForModelAccess` answers `ResourceNotFoundException` "You have not filled out the request form."
- `Converse` answers with the fixed text "No language model runs in this emulator." (extended to fit `maxTokens`), real `usage` token counts and `stopReason`; the emulator never runs a model. `CountTokens` works (`inputTokens` 2 for "Hello there").
- Service Quotas `ListServiceQuotas` for `bedrock` returns 0 quotas.

### Write probe (2026-11-20)

Probe resources were named `lc-bedrock-*` and deleted. The emulator keeps customization, copy and batch inference jobs listed (Bedrock has no delete for them) and has no working delete for custom model deployments, so those probe records stay until the emulator restarts.

- **JS SDK dates:** `ListCustomModels`, `GetCustomModel`, `ListModelCustomizationJobs` and `ListEvaluationJobs` answer dates as epoch seconds with nine decimals (`"creationTime":1795199155.054086792`) where the SDK expects RFC 3339 strings, so the SDK throws "RFC-3339 date-times must be expressed as strings" (the AWS CLI parses them). `GetModelCustomizationJob` and `GetEvaluationJob` answer ISO strings. Playground's Bedrock client rewrites numeric `*Time` and `*At` members as ISO strings before the SDK parses (`apps/api/src/services/bedrock/bedrock-client.ts`).
- **Errors:** missing resources answer 404 `ResourceNotFoundException` everywhere. Duplicate names answer `ConflictException` with HTTP 400 on the control plane (guardrails, customization jobs, evaluation jobs, automated reasoning policies; Playground maps it to 409) and 409 on bedrock-agent and data automation. Exceptions: inference profiles accept duplicate names, and prompt routers answer `ValidationException` "... already exists" (Playground maps a `ValidationException` that says "already exists" to 409, as for AgentCore OAuth2 providers). In-use answers `ResourceInUseException` (409). Deleting a missing knowledge base succeeds.
- **Inference profiles:** `CreateInferenceProfile` with `modelSource.copyFrom` a foundation model ARN, a system profile ARN or an application profile ARN works and is `ACTIVE` at once; `copyFrom` is not validated (a garbage value works). Names follow `([0-9a-zA-Z][ _-]?)+` (up to 64); duplicates are allowed. Tags (create, Tag, Untag, List) work on application profiles only (a system profile answers 404). Get works by ARN or id. A system profile cannot be deleted (404). Converse refuses an application profile (by ARN 404, by id 400 "The provided model identifier is invalid"); it accepts a system profile id or ARN and a foundation model id or ARN.
- **Prompt routers:** `CreatePromptRouter` works with two inference profile ARNs and a fallback; `routingCriteria.responseQualityDifference` is required, at most 100 and a multiple of 5. Custom router ARNs come back as `default-prompt-router/<id>` (emulator quirk). A duplicate name is `ValidationException` "... already exists". Get of a malformed ARN is 400, of a missing one 404. Default routers cannot be deleted (400). Tags on routers are refused (400). Converse refuses router ARNs (404), default or custom.
- **Batch inference:** `CreateModelInvocationJob` needs a role ARN that exists in IAM (an unknown role is 403 "Cross-account pass role is not allowed"), `timeoutDurationInHours` at least 24, an input S3 URI that names one object (a prefix or a bucket makes the job fail: "The input data at <uri> could not be read") and an output prefix; the bucket is not checked at submit. A system profile id is refused as `modelId`. Jobs run: `Submitted` > `InProgress` > `Completed` / `PartiallyCompleted` / `Failed` within seconds, and write `<output prefix>/<job id>/<input file>.out`. `StopModelInvocationJob` moves to `Stopping` > `Stopped`. Get needs the ARN or id (a name is 400). Filters `statusEquals`, `nameContains`, `sortOrder` and `submitTimeAfter` work. Tags on jobs are refused (404).
- **Custom models:** `CreateModelCustomizationJob` `FINE_TUNING` works on base models whose catalog entry lists it (for example Nova Micro, Llama), needs `trainingDataConfig`, runs `InProgress` > `Completed` in about a second and creates the custom model (`modelStatus` `Active`). Unsupported base models answer 400 "The provided model identifier is invalid"; `CONTINUED_PRE_TRAINING` on Nova is refused. Duplicate job or model names are `ConflictException` (400). `StopModelCustomizationJob` works (`Stopping` > `Stopped`). `DeleteCustomModel` works. `CreateCustomModel` from S3 answers "S3 URI not supported" (it accepts a `modelPackageArn`). `CreateModelCopyJob` of a real model completes. Converse refuses a custom model ARN (404). Tags on custom models and jobs answer 404.
- **Guardrails:** `CreateGuardrail` with content filters, denied topics, word filters (managed profanity and custom words), sensitive information (PII entities and regexes) and contextual grounding works, `READY` at once; `blockedInputMessaging` and `blockedOutputsMessaging` are required; names follow `[0-9a-zA-Z-_]+`. `UpdateGuardrail`, `CreateGuardrailVersion` (1, 2, ...), Get by id or ARN and version, `ListGuardrails` (with `guardrailIdentifier` it lists the versions) and tags work. Deleting one version works; DRAFT cannot be named as a version. `ApplyGuardrail` really evaluates the policies (custom words, phrases, profanity, topics, PII anonymize and block, regexes, content filters, prompt attacks) on INPUT and OUTPUT; a guardrail with a contextual grounding policy refuses any `ApplyGuardrail` or Converse call without a grounding source (400, as AWS). Converse with `guardrailConfig` applies it.
- **Automated Reasoning:** `CreateAutomatedReasoningPolicy` works without a definition (names `[0-9a-zA-Z-_ ]+`; rule ids need 12 characters). `StartAutomatedReasoningPolicyBuildWorkflow` `INGEST_CONTENT` with a text document runs `SCHEDULED` > `PREPROCESSING` > `BUILDING` > `TESTING` > `COMPLETED` in a few seconds; a second build while one runs is `ResourceInUseException`. `GetAutomatedReasoningPolicyBuildWorkflowResultAssets` is a stub, so the built definition cannot be shown from the build itself (Get policy shows it). Update, test cases, versions (`CreateAutomatedReasoningPolicyVersion` needs the current definition hash), export, cancel and annotations work; `GetAutomatedReasoningPolicyNextScenario` and `ListAutomatedReasoningPolicyTestResults` are stubs. Delete needs `force` when versions or build workflows exist, and fails while a guardrail references the policy.
- **Knowledge bases:** `CreateKnowledgeBase` type `MANAGED` (the console's "Create Managed KB") works: `CREATING` > `ACTIVE` in about a second; it needs a role ARN. Vector KBs with OpenSearch Serverless, RDS or Kendra are accepted; S3 Vectors needs a real index. A duplicate name is `ConflictException` (409). Managed KBs take only `MANAGED` connector data sources (an `S3` data source is "Unsupported data source type for MANAGED knowledge base type"); `StartIngestionJob` runs `STARTING` > `COMPLETE` and `StopIngestionJob` `STOPPING` > `STOPPED`; a data source in `FAILED` refuses a sync (409). `UpdateKnowledgeBase` goes `UPDATING` > `ACTIVE`; the type cannot change. Delete goes `DELETING` and then the KB disappears (404). Tags work. `Retrieve` and `RetrieveAndGenerate` work on vector KBs only (see Scope).
- **Evaluations:** `CreateEvaluationJob` automated with a built-in dataset (`Builtin.BoolQ`, `Builtin.Gigaword`) or a custom S3 dataset works, as do human and RAG evaluations; job names follow `[a-z0-9](-*[a-z0-9]){0,62}`; duplicates are `ConflictException` (400). Jobs run `InProgress` > `Completed` and write output under the output prefix. `StopEvaluationJob` works. `BatchDeleteEvaluationJob` works on finished jobs (an in-progress job is a `ValidationException` in its `errors`). Tags work.
- **Settings:** `PutModelInvocationLoggingConfiguration` with CloudWatch Logs (the log group must exist, else 400 "Failed to validate permissions for log group") and or S3 (the bucket is not checked) works; Converse and InvokeModel calls then write records to the log stream `aws/bedrock/modelinvocations` and to `<prefix>/AWSLogs/<account>/BedrockModelInvocationLogs/...json.gz`. Get and Delete work. `PutAccountDataRetention` works (not in the console's Settings capture).
- **Data Automation:** `CreateBlueprint` (DOCUMENT, IMAGE; names `[a-zA-Z0-9-_]+`; the schema JSON is not validated), Get, Update, `CreateBlueprintVersion`, `CopyBlueprintStage` DEVELOPMENT to LIVE, List (ACCOUNT, SERVICE: no sample blueprints), tags and Delete work; duplicates are 409. `CreateDataAutomationProject` needs `standardOutputConfiguration`; status `IN_PROGRESS` > `COMPLETED` in about a second; Get, Update, List (stage filters) and Delete work; duplicates are 409.
- **Runtime:** Converse with a system prompt, `temperature` (0-1), `topP`, `maxTokens` and `stopSequences` works: `stopReason` is `end_turn`, `max_tokens` (the text is cut to the budget) or `stop_sequence`; multi-turn and tool configs work (a mandatory tool choice answers a `toolUse` block). An unknown model id is 400, an unknown model ARN 404; embedding models refuse Converse (400) and InvokeModel (424 `ModelErrorException`); retired models (Titan Text) answer 404 "end of its life". `InvokeModel` with an Anthropic messages body works. `CountTokens` works for Converse and InvokeModel bodies.
