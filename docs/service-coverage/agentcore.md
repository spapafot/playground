# Amazon Bedrock AgentCore

Playground covers agents with their versions and endpoints, harnesses with the Playground, browsers and browser profiles, the built-in code interpreter, gateways with targets and configuration bundles, outbound auth, memory, knowledge bases (shared with Bedrock), batch evaluations, evaluation configurations and custom evaluators.

Column values are explained in the [coverage index](../service-coverage.md).

| Console area                                                 | Kind    | Playground   | Emulator   | Notes                                                                                                     |
| ------------------------------------------------------------ | ------- | ------------ | ---------- | --------------------------------------------------------------------------------------------------------- |
| Overview                                                     | Nav     | Built        | -          | Welcome and two of the console's four cards ("Build an agent", "Evaluate your agents")                    |
| Overview - "Observe your agents", "Explore all capabilities" | Page    | Out of scope | -          | Observability is not built; the other is external documentation                                           |
| Agents                                                       | Nav     | Built        | Works      | -                                                                                                         |
| Agents - "Start with harness"                                | Action  | Built        | Partial    | Create, edit, delete; no harness endpoints or tags, and no field for skills, hooks and network            |
| Agents - Deploy your code                                    | Page    | Built        | Works      | An ECR image, or a .zip file in S3; HTTP, MCP, A2A, AG-UI                                                 |
| Agents - agent details                                       | Page    | Built        | Works      | Configuration, environment variables                                                                      |
| Agents - version select                                      | Setting | Built        | Works      | The versions that the service lists, the latest first                                                     |
| Agents - Update agent                                        | Page    | Built        | Works      | Creates a new version that keeps the settings the form does not have                                      |
| Agents - Endpoints tab, add, edit, delete                    | Tab     | Built        | Works      | DEFAULT is read-only                                                                                      |
| Agents - Delete agent                                        | Action  | Built        | Works      | Refused (409) while added endpoints exist; the dialog offers to delete them first                         |
| Agents - test agent                                          | Page    | Built        | Partial    | Endpoint, session, payload and answer; the emulator runs only Python code from S3, no container images    |
| Agents - code from S3, VPC mode, authorizer, lifecycle       | Setting | Built        | Works      | On the deploy and the update form; the emulator runs only Python code                                     |
| Agents - tags                                                | Setting | Built        | Works      | On the deploy form and the details page                                                                   |
| Playground                                                   | Nav     | Built        | Partial    | Chat with a harness; the emulator runs no language model and answers with a text of its own               |
| Observability                                                | Nav     | Out of scope | -          | Feature state (not enabled); no insights operations                                                       |
| Connections - Browser                                        | Nav     | Built        | Works      | Built-in and custom browsers in one table                                                                 |
| Browser - Profiles tab                                       | Tab     | Built        | Works      | Create, delete                                                                                            |
| Browser - Create, details, Delete                            | Action  | Built        | Works      | Public network mode, optional S3 session recording with an execution role                                 |
| Browser - sessions                                           | Page    | Built        | Partial    | Start, stop and list; the emulator opens no web pages in them, so there is no live view or replay         |
| Connections - Code Interpreter                               | Nav     | Built        | Works      | The built-in tool only, with its details                                                                  |
| Code Interpreter - sessions, run code                        | Page    | Built        | Partial    | Python, JavaScript and shell commands; no TypeScript, network or extra packages in the emulator           |
| Code Interpreter - Create, Delete custom                     | Action  | Missing      | Partial    | Create, get and delete work; ListCodeInterpreters is a stub                                               |
| Connections - Knowledge Bases (KB)                           | Nav     | Built        | Works      | The same bedrock-agent knowledge bases, read from /api/bedrock/knowledge-bases, linked to Bedrock's pages |
| Knowledge Bases - Test, "Use with Amazon Quick"              | Action  | Out of scope | -          | As in Bedrock                                                                                             |
| Connections - Outbound Auth                                  | Nav     | Built        | Works      | "How it works", OAuth clients and API keys, workload identities, the token vault key                      |
| Outbound Auth - Add, Edit, Delete OAuth client               | Action  | Built        | Works      | 8 vendors including Custom; an edit keeps the settings that the form does not have                        |
| Outbound Auth - KMS key (Token vault)                        | Setting | Built        | Works      | The key is not checked by the emulator                                                                    |
| Outbound Auth - Add, Edit, Delete API key                    | Action  | Built        | Works      | A stored key is never shown; a key kept in the user's own secret cannot be added, only shown              |
| Outbound Auth - Workload identities                          | Page    | Built        | Works      | Return URLs and tags; identities that AgentCore makes for agents and gateways are not listed              |
| Outbound Auth - consent portals                              | Page    | Out of scope | -          | Need a gateway                                                                                            |
| Connections - Payments                                       | Nav     | Out of scope | Stub (501) | The emulator does not implement the payment manager and connector lists                                   |
| Resources - Memory                                           | Nav     | Built        | Works      | List; metric columns left out (no metrics)                                                                |
| Memory - Create, details, Edit, Delete                       | Action  | Built        | Works      | Semantic, summarization and user preference strategies, changed in one update                             |
| Memory - memory records                                      | Tab     | Built        | Partial    | List, search, create, edit, delete; the emulator repeats the messages instead of extracting facts         |
| Memory - events                                              | Tab     | Built        | Works      | Per actor and session; create and delete                                                                  |
| Memory - tags                                                | Tab     | Built        | Works      |                                                                                                           |
| Resources - Evaluations                                      | Nav     | Built        | Works      | -                                                                                                         |
| Evaluations - Start, Stop, Delete batch evaluation           | Action  | Built        | Works      | -                                                                                                         |
| Evaluations - Compare                                        | Action  | Missing      | Partial    | The emulator returns no results                                                                           |
| Evaluations - Evaluation configurations                      | Tab     | Built        | Partial    | Create, edit, enable, disable, delete; the emulator samples no traces, so there are no scores             |
| Evaluations - Custom evaluators                              | Tab     | Built        | Partial    | Create, edit, delete; evaluations call no model or function, so there are no scores. Tags cannot be read  |
| Resources - Gateways                                         | Nav     | Built        | Works      | Gateways and Configuration bundles tabs; metric columns left out                                          |
| Gateways - Create, Edit, Delete gateway                      | Action  | Built        | Works      | IAM or JWT inbound auth; custom claims are kept but not editable; delete is refused while targets exist   |
| Gateways - gateway details                                   | Page    | Built        | Works      | Refreshes while the gateway settles                                                                       |
| Gateways - Add target, target details, Delete target         | Action  | Built        | Works      | Lambda, OpenAPI (inline) and MCP server targets                                                           |
| Gateways - Synchronize target                                | Action  | Built        | Partial    | MCP server targets only                                                                                   |
| Gateways - Edit target                                       | Action  | Built        | Works      | Name, description, configuration and outbound auth; the target type cannot be changed                     |
| Gateways - Configuration bundles: Create, details, Delete    | Tab     | Built        | Works      | -                                                                                                         |
| Gateways - Edit bundle, version history                      | Action  | Built        | Works      | A save makes a version on the same branch; the service cannot remove a description                        |
| Gateways - tags                                              | Setting | Built        | Works      | On the create form and the details page                                                                   |
| Resources - Policy                                           | Nav     | Missing      | Works      | ListPolicyEngines and ListPolicies are supported                                                          |
| Resources - Capacity providers                               | Nav     | Missing      | Works      | Create, get and list work; update and delete are supported                                                |
| Resources - Optimizations                                    | Nav     | Out of scope | Partial    | A/B tests work in the emulator; insights and the recommendations list do not                              |
| Resources - Registry                                         | Nav     | Out of scope | Stub (501) | ListRegistries answers AccessDenied (a stub); the console reports a regional limit                        |
| Amazon Bedrock                                               | Nav     | Built        | -          | Link to Playground's Bedrock Overview                                                                     |
