# Amazon Bedrock AgentCore screen specs

Amazon Bedrock AgentCore (Wave 4), built after Bedrock (`bedrock.md`). Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/agentcore.md` records what is built.

This file holds the shared chrome, the side navigation, the routes, the scope and the emulator behaviour. Each area's screens are in their own file:

| Area               | Spec                              | Screens                                                                             |
| ------------------ | --------------------------------- | ----------------------------------------------------------------------------------- |
| runtime            | `agentcore-runtime.md`            | Overview, Agents (agent runtimes, endpoints, test page)                             |
| harness            | `agentcore-harness.md`            | Harnesses, Playground                                                               |
| tools              | `agentcore-tools.md`              | Browser and browser profiles, Code Interpreter, Gateways and configuration bundles  |
| identity-memory    | `agentcore-identity-memory.md`    | Outbound Auth, Memory, Knowledge Bases (KB), Evaluations page and batch evaluations |
| evaluations        | `agentcore-evaluations.md`        | Evaluation configurations, custom evaluators                                        |
| policy             | `agentcore-policy.md`             | Policy engines, policies, the gateways that use them                                |
| capacity-providers | `agentcore-capacity-providers.md` | Capacity providers, the agents that use them                                        |
| optimizations      | `agentcore-optimizations.md`      | Optimizations page with the A/B tests                                               |

## Captures

Git-ignored, private: never copy account ids, ARNs, names or role suffixes into the repo; use `<account>`, `<name>`, `<id>`. Extract labels with a small Node script outside the repo; never read a capture whole. AgentCore is a path-routed single-page app (`/bedrock-agentcore/<page>`); several captures carry the document title "Knowledge Base | AmazonBedrock" left over from the page opened before.

Saved console pages of 2026-11-20. Three pages were denied at first and saved again in `admin/agentcore/`; use those instead.

| File                                    | Screen                                                                                | Console URL                               |
| --------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------- |
| `01-overview.html`                      | overview                                                                              | `/bedrock-agentcore/home`                 |
| `02-agents.html`                        | agents                                                                                | `/bedrock-agentcore/agents`               |
| `03-playground.html`                    | playground                                                                            | `/bedrock-agentcore/harnesses/playground` |
| `04-observability.html`                 | observability (use `admin/agentcore/01-observability.html` instead)                   | `/bedrock-agentcore/observability`        |
| `05-knowledge-bases.html`               | knowledge bases                                                                       | `/bedrock-agentcore/knowledge-bases`      |
| `06-browser.html`                       | browser                                                                               | `/bedrock-agentcore/browser`              |
| `07-browser-profiles.html`              | browser profiles                                                                      | `/bedrock-agentcore/browser`              |
| `08-code-interpreter.html`              | code interpreter                                                                      | `/bedrock-agentcore/code`                 |
| `09-payments.html`                      | payments                                                                              | `/bedrock-agentcore/payments`             |
| `10-outbound-auth.html`                 | outbound auth                                                                         | `/bedrock-agentcore/identity`             |
| `11-memory.html`                        | memory                                                                                | `/bedrock-agentcore/memory`               |
| `12-gateways.html`                      | gateways                                                                              | `/bedrock-agentcore/toolsAndGateways`     |
| `13-configuration-bundles.html`         | configuration bundles                                                                 | `/bedrock-agentcore/toolsAndGateways`     |
| `14-batch-evaluations.html`             | batch evaluations                                                                     | `/bedrock-agentcore/evaluations`          |
| `15-evaluation-configurations.html`     | evaluation configurations                                                             | `/bedrock-agentcore/evaluations`          |
| `16-evaluators.html`                    | evaluators                                                                            | `/bedrock-agentcore/evaluations`          |
| `17-policy.html`                        | policy (use `admin/agentcore/02-policy.html` instead)                                 | `/bedrock-agentcore/policy`               |
| `18-capacity-providers.html`            | capacity providers                                                                    | `/bedrock-agentcore/capacity-providers`   |
| `19-optimizations-insights.html`        | optimizations insights (use `admin/agentcore/03-optimizations-insights.html` instead) | `/bedrock-agentcore/optimizations`        |
| `20-optimizations-recommendations.html` | optimizations recommendations                                                         | `/bedrock-agentcore/optimizations`        |
| `21-optimizations-ab-tests.html`        | optimizations ab tests                                                                | `/bedrock-agentcore/optimizations`        |
| `22-registry.html`                      | registry                                                                              | `/bedrock-agentcore/registry`             |

Feature states, not permission gaps: Observability is not enabled and Insights stores are not enabled; Optimizations Insights is empty; Policy shows an empty policy-engine list; Registry is unavailable in the captured Region (a regional limit). The first captures had no create form. Those of 2026-12-28 have several; the spec of each area says which of its screens are still built without a capture.

## Shared chrome

- **Document title:** the console reads `Amazon Bedrock AgentCore | <region>`. Playground builds `<page> | Amazon Bedrock AgentCore | us-east-1`.
- **Breadcrumbs:** "Amazon Bedrock AgentCore" > `<page>` > `<resource>`.
- **Service:** id `bedrock-agentcore`, base path `/bedrock-agentcore`, home page `/bedrock-agentcore/overview`, Services menu category "Machine Learning", icon `Arch_Artificial-Intelligence/Arch_Amazon-Bedrock-AgentCore`. The dashboard card counts agents (agent runtimes).

## Side navigation

Captured verbatim (saved again on 2026-12-28): title "Amazon Bedrock AgentCore"; Overview, Agents, Playground, Observability; section **Tools**: Browser, Code Interpreter, Knowledge Bases, Outbound Auth, Payments, Connections ("Preview"), and in some Regions also Web Search; section **Resources**: Memory, Evaluations, Gateways, Policy, Capacity providers, Optimizations, AWS Agent Registry; then "Amazon Bedrock" (a link to the Bedrock console), "User guide" and "Bedrock Service Terms" (external).

Playground keeps Overview, Agents, Playground; **Tools** Browser, Code Interpreter, Knowledge Bases, Outbound Auth; **Resources** Memory, Evaluations, Gateways, Policy, Capacity providers, Optimizations; then "Amazon Bedrock" (a link to Playground's Bedrock Overview). Bedrock's side nav gets the matching "AgentCore" link.

## Scope

| Console item                               | Why it is left out                                                                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Observability                              | Feature state (not enabled); the insights operations of the emulator are stubs.                                                                                                                  |
| Payments                                   | `ListPaymentManagers`, `ListPaymentConnectors` and `ListPaymentCredentialProviders` are stubs.                                                                                                   |
| Web Search                                 | `InvokeWebSearch` is a stub.                                                                                                                                                                     |
| Connections                                | A preview in the AWS console.                                                                                                                                                                    |
| Optimizations: Insights, Recommendations   | The insights operations are stubs, and a recommendation ends with a fixed text (`agentcore-optimizations.md`).                                                                                   |
| AWS Agent Registry                         | `ListRegistries` answers AccessDenied / is a stub; the console reports a regional limit.                                                                                                         |
| Code Interpreter: custom code interpreters | Create, get and delete work, but `ListCodeInterpreters` is a stub and no other call names them (`agentcore-tools.md`). Only the built-in `aws.codeinterpreter.v1` is shown (GetCodeInterpreter). |
| Harness endpoints                          | `ListHarnessEndpoints` is a stub.                                                                                                                                                                |
| Generation of policies from text           | Every generation ends as failed (`agentcore-policy.md`).                                                                                                                                         |

## Playground routes

| Route                                     | Page                                                               | Area                         |
| ----------------------------------------- | ------------------------------------------------------------------ | ---------------------------- |
| `/bedrock-agentcore/overview`             | Overview                                                           | runtime                      |
| `/bedrock-agentcore/agents`               | Agents                                                             | runtime                      |
| `/bedrock-agentcore/harnesses/playground` | Playground                                                         | harness                      |
| `/bedrock-agentcore/browser`              | Browser (`?tab=` for Browser profiles)                             | tools                        |
| `/bedrock-agentcore/code-interpreter`     | Code Interpreter                                                   | tools                        |
| `/bedrock-agentcore/gateways`             | Gateways (`?tab=` for Configuration bundles)                       | tools                        |
| `/bedrock-agentcore/outbound-auth`        | Outbound Auth                                                      | identity-memory              |
| `/bedrock-agentcore/memory`               | Memory                                                             | identity-memory              |
| `/bedrock-agentcore/knowledge-bases`      | Knowledge Bases (KB)                                               | identity-memory              |
| `/bedrock-agentcore/evaluations`          | Evaluations (`?tab=` for evaluation configurations and evaluators) | identity-memory, evaluations |
| `/bedrock-agentcore/policy`               | Policy                                                             | policy                       |
| `/bedrock-agentcore/capacity-providers`   | Capacity providers                                                 | capacity-providers           |
| `/bedrock-agentcore/optimizations`        | Optimizations (A/B tests)                                          | optimizations                |

## Emulator behaviour

### Source scan (release 1.0.1341)

| Crate                            | Operations | Stubs                                                                                                                                                                                                                                                                                                                              |
| -------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bedrock-agentcore-control`      | 175        | 24: ListCodeInterpreters, ListHarnessEndpoints, the three payment lists and RotatePaymentConnectorCredentials, ListPolicyGenerations with its summaries and assets, ListPolicyEngineSummaries, ResetTokenVaultKeyMaterial, three operations of the insight stores, and all of the registries except CreateRegistry and GetRegistry |
| `bedrock-agentcore` (data plane) | 82         | 14: the insights, the generation of datasets, payment instruments and ProcessPayment, InvokeWebSearch, SaveBrowserSessionProfile, SearchRegistryRecords, DeleteCapacityProviderSession                                                                                                                                             |

### Read-only probe (2026-11-20)

Every list is empty in a new emulator. The built-in browser `aws.browser.v1` (`READY`, network mode PUBLIC) is listed by `ListBrowsers`; the built-in code interpreter `aws.codeinterpreter.v1` (`READY`, SANDBOX) answers `GetCodeInterpreter` only. The token vault `default` uses a service-managed key.

### Write probe (2026-11-20, AWS CLI, release 1.0.533)

The area specs hold what later releases changed.

Resources were named `lc_agentcore_*` (runtimes, browsers, code interpreters, memories, bundles, harnesses: their names allow letters, digits and `_`) or `lc-agentcore-*` (gateways and targets) and deleted. Duplicate names answer 409 `ConflictException`; missing resources 404.

- **Agent runtimes:** create needs a name, an artifact (container URI) and a role ARN; `CREATING` > `READY`. A `DEFAULT` endpoint comes with it. Update needs the artifact and role again (`UPDATING` > `READY`, a new version; Get with `agentRuntimeVersion` works). Endpoints: create (name, optional version and description), get, update and delete work (`CREATING` > `READY`). Deleting a runtime that still has added endpoints answers 409.
- **Browser:** create needs a name and a network configuration (recording and execution role optional); `READY` at once; delete answers `DELETED`. Browser profiles: create (name, description) `READY`, get, list, delete (`DELETING`). Sessions start, get and stop on the built-in browser.
- **Code interpreter:** create (name, network configuration, optional role) `READY`, get and delete work; list is a stub.
- **Gateways:** create needs a name, a role ARN and an authorizer type (CUSTOM_JWT needs its authorizer configuration); protocol MCP; `CREATING` > `READY`; update needs name, role, protocol and authorizer again. Targets need a name and a target configuration (Lambda, OpenAPI, MCP server; some need credential provider configurations); a target can end `FAILED`; Synchronize works (`SYNCHRONIZING`). A gateway with targets cannot be deleted (400) until they are.
- **Configuration bundles:** create needs a name and components; get, get version, list versions, update and delete work.
- **Outbound Auth:** OAuth2 credential providers (built-in vendors and custom) create `READY`, get, list, update and delete work; client secrets go to Secrets Manager. Workload identities create, list, get, update and delete work. Token vault get and set CMK work.
- **Memory:** create needs a name and an event expiry (strategies optional); `CREATING` > `ACTIVE`; update (description, expiry, add, modify and delete strategies) `UPDATING` > `ACTIVE`; delete `DELETING`. Events, sessions and actors work on the data plane.
- **Batch evaluations:** start needs a name and a data source configuration (evaluators optional); `PENDING` > `COMPLETED`; stop `STOPPING` > `STOPPED` (a finished one answers 409); delete.
- **Tags:** agent runtimes, gateways, memories, custom browsers, browser profiles, configuration bundles, policy engines and workload identities take tags. Evaluators, evaluation configurations, capacity providers and consent portals answer 400.
