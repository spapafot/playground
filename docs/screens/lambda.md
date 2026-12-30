# Lambda screen specs

Extracted on 2026-11-14 from saved console pages of 2026-11-14 (a first set 01-17 and a later set 01-15, which wins where the two overlap) and two other saved pages, "Event Functions | Lambda" and "<function> | Event Functions | Lambda" (list and Code tab with the Function overview expanded). Labels are verbatim from the real console. This file replaces re-reading the captures. Text marked "(convention)" was not in the captures and comes from console conventions or the Lambda API, so it is not verbatim.

Not captured (build from console conventions): the functions list Actions menu items and empty state; the Runtime option list; the "Use a blueprint" and "Container image" create flows; what each Custom settings toggle reveals when switched on (Function URL, VPC, Tags, KMS, Code signing, Durable execution, EC2 capacity provider, Tenant isolation mode); the role list of the custom execution role panel and its "Create new role" flow; any default code template (the captured functions hold the user's own code); the Code source "Update" and "Open in Visual Studio Code" menus, the "Download" menu, an undeployed-changes state and a failed test; the Test tab Template options and the delete-event dialog; Edit runtime settings and Edit runtime management configuration; the Triggers Edit and Delete dialogs; "View role document"; a resource-based policy with statements and the Add permissions page; the Function URL empty state and its Create/Edit page; Throttle; a version or alias with data, alias detail and the alias weight field; the Monitor "Filter metrics by" options and the "View CloudWatch logs" dropdown items.

Built in Playground without a capture (from console conventions): the several-functions variant of the Delete function dialog (`Delete <n> functions` with the names listed), Edit runtime settings (Runtime, Handler), the Edit trigger modal (Activate trigger, Batch size, Batch window, Maximum concurrency) and the Delete trigger confirmation, the Function URL empty state and "Configure Function URL" page (Auth type, Invoke mode), the resource-based policy statements table with Delete, "View policy document" and "Edit", the "Add permissions" and "Edit permissions" pages, Delete version and Delete alias confirmations, alias detail and Edit alias pages, the alias "Weight" field, the delete-test-event dialog, the "Executing function: queued" alert for asynchronous tests, and every success flash except `The test event "<name>" was successfully saved.` and `Successfully created the function <name>. ...`.

Playground deviations, on purpose: the Functions list and the other tables use a text filter with the property-filter placeholder; the Custom execution role panel is a container under Custom settings instead of a side split panel (pages cannot open split panels); the Code source is the Cloudscape code editor with a file list, Deploy/Test buttons, a deployed/undeployed status and an "Execution results" output instead of the embedded VS Code; private saved test events live in the browser's localStorage per function, at most 10 (shareable ones in EventBridge Schemas, as in the console); the Monitor tab is built from Cloudscape containers instead of the embedded CloudWatch dashboard: "Filter metrics by", "View CloudWatch logs", a "CloudWatch metrics" container with nine metric widgets read from CloudWatch, and the three log tables read from the function's log group (see "Monitor tab"); the version page (`/lambda/functions/<name>/versions/<n>`) reuses the function page with the Code (read-only), Test, Monitor and Configuration tabs; its Configuration shows the version's frozen settings read-only (General configuration, Environment variables, VPC, Monitoring and operations tools, File systems, with no Edit buttons and no Edit on the execution role) and the settings a version keeps of its own, which can change: Triggers, Permissions (its resource-based policy), Destinations and Asynchronous invocation (without the dead-letter queue, which is frozen). Its Function overview diagram shows the version's triggers and destinations. The forms for those (Add trigger, Edit trigger, Add permissions, Edit permissions, Add destination, Edit asynchronous configuration) carry `?qualifier=<n>`, add a "Version <n>" breadcrumb before their own, and go back to the version page. Add trigger of a version leads through the function and the version, unlike the function's own "Lambda > Add triggers". Their success flashes name the version as `<name>:<n>`.

Capture limitations, not features: every admin page shows a green flash `The test event "<event name>" was successfully saved.` left over from saving a test event (the flash itself is real and worth building after Save). The view-only captures 03, 04, 08, 09, 10 and 12 show red "Access denied to lambda:<Action>" alerts with a "Copy" button and "Diagnose with AWS assistant"; none of that is built. The Monitor tab embeds a CloudWatch dashboard in an iframe that only renders when extracted on its own.

## Shared chrome

- The console now calls functions "Event Functions" (list title, side nav, breadcrumbs, browser titles, the Create button and the create page h1). Detail pages keep "function" in their own texts ("Delete function", "Function overview", "Function ARN").
- Breadcrumb root "Lambda", then "Event Functions", then `<function name>`, then the sub-page. Every crumb but the last is a link. Exception: Add trigger shows "Lambda > Add triggers" (plural, no function crumb).
- Browser titles:
  - `Event Functions | Lambda`
  - `Create function | Event Functions | Lambda`
  - `<function name> | Event Functions | Lambda` (every tab of the detail page)
  - `Edit basic settings | <function name> | Event Functions | Lambda`
  - `Edit environment variables | <function name> | Event Functions | Lambda`
  - `Add destination | <function name> | Event Functions | Lambda`
  - `Create alias | <function name> | Event Functions | Lambda`
  - `Lambda | <region>` (Add trigger)
- Console routes (hash): `#/functions`, `#/create/function?intent=authorFromScratch`, `#/functions/<name>?tab=code|testing|monitoring|configure|aliases|versions`, plus `&subtab=general|triggers|permissions|destinations|url|envVars|tags|vpc|rdsDatabases|monitoringTools|concurrency|asyncInvoke|codeSigning|fileSystems|stateMachines` on Configuration (nav order), `#/functions/<name>/edit/basic-settings`, `#/functions/<name>/edit/environment-variables`, `#/functions/<name>/create/alias`, `#/functions/<name>/create/destination`, `#/add/relation?type=trigger&targetType=aws/lambda&target=<function arn>`.
- Console side nav, verbatim: title "Lambda", "Dashboard", "Applications", divider, "Event Functions", "Web Functions" + badge "New", expandable section "Event Function resources" (expanded) with "Capacity providers", "Code signing configurations", "Event source mappings", "Layers", "Replicas", divider, expandable "MicroVMs" (expanded) with "MicroVM Images" + badge "New", "MicroVMs", divider, "Network connectors", divider, "Documentation" (external), "Serverless workshops" (external), expandable "Related AWS resources" (expanded) with "Step Functions state machines", divider, a search icon item "Search functions by name".
- Playground side nav (suggested): title "Lambda", "Event Functions" only. Active on every function page.
- The side nav is open on the list and closed (toggle only) on the create page, the detail page, edit pages and Add trigger.
- Relative times ("1 week ago", "3 minutes ago") are popover triggers with a dotted underline; the popover holds the absolute time (convention).
- Tables with a "Last fetched <date>, <time> GMT+2" text, a refresh icon button (aria-label "Refresh") and, after refresh, a live-region text "Refresh complete".
- Optional fields render as "Label - _optional_". "Info" is an info-variant link. External links carry the new-tab icon (aria-label "Opens in a new tab").
- Detail pages have no primary button except "Test" on the Test tab; header and container actions are all normal buttons.

## Applications (built without a capture)

- Route `/lambda/applications`. h1 "Applications (n)" + Info, "The CloudFormation stacks that hold a Lambda function.", refresh and "Create stack" (the create page of CloudFormation).
- Columns: "Name" (opens the tab "Resources" of the stack), "Description", "Status", "Last modified". Search over the name, the description and the status.
- Empty: "No applications", "There are no applications to display.", with "Create stack".
- An application is each stack with a function (`AWS::Lambda::Function`) that exists, nested stacks included. A SAM template gives such resources too. A stack that is being created shows up as soon as its function is there.
- Left out: the page of one application with its "Monitoring" tab, and "Create application". The page of the stack takes its place.

## Functions list

- Breadcrumbs: Lambda > Event Functions.
- Full-page table. Header h1 "Event Functions" with counter "(15)", no Info. Description under the header: "Functions table allows you to query function details. Use Ctrl + K to start a in-console resource search."
- Header right, in order: "Last fetched <date>" text, refresh icon button, "Actions" dropdown (disabled without a selection), primary "Create Event Function".
- Actions items (convention, not captured): "View details", "Test", "Delete".
- Property filter, placeholder "Search by attributes or search by keyword". Pagination, preferences cog.
- Multi-selection (checkboxes, "Select all items"; each row's checkbox aria-label is the function name).
- Columns in order, all sortable, no default sort (rows in API order): Function name | Description | Package type | Runtime | Type | Last modified.
  - Function name: link to the detail page.
  - Description: "-" when empty.
  - Package type: "Zip" or "Image".
  - Runtime: display name such as "Python 3.13", "-" for images.
  - Type: "Standard".
  - Last modified: relative time popover.
- Empty state (convention): bold "No functions", "You do not have any functions.", normal button "Create function".

## Create function

- Breadcrumbs: Lambda > Event Functions > Create function. Browser title says "Create function"; the h1 says "Create Event Function" + Info.
- Description under the h1: "Choose one of the following options to create your function."
- Tiles, 3 columns (radio group, aria-label is that description, name `intent`):
  - "Author from scratch" (selected) [authorFromScratch] - "Start with a simple Hello World example."
  - "Use a blueprint" [blueprint] - "Build a Lambda application from sample code and configuration presets for common use cases."
  - "Container image" [authorFromImage] - "Select a container image to deploy for your function."
- Playground offers "Author from scratch" and "Use a blueprint" (the emulator rejects images).
- "Use a blueprint" (built without a capture): "Basic information" starts with the select "Blueprint name", an info alert that names the trigger the sample is written for, and the read-only "Lambda function code" for the chosen runtime. The seven blueprints are Playground's own code, in Node.js and Python. A new execution role also gets what the sample calls.
- Footer below the containers: link button "Cancel", primary "Create Event Function". In the admin capture it is disabled while "Custom execution role" is on and no role is chosen; in the view-only capture (toggle off, empty name) it is enabled, so validation runs on click.

### Container "Basic information"

| Field         | Info | Description                                                                                                                     | Control and default                                              | Constraint                                                                                                                                                                |
| ------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Function name | no   | "Enter a name that describes the purpose of your function."                                                                     | Input, empty, placeholder "myFunctionName" (name `functionName`) | "Function name must be 1 to 64 characters, must be unique to the Region, and can’t include spaces. Valid characters are a-z, A-Z, 0-9, hyphens (-), and underscores (_)." |
| Runtime       | yes  | "Choose the language to use to write your function. Note that the console code editor supports only Node.js, Python, and Ruby." | Select, default "Node.js 26.x", refresh icon button to its right | -                                                                                                                                                                         |

- Then h4 "Permissions" and the text: "By default, Lambda will create an execution role with permissions to upload logs to Amazon CloudWatch Logs. To use a different role, choose Custom execution role under Additional settings." ("Custom execution" and "Additional settings" are bold.)
- Runtime options (convention): Node.js and Python versions only in Playground (Wave 3 decision). Default handler (convention): `index.handler` for Node.js, `lambda_function.lambda_handler` for Python.
- Default code (convention, the console's hello-world templates, not in the captures). Node.js `index.mjs`:

```js
export const handler = async (event) => {
  // TODO implement
  const response = {
    statusCode: 200,
    body: JSON.stringify('Hello from Lambda!'),
  };
  return response;
};
```

- Python `lambda_function.py`:

```python
import json

def lambda_handler(event, context):
    # TODO implement
    return {
        'statusCode': 200,
        'body': json.dumps('Hello from Lambda!')
    }
```

### Container "Custom settings" (+ Info)

- Each setting is a bordered card in a 2-column grid: bold label, grey description under it, a toggle at the top right (the control is a checkbox styled as a toggle; its aria-label is the label). All off by default. A crossed-wrench icon before the label (aria-label "Cannot add or remove after creation") marks settings fixed at creation.
- Top cards: "Durable execution" (icon) - "Build resilient, stateful applications with automatic failure recovery." / "EC2 capacity provider" (icon) - "Run Lambda on your preferred EC2 instance types instead of Lambda's serverless compute (default)."
- Expandable "Additional settings" (collapsed on load), description "Customize your function architecture, execution role, HTTP(S) endpoints, tenant isolation mode, VPC, code signing, KMS key, and tags." Inside, three h3 groups, each + Info:
  - "General": "ARM64 architecture" - "Use ARM64 instead of x86_64 (default)." / "Custom execution role" - "Use custom execution role instead of new role with basic Lambda permissions (default)."
  - "Networking": "Function URL" - "Assign HTTP(S) endpoints." / "Tenant isolation mode" (icon) - "Guarantee separate execution environments for each tenant invoking the function." / "VPC" - "Connect to a VPC to securely access private resources."
  - "Security & governance": "Code signing" - "Ensure only trusted code is deployed." / "Encryption with AWS KMS" - "Use your own KMS key to encrypt deployment package." / "Tags" - "Organize your function using labels."
- Footer row inside the container, separated by a divider: icon + "Settings marked with this icon cannot be added or removed after the function is created. All other settings can be changed later."
- Playground: each toggle adds a container with its fields below "Custom settings" (built without a capture).
  - "Durable execution": "Execution timeout (minutes)", "Retention period (days)". Python runtimes only, because the emulator's Node.js runtimes lack the durable execution SDK. The starter code uses the SDK.
  - "EC2 capacity provider": a select of the capacity providers with the function's architecture. The function gets 2048 MB, the least that such a function can have.
  - "Function URL": "Auth type" and "Invoke mode", as on "Configure Function URL", and the check box "Configure cross-origin resource sharing (CORS)" without its fields: "By default, all origins and methods are allowed. You can change the CORS settings after the function is created."
  - "VPC", "Code signing", "Encryption with AWS KMS" and "Tags": the fields of their Configuration pages. A new execution role gets the VPC permissions before the function is created.
  - "Tenant isolation mode" has no fields. It cannot go with a function URL, and a VPC cannot go with a capacity provider: the toggle is disabled and says why.
- A function with tenant isolation has a required "Tenant ID" on the Test tab. A function on a capacity provider can be tested in a published version only.

### Split panel "Configure custom execution role"

- Opens on the right side of the page (side split panel, resizable, preferences cog, close X) when "Custom execution role" is switched on.
- h2 "Configure custom execution role", description "Choose an existing execution role or create a new one."
- h4 "Execution role", description "To access other AWS services and resources your function needs an IAM role. Choose a role with the right permissions for your function."
- Select, placeholder "Choose an existing role"; refresh icon button (aria-label "Refresh roles"); normal button "Create new role".
- Footer, right-aligned: link button "Cancel", primary "Save".
- Playground: options from `request('/iam/roles')`, free-text ARN fallback (Wave 3 rule). With the toggle off, create a role with the `lambda.amazonaws.com` trust policy and logs permissions (the console's default role is named `<function name>-role-<random>`, for example `my-function-role-abc123`).

## Function detail

- Breadcrumbs: Lambda > Event Functions > `<function name>`.
- Header h1 = function name, no Info. Actions, in order, all normal: "Throttle", "Copy ARN" (copy icon), "Actions" (dropdown).

### Function overview

- Container-variant expandable section, header h2 "Function overview" + Info. Expanded on a first visit (demo capture); the admin captures show it collapsed, so the console remembers the state (convention).
- Header actions: "Export to Infrastructure Composer", "Download" (dropdown, items not captured). "Download" is missing for image functions and in the first capture set.
- Body: two areas side by side, about 2/3 and 1/3.
  - Left: segmented control "Diagram" (selected) / "Template" at the top left. The diagram: a centred box with the Lambda icon and the function name (h3), and, when the function has layers, a row under a divider with a stack icon, "Layers" and "(1)" right-aligned. Trigger boxes sit in a left column (service icon, service name as h3, count such as "SQS" "(2)"; the box is a link), with a normal button "Add trigger" (plus icon) under them, linking to Add trigger. Destination boxes sit in a right column with "Add destination" (plus icon) under them.
  - Right: one-column key-value pairs: "Function ARN" (copy icon before the value, aria-label "Copy ARN"), "Description" ("-" when empty), "Last modified" (relative time popover), "Function URL" (external link, only when a URL exists).
- "Template" shows the function's SAM template. Playground generates it from the configuration and names the execution role instead of copying its policies.
- Playground's "Download" items (built without a capture): "Download function code .zip", "Download AWS SAM file", "Download both".

### Tabs

Tabs in order: Code, Test, Monitor, Configuration, Aliases, Versions. The selected tab is in the URL (`tab=code|testing|monitoring|configure|aliases|versions`). A durable function gets a last tab, "Durable executions" (`tab=durableExecutions`, built without a capture, see "Durable executions tab").

## Code tab

Containers in order: Code source, Code properties, Runtime settings, Layers.

### Code source (+ Info)

- Header actions: split button "Open in Visual Studio Code" (external icon, then a dropdown arrow), dropdown "Update" (items not captured; convention: upload a .zip file or from Amazon S3).
- Body: a full-width embedded VS Code (iframe title "AWS Lambda code editor based on Code-OSS (VS Code open source)"), about 690 px tall, flush with the container edges. Its parts:
  - Title bar: back and forward arrows, a centred command box with a search icon and the function name.
  - Activity bar (far left, icons): "Application Menu", "Explorer", "Search", "Run and Debug", "Extensions", "Lambda"; "Manage" (gear) at the bottom.
  - Side bar (about 190 px):
    - "EXPLORER" header with "..." ("Views and More Actions..."). Folder section titled with the function name in capitals; hover toolbar "New File...", "New Folder...", "Refresh Explorer", "Collapse Folders in Explorer", "Deploy Function Code (Ctrl+Shift+U)". File tree with file-type icons; folders have chevrons.
    - "DEPLOY" section, description "✓ Current" (deployed state), then two full-width blue buttons "Deploy (Ctrl+Shift+U)" and "Test (Ctrl+Shift+I)".
    - "TEST EVENTS [SELECTED: <EVENT NAME>]" or "TEST EVENTS [NONE SELECTED]": tree items "+ Create new test event", then "Private saved events" (lock icon, expandable) with the saved event names.
    - "ENVIRONMENT VARIABLES" (collapsed section).
  - Editor area: tab strip (file tabs with a language icon and close X; a preview tab is in italics), a breadcrumb row with the file name, the editor with line numbers and a monospace font. With no file open: a large watermark logo and the shortcut list "Show All Commands Ctrl + Shift + P", "Go to File Ctrl + P", "Find in Files Ctrl + Shift + F", "Toggle Full Screen F11", "Show Settings Ctrl + ,".
  - "Create new test event" opens an editor tab of that name holding a test event form (see "Test event form inside the editor" below).
  - Bottom panel: tabs "PROBLEMS", "OUTPUT" (active after Test), "CODE REFERENCE LOG", "TERMINAL"; on the right an output channel select showing "Execution Results" (other options: Amazon Q Logs, JSON Language Server, Extension Host (Worker), Notebook, Settings Sync, Tasks, Terminal, Window), "Clear Output", "Turn Auto Scrolling On", "Maximize Panel Size", "Hide Panel".
  - Status bar: left "✓ Lambda Deployed", "⊗ 0 ⚠ 0", "Amazon Q"; right "Ln 1, Col 1", "Spaces: 4", "UTF-8", "LF", the language ("Python"), "Layout: US", "Lambda", notifications bell.
  - Toast (bottom right, info icon) after saving an event: "Test event is saved successfully."
- Playground: the Cloudscape code editor instead of VS Code, with the left file list, the "Deploy" and "Test" buttons with their texts, the deployed/undeployed hint, and an "Execution results" output area under the editor. The Explorer header has "New File...", "Rename file" and "Delete file" buttons for the open file; the changes reach the package with the next deploy. "Update" opens "Upload a .zip file" or "Upload a file from Amazon S3", each with the warning "When you upload a new .zip file package, it overwrites the existing code." A failed save keeps the dialog open with the file or URI and an error alert "Failed to update the function <name>" in it; a successful one closes it with the page flash "Successfully updated the function <name>."

### Execution results (OUTPUT channel "Execution Results")

Monospace, read-only, in this order (blank lines as shown). Captured from a Python function:

```text
Status: Succeeded
Test Event Name: <event name>

Response:
{
  "statusCode": 200,
  "body": "\"Hello from Lambda!\""
}

The area below shows the last 4 KB of the execution log.

Function Logs:
START RequestId: <request id> Version: $LATEST
<log lines>
END RequestId: <request id>
REPORT RequestId: <request id>	Duration: 3.09 ms	Billed Duration: 1509 ms	Memory Size: 1024 MB	Max Memory Used: 99 MB	Init Duration: 1505.88 ms

Request ID: <request id>
```

- The response body here is a placeholder; the captured one was the user's own. The REPORT fields are tab-separated. "Init Duration" appears on cold starts only (convention). A failed run shows `Status: Failed` and the error JSON as the response (convention).

### Test event form inside the editor

- h2 "Test event", buttons "Save", "Test". Text: "To invoke your function without saving an event, configure the JSON event, then choose Test."
- "Invocation type": radios "Synchronous" (selected, [RequestResponse]) - "Executes the Lambda function and blocks until receiving the function's response, with a maximum timeout of 15 minutes." / "Asynchronous" [Event] - "Enqueues the Lambda function for execution and returns immediately with a request ID."
- "Event name": input, placeholder "MyEventName", constraint "Maximum of 25 characters consisting of letters, numbers, dots, hyphens and underscores."
- "Event sharing settings": "Private" (selected) - "This event is only available in the Lambda console and to the event creator." / "Shareable" - "This event is available to IAM users within the same account who have permissions."
- "Template - optional" select; expandable "Generate with Amazon Q"; h2 "Event JSON" + "Format JSON"; code editor. The Test tab below is the fuller version of the same form.

### Code properties (+ Info)

- No actions. Key-value pairs, 3 columns with vertical dividers: column 1 "Package size" ("38.2 MB") and "Last modified" (relative); column 2 "SHA256 hash" (copy icon, aria-label "Copy SHA-256 hash"); column 3 "Code storage mode" ("Copy (default)") and "S3 location" (external link to the code snapshot).

### Runtime settings (+ Info)

- Actions: "Edit", "Edit runtime management configuration".
- Key-value pairs, 3 columns: "Runtime" ("Python 3.13"), "Handler" + Info, "Architecture" + Info ("arm64" / "x86_64").
- Expandable "Runtime management configuration" (expanded in the capture): "Runtime version ARN" + Info (copy icon), "Update runtime version" + Info ("Auto"). "Edit runtime management configuration" opens a form with the radios "Auto", "Function update" and "Manual"; "Manual" asks for the "Runtime version ARN" (built without a capture).
- "Edit" opens "Edit runtime settings" (convention): Runtime select, Handler input, Architecture radios.

### Layers (+ Info)

- Table container, header "Layers" with counter "(1)". Right: "Last fetched", refresh icon, "Edit". Property filter "Search by attributes or search by keyword", pagination, preferences. No selection.
- Columns: Merge order | Name | Layer version | Compatible runtimes | Compatible architectures | Version ARN. The buttons "Edit" and "Add a layer" open the pages under "Layers pages".

## Test tab

- No outer container header; one Container "Test event" + Info.
- Header actions, in order. New event: "CloudWatch Logs Live Tail", "Save", primary "Test". Saved event selected: "Delete", "CloudWatch Logs Live Tail", "Save", primary "Test".
- Description: new event "To invoke your function without saving an event, configure the JSON event, then choose Test."; saved event "To invoke your function without saving an event, modify the event, then choose Test. Lambda uses the modified event to invoke your function, but does not overwrite the original event until you choose Save."
- Fields in order:
  - "Test event action": Tiles, 2 columns, no descriptions. "Create new event" [create] / "Edit saved event" [edit]. "Edit saved event" is disabled when no event is saved.
  - "Invocation type": radio group. "Synchronous" (selected) [RequestResponse] - "Executes the Lambda function and blocks until receiving the function's response, with a maximum timeout of 15 minutes. Returns function output or error details directly to the calling application." / "Asynchronous" [Event] - "Enqueues the Lambda function for execution and returns immediately with a request ID. Function processes independently, with results optionally sent to a configured destination like SQS, SNS, or EventBridge."
  - "Event name". Create: input, placeholder "MyEventName", constraint "Maximum of 25 characters consisting of letters, numbers, dots, hyphens and underscores." Edit: a Select of the saved events plus a refresh icon button.
  - "Event sharing settings" (create only): radio group. "Private" (selected) [private] - "This event is only available in the Lambda console and to the event creator. You can configure a total of 10." + "Learn more" / "Shareable" [shareable] - "This event is available to IAM users within the same account who have permissions to access and use shareable events." + "Learn more".
  - Playground (built without a capture for these parts): a shareable event is stored as the console stores it, as an example in the EventBridge Schemas registry `lambda-testevent-schemas`, schema `_<function name>-schema` (OpenAPI 3); the schema goes with the last shareable event. The "Event name" Select of "Edit saved event" groups its options under "Private saved events" and "Shareable saved events". A small note under the radios says that Playground keeps private events in this browser and shareable ones in EventBridge Schemas. The Code tab lists shareable events as "<name> (shareable)". A warning alert "Shareable test events couldn't be loaded" appears when the registry cannot be read.
  - "Template - optional" (create only): Select, default "Hello World", refresh icon button.
  - Expandable "Generate with AWS assistant" (collapsed): "Prompt" textarea, description "Describe the test event you want to generate and AI will create a JSON payload for you.", placeholder "e.g., An API Gateway POST request with a JSON body containing a user signup", buttons "Restore Original" (disabled), "Generate". Left out.
  - Inner container h2 "Event JSON" with "Format JSON" on the right, then a code editor (line numbers, folding, status bar "1:1" and "JSON", "Editor has no errors and no warnings.", settings cog). Default "Hello World" event, 2-space indent:

```json
{
  "key1": "value1",
  "key2": "value2",
  "key3": "value3"
}
```

- After Save: page flash (success) `The test event "<event name>" was successfully saved.`, the action switches to "Edit saved event" and the sharing choice goes back to "Private" for the next new event.
- A new event can't take the name of a saved event, private or shareable: the name field shows "An event with this name already exists." (built without a capture).

### CloudWatch Logs Live Tail (built without a capture)

- "CloudWatch Logs Live Tail" opens the shell's split panel at the bottom, header "CloudWatch Logs Live Tail", and starts a session at once.
- Panel content: "Filter pattern - optional" (input, placeholder "e.g. ERROR", description "Only log events that match the pattern are shown. A new session starts with it.") with "Apply filter"; a status line, in progress "Live Tail session started for <log group>. New events appear every 2 seconds." or stopped "Live Tail session stopped."; then an embedded table "Live Tail events" with Timestamp, Log stream and Message (monospace, wrapped), oldest first, the newest 1000 kept. Table header buttons: "Stop" (or primary "Start", which begins a new session from now) and "Clear". Empty: "Waiting for log events. Invoke the function to see its logs here." / "No log events. Start a session to see new log events."
- Events come from `GET /api/lambda/functions/<name>/log-events?startTime=&filterPattern=` (FilterLogEvents on the function's log group), polled every 2 seconds from the newest timestamp seen, with event IDs keeping each event to one row.

### Execution result alert

- Shown above the "Test event" container after Test. Success alert: `Executing function: succeeded (logs)`, where "logs" is an external link to the function's log stream. Failure (convention): red alert `Executing function: failed (logs)`.
- Inside the alert, expandable "Details" (collapsed by default) with:
  - h3 "Response" + "Format JSON", then a read-only code view of the response.
  - h3 "Summary", key-value pairs in 2 columns: "Code SHA-256", "Execution time" (relative), "Function version" ("$LATEST"), "Request ID", "Duration" ("3.09 ms"), "Billed duration" ("1509 ms"), "Resources configured" ("1024 MB"), "Max memory used" ("99 MB"), "Init duration" ("1505.88 ms").
  - h3 "Log output", text "The area below shows the last 4 KB of the execution log. Click here to view the corresponding CloudWatch log group." ("Click here" is an external link), then a read-only text area with the log tail (START, log lines, END, REPORT).

## Monitor tab

- Header h2 "Monitor" + Info, no sub-tabs. Right side: label "Filter metrics by" + Select "Function", then split button "View CloudWatch logs" (external icon) with a dropdown arrow (aria-label "View additional options").
- Body: an embedded CloudWatch dashboard (iframe "CloudWatch Dashboard"). Toolbar: toggle "Alarm recommendations" + info icon, link "Investigate with AI - new", date range segments "1h", "3h" (selected), "12h", "1d", "3d", "1w", "Custom" (calendar icon), Select "UTC timezone", refresh split button, "Explore related", "⋮".
- Text widget "CloudWatch metrics": "Lambda sends runtime metrics for your functions to Amazon CloudWatch. The metrics shown are an aggregate view of all function runtime activity. To view metrics for the unqualified or $LATEST resource, choose Filter metrics by. To view metrics for a specific function version or alias, choose Aliases or Versions, select the alias or version, and then choose Monitor."
- Metric widgets, 3 per row, each with title, unit line, info icon and "⋮"; legend under the line chart; empty widgets show a box "No data available." / "Try adjusting the dashboard time range.":

| Widget                       | Unit         | Legend                                                                        |
| ---------------------------- | ------------ | ----------------------------------------------------------------------------- |
| Invocations                  | Count        | Invocations [sum: 1]                                                          |
| Duration                     | Milliseconds | Minimum [3.09], Average [3.09], Maximum [3.09]                                |
| Error count and success rate | Count        | Errors [max: 0], Success rate [min: 100%]                                     |
| Throttles                    | Count        | Throttles [max: 0]                                                            |
| Total concurrent executions  | Count        | Concurrent executions [max: 1]                                                |
| Recursive invocations        | Count        | Dropped [sum: --]                                                             |
| Async event age              | Milliseconds | Minimum [--], Average [--], Maximum [--]                                      |
| Async events                 | Count        | Received [sum: --], Dropped [sum: --]                                         |
| Async delivery failures      | Count        | Destination delivery failures [sum: --], Dead letter queue failures [sum: --] |
| Iterator age                 | Milliseconds | Maximum [--]                                                                  |

- Text widget "CloudWatch Logs": "Lambda logs all requests handled by your function and automatically stores logs generated by your code through Amazon CloudWatch Logs. To validate your code, instrument it with custom logging statements. The following tables list the most recent and most expensive function invocations across all function activity. To view logs for a specific function version or alias, visit the Monitor section at that level."
- Log table widgets, full width, monospace cells, "#" column with a row expander:
  - "Recent invocations": # | Timestamp | RequestId | LogStream | DurationInMS | BilledDurationInMS | MemorySetInMB | MemoryUsedInMB. Timestamp as `2026-11-14T14:50:46.953Z`; LogStream is a link, `2026/11/14/[$LATEST]<32 hex>`; numbers as `3.09`, `1509.0`, `1024.0`, `99.0`.
  - "Most expensive invocations in GB-seconds (memory assigned * billed duration)": # | Timestamp | RequestId | LogStream | BilledDurationInMS | MemorySetInMB | BilledDurationInGBSeconds (`1509`, `1024`, `1.509`).
  - "Failed invocations (execution errors, runtime exceptions, timeouts)": empty, "No data found." / "Try adjusting the dashboard time range or log query."
- Then text widget "AWS X-Ray" ("CloudWatch integrates with AWS X-Ray to provide an end-to-end view of your application. ...") and an empty trace widget. Left out.
- Axis details, from the decoded dashboard: each widget's unit is the y axis title ("Count", "Milliseconds"); "Error count and success rate" has a second y axis on the right titled "%" (0 to 100); x ticks every 30 minutes on 3h.

### Playground Monitor tab

- Header h2 "Monitor" + Info, actions: Select with inline label "Filter metrics by" (built without a capture of its options: "Function" - "All versions and aliases", selected; "Unqualified" - "Invocations without a version or alias") and "View CloudWatch logs" (normal button, opens the Logs page of `/aws/lambda/<function name>`). "Unqualified" adds the `Resource` dimension with the function name (`&resource=<name>` on the metrics route). The console's third option, "$LATEST", is left out: the emulator records an invocation of `$LATEST` under the unqualified resource.
- Container "CloudWatch metrics", description: the first two sentences of the console's text widget ("Lambda sends runtime metrics for your functions to Amazon CloudWatch. The metrics shown are an aggregate view of all function runtime activity."). Header actions: the "1h 3h 12h 1d 3d 1w" range control (3h selected, as in the console) and a refresh icon button ("Refresh metrics").
- Nine widgets, 3 per row, each an h3 title over a `MetricChart` with the unit as y axis title and the console's legend summaries: Invocations, Duration, Error count and success rate, Throttles, Total concurrent executions, Async event age, Async events, Async delivery failures, Iterator age. Data comes from `GET /api/lambda/functions/<name>/metrics?startTime=&endTime=&period=[&resource=]` (epoch ms, period from `metricTimeWindow()`), which reads AWS/Lambda Invocations (Sum), Duration (Minimum, Average, Maximum), Errors (Sum), Throttles (Sum), ConcurrentExecutions (Maximum), AsyncEventAge (Minimum, Average, Maximum), AsyncEventsReceived and AsyncEventsDropped (Sum), DestinationDeliveryFailures and DeadLetterErrors (Sum) and IteratorAge (Maximum) for the `FunctionName` dimension. Legends: `Invocations [sum: n]`, `Minimum [x]` (lowest minimum), `Average [x]` (mean of the averages), `Maximum [x]` (highest maximum), `Errors [max: n]`, `Success rate [min: n%]`, `Throttles [max: n]`, `Concurrent executions [max: n]`, `Received [sum: n]`, `Dropped [sum: n]`, `Destination delivery failures [sum: n]`, `Dead letter queue failures [sum: n]`. The console keeps legends on empty widgets ("Invocations [sum: --]", "Success rate [min: --%]"); `MetricChart` shows only the empty state there, so Playground shows no legend without data.
- Container "CloudWatch Logs" with the console's text (without its last sentence) and three tables. In each, LogStream links to the stream's page in CloudWatch Logs. So that the tables fit a 1440 px window, Timestamp, RequestId and LogStream break over two lines at one place only, when their column is too narrow: before the time, after the third hyphen of the request ID, and after the version of the stream (`2026/11/14/[$LATEST]`):
  - "Recent invocations" (refresh icon button "Refresh invocations"), from the reports of both log formats: the REPORT lines of the Text format and the `platform.report` records of the JSON format.
  - "Most expensive invocations in GB-seconds (memory assigned * billed duration)" and "Failed invocations (execution errors, runtime exceptions, timeouts)", each with a refresh icon button, for the time range of the metrics. They come from Logs Insights queries: `GET /api/lambda/functions/<name>/expensive-invocations?startTime=&endTime=` reads the reports of both log formats (`@billedDuration` and `@memorySize` of the REPORT lines, `record.metrics.billedDurationMs` and `record.metrics.memorySizeMB` of the JSON records), keeps the newest 1000 and ranks them by GB-seconds (billed seconds * memory in MB / 1024); `.../failed-invocations` finds the runtime error lines (`"errorType"`) , the REPORT lines with `Status: error` or `Status: timeout` and the JSON records with `"status":"timeout"`, one row per request ID (columns # | Timestamp | RequestId | LogStream | Message). Each shows the console's empty state "No data found." / "Try adjusting the dashboard time range or log query." and at most 10 rows.
- Deviations:
  - Success rate is computed in the web per period as `100 - 100 * errors / max(errors, invocations)`, like the console's metric math. Cloudscape charts have one y axis, so the success rate (%) shares the Count axis with Errors instead of using a right-hand "%" axis.
  - The emulator records Errors and Throttles only when they happen, while AWS records 0 for every period with invocations. Playground fills in 0 at every period that has invocations, so the graphs and legends match the console ("Errors [max: 0]", "Throttles [max: 0]").
  - Widget "Metric Information" icons and "⋮" menus, the dashboard toolbar ("Alarm recommendations", "Investigate with AI", "Custom" range, "UTC timezone" select, "Explore related") are left out. Charts use UTC ticks, the console's default.
  - The "Failed invocations" table shows the failure's log line instead of the console's columns, which are built without a capture of a failure.
  - On a version page (built without a capture) there is no "Filter metrics by": the graphs read the `Resource` dimension `<name>:<version>` (invocations of the version itself), the metrics description ends "The metrics shown are for invocations of this version.", and the three log tables keep the log streams named `[<version>]`, which an alias of the version writes to as well (`?version=<n>` on the invocations, expensive-invocations and failed-invocations routes; Logs Insights `filter @logStream like /\[<n>\]/`).
  - Left out: Recursive invocations (the emulator does not detect recursive loops, so it never records dropped invocations) and AWS X-Ray.

## Configuration tab

- Two columns: a left vertical nav (about 230 px) titled h3 "Configuration", and the selected section's container(s) on the right. The active item is blue with a blue bar on its left.
- Nav items in order: General configuration, Triggers, Permissions, Destinations, Function URL, Environment variables, Tags, VPC, RDS databases, Monitoring and operations tools, Concurrency and recursion detection, Asynchronous invocation, Code signing, File systems, State machines. (The first capture set lost Environment variables, VPC, RDS databases, Concurrency and recursion detection and Asynchronous invocation because GetFunctionConfiguration was denied.)

### State machines (built without a capture)

- Container h2 "State machines" + Info, "The Step Functions state machines whose definition calls this function.", with refresh and "Create state machine" (the create page of Step Functions).
- Table: "Name" (link to Step Functions), "Type", "Creation date", "Status". Empty: "No state machines", "No state machine calls this function."
- A state machine counts when one of its tasks names the function, also with a version or an alias and inside of a Parallel or Map state. A name that is only known at run time does not count.
- A state machine whose definition is encrypted with a KMS key that is disabled or deleted can't be checked. A warning above the table, "Not every state machine could be checked", names it.

### General configuration

- Container h2 "General configuration" + Info, action "Edit" (opens Edit basic settings).
- Key-value pairs, 3 columns with dividers, row by row: "Description" ("-" when empty), "Memory" ("1024 MB"), "Ephemeral storage" ("512 MB"), "Timeout" ("5 mins", popover trigger), "SnapStart" + Info ("None").
- Timeout for other values (convention): "<m> min <s> sec" as in the classic console; the capture only shows whole minutes.

### Edit basic settings

- Breadcrumbs: Lambda > Event Functions > `<function name>` > Edit basic settings. h1 "Edit basic settings". Footer under the container: link button "Cancel", primary "Save".
- One Container "Basic settings" + Info. Fields in order:

| Field                  | Info | Description                                                                                                                                                                                                                                                                        | Control and default                                                       | Constraint                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Description - optional | no   | -                                                                                                                                                                                                                                                                                  | Input, empty, no placeholder (name `description`)                         | -                                                                                                                                                                                                                                                                                                                |
| Memory                 | yes  | "Your function is allocated CPU proportional to the memory configured."                                                                                                                                                                                                            | Number input, 1024, static "MB" to the right                              | "Set memory to between 128 MB and 10 GB"                                                                                                                                                                                                                                                                         |
| Ephemeral storage      | yes  | "You can configure up to 10 GB of ephemeral storage (/tmp) for your function." + "View pricing" (external)                                                                                                                                                                         | Number input, 512, "MB"                                                   | "Set ephemeral storage (/tmp) to between 512 MB and 10 GB."                                                                                                                                                                                                                                                      |
| SnapStart              | yes  | "Reduce startup time by having Lambda cache a snapshot of your function after the function has initialized. To evaluate whether your function code is resilient to snapshot operations, review the SnapStart compatibility considerations." + "View pricing" (both links external) | Radio: "None" (selected) [None], "Published versions" [PublishedVersions] | "SnapStart is supported for container image functions and .zip file archive functions with runtimes: .NET 10 (C#/F#/PowerShell), .NET 8 (C#/F#/PowerShell), Java 11, Java 11 on Amazon Linux 2023, Java 17, Java 17 on Amazon Linux 2023, Java 21, Java 25, Python 3.12, Python 3.13, Python 3.14, Python 3.15." |
| Timeout                | no   | -                                                                                                                                                                                                                                                                                  | Two small number inputs side by side: 5 + "mins", 0 + "secs"              | - (convention: API range 1 s to 15 min)                                                                                                                                                                                                                                                                          |

- Then, in the same container, h4 "Execution role" with the description "To access other AWS services and resources your function needs an IAM role. Choose a role with the right permissions for your function."; a Select showing the current role name; refresh icon button (aria-label "Refresh roles"); normal button "Create new role"; under it two links on separate lines: "Edit role" and "View role details in IAM" (external).
- There is no "Use an existing role / Create a new role" radio any more; the role is a Select.
- Playground shows SnapStart for Python 3.12 and later only, and links "View role details in IAM" to its own IAM role page.

### Environment variables

- Table container, header h2 "Environment variables" with counter "(16)", no Info. Right: "Last fetched", refresh icon, "Edit". Description: "The environment variables below are encrypted at rest with the default Lambda service key."
- Property filter "Search by attributes or search by keyword", pagination, preferences. No selection.
- Columns: Key | Value, both sortable, no default sort. Values in plain text (not masked).
- Empty state (convention): "No environment variables" / "No environment variables associated with this function." / "Edit environment variables".

### Edit environment variables

- Breadcrumbs: Lambda > Event Functions > `<function name>` > Edit environment variables. h1 "Edit environment variables". Footer: link button "Cancel", primary "Save".
- Container h2 "Environment variables", description "You can define environment variables as key-value pairs that are accessible from your function code. These are useful to store configuration settings without the need to change function code." + "Learn more" (external).
- AttributeEditor: labels "Key" and "Value" above the first row only; inputs without placeholders (names `environmentVariables.<n>.key` / `.value`); a normal "Remove" button per row. Add button "Add environment variable". No limit text.
- Expandable "Encryption configuration" (collapsed), separated by a divider:
  - "Encryption in transit" + Info: checkbox "Enable helpers for encryption in transit", unchecked.
  - "AWS KMS key to encrypt at rest", description "Choose an AWS KMS key to encrypt the environment variables at rest, or simply let Lambda manage the encryption." Radio: "(default) aws/lambda" (selected) [default], "Use a customer managed key" [customer], which shows the shared KMS key field.

### Permissions

- Container 1, header h2 "Execution role", no Info, actions: refresh icon, "View role document", "Edit" (links to Edit basic settings). Key-value: "Role name" = role name as an external link to the IAM role.
- Same container, below a divider: h2 "Resource summary", description "To view the resources and actions that your function has permission to access, choose a service." A Select whose selected option shows a service icon, "Amazon CloudWatch Logs" and tags "3 actions", "1 resource". Then tabs "By action", "By resource" (selected). Table: Resource | Actions; row "All resources" (bold) with one line per action: "Allow: logs:CreateLogGroup", "Allow: logs:CreateLogStream", "Allow: logs:PutLogEvents". Info alert: "Lambda obtained this information from the following policy statements:" with bullet "Managed policy AWSLambdaBasicExecutionRole, statement 0".
- Container 2, header h2 "Resource-based policy statements" + Info. Actions: refresh icon, "Delete" (disabled), "Copy policy" (copy icon, disabled), "Edit". Description: "Resource-based policies grant other AWS accounts and services permissions to access your Lambda resources."
- Empty policy: bold "This Lambda function's policy is empty." then an info alert "Switch to simple policy editor" (bold title) - "Add permissions to your function individually instead of creating a full JSON policy. Adding permissions individually gives you less flexibility to define the resources that can access your function. Learn more." with a normal button "Add individual permissions" on the alert's right.
- With statements (convention): a table Statement ID | Principal | Principal account/organization | Conditions | Action, from `GetPolicy`.
- Playground (built without a capture): single selection; actions in order refresh icon, "Delete", "Copy policy" (copy-to-clipboard button, "Policy copied"), "View policy document", "Edit" (aria-label "Edit statement"; disabled with a reason for statements the form cannot rebuild), "Add permissions". The table has no "Principal account/organization" column.

#### Add permissions / Edit permissions (built without a capture)

- Routes `/lambda/functions/<name>/add/permissions` and `/lambda/functions/<name>/edit/permissions/<statement id>`. Breadcrumbs: Lambda > Functions > <function> > Add permissions (or Edit permissions). h1 "Add permissions" / "Edit permissions". Footer: link button "Cancel", primary "Save"; both return to Configuration > Permissions.
- Container h2 "Policy statement" + Info:
  - Radio group "Statement type": "AWS service" ("Let a service, such as Amazon SNS or Amazon EventBridge, invoke the function for a resource.") and "AWS account" ("Let an AWS account, or an IAM user or role in it, invoke the function.").
  - "Statement ID", constraint "Up to 100 characters: letters, numbers, hyphens (-) and underscores (_)." Disabled on Edit.
  - "Principal": for a service an autosuggest offering sns.amazonaws.com, events.amazonaws.com and apigateway.amazonaws.com (any `<name>.amazonaws.com` is accepted); for an account a text input taking a 12-digit account ID or an IAM user or role ARN.
  - Service only: "Source ARN - optional" and "Source account - optional".
  - "Action": a select with the single option `lambda:InvokeFunction`.
- Errors: "Enter a statement ID.", "A statement ID can have up to 100 characters.", "Use only letters, numbers, hyphens (-) and underscores (_).", "Enter a service principal, such as sns.amazonaws.com.", "Enter a 12-digit account ID or the ARN of an IAM user or role.", "Enter an ARN that starts with arn:.", "Enter a 12-digit account ID.". A taken statement ID (409) shows "A statement with this ID already exists. Enter another statement ID." under the field.
- Flashes: "The statement <id> was added to the policy of function <name>." and "The statement <id> was updated.".
- Edit removes the statement and adds it again under the same ID (Lambda has no update call). The API only edits `lambda:InvokeFunction` Allow statements with one service or account principal and at most source ARN and source account conditions; others answer 400 `StatementNotEditable` and the page shows "This statement can't be edited here". When the new statement is refused, the API adds the old one back.

### Triggers

- Table container, header h2 "Triggers" with counter "(2)" + Info. Actions in order: refresh icon, "Fix errors", "Edit", "Delete" (all three disabled without a selection), "Add trigger" (normal).
- Text filter, placeholder "Search for triggers" (aria-label the same). Pagination. No preferences.
- Multi-selection checkboxes, one column "Trigger". Each row is a card-like cell:
  - Service icon (pink SQS icon), then bold "SQS:" + queue name as a link.
  - Next line, small grey: the queue ARN.
  - "state: **Enabled**". EventBridge rules, schedules and IoT rules show their state the same way ("Enabled", "Disabled"), not as the API's "ENABLED".
  - Expandable "Details" (collapsed by default). When open, one "Label: **value**" line each, in order: "Activate trigger: Yes", "Batch size: 1", "Batch window: _None_", "Event source mapping ARN: `<arn>`", "Maximum concurrency: 2", "On-failure destination: _None_", "Report batch item failures: No", "Tags: View" (link), "UUID: `<uuid>`". "None" is bold italic.
  - Details group aria-label: "Details for `<queue name>`."
- Empty state: bold "No triggers", "No triggers are configured.", normal button "Add trigger". The "Select all items" checkbox is disabled.

### Add trigger

- Breadcrumbs: Lambda > Add triggers. h1 "Add trigger". Footer under the container: link button "Cancel", primary "Add" (disabled until a source is chosen).
- Container h2 "Trigger configuration" + Info. First a full-width Select, placeholder "Select a source", with a filter input "Search trigger sources". Options carry a service icon, the label and grey tag words. Groups and options in order:
  - "APIs/interactive/web": Alexa (alexa iot voice), API Gateway (aws api application-services backend HTTP REST serverless), Application Load Balancer (aws HTTP load-balancing server web), CodeCommit (aws asynchronous developer-tools git), Cognito Sync Trigger (aws authentication frontend identity mobile sync), VPC Lattice (aws networking private privatelink vpc).
  - "Batch/bulk data processing": AWS IoT (aws asynchronous devices iot), CloudWatch Logs (aws asynchronous cw logging management-tools), EventBridge (aws asynchronous management-tools), S3 (aws asynchronous storage), Scheduler (aws schedule cron time recurring eventbridge scheduler), SNS (aws asynchronous messaging notifications pub-sub push), SQS (aws event-source-mapping polling queue).
  - "Real-time/streaming data": Amazon DocumentDB (aws database event-source-mapping MongoDB nosql), Amazon MQ (aws event-source-mapping messaging ActiveMQ RabbitMQ), Apache Kafka (aws analytics Confluent event-source-mapping streaming), DynamoDB (aws database event-source-mapping nosql polling), Kinesis (aws analytics event-source-mapping polling streaming), MSK (aws cluster event-source-mapping Kafka polling streaming).
  - "Partner event sources (powered by Amazon EventBridge)": about 50 partners (Adobe ... Zendesk), each with a one-sentence description instead of tags. Left out.

#### SQS selected

- The Select shows "SQS" with tags "aws", "event-source-mapping", "polling", "queue".
- "SQS queue": description "Choose or enter the ARN of an SQS queue." Autosuggest with a search icon, empty, no placeholder; refresh icon button to its right. Suggestions are queue ARNs (convention).
- Divider, then h2 "Event poller configuration". Fields in order:

| Field                                 | Info | Description                                                                                                                                                        | Control and default                   | Constraint / text after                                                                                                          |
| ------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Activate trigger                      | no   | Checkbox description: "Select to activate the trigger now. Keep unchecked to create the trigger in a deactivated state for testing (recommended)."                 | Checkbox, **unchecked**               | -                                                                                                                                |
| Provisioned mode                      | yes  | "Select to configure provisioned mode for your event source mapping, which allows you to optimize the throughput of your event-driven applications. View pricing." | Checkbox "Configure", unchecked       | -                                                                                                                                |
| Enable EventCount metrics             | no   | Checkbox description: "Track the number of events polled, filtered, invoked, and dropped by your event source mapping. CloudWatch charges apply."                  | Checkbox, unchecked                   | -                                                                                                                                |
| Batch size - optional                 | no   | "The maximum number of records in each batch to send to the function."                                                                                             | Number input, 10                      | "The maximum is 10,000 for standard queues and 10 for FIFO queues."                                                              |
| Batch window - optional               | no   | "The maximum amount of time to gather records before invoking the function, in seconds."                                                                           | Number input, 0                       | "When the batch size is greater than 10, set the batch window to at least 1 second."                                             |
| Maximum concurrency - optional        | no   | "The maximum number of concurrent function instances that the SQS event source can invoke."                                                                        | Number input, empty                   | "Specify a value between 2 and 1000. To deactivate, leave the box empty."                                                        |
| Report batch item failures - optional | no   | "Allow your function to return a partial successful response for a batch of records."                                                                              | Checkbox without label, unchecked     | -                                                                                                                                |
| Filter criteria - optional            | no   | "Define the filtering criteria to determine whether or not to process an event. Each filter must be in a valid JSON format in filter rule syntax. Learn more."     | Normal button "Add" (no rows on load) | "During trigger creation, Lambda translates your filter(s) into a single JSON structure containing all your filtering criteria." |

- Then a checkbox "Encrypt filter criteria with customer managed KMS key" + Info, description "Lambda will use this key to encrypt and decrypt your resources.", which shows the shared KMS key field.
- Expandable "Additional settings" (collapsed): "Tags" + Info, description "Enter the tags that you want to associate with this resource.", AttributeEditor empty text "No tags associated with the resource.", button "Add new tag", info "You can add up to 50 tags."
- Last line inside the container: "In order to read from the SQS trigger, your execution role must have proper permissions."
- Maps to `CreateEventSourceMapping` (`Enabled`, `BatchSize`, `MaximumBatchingWindowInSeconds`, `ScalingConfig.MaximumConcurrency`, `FunctionResponseTypes: ["ReportBatchItemFailures"]`, `FilterCriteria`).

#### API Gateway selected (view-only capture, for reference)

- Description "Add an API to your Lambda function to create an HTTP endpoint that invokes your function. API Gateway supports REST, HTTP, and WebSocket APIs." + "Learn more".
- "Intent", "Use an existing api or have us create one for you.": radios "Create a new API" (selected) [CREATE] / "Use existing API" [EXISTING].
- "API type": tiles "HTTP API" (selected) - "Build low-latency and cost-effective REST APIs with built-in features such as OIDC and OAuth2, and native CORS support." / "WebSocket API" - "Build a WebSocket API using persistent connections for real-time use cases such as chat applications or dashboards." / "REST API" - "Develop a REST API where you gain complete control over the request and response along with API management capabilities."
- "Security", "Configure the security mechanism for your API endpoint." (its control was not in the DOM).
- Expandable "Additional settings": "API name" - "Choose a name for your API. API names don't need to be unique." (default `<function name>-API`); "Deployment stage" - "Select the API stage where Lambda adds the trigger. You can use the deployment history in the API Gateway console to revert or change the active deployment of this stage." (default "default"); checkbox "Cross-origin resource sharing (CORS)" - "CORS is required to call your API from a webpage that isn't hosted on the same domain. This option enables cross-origin resource sharing (CORS) from any domain by adding the `Access-Control-Allow-Origin` header to all responses."; checkbox "Enable detailed metrics" - "Record usage metrics for API routes. Standard CloudWatch pricing applies."
- Last line: "Lambda will add the necessary permissions for Amazon API Gateway to invoke your Lambda function from this trigger. Learn more about the Lambda permissions model."

#### Other sources (built without a capture)

- Playground offers API Gateway, Application Load Balancer, AWS IoT, CloudWatch Logs, EventBridge, S3, Scheduler, SNS, SQS, Amazon MQ, DynamoDB, Kinesis and MSK. The other sources of the list are left out, because the emulator has no such service or never invokes the function from it.
- Every form ends with the permission line of the source. Sources that push say "Lambda will add the necessary permissions for <service> to invoke your Lambda function from this trigger."; sources that Lambda polls say "In order to read from the <source> trigger, your execution role must have proper permissions.".
- API Gateway, on top of the captured labels: "Existing API" and "Deployment stage" selects for "Use existing API"; "Security" select with Open, IAM and, for a REST API, API key.
- Application Load Balancer: Listener, Host - optional, Path.
- AWS IoT (a custom IoT rule; the option has no service icon): Rule radios "Create a new rule" / "Existing rules". A new rule asks for Rule name (letters, digits and underscores), Rule description - optional and Rule query statement (textarea, constraint "e.g. SELECT * FROM 'iot/topic'"). "Existing rules" picks a rule by ARN, and the function is added to its actions. In the Triggers table an IoT rule shows its state, Description and Rule query statement, with no link, as Playground has no AWS IoT console.
- CloudWatch Logs: Log group, Filter name, Filter pattern - optional. The function's own log group is refused, because it would invoke itself without end.
- EventBridge: Rule radios "Create a new rule" / "Existing rules", Rule name, Rule description - optional, Rule type radios "Event pattern" / "Schedule expression" with their field.
- S3: Bucket, Event types (multiselect, "All object create events" preset), Prefix - optional, Suffix - optional, and the required "Recursive invocation" check box.
- Scheduler: Schedule name, Description - optional, Schedule expression, Time zone - optional, Payload - optional.
- SNS: SNS topic.
- DynamoDB, Kinesis and MSK add "Starting position" (Latest, Trim horizon and, except for DynamoDB, At timestamp with a starting date). MSK adds Topic name and Consumer group ID - optional; MQ adds Queue name, Virtual host - optional and Source access secret ARN. "Kinesis stream" offers the data streams of the account and takes a typed ARN, also of a stream that is not in the list or when the list can't be loaded. MSK and MQ take a typed ARN only, because Playground has no pages for these services.
- DynamoDB and Kinesis add Concurrent batches per shard, Retry attempts, Maximum age of record, Split batch on error, Tumbling window duration and On-failure destination to the poller configuration. MSK has the on-failure destination and provisioned mode.

#### Edit trigger (built without a capture)

- Routes `/lambda/functions/<name>/edit/trigger/<uuid>` and `/lambda/event-source-mappings/<uuid>/edit`: the poller configuration of Add trigger with the current values, "Cancel" and "Save". The source, the starting position and the names inside a cluster or a broker cannot change.
- "Edit" is off for push triggers: their settings belong to the other service.
- "Delete" of a push trigger removes the notification, subscription, target, filter, listener rule or schedule, and the permission. An API route and an EventBridge rule stay, and the dialog says so. An AWS IoT rule is deleted when the function is its only action; otherwise it keeps its other actions, and the dialog says which. The triggers of a user pool are shown, but are changed on the page of the user pool.

### Event source mappings (side navigation, built without a capture)

- List `/lambda/event-source-mappings`: UUID, Function, Event source, State, Batch size, Last modified; actions "Edit", "Delete", "Create event source mapping".
- Detail `/lambda/event-source-mappings/<uuid>`: actions "Delete", "Disable" or "Enable", "Edit"; containers "Event source mapping details" and Tags with "Manage tags".
- Create `/lambda/event-source-mappings/create`: Function, Event source and the fields of Add trigger for that source.

### Function URL

- Container h2 "Function URL" + Info, actions "Delete", "Edit".
- Key-value pairs, 3 columns, row by row: "Function URL" (external link), "Auth type" ("AWS_IAM" or "NONE"), "Invoke mode" + Info ("BUFFERED" or "RESPONSE_STREAM"), "Creation time" (relative), "Last modified" (relative), "CORS" ("Not enabled").
- Empty state and the Create/Edit page (convention): "No Function URL" with "Create function URL"; the form has "Auth type" radios "AWS_IAM" / "NONE", expandable "Additional settings" with "Invoke mode" and the check box "Configure cross-origin resource sharing (CORS)". Ticked, it starts from `*` for origins and methods and shows "Allow origin", "Expose headers" and "Allow headers" (values separated by commas), "Allow methods" (multiselect: *, GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS), "Max age - optional" (0 to 86400 seconds) and the check box "Allow credentials". At least one origin is required.
- With CORS on, the section adds "Allow origin", "Allow methods", "Allow headers", "Expose headers", "Max age" ("<n> seconds") and "Allow credentials" ("Yes"/"No") after "CORS" ("Enabled").

### Concurrency and recursion detection (built without a capture)

- Container h2 "Concurrency" + Info, "Edit". Key-value pairs: "Function concurrency" ("Use unreserved account concurrency" or "Reserve concurrency"), "Reserved concurrency" (the number, "-", or a warning "0 (throttled)"), "Unreserved account concurrency".
- Table h2 "Provisioned concurrency configurations" with counter + Info, buttons "Edit", "Remove" (both need a selection) and "Add configuration". Columns: Qualifier (link to the version or alias), Type (Version or Alias), Provisioned concurrency, Status ("In progress (1/3)", "Ready" or the failure reason). Empty state "No configurations". "Remove" asks for confirmation. The list refreshes while a configuration is in progress.
- Container h2 "Recursive loop detection" + Info, "Edit": "Terminate recursive loops" or "Allow recursive loops".
- "Edit concurrency" page: radios "Use unreserved account concurrency" / "Reserve concurrency", then "Reserved concurrency". The form keeps 100 of the account's concurrency unreserved, as Lambda does.
- "Configure provisioned concurrency" page: a Select of aliases and versions ("$LATEST" and aliases to it cannot have it) and "Provisioned concurrency". The qualifier is fixed when a configuration is edited.
- "Edit recursive loop detection" page: the two radios, and a warning for "Allow".
- Header button "Throttle" opens the dialog "Throttle your function"; "Confirm" sets reserved concurrency to 0.
- Emulator: at 0 reserved concurrency every invocation answers 429 `TooManyRequestsException` "Rate Exceeded.". Provisioned concurrency goes from `IN_PROGRESS` to `READY` in about two seconds. Recursive loop detection is stored.

### Destinations (the list is built without a capture)

- Table h2 "Destinations" with counter + Info, buttons "Remove" (needs a selection, asks for confirmation) and "Add destination". Columns: Destination (linked), Type, Source ("Asynchronous invocation", or the trigger of an event source mapping), Condition ("On failure" or "On success"). Empty state "No destinations".
- "Add destination" page, container h2 "Destination configuration": "Source" radios "Asynchronous invocation" / "Event source mapping invocation", "Condition" radios "On failure" / "On success", "Destination type" select, "Destination" ARN autosuggest with the placeholder "Destination ARN", expandable "Permissions" with the checkbox "Add required permissions".
- For an event source mapping a Select offers the function's DynamoDB, Kinesis and MSK triggers, and only "On failure" is possible. Types: SNS topic, SQS queue, Lambda function, EventBridge event bus and S3 bucket; a bucket takes failure records only, and a mapping cannot send to a function or an event bus.
- "Add required permissions" adds an inline policy for that one destination to the execution role.
- Emulator: records really arrive. A destination the execution role cannot send to is refused with 400 `InvalidParameterValueException`.

### Asynchronous invocation (built without a capture)

- Container h2 "Asynchronous invocation" + Info, "Edit". Key-value pairs: "Maximum age of event" ("6 h 0 min 0 sec"), "Retry attempts", "Dead-letter queue service" ("None" or the linked queue or topic).
- "Edit asynchronous configuration" page: hours, minutes and seconds (1 minute to 6 hours), "Retry attempts" 0 to 2, "Dead-letter queue service" None / Amazon SNS / Amazon SQS with a picker for the topic or queue.
- The defaults (2 retries, 6 hours) are shown when the function has no event invoke configuration. Saving keeps the destinations.

### Tags, VPC, RDS databases, monitoring tools, code signing, file systems

Built without a capture, from console conventions. Each section is a container with labelled values and "Edit", which opens a form page with "Cancel" and "Save".

- **Tags** (`subtab=tags`): table "Tags" (Key | Value) with "Manage tags". The page "Manage tags" has the shared tags editor. Every Lambda tags editor refuses a key that starts with `aws:` in any case, under the key: `Tag keys can't start with "aws:".` (built without a capture).
- **VPC** (`subtab=vpc`): "VPC", "Subnets", "Security groups". Page "Edit VPC": select "VPC" ("None" leaves the VPC), multiselects "Subnets" and "Security groups", which list the chosen VPC's. The API adds the network interface permissions of `AWSLambdaVPCAccessExecutionRole` to the role as an inline policy when the role lacks them.
- **RDS databases** (`subtab=rdsDatabases`): table "RDS databases" (DB identifier | Engine | Status | Endpoint) of the databases whose security groups let the function in, with "Connect to RDS database". The page picks one available DB instance or cluster. The API joins its VPC and creates the security groups `lambda-rds-<n>` and `rds-lambda-<n>`, as the console does. The RDS Proxy step is left out.
- **Monitoring and operations tools** (`subtab=monitoringTools`): container "Logging configuration" ("Log format", "Application log level", "System log level", "CloudWatch log group") and container "Additional monitoring tools" ("Lambda service traces"). "AWS CloudTrail data events", Application Signals and Lambda Insights are left out: CloudTrail is not in Playground, and the other two need layers that AWS publishes, which the emulator does not have.
- **Code signing** (`subtab=codeSigning`): container "Code signing configuration" ("Code signing configuration", "Description", "Signature validation policy") with "Remove" and "Edit". The page picks an existing configuration.
- **File systems** (`subtab=fileSystems`): container "File system" ("EFS access point", "Local mount path") with "Remove" and "Add file system" or "Edit". Both open the page "Edit file system" (title, crumb and h1). The access point is typed as an ARN, of an EFS or an S3 Files file system, because Playground has no EFS service. For an S3 Files ARN the label is "S3 Files access point", and an info alert says that the emulator keeps it but does not mount it. A warning names the missing VPC, and an info alert says that only Python functions see the files.

### Dashboard (side navigation, built without a capture)

- Header h1 "Dashboard" with the primary button "Create function".
- Container "Resources for US East (N. Virginia)": key-value pairs "Lambda function(s)" (a link to the functions list), "Code storage" (`<size> (<n>% of 75 GB)`), "Full account concurrency", "Unreserved account concurrency", read from GetAccountSettings.
- Container "Account-level metrics" ("Lambda sends runtime metrics for your functions to Amazon CloudWatch. The metrics shown are an aggregate view of all functions in this Region."): the time range segments and refresh of the Monitor tab, and the Monitor tab's widgets plus "Unreserved concurrent executions". Invocations, Duration, Errors and Throttles exist only per function, so the graphs combine every function's series with a CloudWatch SEARCH expression; the concurrency graphs read the account-wide series.
- The side navigation item "Search functions by name" opens the functions list with its filter focused (`?search=<text>` also fills it).
- Functions list "Actions": "View details" and "Test" (one function selected; "Test" opens the Test tab) and "Delete".

- Pages of one side navigation resource (capacity provider, network connector, code signing configuration, event source mapping, layer version, Web Function with its revisions and endpoints, MicroVM image with its versions, MicroVM) show the function pages' not-found state for a resource that does not exist: warning "<Resource> not found", "The <resource> <name> does not exist." and a link back to the list. Their edit and create-version pages lead through the resource: "Lambda > <list> > <name> > Edit" (built without a capture).

### Capacity providers (side navigation)

Built without a capture.

- List "Capacity providers": Name | State | Architecture | Maximum vCPU count | Last modified, with "Delete" and "Create capacity provider".
- "Create capacity provider": container "Capacity provider settings" ("Name", "VPC", "Subnets", "Security groups"), "Permissions" with "Capacity provider operator role" ("Create a new role", "Use an existing role"), "Instance requirements" ("Architecture", "Instance types": "Let Lambda choose", "Allow only specific instance types", "Exclude specific instance types"), "Auto scaling" ("Maximum vCPU count - optional", "Scaling mode": "Automatic", "Manual" with "Target CPU utilization (%)"), "Encryption" ("Use a customer managed key") and "Tags". A new operator role gets the AWS managed policy AWSLambdaManagedEC2ResourceOperator.
- Detail page: "Capacity provider details", "Function versions" (Function name | Version | State) and "Tags", with "Delete" and "Edit". Edit changes the scaling only, as the API does.

### Network connectors (side navigation, built without a capture)

- List "Network connectors" ("A network connector sends the outbound traffic of MicroVMs and Web Functions through your VPC."): columns Name (link), ID, Type ("VPC egress"), State, Latest version, Last modified; "Delete" for the selected row and "Create network connector".
- Create: container "Network connector settings" with "Name" (up to 64 letters, numbers, hyphens and underscores), VPC, Subnets, Security groups, "Network protocol" (IPv4, Dual-stack) and "Associated compute resource type" ("MicroVMs and Web Functions", "MicroVMs only", "Web Functions only"); container "Permissions" with "Network connector operator role" ("Create a new role" with the AWS managed policy AWSLambdaNetworkConnectorOperatorPolicy, or "Use an existing role").
- Detail: "Network connector details" (State, State reason, ID, ARN, Type, Latest version, operator role, VPC, Subnets, Security groups, Network protocol, Associated compute resource type, Last modified) and a "Versions" table, newest first; "Edit" and "Delete". Edit changes the VPC egress settings and makes a new version.

### Web Functions (side navigation, built without a capture)

- Side navigation: "Web Functions" with a "New" badge, after "Event Functions".
- List "Web Functions" ("Web Functions run your web server code and serve it on HTTPS endpoints, with revisions and traffic shifting."): Function name (link), State, Created, Last modified; "Delete" for the selected row and "Create Web Function". Delete removes the endpoints and revisions too.
- "Create Web Function": container "Basic information" ("Function name", "Code location": the S3 URI of a .zip file with a web server that listens on the `PORT` variable, "Runtime": Node.js 18.x to 26.x), "Permissions" ("Execution role": "Create a new role", which may write the logs under `/aws/lambda/web/<name>`, or "Use an existing role"), "Configuration" ("Description - optional", "Timeout", "Environment variables", "Network connector - optional": the latest version of an active connector that serves Web Functions, alone or with MicroVMs, as Web Functions take a connector version), "Endpoint" ("Create an endpoint", "Endpoint name", "Auth type": "Application managed" or "AWS IAM", "Deploy new revisions automatically") and "Tags".
- Function page: header with "Delete" and "Create revision"; "Function overview" (State, State reason, ARN, Created, Last modified); tabs:
  - "Endpoints": Name | URL (an external link) | Auth type | Deployment ("Latest revision" or "Manual") | Revision weights | State, with "Delete", "Edit" and "Create endpoint".
  - "Revisions": Revision ID (link) | Description | State | State reason | Created, with "Delete" and "Create revision". The emulator refuses to delete a revision that an endpoint serves.
  - "Permissions": "Resource-based policy" as JSON, with "Add policy" or "Edit" (a JSON editor that starts from a statement allowing the account `lambda:InvokeWebFunction`) and "Delete".
  - "Tags": the function's tags.
- "Create revision" starts from the latest revision's code, runtime, role, timeout, environment variables and network connector.
- Revision page: "Revision details" (State, State reason, Description, Code location, Runtime, Execution role, Timeout, Maximum concurrency per environment, Network connector, Log group, Created) and its environment variables.
- "Create endpoint" and "Edit endpoint": "Endpoint settings" ("Endpoint name" on create, "Description - optional", "Auth type"), "Traffic" ("Deploy new revisions automatically", "Revision weights": rows of revision and weight that add up to 100; no rows serves the latest revision) and "Limits" ("Rate limit - optional": a select of "No limit" and the requests per second the service takes, 0, 100 to 1,000 in steps of 100 and 2,000 to 10,000 in steps of 1,000; "Maximum environments - optional": 2 to 10,000). Emptying a limit in "Edit endpoint" removes it.

### MicroVMs (side navigation, built without a capture)

- Side navigation: section "MicroVMs" with "MicroVM Images" (badge "New") and "MicroVMs", between "Event Function resources" and "Network connectors".
- List "MicroVM images" ("An image holds your code and a snapshot of it running. Each update builds a new version."): Name (link), State, Latest active version, Created; "Delete", "Run MicroVM" (an image with an active version) and "Create image".
- "Create MicroVM image": "Image settings" ("Name", "Description - optional", "Base image": the AWS managed images, "Base image version": "Latest version" or a version, "Code location": the S3 URI of a .zip file with a Dockerfile that builds on the base image), "Permissions" ("Build role": "Create a new role", which may read the code package and write the build logs, or "Use an existing role"), "Configuration" ("Environment variables", "Outbound network": "Internet" or an active VPC egress network connector that serves MicroVMs, alone or with Web Functions, "Minimum memory - optional" in MiB, "Additional OS capabilities"), "Encryption" ("Use a customer managed key" with "AWS KMS key") and "Tags".
- Image page: header with "Delete", "Update image" and "Run MicroVM"; "Image details" (State, Latest active version, Latest failed version, ARN, Created, Last modified); tabs:
  - "Versions": Version (link) | Build state | Status | Description | Base image version | Created, with "Delete" and "Deactivate" or "Activate". An inactive version runs no new MicroVMs.
  - "MicroVMs": the image's MicroVMs, as on the MicroVMs list.
  - "Tags".
- "Update image" builds a new version and starts from the newest version's settings (the role is chosen from the existing roles).
- Version page: "Version details" (Build state, Status, State reason, Description, Base image, Code location, Outbound network, Build role, Architectures, Minimum memory, Additional OS capabilities, AWS KMS key, Created), its environment variables and "Builds" (Build ID | State | State reason | Architecture | Chipset | Created), one per chipset.
- List "MicroVMs": MicroVM ID (link) | State | Image (link) | Image version | Started, with "Suspend" (running), "Resume" (suspended), "Terminate" (with a confirmation) and "Run MicroVM". Terminated MicroVMs stay in the list.
- "Run MicroVM": "Image" (images with an active version) and "Image version" ("Latest active version" or an active version); "Settings" ("Use an execution role", "Maximum duration - optional" up to 28,800 seconds, "Shell access", "Outbound network": a MicroVM uses the internet unless a connector is chosen here, whatever its image uses); "Idle policy" ("Suspend when idle" with "Idle time before suspending (seconds)", "Suspended time before terminating (seconds)" and "Resume automatically on a request").
- MicroVM page: the same actions in the header; "MicroVM details" (State, State reason, Endpoint, Image, Image version, Execution role, Maximum duration, Idle policy, Shell access, Outbound network, Started, Terminated) and "Access" with "Create auth token" ("Expiration (minutes)" up to 60, "Port - optional") and, with shell access, "Create shell token". The dialog shows the token headers once, with an example curl command.

### Code signing configurations (side navigation)

Built without a capture. List "Code signing configurations" (ID | Description | Signature validation policy | Last modified) with "Delete", "Edit" and "Create configuration". The form has "Description - optional", "Signing profile version ARN" (1 to 20, typed: AWS Signer has no console here), "Signature validation policy" ("Warn", "Enforce") and, on create, "Tags". The detail page lists the profiles and the functions that use the configuration.

### Layers pages

Built without a capture, from console conventions. "Layers" is a link of the side navigation under "Event Function resources".

- **Layers** list: full-page table, columns Name | Version | Description | Compatible runtimes | Compatible architectures | Created, one row per layer with its latest version. Primary button "Create layer".
- **Create layer** / **Create version**: container "Layer configuration" with "Name" (new layers only), "Description - optional", radios "Upload a .zip file" and "Upload a file from Amazon S3", the file or "Amazon S3 link URL", "Compatible architectures - optional", "Compatible runtimes - optional" and "License - optional". Only the runtimes the emulator runs are listed. Button "Create".
- **Layer version** page: h1 is the layer name, actions "Delete", "Download" and the primary "Create version". `/lambda/layers/<name>` opens the newest version; it is the layer crumb of "Create version", whose Cancel returns there. Container "Version details", then tabs "Versions" ("All versions") and "Functions using this version".
- **Add layer** (from the Layers container of a function): container "Function runtime settings" (Runtime, Architecture) and container "Choose a layer" with radios "Custom layers" (selects "Custom layers" and "Version") and "Specify an ARN" ("Layer version ARN"). "AWS layers" is left out: the emulator has none. Button "Add".
- **Edit layers**: the function's layers in merge order with move and "Remove" buttons per row. Up to 5 layers.

## Saves

- An edit form waits for the current state and sends only what the user changed. A save without a change sends nothing and goes back.
- Settings that Lambda replaces as a whole (VPC, logging, function URL CORS, the scaling of a capacity provider, the VPC egress of a network connector) are read again before the save, and only the user's changes go on top. Stored settings that the forms do not have stay. In the filters of a trigger, the CORS lists of a function URL and the profiles of a code signing configuration, an entry that was added or removed elsewhere stays that way. A chosen `*` for the origins or methods of a function URL is stored alone. A code signing configuration needs one profile, so a save that would leave none is refused with that reason.
- When the setting changed since the form was opened, the save is refused, the form keeps the typed values and shows "... changed since you opened this page"; a second save goes through. This covers: the code (Deploy), the VPC settings, the file system, the layers, new log levels once the log format changed, the CORS settings of the function URL once CORS was turned on or off or a chosen `*` would replace an entry that was added elsewhere, a policy statement, the additional version and weight of an alias, the provisioned mode of a trigger, a Web Function's resource-based policy, latest revision and endpoint weights, the latest version of a MicroVM image and the settings of a network connector.
- A form that saves a function, version or alias that was deleted meanwhile shows "The function `<name>` does not exist any more. Open the page again to see the current state."
- Tags that start with `aws:` are shown for reading and stay on the resource.
- A refused request of a dialog is shown in the dialog.

## Actions menu

- Header "Actions" dropdown items, in order: "Publish new version", "Create alias", "Delete function".

## Publish new version dialog

- Modal header "Publish new version from $LATEST", close X.
- Text: "Publishing a new version saves a snapshot of the code and the configuration of the $LATEST version. You need to deploy code changes in $LATEST before you can create a new version. Any triggers you added to the function are not saved to the new version. You can't change the new version's code. Choose Publish to confirm."
- "Version description - optional": input, empty, no placeholder (name `description`).
- Key-value: "SnapStart" = "None".
- Footer: link button "Cancel", primary "Publish". On success (convention) go to the version's page with a success flash.

## Delete function dialog

- Modal header "Delete function `<function name>`", close X.
- Warning alert: "Deleting a function permanently removes the function code. The related logs, roles, test event schemas, and triggers are retained in your account."
- Label (bold): `To confirm deletion, type "confirm" in the field.` Input, placeholder "confirm".
- Footer: link button "Cancel", primary "Delete", disabled until the input equals "confirm". On success (convention) go to the functions list with a green flash.

## Versions tab

- Table container, header h2 "Versions" with counter "(0)" + Info. Right: "Last fetched", refresh icon, "Delete version" (disabled without a selection), "Publish new version" (normal).
- Property filter "Search by attributes or search by keyword", pagination, preferences. A selection column (type not visible in the empty table; single selection by convention).
- Columns: Version (sorted descending by default) | Aliases (not sortable) | Description | Last modified | Architecture.
- Empty state: bold "No versions", "This function does not have any published versions.", normal button "Publish new version".
- Version rows (convention): Version is a link to `<function name>:<n>`; "$LATEST" is not listed.
- The function's Triggers, Destinations and Permissions show only the function's own, not those of its versions (each version page shows its own).

## Durable executions tab (built without a capture)

- Shown only for a function with durable execution settings, after Versions.
- Table container, header h2 "Durable executions" with counter, description "Each invocation of a durable function starts an execution that keeps its progress through steps and waits." Right: refresh icon ("Refresh durable executions"), "View details" and "Stop" (both need a selection; Stop only for a running execution).
- Filter row: text filter "Find executions by name" (in the browser) and Select with inline label "Status": "Any status", Running, Succeeded, Failed, Timed out, Stopped. The status goes to the API (`GET /api/lambda/functions/<name>/durable-executions?status=`), which takes one status at a time, as ListDurableExecutionsByFunction does. Pagination and preferences as in the other tables; single selection.
- Columns: Name (link to the execution page) | Status (status indicator) | Version (`$LATEST` or the number, from the execution ARN) | Start time (sorted descending by default) | End time | Duration (`850 ms`, `1.28 sec`, `4 min 5 sec`; a running execution counts up to now).
- Empty state: "No durable executions" / "Invoke the function to start a durable execution." ("No executions have this status." with a status chosen).
- The list polls every 5 seconds while an execution is running.
- "Stop" opens "Stop durable execution": "Stop the durable execution <name>? Its remaining steps and waits don't run. You can't undo this action.", buttons "Cancel" and primary "Stop". Success flash: "The durable execution <name> was stopped."

### Durable execution page (built without a capture)

- Route `/lambda/functions/<name>/durable-executions/<URL-encoded execution ARN>`. Breadcrumbs: Lambda > Functions > `<function name>` > Durable executions > `<execution name>`. h1 the execution name, action "Stop" (disabled unless running).
- Container "Execution details" (3 columns): Status, Execution ARN (copy), Version, Start time, End time, Duration, Execution timeout, Retention period.
- Container "Error" (only after a failure): `<type>: <message>` and the stack trace.
- Containers "Input" and "Output": the payloads as formatted JSON with a copy button, "-" when there is none.
- Table "Event history" with counter and a refresh icon, description "The steps, waits and callbacks of the execution, oldest first." Columns: ID | Type ("Step succeeded") | Name | Operation ID | Timestamp | Details (wait seconds and end, attempt, input, result, error, joined with "|").
- Pause and resume are left out: the emulator accepts them but the execution keeps running.

## Aliases tab

- Table container, header h2 "Aliases" with counter "(0)" + Info. Right: "Last fetched", refresh icon, "Edit", "Delete" (both disabled without a selection), "Create alias" (normal).
- Property filter, pagination, preferences, selection column.
- Columns: Name (sorted ascending by default) | Versions (not sortable) | Description.
- Empty state: bold "No aliases", "This function does not have any aliases", normal button "Create alias".
- Versions cell (convention): the version, or "<v1>: <w1>%, <v2>: <w2>%" for a weighted alias.

## Create alias

- Breadcrumbs: Lambda > Event Functions > `<function name>` > Create alias. h1 "Create alias". Footer: link button "Cancel", primary "Save".
- Container h2 "Alias configuration", description "An alias is a pointer to one or two versions. Choose each version that you want the alias to point to."
- "Name": input, empty, no placeholder, no constraint text (name `name`).
- "Description - optional": input, empty.
- "Version": Select, placeholder "Search Version", refresh icon button. Options (convention): "$LATEST" and the published versions.
- Divider, then expandable "Weighted alias" (expanded in the capture): "You can shift traffic between two versions, based on weights (%) that you assign. Learn more." Then "Additional version - optional": Select, placeholder "Search Additional version". A "Weight" number input in % appears after an additional version is chosen (convention).

## Left out of Playground

- Side nav: "Replicas" (the emulator makes no Lambda@Edge replicas), and the external links "Documentation" and "Serverless workshops".
- Create function: "Container image".
- Function overview: "Export to Infrastructure Composer".
- Code tab: the VS Code shell (activity bar, Search, Run and Debug, Extensions, Amazon Q, Terminal, Code reference log), "Open in Visual Studio Code", Code storage mode / S3 location.
- Test tab: "Generate with AWS assistant".
- Monitor: the CloudWatch dashboard toolbar (alarm recommendations, AI investigation, Explore related), the Recursive invocations widget and X-Ray (list under "Playground Monitor tab").
- Configuration: AWS CloudTrail data events, Application Signals, Lambda Insights, the RDS Proxy step.
- Edit environment variables: helpers for encryption in transit. Add trigger: every source not supported by the emulator.
- Service icons are built with the official AWS icons: Lambda icon in the function box, SQS icon in the SQS trigger box, SQS icon in the Triggers table SQS rows and in the Add trigger SQS source option.
- The access-denied alerts, the AWS assistant and Console-to-Code drawers, the help panel.

## Emulator behaviour (probed 2026-11-14)

Probed against the running emulator (release `v1.0.364`) with the AWS SDK and through the Playground API.

- **Release 1.0.1111 (probed 2026-12-08):** CreateFunction checks the execution role: a role that does not exist or does not trust `lambda.amazonaws.com` answers `InvalidParameterValueException` "The role defined for the function cannot be assumed by Lambda." Playground's "Create a new role with basic Lambda permissions" passes. EventBridge and SNS deliver to a function only with a resource-based policy statement for `events.amazonaws.com` / `sns.amazonaws.com` and the rule or topic ARN as `AWS:SourceArn`.
- **What an update replaces:** `UpdateFunctionConfiguration` replaces `VpcConfig` (a left out `Ipv6AllowedForDualStack` becomes false) and `LoggingConfig` (a left out `LogGroup` goes back to the default; a level without `LogFormat` answers 400) as a whole and takes at most one file system. `UpdateFunctionUrlConfig` replaces `Cors` as a whole and keeps a left out `AuthType` or `InvokeMode`. `UpdateAlias` and `UpdateFunctionEventInvokeConfig` merge. `UpdateCapacityProvider` replaces the scaling configuration and `UpdateNetworkConnector` the VPC egress configuration as a whole. `UpdateMicrovmImage` starts from nothing, and answers 400 while a version builds. A wrong `RevisionId` answers 412.
- **Runtimes:** `nodejs18.x` to `nodejs26.x` run on QuickJS (`process.version` reports `v<major>.0.0`), `python3.9` to `python3.15` all run on RustPython 3.14 alpha. `ruby3.3`, `java21`, `provided.al2023` and even `nodejs` are accepted by CreateFunction, but every Invoke answers 400 `InvalidRuntimeException` "The runtime <id> is not supported by this emulator, which runs the Python and node runtimes.". The API only accepts the Node.js and Python identifiers.
- **States:** a new function is `Pending` for about 0.5 s, and every UpdateFunctionCode / UpdateFunctionConfiguration leaves `LastUpdateStatus` `InProgress` for about 3 s. Meanwhile Invoke answers 409 `ResourceConflictException` "... currently in the following state: Pending" and a second update answers 409 "An update is in progress for resource: <arn>". The API waits for the function to be ready before each update and after create, deploy, configuration saves and publishing, so a save takes about 3 s. DeleteFunction of a durable function answers 202 and the function stays listed, `Deleting`, for about 3 s; the API waits until it is gone, so a list fetched after the delete no longer shows it.
- **Roles:** CreateFunction does not check that the role exists. The AWS managed policies `AWSLambdaBasicExecutionRole` and `AWSLambdaSQSQueueExecutionRole` exist in IAM, the second one since release 1.0.1407. Since then AttachRolePolicy refuses an AWS managed policy that does not exist. "Create a new role with basic Lambda permissions" is done as in the console: role `<function>-role-<8 random characters>` under `/service-role/`, trust policy for `lambda.amazonaws.com`, and a customer managed policy `AWSLambdaBasicExecutionRole-<uuid>` (logs:CreateLogGroup on `arn:aws:logs:<region>:<account>:*`, logs:CreateLogStream and logs:PutLogEvents on `/aws/lambda/<function>:*`). Deleting a function leaves the role and policy, as in AWS.
- **Logs:** output reaches `/aws/lambda/<function>` only when the execution role allows the logs actions (an inline or attached policy both work); without them nothing is written and no error is shown. Each invocation gets its own log stream `YYYY/MM/DD/[$LATEST]<request id without dashes>`. FilterLogEvents with `"REPORT RequestId"` works, and `?"REPORT RequestId" ?"platform.report"` matches the reports of both log formats. StartLiveTail answers a session start and a few empty updates and then ends the stream, even when the function writes logs meanwhile, so Live Tail polls FilterLogEvents instead. Logs Insights queries work, including `@type = "REPORT"` with the derived fields `@duration`, `@billedDuration`, `@memorySize` and `@maxMemoryUsed` (bytes), `like` with a regular expression, `sort <field> desc`, `stats` and simple arithmetic in `fields`; `sort by` fails, and so did a chain of several divisions sorted by its alias, so the API computes GB-seconds itself. In the JSON log format `@type = "REPORT"` matches nothing; the records give fields such as `type`, `record.requestId` and `record.metrics.billedDurationMs`, and a timeout shows only as `"status":"timeout"` in the `platform.runtimeDone` and `platform.report` records.
- **Invoke:** `LogType: Tail` returns the last 4096 bytes. The REPORT line has `Duration`, `Billed Duration`, `Memory Size`, `Max Memory Used` and, on a cold start, `Init Duration`, tab separated. In the JSON log format the tail holds one JSON record per line, and the report is the `platform.report` record with `record.requestId`, `record.status` and `record.metrics` (`durationMs`, `billedDurationMs`, `memorySizeMB`, `maxMemoryUsedMB`, `initDurationMs`). Errors come back with status 200, `FunctionError: Unhandled` and `{"errorMessage","errorType","requestId","stackTrace"}`; Python syntax and import errors are `Runtime.ImportModuleError`. A non-JSON payload is refused with 400 `InvalidRequestContentException`. `InvocationType: Event` answers 202, `DryRun` 204.
- **Code:** GetFunction returns `Code.Location` on the emulator itself (`https://127.0.0.1:9297/awslambda-<region>-tasks/snapshots/...`, presigned, 10 minutes); it serves the zip with the emulator CA, so the API downloads it with the session's HTTPS agent, unzips it with fflate and rezips it on Deploy (other entries, binary files included, are kept). Packages over 10 MB are not opened; text files over 1 MB (or 4 MB in total) are listed but not opened.
- **Versions and aliases:** PublishVersion always creates a new version, even when nothing changed (AWS returns the existing one). Deleting a version that an alias points at answers 409 "Unable to delete version because the following aliases reference it: [<alias>]". Weighted aliases work; deleting a missing alias reports success. UpdateFunctionConfiguration on a qualified ARN answers 400.
- **Resource-based policy:** GetPolicy answers 404 `ResourceNotFoundException` for an empty policy; the API turns that into an empty statement list when the function exists. AddPermission and RemovePermission work. (Release 1.0.1111, probed 2026-12-08:) AddPermission accepts statement IDs of `[A-Za-z0-9_-]`, at most 100 characters, like the AWS API; a period answers 400 `ValidationException`. A taken statement ID answers 409 `ResourceConflictException`. An account ID principal is stored as `arn:aws:iam::<account>:root`. A source ARN is stored as an `ArnLike` `AWS:SourceArn` condition and a source account as `StringEquals` `AWS:SourceAccount`.
- **Triggers (event source mappings):** SQS mappings work and the emulator really polls the queue and invokes the function (a message sent to the queue showed up in the function's log within a few seconds). CreateEventSourceMapping answers 400 `InvalidParameterValueException` "The function execution role does not have permissions to call ReceiveMessage on SQS" when the role lacks SQS permissions, so the default new role cannot have an SQS trigger until a policy is added in IAM. A second mapping for the same queue and function answers 409. A mapping to a missing queue is accepted when it starts disabled. States go `Creating` then `Enabled`/`Disabled`, and `Updating` then `Enabled`/`Disabled`. (Probed 2026-12-08:) DeleteFunction keeps the function's mappings, as in AWS, and they keep their state; DeleteEventSourceMapping answers at once and the mapping is gone within 5 seconds.
- **Other event sources:** DynamoDB streams, Kinesis streams, provisioned MSK clusters and RabbitMQ brokers deliver through mappings. A mapping answers 409 `ResourceInUseException` to a change while it is `Creating` or `Updating`. `ListEventSourceMappings` leaves out filters that a KMS key encrypts, `GetEventSourceMapping` returns them; the key policy must let `lambda.amazonaws.com` decrypt. S3, SNS, EventBridge rules, Scheduler, CloudWatch Logs filters, API Gateway (HTTP, REST and WebSocket), Application Load Balancers and Cognito user pools invoke the function when the resource-based policy allows them.
- **Function URLs:** CreateFunctionUrlConfig, Get, Update, List and Delete work. The URL is `https://127.0.0.1:9297/_aws/lambda-url/<32 hex>/` and serves requests (payload format 2.0, path and query passed through). With auth type `AWS_IAM` unsigned requests get 403 `{"Message":"Forbidden"}`. A public URL needs two statements, as in AWS: `lambda:InvokeFunctionUrl` (`FunctionURLAllowPublicAccess`) and `lambda:InvokeFunction` with `lambda:InvokedViaFunctionUrl` (`FunctionURLAllowInvokeAction`); with either one alone every request gets 403. Like the console, the API adds both for auth type `NONE` and removes both for `AWS_IAM` and on delete. CORS works: a request from an allowed origin gets `Access-Control-Allow-Origin` (and the exposed headers and credentials flag), a preflight gets the allowed methods, headers and max age, and other origins get no CORS headers. Turning CORS off is an update with an empty `Cors` object, after which Lambda answers `{}`.
- **Metrics (probed 2026-11-15):** every Invoke publishes AWS/Lambda metrics at once: ListMetrics and GetMetricData return them on the first poll, about 0.1 s after the call returned, at one-minute resolution (timestamps on whole minutes). After a synchronous invoke: `Invocations`, `Duration` and `ConcurrentExecutions` (dimension `FunctionName`; `Invocations` and `Duration` also with `FunctionName,Resource`). `Errors` appears only after a failed invocation (value = failed count); a successful one records no `Errors` datapoint (AWS records 0). `Throttles` was never published. An asynchronous invoke adds `AsyncEventsReceived` and `AsyncEventAge` (the age arrives when the queued event runs); `AsyncEventsDropped`, `DestinationDeliveryFailures`, `DeadLetterErrors` and, for stream and queue mappings, `IteratorAge` are published when they happen. `RecursiveInvocationsDropped` never appears: the emulator does not stop a recursive loop, whatever the function's recursive loop setting. Metrics also carry the `FunctionName,Resource` dimension, where Resource is the function name for unqualified and `$LATEST` invocations, `<name>:<version>` or `<name>:<alias>`, and `FunctionName,ExecutedVersion` for versions and aliases. Metric math expressions work (`100 - 100 * err / MAX([err, inv])` returned 50 for 2 errors in 4 invocations). Metrics live in memory and go when the emulator restarts.
- **Other:** ListFunctions pages with `NextMarker`; an unknown layer name answers an empty ListLayerVersions instead of 404, and a function keeps working with a layer version that was deleted; GetAccountSettings and GetFunctionConcurrency work. Test events: there is no EventBridge Schemas client in Playground, so they are kept in the browser.
- **AWS IoT rules:** CreateTopicRule, GetTopicRule, ListTopicRules, ReplaceTopicRule and DeleteTopicRule work, and a rule with a Lambda action invokes the function with the published message as the event. A publish must be signed with SigV4 for the service `iotdata` (`POST /topics/<topic>?qos=0` on the emulator endpoint); unsigned it answers 403.
- **Settings of a version:** a published version keeps its own resource-based policy (AddPermission, GetPolicy and RemovePermission with `Qualifier`), event invoke configuration and event source mappings, and services can target its ARN `<function ARN>:<n>` (an EventBridge target invokes the version, whose log streams are `[<n>]`). Every Lambda operation takes `<name>:<n>` as the function name. UpdateFunctionConfiguration on a version answers 400 "This API only supports unqualified ARN or $LATEST", so a version's dead-letter queue cannot change. ListEventSourceMappings with a bare function name also returns the mappings of its versions and aliases, so the API keeps only those whose function ARN has no qualifier. CreateFunctionUrlConfig refuses a version number as the qualifier.
- **Durable executions:** an invocation of a durable function (Python only) starts an execution named by `DurableExecutionName` or a generated ID, with the ARN `<function ARN>:<qualifier>/durable-execution/<name>/<id>`. ListDurableExecutionsByFunction lists every qualifier without `Qualifier` and takes one status in `Statuses`; GetDurableExecution returns the input, the result or error, the version and the durable settings; GetDurableExecutionHistory with `IncludeExecutionData` returns ExecutionStarted, StepStarted and StepSucceeded (with the attempt), WaitStarted (seconds and scheduled end), WaitSucceeded and the final event. StopDurableExecution stops a running execution at once (status STOPPED, an empty error) and answers success again for a stopped one. PauseDurableExecution and ResumeDurableExecution answer success, but the execution stays RUNNING and its wait goes on; on a finished execution they answer 409.
- **Web Functions:** the answers give `createdAt`, `updatedAt` and `lastModified` as epoch seconds, which the AWS SDK refuses ("RFC-3339 date-times must be expressed as strings"), so the API rewrites them to ISO text before the SDK reads them. Node.js 18.x to 26.x revisions serve requests on the `PORT` variable; Python revisions are accepted but every request answers 503 "No web function code is serving this endpoint." `AWS_IAM` endpoints answer 403 unsigned and 200 when signed with SigV4 for the `lambda` service. A revision takes a network connector version (`<connector ARN>:<version>`); a plain connector ARN answers 400. An endpoint without revision weights serves the latest revision, and a revision that an endpoint serves can't be deleted (409). `throttleConfig.rateLimit` takes only 0, 100 to 1000 in steps of 100 and 1000 to 10000 in steps of 1000 (other values answer 400 "Member must satisfy enum value set"), and `scalingConfig.maxEnvironments` 2 to 10000. UpdateWebFunctionEndpoint keeps a limit when its config is left out and removes it when the config is empty (`throttleConfig: {}`). Requests are served at a rate limit of 0 too. No logs or metrics are written. Revision IDs count up across all functions.
- **MicroVMs:** the AWS managed base image `al2023-1` has versions 0 and 1, ARM_64 only; each image version gets one build per Graviton generation. The MicroVM endpoint is given as `0.0.0.0:<port>`, reached on `127.0.0.1`, and every request needs the headers of a token (403 without). An image or MicroVM given a network connector that is not active yet silently gets internet access instead; a MicroVM takes internet access unless its own run names a connector, whatever its image uses. Hooks are stored but never called. No logs are written, even to a custom log group. Terminated MicroVMs stay in ListMicrovms. Deleting an image with running MicroVMs answers 400. An image name the emulator does not know answers 400 `ValidationException` "Invalid ARN format: <name>" (for the image, its versions and its builds), which the API turns into a 404; an unknown MicroVM ID answers 404. One image version is active at a time: building or activating a version makes the others inactive.
