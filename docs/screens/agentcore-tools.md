# Amazon Bedrock AgentCore tools screen specs

Browser and browser profiles, Code Interpreter, Gateways (with targets) and configuration bundles (Wave 4, area `tools`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side navigation, scope and emulator source scan are in `agentcore.md`; `docs/service-coverage/agentcore.md` records what is built.

## Captures

The files below are saved console pages of 2026-11-20; see `agentcore.md` "Captures" for how to read them. Values seen in them are written here as `<account>`, `<name>` and `<id>`.

| File                            | Screen                                                  |
| ------------------------------- | ------------------------------------------------------- |
| `06-browser.html`               | Browser, Browsers tab, the built-in browser only        |
| `07-browser-profiles.html`      | Browser, Profiles tab, empty                            |
| `08-code-interpreter.html`      | Code interpreter, the built-in code interpreter only    |
| `12-gateways.html`              | Gateways page (`toolsAndGateways`), Gateways tab, empty |
| `13-configuration-bundles.html` | Gateways page, Configuration bundles tab, empty         |

Saved console pages of 2026-12-28: the details of a gateway with a target that failed, "Delete gateway" with the refusal of the service, the details of a configuration bundle with two branches, "Delete configuration bundle", and the page "Create branch" of a bundle with the dialog "Create new version in a branch".

The other create forms, detail pages and target pages were not opened in the console: they are built without a capture.

## Playground routes

Static segments (`create`, `profiles`, `configuration-bundles`) are registered before the parameters. Every page sits under its side navigation path, so the nav item stays active.

| Route                                                                             | Page                                                           | Document title segment      |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------- |
| `/bedrock-agentcore/browser`                                                      | Browser; `?tab=browsers` (default) or `profiles`               | Browser                     |
| `/bedrock-agentcore/browser/create`                                               | Create browser (built without a capture)                       | Create browser              |
| `/bedrock-agentcore/browser/profiles/create`                                      | Create profile (built without a capture)                       | Create profile              |
| `/bedrock-agentcore/browser/profiles/:profileId`                                  | Profile details (built without a capture)                      | `<profile id>`              |
| `/bedrock-agentcore/browser/:browserId`                                           | Browser details, built-in or custom (built without a capture)  | `<browser id>`              |
| `/bedrock-agentcore/code-interpreter`                                             | Code interpreter                                               | Code Interpreter            |
| `/bedrock-agentcore/code-interpreter/:codeInterpreterId`                          | Code interpreter details (built without a capture)             | `<code interpreter id>`     |
| `/bedrock-agentcore/code-interpreter/:codeInterpreterId/sessions/:sessionId`      | Session of a code interpreter (built without a capture)        | `<session id>`              |
| `/bedrock-agentcore/gateways`                                                     | Gateways; `?tab=gateways` (default) or `configuration-bundles` | Gateways                    |
| `/bedrock-agentcore/gateways/create`                                              | Create gateway (built without a capture)                       | Create gateway              |
| `/bedrock-agentcore/gateways/configuration-bundles/create`                        | Create configuration bundle (built without a capture)          | Create configuration bundle |
| `/bedrock-agentcore/gateways/configuration-bundles/:bundleId`                     | Configuration bundle details                                   | `<bundle id>`               |
| `/bedrock-agentcore/gateways/configuration-bundles/:bundleId/edit`                | Edit configuration bundle (built without a capture)            | Edit configuration bundle   |
| `/bedrock-agentcore/gateways/configuration-bundles/:bundleId/versions/:versionId` | Version of a configuration bundle (built without a capture)    | `<version id>`              |
| `/bedrock-agentcore/gateways/:gatewayId`                                          | Gateway details with its targets                               | `<gateway id>`              |
| `/bedrock-agentcore/gateways/:gatewayId/edit`                                     | Edit gateway (built without a capture)                         | Edit gateway                |
| `/bedrock-agentcore/gateways/:gatewayId/targets/create`                           | Add target (built without a capture)                           | Add target                  |
| `/bedrock-agentcore/gateways/:gatewayId/targets/:targetId`                        | Target details (built without a capture)                       | `<target id>`               |
| `/bedrock-agentcore/gateways/:gatewayId/targets/:targetId/edit`                   | Edit target (built without a capture)                          | Edit target                 |

API routes (under `/api/bedrock-agentcore`):

| Method and path                                      | Operation                                                                                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /browsers`                                      | ListBrowsers, `SYSTEM` then `CUSTOM` (every page)                                                                                                                                    |
| `POST /browsers`                                     | CreateBrowser (network mode PUBLIC), then GetBrowser; 201                                                                                                                            |
| `GET /browsers/:id`                                  | GetBrowser                                                                                                                                                                           |
| `DELETE /browsers/:id`                               | DeleteBrowser; 204                                                                                                                                                                   |
| `GET /browser-profiles`                              | ListBrowserProfiles (every page)                                                                                                                                                     |
| `GET /browser-profiles/:id`                          | GetBrowserProfile                                                                                                                                                                    |
| `POST /browser-profiles`                             | CreateBrowserProfile, then GetBrowserProfile; 201                                                                                                                                    |
| `DELETE /browser-profiles/:id`                       | DeleteBrowserProfile; 204                                                                                                                                                            |
| `GET /code-interpreters/:id`                         | GetCodeInterpreter (the page asks for `aws.codeinterpreter.v1`)                                                                                                                      |
| `GET /gateways`                                      | ListGateways (every page)                                                                                                                                                            |
| `POST /gateways`                                     | CreateGateway (protocol MCP); 201                                                                                                                                                    |
| `GET /gateways/:id`                                  | GetGateway                                                                                                                                                                           |
| `PATCH /gateways/:id`                                | GetGateway, then UpdateGateway with that gateway and the changes on top; `loaded` for the authorization                                                                              |
| `DELETE /gateways/:id`                               | DeleteGateway; 204 (400 while the gateway has targets)                                                                                                                               |
| `GET /gateways/:id/targets`                          | ListGatewayTargets (every page)                                                                                                                                                      |
| `POST /gateways/:id/targets`                         | CreateGatewayTarget; 201                                                                                                                                                             |
| `GET /gateways/:id/targets/:targetId`                | GetGatewayTarget                                                                                                                                                                     |
| `PATCH /gateways/:id/targets/:targetId`              | GetGatewayTarget, then UpdateGatewayTarget with only the changes put over it; 409 when a setting that is saved as a whole changed since the page was opened                          |
| `DELETE /gateways/:id/targets/:targetId`             | DeleteGatewayTarget; 204                                                                                                                                                             |
| `POST /gateways/:id/synchronize`                     | SynchronizeGatewayTargets with one target id                                                                                                                                         |
| `GET /configuration-bundles`                         | ListConfigurationBundles (every page)                                                                                                                                                |
| `POST /configuration-bundles`                        | CreateConfigurationBundle, then GetConfigurationBundle; 201                                                                                                                          |
| `GET /configuration-bundles/:id`                     | GetConfigurationBundle                                                                                                                                                               |
| `PATCH /configuration-bundles/:id`                   | GetConfigurationBundle, then UpdateConfigurationBundle with the changed components put over the stored ones; 409 when there is a newer version than the one the page was opened with |
| `GET /configuration-bundles/:id/versions`            | ListConfigurationBundleVersions, every page                                                                                                                                          |
| `GET /configuration-bundles/:id/versions/:versionId` | GetConfigurationBundleVersion                                                                                                                                                        |
| `DELETE /configuration-bundles/:id`                  | DeleteConfigurationBundle; 204                                                                                                                                                       |

## Browser (`06-browser.html`, `07-browser-profiles.html`)

Console URL `/bedrock-agentcore/browser`; breadcrumbs "Amazon Bedrock AgentCore" > "Browser".

- **Header:** "Browser" (h1), no description and no Info link.
- **How it works** (expanded container, one column per step):
  - "Use built-in or custom": "Augment your agent to securely interact with web applications, fill forms, navigate websites, and extract information in a fully managed environment." Button "Create browser".
  - "Integrate and invoke": "Use any foundation model or popular browser automation frameworks including Playwright, and Browser Use to orchestrate actions in the browser. Create profiles to store data across browser sessions." Button "Create profile".
  - "View results": "View live browser session or session replay. Monitor key metrics and traces for your browser session in AgentCore Observability." then "Learn more about enabling observability for a specific resource or at the account level." and the link "View observability" (left out, see below).
- **Tabs:** "Browsers" (`browsers`), "Profiles" (`profiles`, with a "New" badge in the console).

### Browsers tab

- **Table:** "Browser (1)" with "Info"; actions "Delete" (disabled until a custom browser is selected), "Create" (primary). Description: "Create a browser and use any foundation model or popular browser automation frameworks including Playwright, Browser Use to orchestrate actions."
- Filter placeholder "Find resources"; pagination on the right; single selection (radio).
- **Columns:** "Tool name" (link), "Description", "Created (UTC+02:00)" (the local offset; sorted descending).
- **Built-in row:** "AgentCore Browser Tool", "AWS built-in browser sandbox for secure web browsing", "-". The emulator names it `aws_browser_v1` (id `aws.browser.v1`); Playground shows the console's name and description.
- Custom browsers are listed in the same table (convention: the capture has none).

### Profiles tab

- **Table:** "Profiles (0)" with "Info"; actions "Delete", "Create" (primary). Description: "Reusable profiles save local storage and cookies across browser sessions."
- Filter placeholder "Find resources"; pagination; single selection.
- **Columns:** "Profile name" (link, convention), "Status", "Description", "Profile ARN", "Date created (UTC+02:00)".
- **Empty state:** "No profiles" (bold only, no description or button).

### Create browser (built without a capture)

- Header "Create browser"; breadcrumbs "Browser" > "Create browser".
- **Browser details** container: "Name" (constraint "Start with a letter. Use up to 48 letters, numbers and underscores (_)."), "Description - optional" (constraint "The description can have up to 4,096 characters.").
- **Network settings** container: "Network mode", one choice "Public" ("The browser can reach the public internet."). VPC is left out.
- **Session recording** container: checkbox "Enable session recording" ("Record browser sessions to Amazon S3 for replay."). When on: "S3 location" (`S3LocationField`, "Browse S3") and "Execution role" (`ServiceRoleField`, new role `AmazonBedrockAgentCoreBrowserRole_<suffix>`, trusted by `bedrock-agentcore.amazonaws.com`, with the inline policy `AgentCoreBrowserRecordingWrite-<id>` that allows `s3:PutObject` under the S3 location). The name of a role that Playground made before uses that role again: it keeps its permissions, gets one more policy when it may not write to the location yet, and loses that policy again when the create is refused. The role field's description: "The role the browser uses to write recordings to S3. A new role gets permission to write to the S3 location above." IAM can't name a location with `*`, `?` or `${`, so the S3 location refuses those with a new role: "A new service role can't get permission for an S3 URI with *, ? or ${. Enter another S3 URI or use an existing service role."
- **Tags - optional** container: the shared tag editor.
- Footer "Cancel", "Create browser". Success: "Browser <name> created." and the browser's details page.

### Create profile (built without a capture)

- Header "Create profile"; breadcrumbs "Browser" > "Create profile".
- **Profile details** container: "Name" (same rule as browsers), "Description - optional".
- **Tags - optional** container: the shared tag editor.
- Footer "Cancel", "Create profile". Success: "Profile <name> created." and the Profiles tab.

### Browser details (built without a capture)

- Header: the name ("AgentCore Browser Tool" for the built-in browser); "Delete" for custom browsers only.
- **Browser details:** "Name", "Browser ID", "Browser ARN" (copy), "Status", "Type" ("Built-in" or "Custom"), "Description", "Network mode", "Execution role", "Created", "Last updated".
- **Session recording:** "Recording" ("Enabled" or "Disabled"), "S3 location".
- **Tags (n)**, a closed section with "Manage tags", for custom browsers only: the service has no tags for the built-in one.

### Profile details (built without a capture)

- Header: the name; "Delete". The page exists for the tags: a profile has no other settings, and the service cannot change them.
- **Profile details:** "Name", "Profile ID", "Profile ARN" (copy), "Status", "Description", "Created", "Last updated".
- **Tags (n)**, a closed section with "Manage tags".

### Delete (browsers and profiles)

Built without a capture: the typed confirmation "delete" ("Delete <name>?", 'To confirm deletion, type "delete" in the field.'). Success: "Browser <name> deleted." / "Profile <name> deleted."

## Code interpreter (`08-code-interpreter.html`)

Console URL `/bedrock-agentcore/code`; breadcrumbs "Amazon Bedrock AgentCore" > "Code Interpreter".

- **Header:** "Code interpreter" (h1).
- **How it works:**
  - "Use built-in or custom": "Enable your AI agent to write and execute code securely in a sandbox environment to solve complex end-to-end tasks." Button "Create code interpreter" (left out).
  - "Write, execute and debug code": "Execute arbitrary Python, JavaScript, and TypeScript to run data analysis, calculations and code validations securely."
  - "View results": "Monitor key metrics and traces for code interpreter sessions in AgentCore Observability." and the observability links (left out).
- **Table:** "Code interpreter (1)" with "Info"; console actions "Delete", "Create" (both left out). Description: "Create a code interpreter and execute arbitrary Python, JavaScript, and TypeScript to run data analysis, calculations and code validations securely."
- Filter "Find resources"; pagination. **Columns:** "Tool name" (link), "Description", "Date created (UTC+02:00)".
- **Built-in row:** "AgentCore Code Interpreter", "AWS built-in code interpreter sandbox for secure code execution", "-".

### Code interpreter details (built without a capture)

"Code interpreter details": "Name", "Code interpreter ID", "Code interpreter ARN" (copy), "Status", "Type" ("Built-in"), "Description", "Network mode" ("Sandbox"), "Created", "Last updated". No actions.

### Sessions (built without a capture)

On the details pages of a browser and of the code interpreter, below the other containers.

- **Sessions (n):** search "Find sessions"; columns "Session ID" (a link for the code interpreter), "Name", "Status" ("Ready", "Terminated"), "Created"; the newest first. Buttons "Stop" (one running session) and "Start session" (primary). Empty: "No sessions", "No sessions to display.", "Start session".
- Description, browser: "The emulator only keeps the sessions. It opens no web pages in them, so there is no live view." Code interpreter: "Open a running session to run code in it."
- **Start session** dialog: "Session name - optional" (up to 100 characters), "Session timeout" (60 to 28800 seconds; 3600 for a browser, 900 for the code interpreter). Success: "Session <id> was started."; for the code interpreter the page of the session opens.
- Stop: "Session <id> was stopped." without a question first. The session stays in the list.

### Session of the code interpreter (built without a capture)

- Header: the session name, or its ID; action "Stop session", disabled once the session has ended.
- Info alert: "The code runs inside the emulator. It has no network and no extra Python packages, and a program that runs too long is stopped."
- **Session details:** "Session ID", "Name", "Status", "Session timeout", "Created".
- **Run code** ("Variables and files stay from one run to the next, until the session ends. It stays open until you stop it or it times out, also when you leave this page."): "Language" ("Python", "JavaScript", "Shell command"), "Code" (editor), button "Run".
- **Result:** "Exit code", "Duration", "Output", "Error output", all as plain text; "The code printed nothing." without either.
- After the end of the session: "This session has ended", "Its variables and files are gone. Start another session to run code."; "Run" is disabled, the code and the last result stay.

## Gateways (`12-gateways.html`, `13-configuration-bundles.html`)

Console URL `/bedrock-agentcore/toolsAndGateways`; breadcrumbs "Amazon Bedrock AgentCore" > "Gateways". The page has no h1.

- **How it works:**
  - "Create a gateway": "To use tools within your agents, create a gateway to manage MCP, Inference, Agent or Custom targets that point to your tools. You can configure inbound Auth for the gateway and outbound Auth for each target to securely manage access to downstream resources." ("inbound Auth" and "outbound Auth" are help links.) Button "Create Gateway".
  - "Create configuration bundles for your agentic application": "Use configuration bundles to customize configurations definitions. Associate configuration bundles to gateway to dynamically route to them as part of your agentic application." Button "Create configuration bundle".
  - "Assess performance using observability": "Monitor key metrics, sessions, traces and spans to get real-time insights on performance, accuracy, and throttles of your gateway resource." and the observability links (left out).
- **Tabs:** "Gateways" (`gateways`), "Configuration bundles" (`configurationBundles`, label followed by an italic " - new"). Playground uses `?tab=configuration-bundles` and leaves out " - new".
- **Alert** on the Gateways tab: "Observability has not been enabled" / "To view activity metrics for your agents, enable observability." / "Configure" (left out).

### Gateways tab

- **Table:** "Gateways (0)" with "Info"; actions "Edit", "Delete", "Create Gateway" (primary). Description: "Gateways associate targets to tools to connect to your agent runtime."
- Filter placeholder "Find gateways"; date range "Last 24 hours" (left out); pagination; single selection.
- **Columns:** "Gateway name" (link), "Status", "Invocations", "Error rate", "Throttle rate" (the three metric columns are left out), "Creation time".
- **Empty state:** "No gateways found" (bold only).

### Configuration bundles tab

- **Table:** "Configuration bundles (0)" with "Info"; actions "Edit" (built without a capture), "Delete", "Create configuration bundle" (primary). No description.
- Filter placeholder "Find configuration bundle"; pagination; single selection; sorted by name ascending.
- **Columns:** "Name" (link), "Description", "Bundle ID", "Creation time (UTC+02:00)".
- **Empty state:** "No configuration bundles found".

### Create gateway and Edit gateway (built without a capture)

- Header "Create gateway" / "Edit gateway"; breadcrumbs "Gateways" > "Create gateway", or "Gateways" > `<name>` > "Edit".
- **Gateway details:** "Gateway name" (constraint "Use up to 48 letters, numbers and hyphens (-). Start with a letter or number and don't use two hyphens in a row."; read-only on Edit, "The name can't be changed."), "Description - optional" (up to 200 characters), "Protocol type" (one choice "MCP").
- **Inbound Auth configurations:** "Use IAM permissions" (`AWS_IAM`) or "Use JSON Web Tokens (JWT)" (`CUSTOM_JWT`). JWT: "Discovery URL" (placeholder `https://<issuer>/.well-known/openid-configuration`), "Allowed audiences", "Allowed clients" and "Allowed scopes" (comma-separated; at least one of the three, as AWS asks). Claims that a gateway already asks for are named in an info alert and saved with the other settings: "A token must also have these claims: <name> equals <value>. This form cannot change them, and saving keeps them." The same goes for the scopes that the gateway advertises. A gateway with another type ("No authorization", "Authentication only") shows it as a third option.
- **Saving an edit** sends only what the user changed, so a setting that the form does not have (the policy engine, which the Policy pages change, interceptors, KMS key, protocol configuration) and a change made elsewhere stay. Without a change nothing is sent. The inbound authorization of a gateway is one unit, and so is the configuration of a target with its outbound auth: when a part of the unit was changed since the page opened, nothing is saved. The unit stays as the user has it, the other fields show the new values, and "The gateway changed since you opened this page" ("The target ...") names every stored value that the next save replaces. That save goes through and stores what the form shows. A schema in S3 and an outbound auth that the form has no fields for cannot be put back: the form then shows the ones that are stored now. An MCP server without authorization stores the type `GATEWAY_IAM_ROLE` without a service; the pages call it "No authorization".
- **Permissions:** "Service role" (`ServiceRoleField`, new role `AmazonBedrockAgentCoreGatewayRole_<suffix>`).
- Create only: container "Tags - optional", the shared tag editor.
- Footer "Cancel", "Create gateway" / "Save changes". Success: "Gateway <name> created." / "Gateway <name> updated." and the gateway's details page.

### Gateway details

- Header: the gateway name; actions "Create consent portal" and "Delete". The first one opens the form of Outbound Auth with this gateway chosen. The console offers it for every gateway; the service takes only one with JSON Web Tokens, so it is off for the others and says why. The console's "View code" is left out. "Create consent portal", "Delete" and both "Edit" buttons are off while the gateway is `CREATING`, `UPDATING` or `DELETING`; the page refreshes every 2 seconds until it settles.
- The console has the tabs "Configuration" and "Observability". Playground shows the first one, without tabs.
- **Policy engine** (added): an info alert when the gateway has one, with the note that nothing is enforced and the button "Disassociate policy engine" (`agentcore-policy.md`).
- **Gateway details**, action "Edit", 4 columns: "Name", "Gateway ID" (copy), "Description"; "Gateway resource ARN" (copy), "Gateway resource URL" (copy), "Created" (added); "Policy engine enforcement mode", "Associated policy engine" (link), "Last updated" (added); "IAM role" (its ARN, a link), "Protocol type" (added), "Status". "Status reasons" shows above when the emulator gives any.
- **Inbound Auth**, action "Edit" (the same form): "Inbound Auth type" ("IAM permissions" or "JSON Web Tokens (JWT)"); for JWT also "Discovery URL", "Allowed audiences", "Allowed clients", "Allowed scopes", "Required claims" and "Advertised scopes" (built without a capture).
- **Targets (n)** with Info, "Targets contain multiple tools that are defined as part of this Gateway various protocols. You can define multiple targets for this Gateway. Some target types require sync and others do not.": actions "Sync" (on for an MCP server target only), "Edit", "Delete", "Add" (primary); single selection. Columns "Target name" (link), "Target status", "Target type", "Description", "Last modified", "Last synced". The console's columns "Path", "Protocol type", "MCP listing mode", "MCP resource priority" and "Authorization status" are left out. Empty: "No targets" / "Add a target to give the gateway tools.".
- **Tags (n)**: a closed section with "Manage tags" (the dialog of the agent details, `agentcore-runtime.md`) and the columns "Key" and "Value".
- **Delete gateway:** "Delete <name>?", "Are you sure you want to delete <name>? Once you delete, you cannot restore this gateway.", field "Type 'delete' and click Delete to delete this resource.", "Cancel", "Delete". A gateway with targets is refused by the service; the dialog stays open and shows its message.

### Add target (built without a capture)

- Header "Add target"; breadcrumbs "Gateways" > `<gateway>` > "Add target".
- **Target details:** "Target name" (constraint "Use up to 100 letters, numbers and hyphens (-). Don't use two hyphens in a row."), "Description - optional" (up to 200 characters).
- **Target configuration:** "Target type": "Lambda ARN" / "OpenAPI schema" / "MCP server".
  - Lambda ARN: "Lambda ARN" (placeholder `arn:aws:lambda:us-east-1:<account>:function:<name>`) and "Tool schema" (JSON editor, an array of tool definitions with `name`, `description` and `inputSchema`).
  - OpenAPI schema: "OpenAPI schema" (JSON editor, defined inline).
  - MCP server: "MCP endpoint" (placeholder `https://<server>/mcp`).
- **Outbound Auth configurations:**
  - Lambda ARN: "IAM role" only ("The gateway uses its service role to invoke the function.", `GATEWAY_IAM_ROLE`).
  - OpenAPI schema: "OAuth client" or "API key". OAuth: "OAuth credential provider" and "Scopes" (comma-separated). API key: "API key credential provider", "Location" ("Header" or "Query parameter"), "Parameter name - optional", "Prefix - optional".
  - MCP server: "No authorization" or "OAuth client".
  - The credential provider is a list of the OAuth clients or the API keys of Outbound Auth, with "Refresh OAuth clients" and "Add OAuth client" (for API keys "Refresh API keys" and "Add API key"), which opens the page of Outbound Auth in a new tab. Its last option, "Enter ARN", shows the field "OAuth credential provider ARN" or "API key credential provider ARN". A stored provider that is not in the list stays chosen, with the line "The list of OAuth clients doesn't have `<ARN>`.". Without one, or with the ARN of the other type, the form says "Choose an OAuth client or enter its ARN." or "Choose an API key or enter its ARN.". A provider of the wrong type that is stored already does not block other changes.
- Footer "Cancel", "Add target". Success: "Target <name> added." and the gateway's details page.

### Edit target (built without a capture)

- Header "Edit target"; breadcrumbs "Gateways" > `<gateway>` > `<target>` > "Edit". The fields of Add target with the stored values, except "Target type", which is text. An OpenAPI schema that was stored in YAML can be changed as YAML, also in the form `{openapi: 3.0.0}`. A text that starts like JSON (`{"` or `[`) has to be a JSON object, except when the stored YAML starts like that itself, such as `{"openapi": 3.0.0}`.
- Only what was changed is sent. The tool schema, the OpenAPI schema and the outbound auth go as a whole, with the state that the page was opened with.
- Settings without a field are shown as text and stay: "The schema is in Amazon S3. It stays as it is.", "Playground has no form for this configuration. It stays as it is.", "<type>. Playground has no form for it. It stays as it is."
- Footer "Cancel", "Save changes". Success: "Target <name> updated." and the target's details page.

### Target details (built without a capture)

- Header: the target name; actions "Edit", "Delete", "Sync" (primary, MCP server targets only).
- **Target details:** "Name", "Target ID", "Status", "Target type", "Description", "Created", "Last updated", "Last synced", "Status reasons".
- **Target configuration:** "Lambda ARN" and "Tool schema" (JSON), "OpenAPI schema" (JSON), or "MCP endpoint".
- **Outbound Auth:** "Type" ("IAM role", "OAuth client", "API key"), "Credential provider ARN", "Scopes", "Location", "Parameter name", "Prefix".
- Sync: "Synchronizing target <name>." (info flash). Delete: typed "delete", "Target <name> deleted.", back to the gateway.

### Create configuration bundle (built without a capture)

- Header "Create configuration bundle"; breadcrumbs "Gateways" > "Configuration bundles" > "Create configuration bundle".
- **Configuration bundle details:** "Name" (constraint "Start with a letter. Use up to 100 letters, numbers and underscores (_)."), "Description - optional", "Commit message - optional".
- One section "Component configuration <n>: <name>" for each component, open, with a bin button. The section is the one of the console's "Create branch" page: "Components in a configuration bundle specify definitions of targets inside of the gateway. You can define multiple components for this configuration bundle."
  - "Component type", three tiles: "Runtime" ("Specify component configurations for agents or tools hosted on AgentCore Runtime.", default), "Gateway" ("Specify component configurations for MCP tools hosted in AgentCore Gateway.") and "Custom" ("Specify component configurations for agents or tools not hosted on AgentCore Runtime."). Another type empties the next field.
  - Runtime and Gateway (built without a capture): "Agent" or "Gateway", a list of the ARNs that takes a typed one too. An ARN of the other kind is refused: the service stores no type, so the component would come back as the other one.
  - Custom: "Custom configuration name", "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name must be between 1 and 2048 characters." The service checks no name, so one that is stored already is never refused.
  - "Definition": a JSON object. "Define key-value pairs for your custom component configuration. This JSON is free-form - use any structure your application expects." "Reset" puts back the stored definition, or an empty object. A number that the service would round is refused: "The service cannot keep every digit of <number>. Use fewer digits, or put it in quotes."
- "Add another component", up to 10.
- **Tags - optional** container: the shared tag editor.
- Footer "Cancel", "Create configuration bundle". Success: "Configuration bundle <name> created." and its details page.

### Edit configuration bundle (built without a capture)

The console has no edit form in the captures. A change makes a version, so the form follows its page "Create branch".

- Header "Edit configuration bundle" with "A save makes a new version of the bundle."; the fields of the create form with the stored values, without the commit message.
- "Create as new version" checks the fields and opens the dialog "Create new version in a branch": "Current branch", "Commit message" (required, "The commit message can have up to 500 characters."), "Cancel", "Create". The console's choice "Use existing branch" or "Create and use a new branch" is left out: a version goes to the branch that it comes from. When the save fails, the dialog closes and the form says why.
- Only the changed name, description and components are sent, with the ID of the version that the page was opened with. A save without a change sends nothing. A stored description cannot be removed: "The service cannot remove a description. Enter another one."
- When there is a newer version, the API answers 409. The form then shows the components of the newest version, but those that the user added, changed or removed stay as they are; the alert shows the stored configuration of each component that the next save replaces ("none" for one that was removed elsewhere).
- Success: "Configuration bundle <name> updated." and its details page.

### Configuration bundle details

- Header: the bundle name; breadcrumbs "Gateways" > "Configuration bundles" > `<bundle>`; actions "Delete", "Edit" (primary, added). The console's "Clone" and "Create branch" are left out.
- **Configuration bundle details**, 2 columns: "Name", "Configuration bundle ID" (copy), "Configuration bundle ARN" (copy), "Created"; "Description", "Component configurations" (how many), "Current version" (added), "Last updated".
- **Branches (n)** with Info, "A snapshot of the configuration bundle created automatically with each update, allowing you to track changes, manage rollbacks, and reference specific states.": a tree of the branches, each with its versions, the newest first. The branches start open, and one that the user closes stays closed, also after a search. A branch is written with a capital first letter ("Mainline"). Search "Find branch or version". Columns "Branch/Version" (a version is a link), "Commit message" (the console says "Description"), "Creation time (UTC+02:00)" and "Created by" (added); the time of a branch is that of its first version. A version without a branch is under "No branch".
- **Component configurations (n)** (added; the console shows them on the page of a version): one expandable section per component with its configuration (JSON).
- **Tags (n)**, a closed section with "Manage tags".
- **Delete configuration bundle:** "Delete <name>", "Permanently delete <name>?", the warning "This action deletes the configuration bundle and all associated configuration versions. The underlying resources (runtimes, gateways) will not be affected.", field "To confirm deletion, type 'delete' below.", "Cancel", "Delete".

### Version of a configuration bundle (built without a capture)

- Header: the version ID; breadcrumbs "Gateways" > "Configuration bundles" > `<bundle>` > `<version id>`.
- **Version details:** "Version ID", "Branch", "Commit message", "Previous version" (link), "Created by", "Version created". **Component configurations (n)** as on the bundle's page.

## Built without a capture

These pages were not opened in the console. They follow console conventions (DESIGN.md "Page patterns") and the SDK's inputs: Create browser, Create profile, Browser details, Profile details, Code interpreter details, Create gateway, Edit gateway, Add target, Target details, and the first part of Create configuration bundle. Delete everywhere uses the console's typed confirmation "delete". Status values read as the console writes them elsewhere ("Ready", "Creating", "Failed"). The gateway pages refresh every 2 seconds while a gateway or target is `CREATING`, `UPDATING`, `SYNCHRONIZING` or `DELETING`.

## Left out

| Item                                                                                                           | Reason                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "View results" / "Assess performance using observability" steps, "View observability", the observability alert | Observability is out of scope for AgentCore (`agentcore.md` "Scope").                                                                                                                                                                           |
| Gateway columns "Invocations", "Error rate", "Throttle rate" and the "Last 24 hours" date range                | CloudWatch metrics of gateways; the emulator publishes none.                                                                                                                                                                                    |
| Custom code interpreters, "Create code interpreter", Delete on Code interpreter                                | Create, get and delete work, but `ListCodeInterpreters` is a stub (501), and no other call names a created one: the tagging API leaves out AgentCore, Cloud Control answers an empty list or does not know the type, and AWS Config finds none. |
| Browser network mode VPC, browser signing, enterprise policies, certificates, file systems                     | Not built: the emulator opens no web pages, so none of them has an effect.                                                                                                                                                                      |
| Browser and profile edit                                                                                       | There is no UpdateBrowser or UpdateBrowserProfile.                                                                                                                                                                                              |
| Gateway target types Smithy model, API Gateway, connector, HTTP and inference; tool schema from S3             | Not probed; the three built (Lambda, OpenAPI inline, MCP server) cover the console's main choices.                                                                                                                                              |
| Gateway interceptors, KMS key, semantic search, sessions, streaming, exception level, WAF                      | Not built. The emulator stores them, and a save in Playground keeps them.                                                                                                                                                                       |
| The " - new" and "New" tab badges                                                                              | Console decoration.                                                                                                                                                                                                                             |

## Emulator behaviour

Release 1.0.533, probed through the JS SDK on 2026-11-20 (resources `lc_agentcore_tools_*` / `lc-agentcore-tools-*`, all deleted).

- **Built-ins:** `ListBrowsers` lists `aws.browser.v1` (name `aws_browser_v1`, PUBLIC, `READY`) under `type: SYSTEM`; custom browsers under `CUSTOM`. `GetCodeInterpreter aws.codeinterpreter.v1` answers `aws_codeinterpreter_v1` (SANDBOX). Neither has a description. Deleting the built-in browser answers 404.
- **Names:** browsers and profiles `[a-zA-Z][a-zA-Z0-9_]{0,47}`; gateways `([0-9a-zA-Z][-]?){1,48}`; targets `([0-9a-zA-Z][-]?){1,100}`; bundles `[a-zA-Z][a-zA-Z0-9_]{0,99}`. Ids are `<name>-<10 characters>`. Browser descriptions up to 4,096 characters, gateway and target descriptions up to 200. Duplicate browser, profile, gateway and bundle names answer 409; duplicate target names are accepted.
- **Browser:** create answers `READY` at once. A recording needs a valid bucket name and a non-empty prefix (400 otherwise). The bucket must exist ("S3 location 's3://<bucket>/<prefix>' does not exist or is in a different region"), and the execution role must allow `s3:PutObject` under the prefix ("The execution role '<role arn>' does not have permission to write to S3 location ..."). On create the emulator writes a check object under the prefix, so the bucket has to be emptied before it can be deleted. A new role created on a failed submit is reused on the retry with the policy for the first location, so changing the location after a failure needs another new role. Delete answers `DELETED` and the browser is gone. Profiles answer `READY`; delete answers `DELETING` and the profile is gone from the next list.
- **Sessions:** start answers `READY` at once for browsers and code interpreters. Names are free text and not unique. A timeout under 60 seconds is accepted, one above 28800 answers 400. A session becomes `TERMINATED` at its timeout or by a stop and stays in the list; a second stop answers 409, a call into it 400 "is not active". The live view and automation endpoints of a browser session answer 404, and its screenshot stays an empty page after typing an address. `executeCode` runs Python (RustPython, its variables stay between runs) and JavaScript (without `process`); TypeScript answers a text that no engine runs it. `executeCommand` has a small shell (`ls`, `cat`, `echo`; no `pip`). There is no network. An endless loop is stopped after about half a second, "after spending its step budget". The whole output comes in one event at the end.
- **Gateways:** `CREATING` > `READY` in under a second; protocol defaults to MCP. `CUSTOM_JWT` without `authorizerConfiguration` answers 400; the discovery URL must match `.+/\.well-known/openid-configuration` (http is accepted); allowed audiences and clients are optional in the emulator. `NONE` and `AUTHENTICATE_ONLY` are accepted too. The gateway URL is `https://127.0.0.1:9297/_aws/bedrock-agentcore-gateway/<id>/mcp`. Update replaces the whole gateway: what it is not sent is cleared, also the policy engine, the interceptors, the KMS key and the protocol configuration, so the API sends back what it read. The same goes for the exception level and the WAF configuration (release 1.0.1407). Since release 1.0.1502 a KMS key must exist and allow the caller (400 otherwise). While a gateway is `UPDATING`, updates, rules and deletes are refused. Gateway rules, rate limits and the resource-based policy are stored and listed; whether they are enforced was not tested. Semantic search, debugging, sessions, streaming, the KMS key, interceptors and WAF are stored. Update refuses a new name (400 "must be the name the gateway was created with"); an empty description answers 400 and leaving it out clears it; `UPDATING` > `READY`. Delete of a gateway with targets answers 400 "... has targets associated with it. Delete all targets before deleting the gateway."
- **Targets:** a Lambda target needs an existing function (400 "Lambda function not found") and ends `READY` with or without `GATEWAY_IAM_ROLE`. OpenAPI inline payloads are not parsed (`not json` becomes `READY`); OpenAPI targets end `READY`. MCP server endpoints must be https; the emulator calls the endpoint and the target ends `FAILED` with a status reason when it does not answer MCP. Without credential configurations the emulator stores `GATEWAY_IAM_ROLE`. OAuth and API key provider ARNs are not checked, so the ARN of an API key is taken for an OAuth client; Playground refuses it; OAuth gets `grantType: CLIENT_CREDENTIALS`. `ListGatewayTargets` reports `targetType` (`LAMBDA`, `OPEN_API_SCHEMA`, `MCP_SERVER`). `SynchronizeGatewayTargets` takes exactly one target id (400 for more) and only MCP server targets (400 "Target type LAMBDA is not supported for synchronization", the same for `OPEN_API_SCHEMA`); it answers `SYNCHRONIZING` and the target returns to its status with `lastSynchronizedAt` set. Playground offers Sync on MCP server targets only. Delete answers `DELETING`; the target is gone about a second later. `UpdateGatewayTarget` replaces the whole target: what it is not sent is cleared, and the credential configurations are required (400 without them, also for an empty list), so a target without authorization names `GATEWAY_IAM_ROLE`. It takes another name and another type. An update answers `UPDATING` and settles in about a second.
- **Configuration bundles:** create needs a name and components (an empty map is accepted); the component keys are not checked. `createdAt`, `updatedAt` and `versionCreatedAt` are epoch seconds with nine decimals, as the SDK model says. Create, list and delete parse; Get and Get version fail in the SDK ("Epoch timestamps must be expressed as floating point numbers or their string representation"): their responses hold a document (the components), so the SDK parses the JSON with a reviver that keeps a nine-decimal number as a `NumericValue`, which its epoch parser refuses. Playground adds a command-level middleware to those two calls that quotes the three values; the parser accepts the quoted number. Descriptions and commit messages take up to 500 characters. An update needs a commit message, all components (what is not sent is gone) and the newest version of the branch as the parent (409 for an older one); it makes a new version. An update with a new `branchName` creates that branch, and a bundle takes a KMS key (release 1.0.1407). Leaving the description out keeps it, and an empty one answers 400, so it cannot be removed. Get answers the newest version of the `mainline` branch. The service keeps whole numbers of 64 bits exactly and every other number as a double (`0.12345678901234567890` comes back as `0.12345678901234568`, `1e400` as the string "Infinity"); the keys come back in another order each time. The API passes the configuration on as JSON text in both directions, so a page and a save keep every digit. Delete answers `DELETING` and the bundle is gone at once.
