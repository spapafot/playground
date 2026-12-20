# API Gateway screen specs

Extracted on 2026-11-14 from saved console pages (APIs list empty, choose API type, create HTTP API steps 1 to 4, create REST API), and on 2026-11-15 from more saved pages of 2026-11-14 (HTTP API CORS, Reimport, Export, Stages, Throttling, Metrics, each with the per-API side navigation and the page header). Labels are verbatim from the real console. Text marked "(convention)" was not in the captures and comes from console conventions or the API Gateway APIs, so it is not verbatim.

Not captured (built from console conventions):

- Create HTTP API step 1 with an integration added (the captured step 1 has "Integrations (0)"): the integration row's fields.
- HTTP API pages: API details, Routes, Create and Edit route, Integrations, Create integration, Create stage, Edit stage, the stage details panel on Stages, the Deploy dialog, the Configure CORS form and the Clear dialog, CORS values once configured, the Edit dialogs of Throttling and Metrics, and the selected-route panels with a route chosen (the captured stage had no route settings).
- Every REST API page after creation: Resources tree, Create resource, Create method, method detail with its tabs and the Test tab, Deploy API dialog, Stages, and the REST per-API side navigation.
- Delete dialogs (APIs, routes, integrations, stages, resources, methods, route settings), flash texts other than "Successfully created API", empty states other than the APIs list, not-found states.
- The options of the Security policy select and the column formats of Created, Security policy and API status (the captured list is empty).

Capture limitations, not features: the captures show account values (account ID, role session, a function name in the routes and review steps); none are copied. The view-only captures show the side navigation open on the list and closed on the create pages.

## Shared chrome

- Breadcrumb root "API Gateway", then "APIs". Create pages: API Gateway > APIs > Create API (> Create HTTP API / Create REST API).
- Browser title in the console: "API Gateway - APIs". Playground follows its own scheme: `APIs | API Gateway | <region>`, `Create HTTP API | APIs | API Gateway | <region>`, ...
- Console side nav, verbatim: title "API Gateway", "APIs", "Custom domain names", "Domain name access associations", "VPC links", "AgentCore targets", divider, "Usage plans", "API keys", "Client certificates", "Settings", divider, section "Developer portals" with "Portals", "Portal products".
- Playground side nav outside an API: title "API Gateway", then the console items Playground has built, in the console's order: "APIs", "Custom domain names", "Domain name access associations", "VPC links", divider, "Usage plans", "API keys", "Client certificates", "Settings". Inside an API the side nav starts with the same "APIs", "Custom domain names", "Domain name access associations", "VPC links".
- The side nav is open on the APIs list and API pages, closed on Choose an API type, the wizard and every create or edit page.
- Routes: `/apigateway/apis`, `/apigateway/apis/create`, `/apigateway/apis/create/http`, `/apigateway/apis/create/rest`, `/apigateway/apis/http/<id>[/routes|/integrations|/stages][/create]`, `/apigateway/apis/http/<id>/routes/<route id>/edit`, `/apigateway/apis/http/<id>/cors[/configure]`, `/apigateway/apis/http/<id>/reimport`, `/apigateway/apis/http/<id>/edit`, `/apigateway/apis/http/<id>/export`, `/apigateway/apis/http/<id>/throttling`, `/apigateway/apis/http/<id>/metrics`, `/apigateway/apis/http/<id>/logging`, `/apigateway/apis/http/<id>/authorization[?tab=manage|/create|/<authorizer id>/edit]`, `/apigateway/apis/rest/<id>` (redirects to Resources), `/apigateway/apis/rest/<id>/resources[/<resource id>[/create-resource|/create-method|/methods/<METHOD>]]`, `/apigateway/apis/rest/<id>/stages[/create|/<stage>/edit|/<stage>/variables|/<stage>/canary]`, `/apigateway/apis/rest/<id>/settings[/edit]`, `/apigateway/apis/rest/<id>/authorizers[/create|/<authorizer id>/edit]`, `/apigateway/apis/rest/<id>/models[/create|/<name>/edit]`, `/apigateway/domain-names[/create|/<http|rest>/<domain name>]` (a private REST domain name adds `+<domain name ID>`), `/apigateway/domain-name-access-associations`, `/apigateway/vpc-links[/create]`, `/apigateway/usage-plans[/create|/<id>[/edit]]`, `/apigateway/api-keys[/create|/import|/<id>]`, `/apigateway/client-certificates[/<id>]`, `/apigateway/settings[/edit]`. Stages, Throttling, Metrics and Logging keep the chosen stage in `?stage=<name>` (REST Stages also the open tab in `&tab=logs|variables|deployments|canary`), Throttling and Metrics the chosen route in `&route=<route key>`. The console uses `#/apis/<id>/...` for both kinds and tells them apart by loading the API; Playground links to the right kind from the list.

### Per-API side navigation (captured, HTTP API)

- Inside an HTTP API the console swaps in the API's own side navigation, verbatim: "APIs", "Custom domain names", "Domain name access associations", "VPC links", divider, link "API: `<api name cut to 15 characters>`...(`<api id>`)" (no space before the parenthesis) to API details, divider, expandable sections, all open: "Develop" (Routes, Authorization, Integrations, CORS, Reimport, Export), "Deploy" (Stages), "Monitor" (Metrics, Logging), "Protect" (Throttling).
- Playground shows only the built items: "APIs", "VPC links", divider, "API: ...", divider, Develop (Routes, Authorization, Integrations, CORS, Reimport, Export), Deploy (Stages), Monitor (Metrics, Logging), Protect (Throttling). Names of up to 15 characters are shown whole (convention); while the API loads the link reads "API: `<api id>`". The active link is the longest matching path, so create and edit pages keep their section active.
- REST APIs (built without a capture): "APIs", "VPC links", divider, "API: ...(`<api id>`)", divider, "Resources", "Stages", "Authorizers", "Models", "API settings". The API link points at `/apigateway/apis/rest/<id>`, which redirects to Resources, so no two links share an address.
- Breadcrumbs inside an API, verbatim: API Gateway > APIs > `<api name>` (`<api id>`) > `<page>` ("CORS", "Stages", "Throttling", "Metrics", "Export"); the API crumb links to Routes. The crumb shows the ID until the API loads. Playground uses "API details" as the last crumb of the API details page (convention). Reimport is the exception, verbatim: API Gateway > APIs > Create API > Reimport API.
- Page header on every captured HTTP API page: h1 page title, then the stage control, a normal ButtonDropdown, and primary "Deploy". The stage control reads "Stage: -" (disabled) where the page does not depend on a stage (CORS, Reimport; Playground also uses it on API details, Routes and Integrations by convention), "Select a stage" on Stages until one is chosen, and "Stage: `<name>`" on Throttling and Metrics. Its menu lists the API's stages. Export has no header actions. API details keeps h1 = API name with its description, and "Delete" before the stage control.
- Flash after the wizard, verbatim: "Successfully created API `<name>` (`<id>`)."

## APIs (captured, empty)

- Container table (not full page), header h2 "APIs" with counter "(selected/total)", for example "(0/0)". Multi selection ("Items selection" header, select all).
- Actions in order: refresh icon button (aria-label "Refresh APIs"), "Delete" (disabled without a selection), primary "Create API".
- Text filter, placeholder "Find APIs". Pagination and the preferences cog on the right.
- Columns in order: Name (default sort, ascending) | Description | ID | Protocol | Endpoint type | Created | Security policy | API status.
  - Name: link to the API's page (HTTP API details, REST Resources, WebSocket Routes).
  - Protocol (convention): "HTTP", "REST", "WebSocket".
  - Endpoint type (convention): "Regional", "Edge-optimized", "Private"; HTTP APIs are "Regional".
  - Created (convention): the console date format used elsewhere, "November 14, 2026, 18:58:21 (UTC+02:00)".
  - Security policy: REST APIs show the policy name (for example TLS_1_0); HTTP APIs "-".
  - API status (convention): REST APIs "Available" with a success status icon; HTTP APIs "-".
- Empty state, verbatim: bold "No API", "You don’t have any APIs.", normal button "Create API".
- Delete (convention): modal "Delete API" (or "Delete APIs" for several), "This will permanently delete the API **`<name>`** with its routes, integrations and stages. You can't undo this action.", field label `To confirm deletion, enter "confirm" in the text input field.`, "Cancel", "Delete". Flash "Successfully deleted API `<name>`." or "Successfully deleted `<n>` APIs.". A failed delete gets its own red flash and the others still go ahead.

## Choose an API type (captured)

- h1 "Choose an API type" + Info. One container per type with an h3 title, the description, a secondary label "Works with the following:" and the value, and right-aligned buttons.
- Captured cards, verbatim:
  - "HTTP API" - "Build low-latency and cost-effective REST APIs with built-in features such as OIDC and OAuth2, and native CORS support." Works with "Lambda, HTTP backends". Buttons "Import", primary "Build".
  - "WebSocket API" - "Build a WebSocket API using persistent connections for real-time use cases such as chat applications or dashboards." Works with "Lambda, HTTP, AWS Services". Button "Build".
  - "REST API" - "Develop a REST API where you gain complete control over the request and response along with API management capabilities." Works with "Lambda, HTTP, AWS Services". Buttons "Import", "Build".
  - "REST API Private" - "Create a REST API that is only accessible from within a VPC." Works with "Lambda, HTTP, AWS Services". Buttons "Import", "Build".
- Playground shows "HTTP API", "WebSocket API" and "REST API" in that order, with "Import" (aria-labels "Import HTTP API", "Import REST API"; none on WebSocket) and primary "Build" (aria-labels "Build HTTP API", "Build WebSocket API", "Build REST API"). HTTP "Import" opens Import HTTP API; REST "Import" opens Create REST API with the "Import API" tile chosen (`?type=import`). "REST API Private" is the REST form with Private chosen.

### Import HTTP API (built without a capture)

- Form page, side nav closed, crumbs API Gateway > APIs > Create API > Import HTTP API. h1 "Import HTTP API". Footer "Cancel" (back to Choose an API type), primary "Import API".
- Container "Import an OpenAPI 3 definition", description "Paste an OpenAPI 3 definition to create an HTTP API with its routes and integrations. The definition's title becomes the API name." Then the Reimport page's parts: "Select an OpenAPI 3 definition file", "Write or paste your code in the editor", the JSON editor, toggle "Fail on warnings", and the note "JSON only: the emulator cannot import YAML for HTTP APIs. Without Fail on warnings, routes and integrations the emulator cannot create are skipped and listed after the import."
- Errors "Enter an OpenAPI 3 definition.", "Enter the definition as JSON. The emulator cannot import YAML for HTTP APIs.". Flash "Successfully imported API `<name>` (`<id>`).", plus the warning flash "The definition was imported with warnings" listing what was skipped; then Routes.

## WebSocket APIs (built without a capture)

The console's create wizard has five steps (API details, routes, integrations, stages, review); Playground puts them on one form page. The API's pages follow the HTTP API pages.

- **Create WebSocket API** (`/apigateway/apis/create/websocket`, side nav closed, crumbs API Gateway > APIs > Create API > Create WebSocket API). h1 "Create WebSocket API"; footer "Cancel" (back to Choose an API type), primary "Create API".
  - Container "API details": "API name" (placeholder "My WebSocket API"), "Description - optional", "Route selection expression" (default `$request.body.action`, description "Which property of each JSON message picks its route, such as $request.body.action."), "IP address type" (IPv4, Dualstack).
  - Container "Routes (n)", description "$connect and $disconnect run when a client connects and disconnects. Each message goes to the route whose key matches its route selection value, or to $default." Buttons "Add $connect", "Add $disconnect", "Add $default" (each gone once added) and "Add custom route". Each route is a container titled by its key with "Remove" (aria-label "Remove <key>"); a custom route has "Route key" (placeholder "sendmessage").
  - Route fields (also in the route dialogs): "Integration type" (Lambda "Invoke a Lambda function.", HTTP "Send the message to an HTTP endpoint.", Mock "Answer with a fixed response, without a backend."; not offered for $connect, where a mock answers every connection with an error). Lambda: the Lambda function picker and "Grant API Gateway permission to invoke your Lambda function" (checked). HTTP: "HTTP method" (no ANY, default POST) and "URL endpoint". Mock: "Response" (default `{"message": "Hello from a mock integration"}`). Checkbox "Send the integration's response to the client" ("Adds a route response, so the client receives what the integration returns."), not shown for $connect and $disconnect.
  - Container "Stage": "Create a stage" (checked, "Clients connect to a stage's WebSocket URL."), "Stage name" (default "production"), toggle "Auto-deploy" (on). A stage without auto-deploy gets a first deployment when the API has routes.
  - Errors: "Enter an API name.", "Enter a route selection expression.", "Enter an expression on the message body, such as $request.body.action.", "Enter a route key.", "Custom route keys cannot contain spaces or start with $.", "The API already has a <key> route.", "Enter the response.", "Choose a Lambda or HTTP integration for $connect.", the Lambda and URL errors of the HTTP API forms, the stage name error of REST stages. Flash "Successfully created API `<name>` (`<id>`)."; then Routes.
- **Per-API side nav:** the service links, divider, "API: <name>(<id>)" (opens Routes), divider, "Routes", "Authorizers", "Stages", "API settings". Crumbs APIs > "<name> (<id>)" (links to Routes) > page. Every page has h1 the API name, the description under it, and "Delete API" (the APIs list's delete dialog). An unknown API shows "API not found", "The WebSocket API `<id>` does not exist or was deleted.", "Back to APIs".
- **Routes:** table "Routes" with description "Messages pick their route with `<expression>`. Messages that match no route go to $default.", single selection, "Find routes". Columns Route key | Integration ("orders-handler (Lambda)", "POST https://example.com (HTTP)", "Mock", "-") | Route response ("Sent to the client" or "-") | Authorization (for $connect "None", "IAM" or the authorizer's name; "-" for other routes). Actions "Delete", "Edit authorization" (disabled unless $connect is selected: "Only the $connect route takes authorization."), "Edit", primary "Create route". Dialog "Edit authorization": radio "Authorization" (None "Any client can connect.", IAM "Clients sign the connection request with AWS credentials.", Lambda authorizer "A Lambda function decides whether the client may connect."), description "Applies to the $connect route, which every client passes when it connects. Stages without auto-deploy use it after their next deployment."; with Lambda authorizer, select "Authorizer" (empty: "No authorizers. Create one on the Authorizers page."; missing: "Choose an authorizer."); primary "Save changes"; flash "Successfully updated the authorization of $connect." Dialog "Create route" ("Route key", description "$connect, $disconnect, $default, or a custom key that messages select with the route selection expression.", then the route fields; primary "Create route"; flash "Successfully created route `<key>`."). Dialog "Edit route `<key>`" (the route fields filled in; primary "Save changes"; flash "Successfully updated route `<key>`."); the new integration replaces the old one. Delete: "Delete route", extra text "The route and its integration are deleted. Stages without auto-deploy keep the route until their next deployment."
- **Authorizers:** table "Authorizers", description "A Lambda authorizer decides whether a client may connect. Attach one to the $connect route on the Routes page.", single selection, "Find authorizers". Columns Name | Authorizer ID | Lambda function | Identity sources ("Query string token", "Header Auth") | Used by ("$connect" or "-"). Actions "Delete", "Edit", primary "Create authorizer". Dialog "Create authorizer" / "Edit authorizer": "Name" ("Letters, numbers, - and _."; errors "Enter an authorizer name.", "Use letters, numbers, - and _.", "The API already has an authorizer <name>."), the Lambda function picker ("Lambda function", "The function answers each connection request with an IAM policy that allows or denies execute-api:Invoke."), "Grant API Gateway permission to invoke your Lambda function" (checked), "Identity sources" ("The request values the function reads. API Gateway refuses a connection that lacks one with 401 Unauthorized."): rows of "Source" (Query string, Header) and "Name" (placeholder "token"; "Enter a name."), "Add identity source", "Remove", up to 10, at least one ("Add at least one identity source."); a new authorizer starts with Query string `token`. Primary "Create authorizer" / "Save changes"; flash "Successfully created authorizer <name>." / "Successfully updated authorizer <name>.". Delete text "API Gateway refuses to delete an authorizer that the $connect route uses." Only Lambda REQUEST authorizers exist for WebSocket APIs.
- **Stages:** table "Stages", description "Command-line clients such as wscat connect to a stage's WebSocket URL. The emulator refuses connections from web pages." Columns Stage name | WebSocket URL (copyable) | Auto-deploy ("Enabled", "Disabled") | Deployment (ID or "Not deployed") | Last updated. Actions "Delete", "Deploy" (disabled for an auto-deploy stage: "The stage deploys every change at once."), primary "Create stage". Dialog "Create stage": "Stage name" (taken: "The API already has a stage `<name>`."), "Stage description - optional", toggle "Auto-deploy" (off). Dialog "Deploy to stage `<name>`": "Every route needs an integration before the API can be deployed.", "Deployment description - optional", primary "Deploy"; flash "Successfully deployed to stage `<name>`.". Delete text "Clients can no longer connect to the stage's WebSocket URL."
- **API settings:** container "API details" with "Edit": API name, API ID, Description, Route selection expression, API endpoint (copyable `wss://` address), IP address type, Created. Dialog "Edit API details": "API name", "Description - optional", "Route selection expression" ("A change applies to deployed stages after their next deployment."); primary "Save changes"; flash "Successfully updated API `<name>`." Below it the shared "Tags" container of HTTP APIs ("Manage tags"); WebSocket APIs use the same tag operations.
- Not built: authorizers, models, request and response templates, route request settings, stage settings (logging, throttling, stage variables), metrics, tags and a connect or test action.

## Create HTTP API (wizard, steps 1-4 captured)

- Cloudscape Wizard. Steps in the navigation, verbatim: "Step 1" "Configure API"; "Step 2 - optional" "Configure routes"; "Step 3 - optional" "Define stages"; "Step 4" "Review and create".
- Buttons per step, verbatim: step 1 "Cancel", "Review and create", primary "Next"; step 2 "Cancel", "Review and create", "Previous", primary "Next"; step 3 "Cancel", "Previous", primary "Next"; step 4 "Cancel", "Previous", primary "Create". "Review and create" is the wizard's skip-to button to the next required step, so it is not on step 3.
- A step shows its errors once the user tries to leave it.

### Step 1: Configure API

- h1 "Configure API". Container h2 "API details".
- "API name": input, no placeholder. Description: "An HTTP API must have a name. The name is a non-unique value you use to identify and organize your APIs. To programmatically refer to this API, use the API ID that API Gateway generates for you." Error (convention): "Enter an API name."
- "IP address type" + Info. Description: "Select the type of IP addresses that can invoke the default endpoint for your API. You don’t need to redeploy your API for the update to take effect." Radio: "IPv4" (default) - "Includes only IPv4 addresses."; "Dualstack" - "Includes IPv4 and IPv6 addresses."
- h3 "Integrations (n)" + Info. Description: "Specify the backend services that your API will communicate with. These are called integrations. For a Lambda integration, API Gateway invokes the Lambda function and responds with the response from the function. For an HTTP integration, API Gateway sends the request to the URL that you specify and returns the response from the URL." Normal button "Add integration".
- Integration row (built without a capture): "Integration type" select ("Lambda", "HTTP"); Lambda: "Lambda function" picker (functions from `GET /api/lambda/functions`, placeholder "Enter function name or ARN", description "Choose a function or enter its name or ARN."; free text always works, a bare name becomes `arn:aws:lambda:us-east-1:000000000000:function:<name>`; when the list fails the constraint says "The Lambda function list is not available. Enter the function instead."); HTTP: "Method" select (ANY, GET, POST, PUT, PATCH, HEAD, OPTIONS, DELETE; default ANY) and "URL endpoint" input (placeholder "https://example.com"); button "Remove". The console's Region and payload Version selects are left out (one region; Playground always uses payload format 2.0 for Lambda and 1.0 for HTTP).
- Errors (convention): "Choose a Lambda function or enter its ARN.", "Enter a function name or a Lambda function ARN (arn:aws:lambda:...:function:...).", "Enter a URL that starts with http:// or https://."

### Step 2: Configure routes - optional

- h1 "Configure routes - _optional_". Container h2 "Configure routes" + Info. Description: "API Gateway uses routes to expose integrations to consumers of your API. Routes for HTTP APIs consist of two parts: an HTTP method and a resource path (e.g., GET /pets). You can define specific HTTP methods for your integration (GET, POST, PUT, PATCH, HEAD, OPTIONS, and DELETE) or use the ANY method to match all methods that you haven't defined on a given resource."
- Attribute editor, one row per route: "Method" select (captured value "GET"), "Resource path" input (placeholder "/some/path/parts", captured value "/example"), "Integration target" select (the integrations' function names or URLs), button "Remove" (aria-label "Remove route"). Below: "Add route".
- Leaving step 1 for the first time proposes one route per integration: "ANY /`<function name>`" for Lambda, "ANY /" for HTTP (convention; the capture shows a route the user edited).
- Errors (convention): `The path must start with "/", have no blanks or empty segments, or be $default.`, "The route `<key>` is already defined."

### Step 3: Define stages - optional

- h1 "Define stages - _optional_". Container h2 "Configure stages" + Info. Description: "Stages are independently configurable environments that your API can be deployed to. You must deploy to a stage for API configuration changes to take effect, unless that stage is configured to autodeploy. By default, all HTTP APIs created through the console have a default stage named $default. All changes that you make to your API are autodeployed to that stage. You can add stages that represent environments such as development or production."
- Rows: "Stage name" input (aria-label "`<name>` `<index>` Name", default "$default"), "Auto-deploy" toggle (aria-label "`<name>` `<index>` Auto-deploy", on for $default), "Remove" (aria-label "Remove stage `<name>`"). Below: "Add stage" (new rows: empty name, auto-deploy off).
- Errors (convention): "Stage names can contain only alphanumeric characters, hyphens and underscores, or be $default.", "The stage `<name>` is already defined."

### Step 4: Review and create

- h1 "Review and create". Three containers, each with an "Edit" button that returns to its step:
  - "API name and integrations": "API name", "IP address type" ("IPv4"), "Integrations" as a bullet list "`<function>` (Lambda)" / "`<url>` (HTTP)".
  - "Routes": h3 "Routes", bullets "`<METHOD>` `<path>` → `<target>` (Lambda)".
  - "Stages": h3 "Stages", bullets "`<name>` (Auto-deploy: enabled|disabled)".
- "Create" creates the API, its integrations (with the Lambda invoke permission), routes and stages. Success, verbatim: flash "Successfully created API `<name>` (`<id>`).", then the API details page. If a step fails, Playground deletes the half-built API and shows a red flash "Failed to create API `<name>`" with the error.

## HTTP API pages

API details, Routes, Integrations and their forms are built without a capture; CORS, Reimport, Export, Stages, Throttling and Metrics are captured (sections below).

- Page header: see "Per-API side navigation". Page titles (convention for the uncaptured pages): API details = the API name with its description and "Delete" (aria-label "Delete API"; same dialog as the list); "Routes"; "Integrations".
- Not found: warning alert "API not found", "The HTTP API `<id>` does not exist or was deleted." with "Back to APIs".

### Deploy dialog (built without a capture)

- The header's "Deploy" opens modal "Deploy API": "Choose the stage to deploy the latest changes of this API to. Stages with automatic deployment get every change on their own." "Stage" select (placeholder "Choose a stage"; auto-deploy stages are listed disabled, described "Auto-deploy is on"; the stage of the page's stage control is chosen first when it can be deployed), "Deployment description - _optional_" textarea, "Cancel", primary "Deploy".
- When every stage deploys automatically: info alert "Every stage of this API deploys changes automatically. Create a stage without auto-deploy to deploy by hand." and "Deploy" stays disabled.
- Success: flash "Successfully deployed to stage `<name>` (deployment `<id>`)."

### API details

- Container h2 "API details", 3 columns: "API ID", "Protocol", "Created", "Default endpoint" (copyable; the emulator's endpoint, "-" while it is off), "Default endpoint status" (Active/Inactive), "IP address type", "Description".
- Header actions "Delete" (aria-label "Delete API") and "Edit" (aria-label "Edit API") before the stage control.
- Table "Stages for `<api name>` (n)": "Stage name", "Invoke URL" (copyable), "Auto-deploy" (Enabled/Disabled), "Attached deployment", "Last updated".
- Tags (built without a capture): see "Tags" below.

### Edit API (built without a capture)

- Form page, side nav closed, crumbs ... > API details > Edit API. h1 "Edit API `<name>`". Container h2 "API details": "API name", "Description - _optional_" (textarea), "IP address type" radio "IPv4" ("Clients call the API over IPv4.") / "Dualstack" ("Clients call the API over IPv4 or IPv6."), "Default endpoint" toggle "Active" ("With the default endpoint off, calls to the API's invoke URLs are refused.").
- Errors "Enter an API name.", "The name can have up to 128 characters.", "The description can have up to 1024 characters." Clearing the description removes it.
- Footer "Cancel", primary "Save changes". Flash "Successfully updated API `<name>`.", then API details.

### Tags (built without a capture, HTTP and REST APIs)

- The console shows tags on an API's settings; Playground shows the shared Tags container: HTTP APIs below the stages table on API details, REST APIs on "API settings".
- Table "Tags (n)" with "Key" and "Value" ("-" for an empty value), action "Manage tags". Empty: "This API has no tags.".
- "Manage tags" opens modal "Manage tags" with the shared tag editor (Key / Value rows, "Add new tag", "Remove"; up to 50 tags, keys of 1-128 and values of up to 256 characters), "Cancel" and primary "Save". Save sends the whole set: Playground removes the keys that are gone (UntagResource) and writes the new and changed ones (TagResource). Flash "Successfully updated the tags of `<api name>`."; a failure shows "Failed to update tags" with the emulator's message.

### Routes

- The console shows a route tree with a details panel; Playground shows a container table "Routes (n)" with single selection and the filter "Find routes".
- Columns: "Route" (the route key, for example "GET /orders" or "$default"), "Integration" ("`<function>` (Lambda)" linking to the Lambda function page `/lambda/functions/<name>`, "`<url>` (HTTP)", or "-"), "Authorization" ("None", "IAM", "JWT (`<authorizer name>`)" or "Lambda (`<authorizer name>`)"), "Route ID".
- Actions: refresh, "Delete", "Detach integration" (enabled when the route has one), "Edit", primary "Create".
- Empty: "No routes", "Create a route to expose an integration.", button "Create".
- Detach: flash "Successfully detached the integration from `<route>`." The emulator refuses an empty target, so the route is created again without one and gets a new ID (see "Emulator behaviour").
- Delete: modal "Delete route", "Are you sure you want to delete the route **`<route>`**? Its integration is kept." Flash "Successfully deleted route `<route>`."

### Create a route / Edit route

- h1 "Create a route" (or "Edit route `<route>`"). Container h2 "Route and method" + Info, description "Routes consist of an HTTP method and a resource path. Use the ANY method to match every method, and $default as the path to catch requests that match no other route." "Method" select (disabled for $default) and "Path" input (placeholder "/some/path/parts", constraint "Path variables use braces, for example /pets/{id}. A greedy variable such as /{proxy+} matches every sub-path.").
- Container h2 "Integration": "Integration - _optional_" select, "No integration" first, then the API's integrations. Picking an integration attaches it; picking "No integration" on a route that has one detaches it.
- Footer "Cancel", primary "Create" or "Save". Flashes "Successfully created route `<route>`." / "Successfully updated route `<route>`."

### Authorization (built without a capture)

- h1 "Authorization", header as on Routes. The console shows a route tree with an authorizer panel; Playground shows two tabs, kept in `?tab=manage`: "Attach authorizers to routes" and "Manage authorizers".
- "Attach authorizers to routes": container table "Routes (n)", "Choose a route to change who may call it.", single selection, "Find routes". Columns "Route", "Authorization" (as on Routes), "Authorization scopes" (comma-separated, or "-"). Primary action "Edit authorization". Empty: "No routes", "Create a route to attach an authorizer to it."
- Modal "Edit authorization of `<route>`": select "Authorization" ("How API Gateway checks a caller before it calls the route's integration."): "None" ("Anyone can call the route."), "IAM" ("Callers sign their requests with AWS credentials."), then a group "Authorizers" with each authorizer, described "JWT" or "Lambda". For a JWT authorizer, "Authorization scopes - _optional_" textarea ("The token must hold one of these scopes. Separate scopes with spaces or new lines.", placeholder "orders.read"). "Cancel", primary "Save". Flash "Successfully updated the authorization of `<route>`." Choosing None or IAM removes the authorizer and the scopes from the route.
- "Manage authorizers": container table "Authorizers (n)", "JWT authorizers check tokens from an issuer such as a Cognito user pool. Lambda authorizers call a function." Columns "Name", "Type" (JWT / Lambda), "Issuer or function" (the issuer URL, or the function name), "Identity source", "Authorizer ID". Actions "Delete", "Edit", primary "Create authorizer". Empty: "No authorizers", "Create an authorizer to control who may call the API's routes." Delete uses the shared typed dialog, "Routes that use the authorizer have to be changed first."; the emulator's 409 shows as a red flash.

### Create authorizer / Edit authorizer (built without a capture, HTTP APIs)

- h1 "Create authorizer" (or "Edit authorizer `<name>`"), side nav closed. Container h2 "Authorizer settings". New authorizers choose "Authorizer type" tiles "JWT" ("Check JSON Web Tokens from an issuer such as a Cognito user pool.") and "Lambda" ("Call a Lambda function to authorize requests."); an edit keeps the type. "Name" (constraint "Use letters, numbers, hyphens and underscores.").
- JWT: "Identity source" (default `$request.header.Authorization`), "Issuer URL" (suggests `https://cognito-idp.<region>.amazonaws.com/<user pool ID>` for each user pool; "The emulator checks tokens of its own Cognito user pools. Choose a pool or enter its URL."), "Audience" textarea, one per line ("For Cognito, the app client IDs.").
- Lambda: the "Lambda function" picker, "Payload format version" radio "2.0" / "1.0", "Response mode" radio "Simple" / "IAM policy" (2.0 only), "Identity sources - _optional_" textarea (one per line, default `$request.header.Authorization`), "Authorizer caching" toggle "Turn on" with "TTL" (default 300, 1 to 3600), "Invoke permissions" checkbox "Grant API Gateway permission to invoke your Lambda function" (on for a new authorizer; on edit "Grant the permission again, for example for another function", off).
- Errors: "Enter a name.", "Use letters, numbers, hyphens and underscores.", "An authorizer named `<name>` already exists in this API.", "Enter the issuer as an https:// URL.", "Enter at least one audience, such as an app client ID.", "Caching needs at least one identity source.", "Enter a TTL from 1 to 3600 seconds.", and the Lambda function messages of Create an integration.
- Footer "Cancel", primary "Create authorizer" / "Save changes". Flash "Successfully created authorizer `<name>`." / "Successfully updated authorizer `<name>`.", then the "Manage authorizers" tab. An unknown authorizer ID shows "Authorizer not found".

### Integrations

- Container table "Integrations (n)", single selection. Columns: "Target" (function name linking to its Lambda page, or the URL), "Integration type" ("Lambda function" / "HTTP URI"), "Integration ID", "Attached routes", "Method" (HTTP only), "Payload format version".
- Actions: refresh, "Delete", primary "Create". Empty: "No integrations", "Create an integration to connect a route to a backend."
- Delete: modal "Delete integration"; when routes use it the text says "Detach it from these routes first: API Gateway refuses to delete an integration that routes still use." and the emulator's 409 shows as a red flash.

### Create an integration

- h1 "Create an integration". Container h2 "Attach this integration to a route": "Route - _optional_" select, "Do not attach to a route" first, then the routes (routes with an integration say "Replaces the current integration").
- Container h2 "Integration details" + Info: "Integration type" select ("Lambda function", "HTTP URI"). Lambda: the "Lambda function" picker and the checkbox "Grant API Gateway permission to invoke your Lambda function" (on), described "API Gateway needs a resource-based permission on the function to invoke it. Without it, requests to the route fail with 500." HTTP: "HTTP method" select and "URL endpoint" input.
- Footer "Cancel", primary "Create". Flash "Successfully created integration `<id>`."

### Stages (captured list; stage panel built without a capture)

- h1 "Stages" (no Info). Header: stage control "Select a stage" (or "Stage: `<name>`" once chosen), primary "Deploy".
- Grid 4/8. Left container, h2 "Stages for `<api name>`" (no counter), normal button "Create" (opens Create stage), below the header a search input (placeholder and aria-label "Search"), then a radio list of the stage names (radio group labelled "Stages for `<api name>`"). The search filters by name; no match shows "No matches" (convention); no stage at all "No stages", "Create a stage to deploy the API." (convention).
- Right, verbatim: "Select a stage" (centred text, no container) until a stage is chosen in the list or the stage control.
- Stage panel (built without a capture): container h2 "Stage details", actions "Delete", "Edit"; key-value pairs in 2 columns: "Stage name", "Invoke URL" (copyable), "Auto-deploy" (Enabled/Disabled), "Attached deployment", "Created", "Last updated", "Description", "Deployment status" (the emulator's last deployment message).
- Edit: modal "Edit stage `<name>`" with "Auto-deploy" toggle "Enable automatic deployment", described "Automatically deploy changes to the API to this stage.", "Cancel", "Save". Flash "Successfully updated stage `<name>`."
- Delete: modal "Delete stage", "Are you sure you want to delete the stage **`<name>`**? Its invoke URL stops answering." Flash "Successfully deleted stage `<name>`.", then "Select a stage" again.
- Deploy: the header's "Deploy" (see "Deploy dialog").

### Create stage

- h1 "Create stage". Container h2 "Stage details" + Info: "Name" (placeholder "dev", constraint "Use alphanumeric characters, hyphens and underscores, or $default."), "Description - _optional_", "Auto-deploy" toggle "Enable automatic deployment" (off), described "Automatically deploy changes to the API to this stage. Without it, use Deploy on the Stages page." Footer "Cancel", primary "Create".

### CORS (captured, without a configuration)

- h1 "Cross-Origin Resource Sharing" (no Info). Header: "Stage: -" (disabled), primary "Deploy".
- Container h2 "Configure CORS" + Info, normal buttons "Configure", "Clear". Description, verbatim: "CORS allows resources from different domains to be loaded by browsers. If you configure CORS for an API, API Gateway ignores CORS headers returned from your backend integration. See our [CORS documentation] for more details." (link to the API Gateway developer guide, new tab, no icon).
- Two columns, row by row, each a key label with its value under it: "Access-Control-Allow-Origin" ("No Origins are allowed"), "Access-Control-Allow-Headers" ("No headers are allowed"), "Access-Control-Allow-Methods" ("No Methods are allowed"), "Access-Control-Expose-Headers" ("No Expose Headers are allowed"), "Access-Control-Max-Age" ("0 Seconds"), "Access-Control-Allow-Credentials" (a disabled toggle "NO").
- Configured values (convention): one value per line, "`<n>` Seconds", toggle "YES".
- "Clear" (built without a capture; disabled without a configuration): modal "Clear CORS configuration", "Are you sure you want to clear the CORS configuration of **`<name>`**? API Gateway then adds no CORS headers to the answers of this API.", "Cancel", primary "Clear". Flash "Successfully cleared the CORS configuration of `<name>`."

### Configure CORS (built without a capture)

- Full-page form, side nav closed, crumbs ... > CORS > Configure. h1 "Configure CORS". Container h2 "Configure CORS" + Info, description "API Gateway answers preflight requests and adds these headers to the answers of every route. Enter one value per line."
- Two columns: "Access-Control-Allow-Origin" textarea (placeholder "https://example.com", constraint "For example https://example.com, or * for every origin."), "Access-Control-Allow-Headers" textarea (placeholder "content-type", constraint "For example content-type, or * for every header."), "Access-Control-Allow-Methods" multiselect (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, "\*" described "Every method"; placeholder "Choose methods"), "Access-Control-Expose-Headers" textarea (placeholder "x-request-id", constraint "Headers that browser scripts may read from an answer."), "Access-Control-Max-Age" number input (description "Seconds", constraint "How long a browser may cache a preflight answer, from 0 to 86400."), "Access-Control-Allow-Credentials" toggle "YES"/"NO".
- Errors: "Enter each origin as a URL such as https://example.com, or \* for all.", "Enter a whole number of seconds from 0 to 86400.", "Credentials cannot be allowed while every origin (\*) is allowed. Name the origins instead." (API Gateway refuses that combination).
- Footer "Cancel", primary "Save". The form sends every field, because UpdateApi replaces the whole configuration. Flash "Successfully configured CORS for `<name>`.", then the CORS page.

### Reimport (captured)

- h1 "Reimport API". Header: "Stage: -" (disabled), primary "Deploy". Breadcrumbs, verbatim: API Gateway > APIs > Create API > Reimport API.
- Container h2 "Reimport an OpenAPI 3 definition" + Info. Description, verbatim: "Paste an OpenAPI 3 definition in the field below to replace this API and populate it with the resources and methods from your OpenAPI 3 definition. You can also reimport your OpenAPI 3 definition through the AWS CLI and SDKs".
- Centred: button "Select an OpenAPI 3 definition file" (hidden file input; Playground reads the file into the editor), then the text "Write or paste your code in the editor".
- Captured: segmented control "JSON" (selected) / "YAML", then the code editor. Playground leaves the segmented control out, because the emulator reads JSON only, and shows the editor with JSON validation.
- Right-aligned toggle "Fail on warnings" (off). Below it Playground adds a small note (convention): "JSON only: the emulator cannot reimport YAML. Reimport replaces the routes and integrations of the API, takes its name from the definition and clears its description and CORS configuration. Stages stay; stages with automatic deployment are deployed again."
- Form footer: primary "Replace API" only, no Cancel.
- Errors (convention): "Enter an OpenAPI 3 definition.", "Enter the definition as JSON. The emulator cannot reimport YAML.", "The file `<name>` could not be read."
- Success (convention): flash "Successfully reimported API `<name>` (`<id>`).", plus a warning flash "The definition was imported with warnings" listing what the emulator skipped; then Routes.

### Export (captured)

- h1 "Export", no header actions. Container "Export an OpenAPI 3 definition" + Info, "Download an OpenAPI 3 definition of your latest changes or a stage's configuration." "Source" select (placeholder "Export..."), "Extensions" + "Learn more" with toggle "Include API Gateway extensions" (on), "Output format" radio "JSON" / "YAML", primary "Download".
- Source options (convention): "Latest changes" ("Routes and integrations now"), then each stage ("The deployed configuration of this stage"). Download without a source shows "Choose what to export." The file is `<api name>-<stage or latest>-oas30.json|yaml`; a failure shows "Failed to export the API" with the emulator's message.

### Throttling (captured, no route settings)

- h1 "Throttling for `<stage>` stage" + Info. Header: "Stage: `<stage>`" (the stage menu), primary "Deploy". Playground opens on `$default`, or the first stage when there is no `$default`.
- Grid 4/8. Left container h2 "Route settings on stage", description in two lines, verbatim: "Routes that have custom settings appear here." / "Use the CLI or an SDK to create custom route settings. [Learn more]" (external link to the RouteSettings model of the API Gateway v2 API reference). Then a search input ("Search") and a tree labelled "Routes for `<api name>`" (empty in the capture). Playground groups the routes with settings by path with one leaf per method ($default on its own), all expanded; choosing a leaf opens it on the right. Search filters by route key.
- Right, three stacked containers joined into one block:
  - h2 "Selected route throttling", "This throttling limit applies to the selected route. This overrides the default route throttling." Body, centred, verbatim: "Please select a route to edit" / "or" / "use the CLI or SDK to create a new route setting. [Learn more]". With a route chosen (built without a capture): "Route" and the burst and rate limits, actions "Delete" (aria-label "Delete route settings") and "Edit" (aria-label "Edit selected route throttling").
  - h2 "Default route throttling", action "Edit" (aria-label "Edit default route throttling"), "This throttling limit applies to each route in the stage except those defined for specific routes." Two columns: "Burst limit", "Rate limit", each "Not configured" when unset.
  - h2 "Account throttling", "This throttling limit applies to the account and is shared by all APIs in this region." "Burst limit" 5000, "Rate limit" 10000 (from the REST GetAccount).
- Edit dialog (built without a capture): "Edit default route throttling" / "Edit selected route throttling": "Throttling" toggle "Enable throttling"; with it on, "Burst limit" ("The most requests API Gateway accepts at the same moment.") and "Rate limit" ("The steady number of requests per second API Gateway accepts."). Errors "Enter a whole number of requests, 0 or more.", "Enter a number of requests per second, 0 or more." Turning throttling off removes both limits. Flash "Successfully updated the default route throttling of stage `<stage>`." / "Successfully updated the throttling of route `<route key>`."
- Delete route settings (built without a capture): modal "Delete route settings", "Are you sure you want to delete the settings of the route **`<route key>`** on stage **`<stage>`**? Its throttling and metrics settings both go, and the route uses the default route settings again." Flash "Successfully deleted the settings of `<route key>`."
- No stage: "No stages", "Create a stage to configure its throttling." An unknown `?stage=`: "Stage not found", "The stage `<name>` does not exist in this API." (convention).

### Metrics (captured, no route settings)

- h1 "Metrics for `<stage>` stage" + Info, same header and grid as Throttling, with the same left container. The capture shows the settings only.
- Below them (built without a capture): container h2 "Stage metrics", "Calls that reach a route of the stage. Times are in UTC.", with the shared time range buttons (3h first) and a refresh button (aria-label "Refresh stage metrics"). Graphs in two columns: "Count (sum)", "4xx (sum)", "5xx (sum)", "Latency (average)", "Data processed (sum)", from the AWS/ApiGateway metrics by ApiId and Stage. The emulator does not publish IntegrationLatency, so that graph is left out.
- Right, two stacked containers: h2 "Selected route metrics", "Enable (or disable) metrics for specific route in this stage. This overrides default route metrics." / "May incur CloudWatch fees." with the same "Please select a route to edit" body; h2 "Default route metrics" with "Edit", "Enable route metrics by default for this stage. May incur CloudWatch fees.", form field "Detailed route metrics" with a disabled toggle.
- Edit dialog (built without a capture): "Edit default route metrics" / "Edit selected route metrics", field "Detailed route metrics" ("Sends metrics for each route to CloudWatch. May incur CloudWatch fees."), toggle "Enable detailed route metrics". Flash "Successfully updated the default route metrics of stage `<stage>`." / "Successfully updated the metrics of route `<route key>`."
- Saving metrics keeps the throttling limits and the other way round: Playground reads the stage and sends the merged settings, because UpdateStage replaces them as a whole.

### Logging (built without a capture)

- h1 "Logging for `<stage>` stage", header with the stage control as on Metrics; the same stage choice, "No stages" ("Create a stage to configure its logging.") and "Stage not found" states.
- Container h2 "Access logging", "API Gateway writes one line for each request to the stage to a CloudWatch Logs log group.", action "Edit" (aria-label "Edit access logging"). Key-value pairs "Access logging" (On/Off), "Log destination" (the log group name, linking to its CloudWatch page), "Log format" (code).
- Modal "Edit access logging": "Access logging" toggle "Turn on"; with it on, "Log destination" (suggests the log groups; "The log group must exist already. Choose one or enter its name or ARN.") and "Log format" with buttons "CLF", "JSON", "XML", "CSV" that fill the textarea with the console's formats (JSON first). Errors "Choose a log group or enter its ARN.", "Enter a log group name or its ARN (arn:aws:logs:<region>:<account>:log-group:<name>).", "Enter a log format.", "The format must include $context.requestId or $context.extendedRequestId." Turning it off removes the access log settings. Flash "Successfully updated the access logging of stage `<stage>`."

## REST APIs

Only "Create REST API" is captured (a saved console page of 2026-11-14). Every other REST screen below is built without a capture, from console conventions; text marked "(convention)" is not verbatim.

### Shared REST API chrome (built without a capture)

- The console lists the open API's pages in the side navigation. Playground does the same with the pages it has (see "Per-API side navigation"): "API: ...", "Resources" (`/apigateway/apis/rest/<id>/resources`), "Stages" (`/apigateway/apis/rest/<id>/stages`), "Authorizers" (`.../authorizers`), "Models" (`.../models`), "API settings" (`/apigateway/apis/rest/<id>/settings`).
- Page header h1: the API name (the API ID while it loads), the API description under it. Actions: "Delete API", primary "Deploy API".
- Breadcrumbs: API Gateway > APIs > `<api name>` (`<api id>`) > Resources (or Stages, API settings); the ID shows until the API loads.
- Not found (convention): warning alert "API not found", "The REST API `<id>` does not exist or was deleted." with the link "Back to APIs".
- "Delete API" (convention): modal "Delete API", "This will permanently delete the API **`<name>`** with its resources, methods and stages. You can't undo this action.", field label `To confirm deletion, enter "confirm" in the text input field.` (placeholder "confirm"), buttons "Cancel", "Delete". Success flash: "Successfully deleted API `<name>`.", then the APIs list.

### Create REST API (captured)

- Breadcrumbs: API Gateway > APIs > Create API > Create REST API. Side navigation closed.
- h1 "Create REST API" + Info. Footer: "Cancel" (link), primary "Create API".
- Container h2 "API details":
  - Tiles (radio group "Choose an API type"), 2 columns. Captured: "New API" (selected) - "Create a new REST API."; "Clone existing API" - "Create a copy of an API in this AWS account."; "Import API" - "Import an API from an OpenAPI definition."; "Example API" - "Learn about API Gateway with an example API." Playground shows all four; `?type=clone|import|example` preselects a tile.
  - Clone existing API (built without a capture): "Clone from API" (the account's REST APIs), description "The copy gets the API's resources and methods, but no stages.", error "Choose an API to clone."; then the New API fields. Flash as for a new API.
  - Import API (built without a capture): instead of name and description, h3 "API definition" ("An OpenAPI 2 (Swagger) or OpenAPI 3 definition, as JSON or YAML. Its title becomes the API name."), "Choose file", "Write or paste your code in the editor", a text editor and toggle "Fail on warnings"; then only "Endpoint type". Error "Enter an OpenAPI definition.". Flash "Successfully imported REST API `<name>` (`<id>`).", plus the warning flash when the emulator skipped parts.
  - Example API (built without a capture): h3 "Example API definition" ("Playground's example REST API. Its methods answer from mock integrations, so it works without a backend.") with the definition read-only, then "Endpoint type". The example is Playground's own "Pets example" (GET and POST /pets, GET /pets/{petId}), not the console's PetStore, whose HTTP backends the emulator cannot reach.
  - "API name": input, placeholder "My REST API". Required (convention: "Enter an API name.", up to 128 characters).
  - "Description - _optional_": textarea.
  - "Endpoint type": select, default "Regional". Description: "Regional APIs are deployed in the current AWS Region. Edge-optimized APIs route requests to the nearest CloudFront Point of Presence. Private APIs are only accessible from VPCs." Options (convention): Regional, Edge-optimized, Private.
  - "Security policy - _new_" + Info: select, placeholder "Choose a security policy". Description: "Transport Layer Security (TLS) protects data in transit between a client and server. The security policy also determines the cipher suite options that clients can use with your API." Options (convention, from the SDK's SecurityPolicy enum): Edge-optimized gets the `*_EDGE` policies plus TLS_1_2 and TLS_1_0; Regional and Private get the other `SecurityPolicy_TLS13_*` policies plus TLS_1_2 and TLS_1_0. Changing the endpoint type clears a policy the new type does not offer. Left empty, the emulator sets TLS_1_0.
  - "IP address type" + Info: description "Select the type of IP addresses that can invoke the default endpoint for your API." Radio: "IPv4" (default) - "Supports only edge-optimized and Regional API endpoint types."; "Dualstack" - "Supports all API endpoint types." Choosing Private switches to Dualstack (convention: error "Private APIs support only the Dualstack IP address type.").
- Success (convention): flash "Successfully created REST API `<name>` (`<id>`).", then the API's Resources page.

### Resources (built without a capture)

- Two columns (4/8).
- Left container h2 "Resources", action "Create resource" (creates under the selected resource). An indented tree: "/" for the root, "/`<path part>`" for each child, children sorted by name under their parent, and each resource's methods (GET, POST, ...) listed under it as links to the method page.
- Right: container h2 "Resource details", actions "Delete" (disabled for "/") and "Enable CORS", key-value pairs "Path", "Resource ID" (copyable).
- Below it a table "Methods (n)": columns "Method type" (link to the method page), "Integration type" (Lambda, HTTP, Mock, AWS service, or "-"), "Authorization" ("None" for NONE), "API key" ("Not required" / "Required"). Single selection. Actions "Delete", primary "Create method". Empty state: "No methods", "Create a method to handle requests to this resource.", button "Create method".
- With no resource in the URL the root is selected. An unknown resource ID shows "Resource not found", "The resource `<id>` does not exist in this API." with "Back to resources".
- Delete resource (convention): modal "Delete resource?", "Are you sure you want to delete the resource **`<path>`**? Its methods and child resources are deleted with it. You can't undo this action.", "Cancel", "Delete". Flash "Resource `<path>` deleted successfully.", then the parent resource.
- Delete method (convention): modal "Delete method?", "Are you sure you want to delete the **`<METHOD>`** method of **`<path>`**? You can't undo this action." Flash "Method `<METHOD>` on `<path>` deleted successfully."

### Create resource (built without a capture)

- Breadcrumbs: ... > Resources > Create resource. Side navigation closed. h1 "Create resource". Footer "Cancel" (back to the parent resource), primary "Create resource".
- Container h2 "Resource details":
  - "Proxy resource" + Info, toggle (off). Description: "Proxy resources handle requests to all sub-resources. To create a proxy resource use a path parameter that ends with a plus sign, for example {proxy+}." Turning it on fills an empty name with "{proxy+}".
  - Side by side: "Resource path" select of every existing path (the resource the page was opened from is selected) and "Resource name" input, placeholder "my-resource", constraint "Use letters, numbers and -._~, or a path parameter in braces such as {id}."
  - Errors (convention): "Enter a resource name.", "Use letters, numbers and the characters -._~ or a path parameter such as {id} or {proxy+}.", and with the toggle on "A proxy resource name is a greedy path parameter that ends with a plus sign, for example {proxy+}."
- Success: flash "Resource `<full path>` created successfully.", then the new resource.

### Create method (built without a capture)

- Breadcrumbs: ... > Resources > Create method. Side navigation closed. h1 "Create method", description "Resource: `<path>`". Footer "Cancel", primary "Create method".
- Container h2 "Method details":
  - "Method type": select, placeholder "Select method type", options ANY, DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT. Methods the resource already has are disabled ("Already exists on this resource").
  - "Integration type": tiles, 3 columns: "Lambda function" - "Integrate your API with a Lambda function."; "HTTP" - "Integrate with an existing HTTP endpoint."; "Mock" - "Generate a response based on API Gateway mappings and transformations."; "AWS service" - "Integrate with an AWS service."; "VPC link" - "Integrate with a resource that is not accessible over the public internet."
  - Lambda function: "Lambda proxy integration" + Info toggle (on), "Send the request to your Lambda function as a structured event."; "Lambda function" picker (functions from `GET /api/lambda/functions`, free text always accepted; a bare name becomes `arn:aws:lambda:us-east-1:000000000000:function:<name>`), description "Provide the Lambda function name or ARN. API Gateway gets permission to invoke it."
  - HTTP: "HTTP proxy integration" + Info toggle (off), "Send the request to the HTTP endpoint and return its response to the client unchanged." (convention); "HTTP method" select (default GET); "Endpoint URL" input, placeholder "Enter an endpoint URL".
  - Mock: no further fields.
  - AWS service (convention): "AWS service" select (placeholder "Choose an AWS service"), "AWS subdomain - _optional_" ("The subdomain some services use, such as a bucket name."), "HTTP method" select, "Action type" radio ("Use action name" / "Use path override"), "Action name" or "Path override", "Execution role" (placeholder `arn:aws:iam::000000000000:role/apigateway-role`, "The ARN of the IAM role API Gateway assumes to call the service."). The URI becomes `arn:aws:apigateway:<region>:[<subdomain>.]<service>:action/<name>` or `:path/<path>`.
  - VPC link (convention): "VPC proxy integration" toggle ("Send the request to the endpoint through the VPC link and return its response unchanged."), "HTTP method", "VPC link" select of the REST VPC links (name, ID as description; placeholder "Choose a VPC link"), "Endpoint URL".
  - Errors (convention): "Choose a method type.", "Choose a Lambda function or enter its ARN.", "Enter a URL that starts with http:// or https://.", "Choose an AWS service.", "Enter an action name." / "Enter a path override.", "Enter the ARN of an IAM role, for example ...", "Choose a VPC link."
- Behaviour: Lambda integrations always add the invoke permission for the API (`AddPermission`, principal apigateway.amazonaws.com, source `arn:aws:execute-api:<region>:<account>:<api id>/*`), as the console does. Non-proxy integrations (Lambda non-proxy, HTTP non-proxy, Mock) get a 200 method response and a 200 integration response; Mock also gets the request template `{"statusCode": 200}`.
- Success: flash "Method `<METHOD>` created on `<path>`.", then the method page.

### Method detail (built without a capture)

- Breadcrumbs: ... > Resources > `<METHOD>`. Inside the REST API header, with Resources active in the side nav.
- Container h2 "`<path>` - `<METHOD>` - Method execution", action "Delete". Four key-value pairs for the console's execution diagram: "Method request" ("Authorization: None. API key: Not required."), "Integration request" ("Lambda proxy", "HTTP", "Mock", ... plus the function ARN as a link to the Lambda function page, or the HTTP URL), "Integration response" and "Method response" (status codes, or "Proxy integrations cannot be configured to transform responses.").
- Tabs, in the console's order; the open tab is kept in the address (`?tab=method-request`, `integration-request`, `integration-response`, `method-response`, `test`) so the edit pages return to it:
  - "Method request": container "Method request settings" with "Edit": "Authorization" ("None", "AWS IAM", or "`<authorizer name>` (Lambda)" / "(Cognito)"), "Request validator" ("None", "Validate body", "Validate query string parameters and headers", "Validate body, query string parameters, and headers"), "API key required" (True/False), "SDK operation name" ("Generated based on method and path" when unset), and "Authorization scopes" for a Cognito authorizer. Tables "URL query string parameters" and "HTTP request headers" (Name, Required) and "Request body" (Content type, Model).
  - "Integration request": container "Integration request settings" with "Edit": "Integration type"; for Lambda "Lambda proxy integration" and "Lambda function" (link); for HTTP and VPC link the proxy flag, "HTTP method", "Endpoint URL" and "VPC link" (`<name> (<id>)`); for AWS service "HTTP method", "URI", "Execution role"; "Timeout" ("Default (29 seconds)" at 29000 ms); for non-proxy integrations "Request body passthrough" and "Content handling" ("Passthrough", "Convert to binary", "Convert to text"). Tables "URL path parameters", "URL query string parameters", "URL request headers parameters" (Name, Mapped from), and for non-proxy integrations a "Mapping templates (n)" container with one block per content type. Without an integration: "No integration is set up for this method. Choose Edit to add one."
  - "Integration response": for a proxy integration the info alert "Proxy integrations cannot be configured to transform responses."; otherwise table "Integration responses (n)", single selection, columns "Method response status code", "Lambda error regex" (Lambda) / "HTTP status regex" (HTTP, VPC link) / "Selection pattern" (others) with "Default" for the default response, "Content handling", "Header mappings", "Mapping templates". Actions "Delete", "Edit", primary "Create response" (disabled until a method response exists).
  - "Method response": table "Method responses (n)", columns "HTTP status code", "Response headers", "Response body" (`<content type>: <model>`), same actions.
  - "Test": container "Test method", description "Make a test call to your method. When you make a test call, API Gateway skips authorization and directly invokes your method." Fields: one input per path parameter, labelled "{name}"; "Query strings" (placeholder "param1=value1&param2=value2"); "Headers" textarea (placeholder "header1:value1" / "header2:value2", one per line); "Request body" textarea; primary "Test". Results container "Test results": "Request", "Status", "Latency (ms)", then "Response body" (pretty-printed JSON), "Response headers", "Log" in monospace blocks.
- Delete a response (convention): modal "Delete method response?" / "Delete integration response?", "Are you sure you want to delete the method response for status code **`<code>`**? You can't undo this action." Flash "Successfully deleted method response `<code>`." / "Successfully deleted integration response `<code>`."
- Not found: "Method not found", "The resource `<path>` has no `<METHOD>` method." with "Back to the resource".

### Edit method request (built without a capture)

- Breadcrumbs: ... > Resources > `<METHOD>` > Edit method request. Side navigation closed. h1 "Edit method request", description "`<path>` - `<METHOD>`". Footer "Cancel" (back to the tab), primary "Save".
- Container h2 "Method request settings": "Authorization" select ("None", "AWS IAM", then a group "Authorizers" with each authorizer of the API, its type as description); "Authorization scopes - _optional_" for a Cognito authorizer ("OAuth scopes the access token must have, separated by spaces. Without scopes the method accepts ID tokens."); "Request validator" select; "API key required" checkbox; "Operation name - _optional_" (placeholder "GetPets").
- Container with expandable sections "URL query string parameters" ("Add query string"; Name, Required), "HTTP request headers" ("Add header"; Header name, Required) and "Request body" ("Add model"; Content type, Model select of the API's models). Path parameters come from the resource path and are kept as they are.
- Errors (convention): "Enter a name without spaces or the characters . & = ? #.", "Enter a header name.", "`<name>` is already in the list." (headers compared without case), "Enter a content type such as application/json.", "Choose a model.", "Choose an authorizer of this API.", "The operation name can have up to 128 characters."
- Behaviour: the request validator is one of the API's validators; Playground reuses a validator with the same flags or creates one with the console's name. Choosing "None" or "AWS IAM" removes the authorizer and its scopes.
- Success: flash "Successfully updated the method request of `<METHOD>` `<path>`.", then the Method request tab.

### Edit integration request (built without a capture)

- Breadcrumbs: ... > `<METHOD>` > Edit integration request. Side navigation closed. h1 "Edit integration request", description "`<path>` - `<METHOD>`". Footer "Cancel", primary "Save".
- Container h2 "Integration request settings": the integration type tiles and fields of "Create method", then "Integration timeout" ("From 50 to 29000 milliseconds."), and for non-proxy integrations "Request body passthrough" (radio: "When no template matches the request content-type header", "When there are no templates defined (recommended)", "Never") and "Content handling" select.
- Container with expandable sections "URL path parameters", "URL query string parameters", "URL request headers parameters" ("Add parameter"; Name, Mapped from) and, for non-proxy integrations, "Mapping templates" ("Add mapping template"; Content type, Template body).
- Errors (convention): "Enter a timeout from 50 to 29000 milliseconds.", "Enter a name without spaces or dots.", "Enter where the value comes from, such as method.request.path.id or 'text'.", "Enter a content type such as application/json."
- Behaviour: changing the integration keeps the integration responses (API Gateway drops them when an integration is replaced, so Playground puts them back). A Lambda function gets the invoke permission as on create.
- Success: flash "Successfully updated the integration request of `<METHOD>` `<path>`.", then the Integration request tab.

### Create or edit a method response (built without a capture)

- h1 "Create method response" or "Edit method response `<code>`", description "`<path>` - `<METHOD>`". Footer "Cancel", primary "Create response" or "Save".
- Container h2 "Method response details": "HTTP status code" (placeholder "200", read-only when editing); "Response headers" ("Add header"; Header name); "Response body" ("Add model"; Content type, Model; a new response starts with application/json: Empty).
- Errors (convention): "Enter an HTTP status code from 100 to 599.", "A response for status code `<code>` already exists.", "Enter a header name.", "Choose a model."
- Success: flash "Successfully created method response `<code>`." / "Successfully updated method response `<code>`.", then the Method response tab. An unknown status code shows "Response not found" with "Back to the method".

### Create or edit an integration response (built without a capture)

- h1 "Create integration response" or "Edit integration response `<code>`". Footer "Cancel", primary "Create response" or "Save".
- Container h2 "Integration response details": "Method response status code" select of the method responses (codes that already have an integration response are disabled; read-only when editing; "Create a method response first." when there are none); "Lambda error regex" / "HTTP status regex" / "Selection pattern" - _optional_ ("Leave empty for the default response, which answers when no other pattern matches."); "Content handling".
- Container h2 "Header mappings" ("Add header mapping"; Response header, Mapping value such as `integration.response.header.x-id` or `'text'`), container h2 "Mapping templates".
- Errors (convention): "Choose a method response status code.", "Enter a valid regular expression.", "Enter a header name.", "Enter a mapping value such as integration.response.header.name or 'text'."
- Success: flash "Successfully created integration response `<code>`." / "Successfully updated integration response `<code>`.", then the Integration response tab.

### Enable CORS (built without a capture)

- Breadcrumbs: ... > Resources > Enable CORS. Side navigation closed. h1 "Enable CORS", description "Resource: `<path>`". Footer "Cancel" (back to the resource), primary "Save".
- Container h2 "CORS settings": "Gateway responses" checkboxes "Default 4XX", "Default 5XX" ("Adds the CORS headers to API Gateway's own error answers, such as a refused authorization."); "Access-Control-Allow-Methods" checkboxes, OPTIONS checked and disabled, then the resource's other methods, all checked; "Access-Control-Allow-Headers" (default `Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token`); "Access-Control-Allow-Origin" (default `*`); expandable "Additional settings" with "Access-Control-Expose-Headers - _optional_", "Access-Control-Max-Age - _optional_" (seconds) and the checkbox "Access-Control-Allow-Credentials".
- Behaviour, as the console: an OPTIONS method with a Mock integration answers preflight requests with the allow headers; the checked methods' 200 method and integration responses get `Access-Control-Allow-Origin` (and the expose and credentials headers when set); the checked gateway responses get the headers too. Proxy integrations are left alone: their backend sends the headers.
- Errors (convention): "Enter the headers the browser may send.", "Enter an origin such as * or https://example.com.", "Values cannot contain single quotes.", "Enter a number of seconds from 0 to 86400.", "Browsers refuse credentials when the origin is *. Enter an origin."
- Success: flash "Successfully enabled CORS on `<path>`." plus "`<methods>` uses a proxy integration, so the backend has to send the CORS headers itself." when it applies, then the resource.

### Authorizers (built without a capture)

- Inside the REST API header, with "Authorizers" active in the side nav. The console shows authorizer cards; Playground shows a table.
- Table "Authorizers (n)", description "Authorizers control access to the API's methods. Choose one on a method's Method request tab.", single selection, search "Find authorizers". Columns "Authorizer name", "Authorizer ID", "Authorizer type" ("Lambda (Token)", "Lambda (Request)", "Cognito"), "Lambda function or user pools", "Identity source", "Authorization caching" ("`<n>` seconds" or "Caching off"). Actions: refresh, "Test authorizer", "Delete", "Edit", primary "Create authorizer". Empty: "No authorizers", "Create an authorizer to control access to the API's methods."
- Delete: the shared typed-confirmation dialog with "Methods that use the authorizer have to be changed first."; the emulator refuses an authorizer in use with 409 and the error is shown.
- Test authorizer (convention): modal "Test authorizer `<name>`", one input per identity source ("Header: `<name>`", "Query string: `<name>`", "Stage variable: `<name>`"; context sources cannot be set), buttons "Close", primary "Test authorizer". Results: "Response code" (200 when the authorizer allowed the call), "Latency (ms)", "Principal ID", "Policy", "Claims" and "Log".

### Create authorizer / Edit authorizer (built without a capture)

- Breadcrumbs: ... > Authorizers > Create authorizer. Side navigation closed. h1 "Create authorizer" or "Edit authorizer `<name>`". Footer "Cancel", primary "Create authorizer" or "Save changes".
- Container h2 "Authorizer details": "Authorizer name"; "Authorizer type" tiles "Lambda" ("Use a Lambda function to authorize requests.") and "Cognito" ("Use a Cognito user pool to authorize requests.").
- Lambda: "Lambda function" picker ("Without an invoke role, API Gateway gets permission to invoke the function."); "Lambda invoke role - _optional_"; "Lambda event payload" radio "Token" / "Request"; for Token "Token source" (placeholder "Authorization") and "Token validation - _optional_"; for Request "Identity sources" rows ("Identity source type": Header, Query string, Context, Stage variable; "Key"; "Add identity source"); "Authorization caching" toggle "Turn on" (on) and "TTL" (300).
- Cognito: "Cognito user pools" multiselect of the pools Cognito lists, then "Token source" and "Token validation - _optional_".
- Errors (convention): "Enter an authorizer name.", "An authorizer named `<name>` already exists in this API.", "Choose a Lambda function or enter its ARN.", "Enter the ARN of an IAM role, ...", "Enter the name of the header that carries the token, such as Authorization.", "Enter a valid regular expression.", "Enter a key without spaces or commas.", "Add an identity source, or turn authorization caching off.", "Enter a TTL from 1 to 3600 seconds.", "Choose at least one Cognito user pool."
- Success: flash "Successfully created authorizer `<name>`." / "Successfully updated authorizer `<name>`.", then the list. An unknown ID shows "Authorizer not found".

### Models (built without a capture)

- Inside the REST API header, with "Models" active in the side nav. Table "Models (n)", description "Models describe request and response bodies with a JSON schema.", columns "Name" (a link-styled button that shows the schema), "Content type", "Description". Actions: refresh, "Delete", "Edit", primary "Create model". The default models Empty and Error are listed.
- Choosing a name shows a container "Model schema: `<name>`" with the indented schema.
- Delete: the shared typed-confirmation dialog with "Methods that use the model have to be changed first."; a model in use answers 409 "Cannot delete model '`<name>`', is referenced in method request: ..." and the error is shown.

### Create model / Edit model (built without a capture)

- h1 "Create model" or "Edit model `<name>`". Footer "Cancel", primary "Create model" or "Save changes".
- Container h2 "Model details": "Name" ("Letters and numbers only."; read-only when editing), "Description - _optional_", "Content type" (default application/json; read-only when editing), "Model schema" code editor ("A JSON schema (draft 4) that request and response bodies are checked against."), starting with a draft-04 object schema titled MyModel.
- Errors (convention): "Enter a model name.", "Model names can contain only letters and numbers.", "A model named `<name>` already exists in this API.", "Enter a content type such as application/json.", "Enter the model schema as a JSON object."
- Success: flash "Successfully created model `<name>`." / "Successfully updated model `<name>`.", then the list.

### Deploy API dialog (built without a capture)

- Modal "Deploy API". Text: "Create or select a stage where your API will be deployed. You can use the deployment history to revert or change the active deployment for a stage."
- "Stage": select, "_New stage_" first (default) then the existing stages. For a new stage: "Stage name" input (placeholder "Enter a new stage name"; error "Stage names can contain only alphanumeric characters, hyphens and underscores."). "Deployment description - _optional_" textarea. Buttons "Cancel", primary "Deploy".
- Success: flash "Successfully deployed to stage `<name>`." with "Invoke URL: `<url>`" (copyable).

### Stages (built without a capture)

- Inside the REST API header, with Stages active in the side nav. Grid 3/9 like the HTTP API Stages page. Left container h2 "Stages (n)", normal button "Create stage", search input "Find stages", then a radio list of the stage names (radio group "Stages"). No match: "No matches", "No stage matches the search."; no stage: "No stages", "Deploy the API to create a stage.", button "Deploy API". The page header's "Deploy API" stays the primary action.
- Right: "Select a stage" until one is chosen; an unknown `?stage=`: "Stage not found", "The stage `<name>` does not exist in this API."
- Container h2 "Stage details", actions "Delete", "Edit" (opens Edit stage). Key-value pairs in 3 columns: "Stage name", "Invoke URL" (copyable), "Active deployment", "Description", "Rate" ("`<n>` requests per second") and "Burst" ("`<n>` requests"), or "Throttling" "Off", "X-Ray tracing" (On/Off), "Canary" (On/Off), "Created", "Last updated". A stage without limits of its own shows the account's.
- Tabs below: "Logs and tracing" (container with "Edit": "CloudWatch logs" (Off, Errors only, Errors and info logs), "Execution log group" (a link to the CloudWatch log group `API-Gateway-Execution-Logs_<api id>/<stage>` while logs are on), "Data tracing", "Detailed metrics", "X-Ray tracing", "Custom access logging", "Access log destination ARN", "Log format"), "Stage variables", "Deployment history", "Canary".
- Delete stage: modal "Delete stage", "Are you sure you want to delete the stage **`<name>`**? Its invoke URL stops working. You can't undo this action." Flash "Successfully deleted stage `<name>`.", then "Select a stage".

#### Stage variables tab

- Table "Stage variables (n)" with "Name", "Value", description "Mapping templates and integration URIs read them as $stageVariables.<name>.", action "Manage variables". Empty: "No stage variables", "Add variables to pass stage-specific values to the integrations."
- "Manage variables" opens a form page (the console edits them in place): h1 "Manage stage variables", container "Stage variables" with Name and Value rows ("Add stage variable", "Remove"), "Cancel", primary "Save changes". Errors: "Enter a variable name.", "Variable names can contain only letters, numbers and underscores.", "The variable `<name>` is already defined.", "Enter a value.", "Values can contain only letters, numbers, spaces and the characters - . _ ~ : / ? # & = ,". Flash "Successfully updated the variables of stage `<name>`.", then the tab again.

#### Deployment history tab

- Table "Deployment history (n)", single selection, newest first: "Deployment date", "Status" ("Active" for this stage's deployment, "Canary" for its canary's), "Description", "Deployment ID", "Stages" (every stage serving it, a canary as "`<stage>` (canary)"). Actions: refresh, "Delete" (disabled for a deployment a stage serves: "A stage serves this deployment. Move the stage first."), "Change active deployment" (disabled for the active one).
- Change active deployment: modal "Change active deployment", "Stage **`<name>`** will serve deployment **`<id>` (`<description or date>`)**. Its invoke URL answers with that deployment at once." Primary "Change active deployment". Flash "Stage `<name>` now serves deployment `<id>`."
- Delete: modal "Delete deployment", "Are you sure you want to delete the deployment **...**? You can't roll a stage back to it afterwards." Flash "Successfully deleted deployment `<id>`."

#### Canary tab

- No canary: container "Canary" with "This stage has no canary. A canary sends a share of the stage's requests to a newer deployment, so you can try it before the whole stage serves it." and "Create canary".
- With a canary: container "Canary settings", actions "Delete canary", "Promote canary", "Deploy to canary", "Edit". Key-value pairs "Requests to the canary" (`<n>`%), "Requests to the stage" (the rest), "Canary deployment", then table "Stage variable overrides (n)" ("No overrides", "The canary uses the stage's own variables.").
- Create canary / Edit canary (form page): container "Canary settings" with "Requests to the canary" (number, "From 0 to 100. Decimals are allowed.", error "Enter a percentage from 0 to 100."), container "Stage variable overrides" with Name and Value rows ("Add override"). A new canary starts on the stage's current deployment (the header says so). Primary "Create canary" or "Save changes". Flash "Successfully created a canary for stage `<name>`." / "Successfully updated the canary of stage `<name>`."
- Deploy to canary: modal with "Deployment description - _optional_", primary "Deploy to canary". Flash "Successfully deployed to the canary of stage `<name>` (deployment `<id>`)."
- Promote canary: modal "Stage **`<name>`** will serve the canary's deployment to every request, its stage variables take the canary's overrides, and the canary is deleted." Flash "Successfully promoted the canary of stage `<name>`."
- Delete canary: "Are you sure you want to delete the canary of stage **`<name>`**? Every request goes to the stage's own deployment again." Flash "Successfully deleted the canary of stage `<name>`."

### Create stage (built without a capture)

- h1 "Create stage", container "Stage details": "Stage name" (placeholder "dev", "Letters, numbers, hyphens and underscores."), "Deployment" select ("`<date>` (`<id>`)" with the description below; the newest is chosen; empty "No deployments. Deploy the API to a new stage first."), "Stage description - _optional_". Errors "Enter a stage name.", "Stage names can contain only alphanumeric characters, hyphens and underscores.", "A stage named `<name>` already exists.", "Choose a deployment." Primary "Create stage". Flash "Successfully created stage `<name>`.", then the stage on Stages.

### Edit stage (built without a capture)

- h1 "Edit stage `<name>`". Containers: "Stage details" ("Stage description - _optional_", "Client certificate" select: "None", then each certificate by ID with its description, "The stage presents it to HTTP backends, which can check that calls come from API Gateway."); "Throttling" ("Limits that apply to every method of the stage.", toggle "Enable throttling", then "Rate" and "Burst", which start from the account's limits; errors "Enter a number of requests per second, 0 or more.", "Enter a whole number of requests, 0 or more."); "Logs and tracing" ("CloudWatch logs" select, checkboxes "Data tracing", "Detailed metrics", "X-Ray tracing", toggle "Custom access logging" with "Access log destination ARN" and "Log format", which starts with the console's JSON example). Primary "Save changes". Flash "Successfully updated stage `<name>`."
- Without a CloudWatch log role in Settings an info alert links to Settings, and turning on CloudWatch logs or data tracing is refused: "Set a CloudWatch Logs role in Settings to turn on CloudWatch logs." / "... to turn on data tracing." Access log errors: "Enter the ARN of a CloudWatch Logs log group or a Firehose stream.", "Enter a log format.", "The format must include $context.requestId or $context.extendedRequestId."
- Left out: cache settings and the web ACL.
- The stage details show "Client certificate" (link to the certificate, or "-").

### API settings (built without a capture)

- Inside the REST API header, with "API settings" active in the side nav. Browser title `API settings | <api id> | ...`.
- Container h2 "API details" with "Edit" (aria-label "Edit API settings"), 3 columns: "API name", "API ID", "Description", "API endpoint type", "IP address type", "Security policy", "API key source", "API status", "Created", "Default endpoint" (Active/Inactive), "Content encoding" ("Off" or "From `<n>` bytes"), "Binary media types" (comma-separated) ("-" for missing values).

### Edit API settings (built without a capture)

- Form page, side nav closed, crumbs ... > API settings > Edit API settings. h1 "Edit API settings".
- Container h2 "API details": the fields of Edit API (HTTP), then "API key source" select "Header" ("Callers send the key in X-API-Key.") / "Authorizer" ("A Lambda authorizer returns the key."), "Content encoding" toggle "Turn on" ("Compresses answers for callers that send Accept-Encoding.") with "Minimum body size" (bytes, 0 to 10485760).
- Container h2 "Binary media types" ("Bodies of these types pass through as binary data, for example image/png or _/_."): rows "Media type" (placeholder "image/png"), "Add binary media type", "Remove", empty "No binary media types".
- Errors as on Edit API, plus "Enter a whole number of bytes from 0 to 10485760.", "Enter a media type such as image/png.", "This media type is in the list already."
- Footer "Cancel", primary "Save changes". Only changed values are sent. Flash "Successfully updated the settings of `<name>`.", then API settings. The endpoint type and security policy stay as they are (the emulator refuses to change them).
- The Tags container (see "Tags").

## Settings (built without a capture)

- Breadcrumbs: API Gateway > Settings. h1 "Settings". Container h2 "Logging" ("API Gateway assumes this role to write the execution and access logs of REST API stages."), actions "Remove role" (when a role is set) and "Edit", key-value "CloudWatch log role ARN". Container h2 "Account throttling" (read-only): "Rate", "Burst".
- Edit settings: h1 "Edit settings", container "Logging", field "CloudWatch log role ARN" with the shared service role choice ("Create and use a new service role", default name `APIGatewayCloudWatchLogsRole_<4 characters>`, or "Use an existing service role", roles that trust apigateway.amazonaws.com first). A new role trusts API Gateway and may write CloudWatch logs; if API Gateway refuses it, Playground deletes it again. Primary "Save changes". Flash "Successfully updated the settings."
- Remove role: modal "Remove CloudWatch log role", "Stages can't turn on execution logs or data tracing until a role is set again. The role itself stays in IAM.", primary "Remove role". Flash "Successfully removed the CloudWatch log role."

## VPC links (built without a capture)

- Breadcrumbs: API Gateway > VPC links. h1 "VPC links", primary "Create VPC link".
- Table "VPC links for REST APIs (n)": "Name", "ID", "Status" (Available, Pending, Deleting, Failed, Inactive), "Target NLB", "Description". Table "VPC links for HTTP APIs (n)": "Name", "ID", "Status", "Subnets", "Security groups", "Created". Each has refresh, "Delete" and "Edit" for the selected link. While a link is pending the lists refresh every two seconds.
- Edit (convention): modal "Edit VPC link" with "Name" and, for REST links, "Description - _optional_"; buttons "Cancel", primary "Save changes". Flash "Successfully updated VPC link `<name>`."
- Delete: the shared typed-confirmation dialog with "Integrations that use the VPC link stop working."

### Create VPC link (built without a capture)

- Breadcrumbs: API Gateway > VPC links > Create VPC link. Side navigation closed. h1 "Create VPC link". Footer "Cancel", primary "Create VPC link".
- Container h2 "VPC link details": tiles "Choose a VPC link version": "VPC link for REST APIs" ("Reaches a network load balancer in your VPC.") and "VPC link for HTTP APIs" ("Reaches load balancers and Cloud Map services through subnets in your VPC."); "Name".
- REST: "Description - _optional_"; "Target NLB" select of the network load balancers (name, ARN as description; empty: "No network load balancers. Create one in EC2 first.").
- HTTP: "Subnets" multiselect (`<id> (<Name tag>)`, VPC and Availability Zone as description); "Security groups - _optional_" multiselect.
- Container h2 "Tags" with the shared tags editor.
- Errors (convention): "Enter a name.", "A VPC link named `<name>` already exists.", "Choose a network load balancer.", "Choose at least one subnet.", and the shared tag messages.
- Success: flash "Successfully created VPC link `<name>`.", then the list.

## Usage plans (built without a capture)

- Breadcrumbs: API Gateway > Usage plans. Full-page table "Usage plans (n)", description "A usage plan sets who can call which REST API stages, and how often: its API keys get the plan's throttling and quota on its stages." Columns "Name" (link), "ID", "Description", "Throttling" ("`<rate>` requests per second, burst `<burst>`"), "Quota" ("`<n>` requests per day|week|month"), "API stages" (count); "-" without a limit. Search "Find usage plans". Actions "Delete" (aria-label "Delete usage plan"), primary "Create usage plan".
- Delete: the shared typed-confirmation dialog with "Its API stages and API keys are removed from it, so the keys no longer reach those stages." Playground removes the stages first, because API Gateway refuses to delete a plan that has any.

### Create usage plan / Edit usage plan (built without a capture)

- Form pages, side nav closed. The console's three-step wizard (details, stages, keys) is one page; keys are added from the plan's page. h1 "Create usage plan" or "Edit usage plan `<name>`"; footer "Cancel", primary "Create usage plan" or "Save changes".
- Container h2 "Usage plan details": "Name", "Description - _optional_".
- Container h2 "Throttling" ("Limits each API key of the plan to a steady rate with short bursts. Callers over the limit get 429 Too Many Requests."): toggle "Enable throttling", then "Rate" ("Requests per second.") and "Burst" ("Requests.").
- Container h2 "Quota" ("Limits the requests of each API key in a day, week or month."): toggle "Enable quota", then "Requests" and "Period" select "Requests per day|week|month" (month by default).
- Create only: container h2 "API stages - _optional_" ("The REST API stages the plan's keys can call. You can add more later.") with rows "API" (REST APIs only) and "Stage" (disabled until an API is chosen, "No stages. Deploy the API first."), "Add API stage", "Remove". Container h2 "Tags".
- Errors: "Enter a name.", "Enter a rate above 0 and up to 10000 requests per second.", "Enter a whole number from 1 to 5000." (burst), "Enter a whole number from 1 to 2147483647." (quota), "Choose an API.", "Choose a stage.", "This API stage is in the list already.", and the shared tag messages.
- Flash "Successfully created usage plan `<name>`." (then the plan's page) or "Successfully updated usage plan `<name>`.".

### Usage plan details (built without a capture)

- h1 plan name, actions "Delete", "Edit". Container h2 "Usage plan details", 3 columns: "Name", "ID", "Description", "Throttling", "Quota".
- Tabs "API stages", "API keys", "Tags".
- API stages: table "API stages (n)": "API" (link to the API's stages), "API ID", "Stage"; "Remove" (aria-label "Remove API stage", dialog "Remove API stage": "Remove `<api>` (`<stage>`) from usage plan `<plan>`? The plan's API keys no longer reach this stage."), "Add API stage" (dialog with "API" and "Stage"; "The plan has this API stage already.").
- API keys: table "API keys (n)" ("Usage counts the requests of today (UTC) that reached the plan's stages."): "Name" (link), "API key ID", "Used today", "Remaining quota" ("-" without calls or a quota); "Remove" (aria-label "Remove API key"), "Add API key" (select of the keys not in the plan).

## API keys (built without a capture)

- Breadcrumbs: API Gateway > API keys. Full-page table "API keys (n)", description "Callers send an API key in the X-API-Key header to methods that require one. A key works only on the stages of its usage plans." Columns "Name" (link), "API key ID", "Status" (Enabled/Disabled), "Description", "Created". Actions "Delete" (aria-label "Delete API key"), "Import", primary "Create API key".
- Delete: the shared typed-confirmation dialog with "Callers that send the key are refused, and it leaves its usage plans."

### Create API key (built without a capture)

- h1 "Create API key". Container h2 "API key details": "Name", "Description - _optional_", radio "API key": "Auto generate" ("API Gateway generates a 40-character key.") / "Custom" ("Enter your own key."), then "Custom API key" ("20 to 128 printable characters, no spaces."). Container h2 "Tags". New keys are enabled.
- Errors: "Enter a name.", "Enter at least 20 characters.", "The API key can have up to 128 characters.", "Use printable characters without spaces." A value another key has already fails with the emulator's message.
- Flash "Successfully created API key `<name>`.", then the key's page.

### Import API keys (built without a capture)

- h1 "Import API keys". Container h2 "API keys" ("One key per row. The header row names the columns: name and key are required, description, enabled and usageplanIds are optional."): file input "Choose a CSV file", textarea "CSV", toggle "Fail on warnings". Footer primary "Import API keys".
- Errors "Enter the API keys as CSV.", "The file `<name>` could not be read." Flash "Successfully imported `<n>` API keys.", plus a warning flash "The keys were imported with warnings" when the emulator reports any; then the list.

### API key details (built without a capture)

- h1 key name, actions "Delete", "Edit". Container h2 "API key details", 3 columns: "Name", "API key ID", "Description", "Status", "API key" (hidden, with "Show"/"Hide"), "Created", "Last updated".
- Table "Usage plans (n)": "Name" (link), "ID", "Throttling", "Quota"; "Remove from usage plan", "Add to usage plan" (select of the other plans). Then "Tags" with "Manage tags".
- Edit (convention): modal "Edit API key" with "Name", "Description - _optional_" and "Status" toggle "Enabled" ("A disabled key is refused on every stage, but stays in its usage plans."); flash "Successfully updated API key `<name>`."

## Custom domain names (built without a capture)

- Breadcrumbs: API Gateway > Custom domain names. Full-page table "Custom domain names (n)", description "Serve API stages at your own domain name. The emulator serves each domain name at its own local address, with the domain's certificate." Columns "Domain name" (link), "Domain name ID" (private domain names), "API type" ("REST" or "HTTP"), "Endpoint type", "Status", "API Gateway domain name" (copyable). Actions "Delete" (aria-label "Delete domain name"; dialog adds "Its API mappings and access associations are deleted with it."; Playground deletes a private domain name's access associations first, because the emulator would keep listing them), primary "Add domain name".
- The emulator keeps REST and HTTP domain names apart (in AWS one domain name serves both), so Playground asks for the API type and addresses a domain name by type: `/apigateway/domain-names/<http|rest>/<name>`.

### Add domain name (built without a capture)

- Form page, side nav closed, crumbs ... > Custom domain names > Add domain name. h1 "Add domain name". Footer "Cancel", primary "Add domain name".
- Container "Domain name details": "API type" radio "REST API" ("Map stages of REST APIs.") / "HTTP API" ("Map stages of HTTP APIs."), description "In the emulator, REST APIs and HTTP APIs have separate domain names."; "Domain name" (placeholder "api.example.com", constraint "A lower-case name such as api.example.com. A wildcard first label (*.) is allowed."); REST only "API endpoint type" radio "Regional" ("Clients call the domain directly.") / "Private" ("Clients call the domain through a VPC endpoint the policy allows."); "Minimum TLS version" radio "TLS 1.2 (recommended)", REST also "TLS 1.0".
- Container "Certificate": "ACM certificate" select (domain name with the ARN; certificates that are not issued are disabled with their status, "API Gateway needs an issued certificate."), description "API Gateway serves the domain name with this certificate. The emulator never validates requested certificates, so import one into ACM."
- Regional only: container "Mutual TLS" with the toggle "Mutual TLS authentication" ("Callers must present a client certificate that a certificate authority in your truststore signed."). When on: "Truststore URI" ("An S3 object with the PEM certificates of the certificate authorities you trust.", placeholder "s3://bucket-name/truststore.pem"), "Truststore version - _optional_" ("The S3 object version. Leave it empty to use the latest version.") and "Ownership verification certificate" (the certificate select; "Proves that you own the domain name. API Gateway needs it for mutual TLS with an imported certificate."). Errors "Enter the S3 URI of the truststore.", "Enter an S3 URI such as s3://bucket-name/truststore.pem.", "Use at most 1024 characters.", "Choose an ownership verification certificate.".
- Private only: container "Resource policy" ("Which VPC endpoints can call the domain name. Associate the endpoints after adding it.") with a JSON editor, prefilled with a policy that allows `execute-api:Invoke` on `execute-api:/*` for every principal.
- Container "Tags".
- Errors: "Enter a domain name.", "Enter a lower-case domain name such as api.example.com.", "A domain name with this name already exists." (public domain names of the same type), "Choose an ACM certificate.", "Enter the policy as a JSON object.". Flash "Successfully added domain name `<name>`.", then its page.

### Domain name details (built without a capture)

- h1 the domain name, actions "Delete" and "Edit". Container "Domain name details" ("Clients reach the domain name at the API Gateway domain name, sending the domain name for TLS and trusting its certificate."): "Domain name", "Domain name ID" (private), "API type", "Endpoint type", "Status", "Minimum TLS version", "ACM certificate" (copyable ARN), "API Gateway domain name" (copyable host:port), "Hosted zone ID"; regional domain names also "Mutual TLS authentication" ("Active" or "Inactive") and, when active, "Truststore URI" (copyable), "Truststore version" and "Ownership verification certificate" (copyable ARN).
- "Edit" opens "Edit domain name": "ACM certificate", REST also "Minimum TLS version", regional domain names also the mutual TLS fields of the add page (turning the toggle off removes mutual TLS); "Save changes"; flash "Successfully updated domain name `<name>`.".
- Tabs "API mappings", "Resource policy" (private domain names), "Tags".
- Resource policy: the policy as JSON with "Copy", and "Edit" (aria-label "Edit resource policy"), which opens "Edit resource policy" with a JSON editor; error "Enter the policy as a JSON object."; "Save changes"; flash "Successfully updated the resource policy of `<name>`.".
- API mappings: table "API mappings (n)", description "Each mapping serves one API stage at a path of https://`<domain>`." Columns "Path" ("(none)" for the root), "API" (link to the API), "Stage". Actions "Delete", "Edit", primary "Add API mapping". The dialog "Add API mapping" / "Edit API mapping" has "API" (only APIs of the domain's type), "Stage" (disabled until an API is chosen), "Path - _optional_" ("Callers reach the stage at https://`<domain>`/<path>."; constraint for REST "One segment of letters, numbers and $-_.+!\*'(),. Leave empty for the root.", for HTTP "Letters, numbers and $-_.+!*'(), with / between segments. Leave empty for the root."). Errors "Choose an API.", "Choose a stage.", "Another API mapping uses this path.". Flash "Successfully added the API mapping `<path>`." / "Successfully updated the API mapping `<path>`.".

## Domain name access associations (built without a capture)

- Breadcrumbs: API Gateway > Domain name access associations. Full-page table "Domain name access associations (n)", description "A private custom domain name answers only calls through the VPC endpoints associated with it." Columns "Domain name" (link to the private domain name), "Domain name ID", "Source type" ("VPC endpoint"), "Source" (the endpoint ID). Actions "Delete" (aria-label "Delete domain name access association"; dialog adds "The VPC endpoint can no longer call the domain name."; flash "Access association `<endpoint id>` was deleted."), primary "Create association".
- "Create association" opens "Create domain name access association": "Private custom domain name" (private REST domain names, with their ID), "VPC endpoint" ("Interface endpoints of execute-api. Create one in VPC > Endpoints."; the account's endpoints of `com.amazonaws.<region>.execute-api`). Errors "Choose a private domain name.", "Choose a VPC endpoint.". Flash "Successfully associated VPC endpoint `<id>`.".
- Rejecting an association is for the owner of a domain name shared from another account, so it is left out.

## AgentCore targets (built without a capture)

AgentCore gateway targets whose tools are the methods of a REST API stage. Side nav "AgentCore targets" after "VPC links", in the service nav and the per-API navs.

- **List** (`/apigateway/agentcore-targets`): full-page table "AgentCore targets", description "AgentCore gateways offer the methods of these REST API stages to agents as MCP tools.", single selection, "Find AgentCore targets". Columns Target name | Gateway (link to the gateway in Bedrock AgentCore) | REST API (ID, link to Resources) | Stage | Tool filters ("GET, POST /pets; GET /pets/*") | Status ("Ready" success, "Creating", "Updating", "Synchronizing", "Deleting" in progress, "Failed", "Update unsuccessful", "Synchronize unsuccessful" error). Actions "Delete", primary "Create target". Empty "No AgentCore targets", "Add a REST API stage to an AgentCore gateway." Delete: "Delete target", extra text "The gateway stops offering the stage's tools. The REST API is not changed."; flash "Target `<name>` was deleted."
- **Create AgentCore target** (`/apigateway/agentcore-targets/create`, side nav closed, crumbs AgentCore targets > Create AgentCore target). h1 "Create AgentCore target", description "An AgentCore gateway offers the stage's methods to agents as MCP tools."; footer "Cancel", primary "Create target". Without gateways an info alert "No AgentCore gateways", "Create a gateway in Bedrock AgentCore first." (link).
  - Container "Target details": "Gateway" (select, placeholder "Choose a gateway", option description the gateway ID), "Target name" (placeholder "pets-tools", constraint "Letters and numbers, with single hyphens between them."), "Description - optional".
  - Container "REST API stage" ("The gateway calls the stage with its own role."): "API" and "Stage", the selects of usage plans.
  - Container "Tool filters" ("Each filter offers the methods of matching paths as tools. A path ending in /* matches everything under it."): rows "Path" (placeholder "/pets/*", default "/") and "Methods" (multiselect GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS; default GET), "Add tool filter", "Remove".
  - Errors "Choose a gateway.", "Enter a target name.", "Use letters and numbers, with single hyphens between them.", "The gateway already has a target `<name>`.", "Choose a REST API.", "Choose a stage.", "Add at least one tool filter.", "Enter a path that starts with /, such as /pets or /pets/*.", "Choose at least one method.". Flash "Successfully created target `<name>`."; then the list.
- Not built: tool overrides (custom tool names and descriptions) and editing a target.

## Client certificates (built without a capture)

- Breadcrumbs: API Gateway > Client certificates. Full-page table "Client certificates (n)", description "A REST API stage presents its client certificate to HTTP backends, which can check with the certificate's public key that calls come from API Gateway." Columns "Certificate ID" (link), "Description", "Created", "Expires"; newest first. Actions "Delete" (aria-label "Delete client certificate"), primary "Generate certificate".
- Generate (convention): modal "Generate certificate" with "Description - _optional_"; flash "Successfully generated client certificate `<id>`.", then its page.
- Delete: the shared typed-confirmation dialog with "API Gateway refuses to delete a certificate that a stage still uses."; the refusal names the stage.
- Details: h1 certificate ID, actions "Delete", "Edit" (modal "Edit certificate" with the description; flash "Successfully updated client certificate `<id>`."). Container "Certificate details": "Certificate ID", "Description", "Created", "Expires". Container "PEM-encoded certificate" ("Backends trust this public certificate to check the calls of the stages that use it.") with "Copy". Then "Tags".

## Left out of Playground

- HTTP API: the IntegrationLatency graph, stage variables, payload format and timeout settings, creating route settings for a route that has none (the console sends users to the CLI too).
- Custom domain names: routing rules (the emulator stores them but calls ignore them), and edge-optimized endpoints (they get a CloudFront name that cannot be called).
- REST API: changing the endpoint type or security policy, stage cache settings, per-method throttling inside a usage plan and extending a key's quota.
- WebSocket APIs: models, templates, stage settings and metrics.

## Emulator behaviour (probed 2026-11-14)

Checked against the running emulator with the SDK; Playground is built around these.

- **Release 1.0.1111 (probed 2026-12-08):** CreateApi now reports `ApiEndpoint` as `https://127.0.0.1:9300/_aws/execute-api/<id>`, a port from the emulator's listener range (`EMULATOR_LISTENER_PORT_RANGE`), which only a container that publishes that range can reach. The main endpoint still serves `/_aws/execute-api`, so Playground keeps building invoke URLs on it. HTTP API GetTags, TagResource and UntagResource work on `arn:aws:apigateway:us-east-1::/apis/<id>` (tags given to CreateApi come back from GetApi too; empty values are kept), and ExportApi answers OpenAPI 3.0.1 JSON; both were stubs before. A missing HTTP API answers NotFoundException "Resource was not found" (404). REST APIs: GetTags, TagResource and UntagResource work on `arn:aws:apigateway:us-east-1::/restapis/<id>`, tags given to CreateRestApi come back, and GetRestApi includes them; a missing REST API answers NotFoundException "Invalid API identifier specified 000000000000:<id>" (404).
- **Where deployed APIs answer:** `https://127.0.0.1:9297/_aws/execute-api/<api id>[/<stage>]/<path>`, on the emulator's own port and TLS certificate (the emulator CA), so it works from the host machine. Release 1.0.364 gave an HTTP API the `ApiEndpoint` `https://127.0.0.1:9297/_aws/execute-api/<id>`; release 1.0.385 reports `https://<id>.execute-api.us-east-1.amazonaws.com`, which does not resolve locally, while the `/_aws/execute-api/` path still answers. Playground therefore builds the endpoint and invoke URLs from the emulator endpoint and ignores `ApiEndpoint` (WebSocket APIs keep theirs). The `$default` stage answers at the endpoint and a named stage under `/<stage>`. REST APIs have no endpoint field; their stages answer at the same base plus `/<id>/<stage>`. Host-header routing (`<id>.execute-api.us-east-1.amazonaws.com`) does not work: the certificate only covers localhost and 127.0.0.1. Requests with an `Origin` header are served (unlike the AWS APIs). Verified with real calls in `apigateway.live.test.ts` and the smoke script.
- **Lambda permission:** a Lambda integration answers 500 ("Internal Server Error" for HTTP APIs, "Internal server error" for REST) until the function has a resource-based permission for `apigateway.amazonaws.com`. The `AWS:SourceArn` condition is evaluated: a permission for another API does not help. Playground adds one statement per API and function (`StatementId` `playground-apigateway-<api id>`, source `arn:aws:execute-api:<region>:<account>:<api id>/*`) with its own Lambda client; an existing statement (409 ResourceConflictException) is treated as granted. REST TestInvokeMethod logs "Execution failed due to configuration error: Invalid permissions on Lambda function" without it.
- **HTTP APIs:** `CreateApi` returns the endpoint and `IpAddressType`. Lambda integrations need `PayloadFormatVersion` (400 "PayloadFormatVersion is a required parameter for integration") and an ARN (400 "Invalid ARN specified in the request"); their `IntegrationMethod` becomes POST. HTTP integration URLs are not validated. `CreateRoute` accepts invalid keys such as "GET hello" (Playground validates them); duplicates answer 409 "Route with key GET /hello already exists for this API". `UpdateRoute` refuses an empty `Target` (400 "Unexpected or malformed target"), so detaching means deleting and creating the route again. `DeleteIntegration` of an integration in use answers 409 "Cannot delete Integration because it is referenced by the following Routes with Ids: [...]". Stage names are checked (400 "stage names can only contain alphanumeric characters, hyphens and underscores, or be the reserved name $default"); a duplicate stage answers 409.
- **Auto-deploy:** every change to an auto-deploy stage's API creates a new deployment at once (`AutoDeployed: true`), and new routes answer immediately. A stage without auto-deploy answers 403 "Forbidden" until its first deployment and serves its deployed snapshot afterwards; `CreateDeployment` with `StageName` deploys it. Event `rawPath` for a named stage includes the stage ("/dev/hello"), as in AWS.
- **Catch-all route:** a `$default` route without an integration catches every unmatched request and answers 500, not 404.
- **Not implemented (501) up to release 1.0.553:** `GetTags`, `ExportApi` (HTTP APIs); both work since 1.0.1111. Not used: the other stubs in the support table (2 of 103 HTTP API operations at 1.0.1111).
- **WebSocket APIs:** `CreateApi` with `WEBSOCKET` gives the API its own listener, `wss://127.0.0.1:<port>` from the emulator's listener range, which the Compose file publishes; clients connect to `<endpoint>/<stage>` with the emulator CA. The main endpoint's `/_aws/execute-api/<id>/<stage>` does not complete a handshake, and a handshake with an `Origin` header answers 403, so a web page cannot connect. Mock integrations answer from the `$default` integration response template when the route has a `$default` route response; a route without one answers nothing; a message that matches no route and no `$default` route gets `{"message":"Forbidden"}`. Lambda proxy integrations need the same invoke permission as HTTP APIs; the event has `requestContext.routeKey` and the message as `body`. A stage without auto-deploy refuses the handshake until its first deployment, and `CreateDeployment` fails while a route has no target (400 "A route target (typically an Integration) must be defined for route ..."). `UpdateApi` with an empty `Description` clears it.
- **WebSocket $connect:** a `$connect` route with a mock integration answers every handshake with 500 "Internal server error", with or without an integration response, so Playground offers only Lambda and HTTP integrations there. A Lambda `$connect` that returns status 200 upgrades the connection. Lambda REQUEST authorizers on `$connect` work: a handshake without the identity source answers 401, a Deny policy 403, an Allow policy passes on to the integration. `UpdateRoute` with an `AuthorizerId` of `""` and `AuthorizationType` `NONE` removes the authorizer. Other routes refuse an authorizer (400).
- **REST APIs:** `CreateRestApi` defaults to `securityPolicy` TLS_1_0, `apiStatus` AVAILABLE and `apiKeySource` HEADER; a Private API without an IP address type gets dualstack. `GetResources` with `embed: ["methods"]` returns methods and their integrations in one call. TestInvokeMethod works for Lambda proxy and Mock methods and returns status, body, headers, a full execution log and latency; an ANY method must be tested with httpMethod "ANY"; a method without an integration answers 400 "No integration defined for method". `CreateDeployment` with an existing stage name moves that stage to the new deployment and does not refuse methods without an integration (AWS does). `DeleteResource` also deletes the child resources. Duplicate resource names and methods answer 409 ConflictException. REST `GetTags` works.
- **Missing resources:** unknown API, route and stage IDs answer 404 NotFoundException ("Invalid API identifier specified 000000000000:<id>"), including on delete.

Probed on 2026-11-15 against release 1.0.385 (commit `813af480`):

- **CORS:** `UpdateApi` replaces the whole `CorsConfiguration` (sending only `MaxAge` drops the origins). `AllowCredentials` with origin `*` answers 400 "allow-credentials is not supported if 'allow-origin' is \*"; an unknown method answers 400 "Method FOO is not supported"; `MaxAge` is not range-checked (-5 and 99999 are stored). `DeleteCorsConfiguration` works and succeeds again when there is none. A deployed API adds `access-control-allow-origin`, `-expose-headers` and `-allow-credentials` to answers for an allowed `Origin` and nothing for another origin. Unlike the 1.0.364 source, 1.0.385 answers a preflight `OPTIONS` itself, without an OPTIONS route: 204 with the allow-origin, -methods, -headers, -max-age and -credentials headers.
- **Reimport:** JSON only; YAML and invalid JSON answer 400 "Unable to build importer with provided input. Unable to determine OAS version". Swagger 2.0 JSON is accepted. Routes and integrations are replaced with new IDs, the name comes from `info.title`, `Version` from `info.version`, and the description and CORS configuration are cleared; the API ID, stages and tags stay, and auto-deploy stages get a new deployment. The answer lists `Warnings` ("No integration defined for route 'POST /plain'", "Unsupported method 'trace' for path '/w'", skipped integrations); `FailOnWarnings` turns them into 400 "Warnings found during import: ...". The Lambda permission Playground added keeps working, because the API ID does not change.
- **Stage settings:** `GetStage` and `GetStages` return `DefaultRouteSettings` (a new stage has `{ DetailedMetricsEnabled: false }`) and `RouteSettings`. `UpdateStage` keeps the fields it is not sent (an auto-deploy-only update keeps every setting), but replaces `DefaultRouteSettings` as a whole and the `RouteSettings` map as a whole (sending one route drops the others). Playground reads the stage and sends the merged settings. Route keys are not checked against the routes. Negative and fractional limits are stored (Playground refuses them). `DeleteRouteSettings` on a key without settings answers 404 "The settings for the Route with key 'GET /zzz' does not exist"; on an unknown stage 404 "Invalid stage identifier specified".
- **Throttling:** enforced with 429 answers; an open emulator bug answers 429 at very low limits, so tests use high limits and never assert a 429.
- **Account:** REST `GetAccount` answers burst limit 5000 and rate limit 10000.
- **Export:** `ExportApi` answers 501 "operation ExportApi is scaffolded but not implemented in this emulator".
- **HTTP integrations (`HTTP_PROXY`):** a route answers 307 with `Location` set to the integration URL instead of proxying the request. This happens for a reachable URL (the emulator's own `/_aws/health`) and for an unreachable one, where AWS would answer 5xx. Lambda integrations proxy normally.
- **CloudWatch metrics (lead's probe):** HTTP APIs publish `AWS/ApiGateway` Count, 4xx, 5xx (as 0), Latency and DataProcessed by `ApiId` and by `ApiId,Stage` almost at once; IntegrationLatency is not published. Whether "Detailed route metrics" adds per-route metrics is not probed. The Metrics page shows the settings only.

Probed for method editing (REST):

- **PutIntegration** replaces the integration and drops its integration responses; Playground saves them first and puts them back. `UpdateIntegration` cannot change `/type`, so a changed integration type is sent as a new PutIntegration.
- **Responses:** PutMethodResponse on an existing status code answers 409 ConflictException; PutIntegrationResponse overwrites. UpdateMethodResponse and UpdateIntegrationResponse take patch operations on `/responseParameters/<name>`, `/responseModels/<type>`, `/responseTemplates/<type>`, `/selectionPattern` and `/contentHandling` (`~1` stands for a `/` in a key).
- **Method request:** UpdateMethod adds and removes `/authorizationScopes` one value at a time. Switching to NONE keeps the scopes, so Playground removes them. An empty value clears `/requestValidatorId`, `/authorizerId` and `/operationName`. An unknown model answers 400, and CUSTOM without an authorizer answers 400.
- **Deployed behaviour:** mapping templates are applied (a Mock template's `statusCode` picks the integration response). A required query string missing from a call to a method with a parameters validator answers 400. AWS_IAM methods answer 403 "Missing Authentication Token" to an unsigned call. A VPC link integration answers 500 because the emulator's load balancer has no target.
- **Authorizers:** a Lambda authorizer needs the invoke permission like an integration. A REQUEST authorizer with no identity source and caching on answers 400; a TTL above 3600 answers 400. Duplicate authorizer names are accepted. UpdateAuthorizer adds and removes `/providerARNs` one value at a time. TestInvokeAuthorizer reports `clientStatus` 0 when the authorizer allowed the call (the client would get 200). A deployed method answers 401 without the token, 403 for a Deny policy and 200 for Allow. Deleting an authorizer that a method uses answers 409.
- **Models:** a duplicate name answers 409 and an invalid schema 400. UpdateModel changes only `/description` and `/schema`. Every new API has the models Empty and Error. Deleting a model that a method uses answers 409. A method with a body validator answers 400 to a body that does not match the model.
- **CORS:** gateway responses take PutGatewayResponse with `responseParameters`; a deployed Mock OPTIONS method answers the preflight with the mapped headers.
- **Stages (REST):** UpdateStage takes `/variables/<name>`, `/description`, `/tracingEnabled`, `/deploymentId` (rollback), `/*/*/logging/loglevel`, `/*/*/logging/dataTrace`, `/*/*/metrics/enabled`, `/*/*/throttling/rateLimit` and `/burstLimit` (-1 turns throttling off; decimals are kept), `/accessLogSettings/destinationArn` and `/format` (remove `/accessLogSettings` turns it off) and `/canarySettings/...`. An empty stage variable value answers 400. The first `*/*` setting copies the account limits. Turning on logging or data tracing answers 400 "CloudWatch Logs role ARN must be set in account settings to enable logging" until the account has one; setting the level to OFF works without. An access log format without `$context.requestId` or `$context.extendedRequestId` answers 400. A duplicate stage answers 409. Deleting a deployment that a stage serves answers 400 "Active stages pointing to this deployment must be moved or deleted". Patching `/canarySettings` on a stage without a canary creates one on the stage's current deployment; CreateDeployment with `canarySettings` deploys into it. A deployed stage sends the canary's share of calls to the canary deployment with its variable overrides. Promoting is `replace /deploymentId` plus `remove /canarySettings`.
- **Account:** UpdateAccount changes only `/cloudwatchRoleArn`; the role must exist and trust apigateway.amazonaws.com (400 "The role ARN does not have required permissions configured" otherwise), and an empty value removes it. With a role and CloudWatch logs on, execution logs reach the log group `API-Gateway-Execution-Logs_<api id>/<stage>`, which turning logging on creates. REST access logs are not written (HTTP API access logs are).
- **HTTP API authorizers:** a JWT authorizer needs `JwtConfiguration` and an identity source; CreateAuthorizer checks the issuer's discovery endpoint, which works for the emulator's own Cognito user pools and fails for others (400 "Issuer must have a valid discovery endpoint"). A deployed route answers 401 without a token, 403 for a token without the route's scope and passes an access token of the pool's app client. Lambda REQUEST authorizers (payload 2.0, simple responses) answer 401 without the identity source, 403 when the function says no, and pass the function's context to the integration; they need the invoke permission. A TTL above 0 without an identity source answers 400. Duplicate names are accepted. UpdateAuthorizer can change the type but keeps the old type's fields. JWT routes need a JWT authorizer (400 "Setting the authorization type to JWT requires a valid JWT authorizer"). UpdateRoute to NONE keeps `AuthorizerId` and the scopes unless they are sent empty. AWS_IAM routes answer 403 to unsigned calls. Deleting an authorizer that a route uses answers 409.
- **API settings:** HTTP UpdateApi changes the name (an empty one answers 400), description (empty removes it), IP address type and `DisableExecuteApiEndpoint`; with it on, calls answer 404. REST UpdateRestApi takes `/name`, `/description`, `/apiKeySource`, `/minimumCompressionSize` (empty turns it off; deployed stages then gzip larger answers), `/binaryMediaTypes/<type>` (add and remove, `~1` for "/"), `/disableExecuteApiEndpoint` (deployed stages then answer 403), `/endpointConfiguration/ipAddressType` and `/policy`; changing `/endpointConfiguration/types/...` answers 400 and `/securityPolicy` TLS_1_2 answers 400 "Specified security policy is not supported".
- **Export (HTTP):** ExportApi answers OpenAPI 3.0.1 as JSON or YAML, with or without extensions, for the latest changes or a stage (an unknown stage answers 404).
- **Usage plans and API keys:** a method with "API key required" answers 403 without a key, 200 with a key of a plan that has the stage, and 429 "Limit Exceeded" over the plan's quota; GetUsage reports `[used, remaining]` per key and day. CreateUsagePlan refuses a stage that does not exist (404), DeleteUsagePlan refuses a plan with stages (400), and adding a key twice answers 409. Patching only the rate of a throttle sets the burst to 0, so both go together; a quota without a period is accepted. Plan and key names can repeat; key values are 20 to 128 characters, unique (409), and cannot be changed. Deleting a key removes it from its plans.
- **Custom domain names:** REST (`CreateDomainName`) and HTTP (v2 `CreateDomainName`) domain names are separate: each API answers 404 for the other's domain names and mappings. REST needs an ISSUED certificate; v2 accepts any. `RequestCertificate` never validates (it ends FAILED), while `ImportCertificate` is ISSUED at once. Each domain name gets its own TLS listener `127.0.0.1:<port>` from the emulator's listener range, reported as the regional or API Gateway domain name, serving the domain's certificate; a call with the domain name as SNI reaches the mapped stage, and a path no mapping covers answers 403. REST base paths are one segment ("(none)" for the root, `UpdateBasePathMapping` patches `/stage`, `/basePath`, `/restapiId`); v2 mapping keys may have several segments. A private REST domain name has an ID, is addressed by name and ID, and needs a policy. Deleting a REST API that a base path mapping uses answers 400; deleting a domain name deletes its mappings. Right after a domain name is deleted ACM still reports its certificate in use for a moment. Routing rules (`CreateRoutingRule`) are accepted; mutual TLS asks for an ownership verification certificate.
- **Mutual TLS (custom domain names):** REST `CreateDomainName` takes `mutualTlsAuthentication` (truststore URI and version) with or without `ownershipVerificationCertificateArn`; v2 refuses mutual TLS with an imported certificate unless the configuration has `OwnershipVerificationCertificateArn` (400 "Missing ownershipVerificationCertificate"), also on every later `UpdateDomainName`. The domain's listener then asks every caller for a client certificate: without one the TLS handshake fails (alert "certificate required"), with one that a certificate in the truststore signed the call reaches the stage, and with any certificate it answers 403 when the truststore object is missing. The truststore is not checked when the domain name is saved and no truststore warnings are reported. REST `UpdateDomainName` patches `/mutualTlsAuthentication/truststoreUri` (an empty value turns mutual TLS off but keeps the version), `/mutualTlsAuthentication/truststoreVersion` and `/ownershipVerificationCertificateArn`; v2 takes `MutualTlsAuthentication` with an empty truststore URI to turn it off. A bucket named like the first label of a custom domain name makes calls to that domain answer 500 "AmbiguousService". REST `UpdateDomainName` replaces the policy of a private domain name with `/policy`; it also accepts text that is not JSON and an empty value.
- **Routing rules and edge-optimized domain names:** `CreateRoutingRule`, `ListRoutingRules`, `PutRoutingRule` and `DeleteRoutingRule` work on REST domain names with the routing modes `ROUTING_RULE_THEN_BASE_PATH_MAPPING` and `ROUTING_RULE_ONLY`, but calls ignore the rules: header and base path conditions never pick their API, even with `ROUTING_RULE_ONLY`. An edge-optimized REST domain name is created PENDING with a `cloudfront.net` distribution name and no local listener, so it cannot be called.
- **Domain name access associations:** `CreateDomainNameAccessAssociation` takes any VPC endpoint ID that exists (an unknown one answers 400 "is not a valid VPC endpoint id"), also a gateway endpoint of another service; a second association of the same pair answers 400 "already exists". Listing with `resourceOwner: SELF` returns them; `RejectDomainNameAccessAssociation` answers 400 in a single account. Deleting the private domain name leaves its associations listed. Private domain names get no local address, so they cannot be called.
- **Import and clone:** `ImportRestApi` reads OpenAPI 2 and 3 as JSON or YAML, takes the endpoint type from `parameters.endpointConfigurationTypes` and returns `warnings` (with `failOnWarnings` it answers 400 "Warnings found during import"); a definition without `info.title` answers 400. v2 `ImportApi` reads JSON only (YAML: 400 "Unable to determine OAS version"), creates a route per operation and warns for each route without an integration. `CreateRestApi` with `cloneFrom` copies resources and methods but no stages; an API created without an endpoint type is edge-optimized.
- **AgentCore targets:** `CreateGatewayTarget` takes `mcp.apiGateway` (REST API ID, stage, tool filters) with the `GATEWAY_IAM_ROLE` credential provider; the target is CREATING, then READY within a second or two. `ListGatewayTargets` reports `targetType` API_GATEWAY but no configuration, so each target is read with `GetGatewayTarget`. Deleting a target is asynchronous (it stays listed as DELETING briefly).
- **Client certificates:** GenerateClientCertificate returns a PEM certificate valid for one year; UpdateClientCertificate changes only the description (empty removes it). A stage takes a certificate ID through `/clientCertificateId` (an unknown ID answers 400, an empty value removes it), and deleting a certificate a stage uses answers 400 "Cannot delete client certificate. Certificate ID '`<id>`', is referenced in stage `<stage>`."
- **Metrics (HTTP):** Count, 4xx, 5xx, Latency and DataProcessed arrive by ApiId and by ApiId and Stage within seconds, but only for calls that reach a route: a call to a stage without a matching route adds nothing.
- **HTTP API access logs:** UpdateStage `AccessLogSettings` needs an existing log group (404 "Cannot enable logging. LogDestination: <name> does not exist") and a format with `$context.requestId` or `$context.extendedRequestId` (400; an empty format is refused too). `DeleteAccessLogSettings` turns them off. Calls to the stage write one line each to the group.
- **VPC links:** CreateVpcLink (REST) takes one network load balancer ARN and the link becomes AVAILABLE shortly after; the HTTP API CreateVpcLink takes subnets and security groups. Rename works on both, and REST links take a new description. Nothing answers behind the load balancer, so calls through a VPC link integration answer 500.
