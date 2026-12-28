# AWS Secrets Manager screen specs

AWS Secrets Manager, secrets in one Region (Wave 4). Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/secretsmanager.md` records what is built and what is left out.

## Captures

The captures are git-ignored: they hold the account ID, the signed-in user, a Lambda function name and sample code. Never copy a value from them into the repo. The account had no secrets, so nothing in them names a secret; the "example" name and the description placeholder on step 2 are the console's own samples. Extract with a small Node script kept outside the repo, never by reading a file whole. The page is inline in `<main>` (no content iframe).

The store wizard and the list come from thirteen saved console pages of 2026-11-21:

| File                                   | Screen                                                                 | Console URL                                          |
| -------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------- |
| `01-secrets-list.html`                 | Secrets list, empty                                                    | `/secretsmanager/listsecrets`                        |
| `02-store-step1-rds-credentials.html`  | Step 1, Credentials for Amazon RDS database                            | `/secretsmanager/newsecret` (the step is page state) |
| `11-store-step1-documentdb.html`       | Step 1, Credentials for Amazon DocumentDB database                     | the same                                             |
| `13-store-step1-redshift.html`         | Step 1, Credentials for Amazon Redshift data warehouse                 | the same                                             |
| `12-store-step1-other-database.html`   | Step 1, Credentials for other database                                 | the same                                             |
| `03-store-step1-other-key-value.html`  | Step 1, Other type of secret, Key/value                                | the same                                             |
| `04-store-step1-plaintext.html`        | Step 1, Other type of secret, Plaintext                                | the same                                             |
| `05-store-step1-managed-external.html` | Step 1, Managed external secret, vendor list page 1 of 5, no card open | the same                                             |
| `06-store-step2-configure.html`        | Step 2, Configure secret                                               | the same                                             |
| `07-store-step2-permissions.html`      | Step 2 with the resource policy editor open (cancelled)                | the same                                             |
| `08-store-step2-replicate.html`        | Step 2 with Replicate secret expanded, no Region added                 | the same                                             |
| `09-store-step3-rotation.html`         | Step 3, rotation off, schedule fields disabled                         | the same                                             |
| `10-store-step4-review.html`           | Step 4, Review of an Other type of secret (left with Cancel)           | the same                                             |

The secret page comes from 21 saved console pages of 2026-12-28, of a secret with one key/value pair: every tab, the "Actions" menu, the dialogs "Edit rotation configuration" (rotation off and on), "Rotate secret", "Replicate secret" and "Disable secret and schedule deletion", the policy editor, a stored policy, and the page of a secret that is scheduled for deletion. Step 3 of the wizard was saved again with the time units open and with weeks and months.

Built without a capture (from console conventions):

- On the secret page: the retrieved value, a secret with replicas, and the dialogs Edit description, Edit encryption key, Edit secret value, Edit tags, Delete resource policy and Remove replicas.
- "Window duration" on the Rotation tab.
- "Owning service" and "Primary Region" in the secret details.
- The rotation strategy.
- The list's "Show secrets scheduled for deletion" preference.
- The list with rows, its pagination and preferences, and the "Create" dropdown's items (the dropdown was never opened).

## Shared chrome

- **Browser title:** the console reads "Secrets | Secrets Manager | `<region>`" (list) and "Store a new secret | Secrets Manager | `<region>`" (every wizard step). Playground builds `<page> | Secrets Manager | us-east-1`; the secret page is `<secret name>`.
- **Breadcrumbs** (captured): "AWS Secrets Manager" > "Secrets" > `<page>` ("Store a new secret", or the secret name on the secret page).
- **Side nav** (captured verbatim): title "AWS Secrets Manager", one item "Secrets". The wizard opens with the nav closed (`closesNavigation`), as form pages do.
- **Services menu:** category "Security, Identity, & Compliance", next to IAM and Cognito. Icon `Arch_Security-Identity/Arch_AWS-Secrets-Manager`.

## Playground routes

| Path                                | Page                                                                |
| ----------------------------------- | ------------------------------------------------------------------- |
| `/secretsmanager`                   | Redirects to the list                                               |
| `/secretsmanager/listsecrets`       | Secrets list (the console's own path)                               |
| `/secretsmanager/newsecret`         | Store a new secret (registered before the param route)              |
| `/secretsmanager/secret/:name?tab=` | Secret page; `:name` is URL-encoded (names hold `/`, `+`, `=`, `@`) |

The API is mounted at `/api/secretsmanager` and addresses a secret as `/secrets/<encoded name or ARN>`.

## Secrets list

- **Header:** "Secrets" (with "(n)" when the list has rows, convention). Under the title: "Last updated `<date>`" (the console's format, "November 21, 2026 at 8:06 AM (UTC+02:00)"), from the time the list was fetched.
- **Actions, in order:** refresh (icon only, aria "Refresh secrets list"), then the "Create" dropdown (aria "Create a secret or a cross-account replica") with one item, "Store a new secret". The console's cross-account replica item is left out: the emulator runs one account. "Recommended actions" is left out (it reads Security Hub findings).
- **Filter:** placeholder "Filter secrets by name, description, tag key, tag value, owning service or primary Region"; matches those six fields, case-insensitive.
- **Columns:** "Secret name" (link to the secret page), "Description" ("-" when empty), "Last retrieved (UTC)" (a date only, because Secrets Manager records the day, not the time: "November 21, 2026"), "Created on (UTC)" ("November 21, 2026 at 08:47:08"). Sorting on every column; default by name.
- **Selection:** none (the capture's "secrets table selection" is the table label; no row actions exist).
- **Pagination and preferences:** page size (10, 25, 50) and a custom preference "Show secrets scheduled for deletion" (convention, off by default). When it is on, the list adds `IncludePlannedDeletion` and a "Deleted on (UTC)" column; the name cell of such a secret also reads "Scheduled for deletion" in a warning status.
- **Empty state:** "No secrets" and the "Store a new secret" button (captured).
- **Managed secrets:** a secret owned by another service, for example the RDS master user secret `rds!db-<uuid>` or `rds!cluster-<uuid>`, is listed like the others.

## Store a new secret

A Cloudscape `Wizard` with the captured steps: "Choose secret type", "Configure secret", "Configure rotation" ("- optional"), "Review". Footer: "Cancel", "Previous", "Next", and "Store" on the last step.

### Step 1: Choose secret type

Container "Secret type" (Info). Tiles in captured order, the first one selected by default:

| Tile                                           | Description                                            | Playground                                      |
| ---------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------- |
| Credentials for Amazon RDS database            | -                                                      | Built                                           |
| Credentials for Amazon DocumentDB database     | -                                                      | Built                                           |
| Credentials for Amazon Redshift data warehouse | -                                                      | Built, without the Data warehouse table (below) |
| Credentials for other database                 | -                                                      | Built                                           |
| Managed external secret ("New" badge)          | Secrets vended by your third-party software platforms. | Left out (see "Emulator behaviour")             |
| Other type of secret                           | API key, OAuth token, other.                           | Built                                           |

**Database credential types** (RDS, DocumentDB, Redshift, other database):

- Container "Credentials" (Info): "User name", "Password", and the checkbox "Show password" (the password input switches between `password` and `text`).
- Container "Encryption key" (see "Encryption key" below).
- **RDS:** container "Database" (Info) with a single-select table: filter placeholder "Search instances", columns "DB instance", "DB engine", "Status", "Creation date (UTC)", table label "RDS selection", empty "No databases". It lists the emulator's DB instances except DocumentDB and Neptune ones.
- **DocumentDB:** container "Database" (Info), filter "Search clusters", columns "DB cluster", "Status", "Creation date (UTC)", label "DocumentDB selection", empty "No databases". It lists DB clusters with engine `docdb` (filtered by Playground: the emulator ignores the engine filter).
- **Redshift:** the console's "Data warehouse" table (filter "Search data warehouse", columns "Data warehouse ID", "Serverless", "Status", "Creation date (UTC)") is left out: it needs two Redshift SDK packages, and Playground has no Redshift console, so it would always be empty (decided 2026-11-21).
- **Other database:** container "Database" (Info): radio group with "MariaDB", "MySQL", "PostgreSQL", "Oracle Database", "SQL Server", then "Server address", "Database name", "Port".
- **Deviation:** choosing a database is optional in Playground (the console requires one). The emulator does not check the database (probed), so with nothing chosen the secret stores the user name and password only. A "Clear selection" button under the table (convention) undoes a choice, since a single-select table cannot deselect. The other-database engine radio starts with nothing chosen, so an engine is stored only when picked.

**Other type of secret:**

- Container "Key/value pairs" (Info) with two tabs, "Key/value" and "Plaintext".
- Key/value: rows with "Secret key", "Secret value" and "Secret value type" (a select whose only option is "String", as captured), a remove button per row (none while only one row is left, as captured), and "+ Add row". One empty row to start. While two rows share a key, switching to Plaintext is refused with a note, because a JSON object keeps one value per key (convention).
- Plaintext: a toggle "View as JSON" with the description "Formats JSON with indentation for display only. Does not affect the stored secret.", and the JSON editor (`JsonEditor`), starting with the captured `{"": ""}` template built from the rows. With the toggle on and valid JSON, a separate read-only editor shows the JSON indented, and nothing it reports changes the value; the stored text is what was typed. Deviation: the console starts with the toggle on and its editor stays editable; Playground starts with it off, because its JSON view is read-only.
- Switching tabs converts: rows become a JSON object of strings; JSON that is a flat object of strings becomes rows. Anything else stays in Plaintext, and the Key/value tab then shows an alert that the secret cannot be shown as key/value pairs (convention).

**Encryption key** (every type): container "Encryption key" (Info), description "You can encrypt using the KMS key that Secrets Manager creates or a customer managed KMS key that you create.", a select (placeholder "Enter a KMS Key") with "aws/secretsmanager" first and selected, then every enabled customer managed key (its alias, or its key ID when it has none). A refresh button (aria "Refresh encryption key list"), the external link "Add new key" and "Last updated `<date>`" sit next to it. The link opens the customer managed keys of Playground's KMS console in a new tab, as the console's does; after a key was made there, the refresh button shows it. The Edit encryption key modal has the link too, and the key of a replica Region does not, as captured. With "aws/secretsmanager", `KmsKeyId` is omitted from CreateSecret.

**Validation:** at least one key/value row with a key, keys unique; plaintext not empty; user name and password required for database types; for other database, port a number from 1 to 65535 when given.

### Secret value JSON

Built from the AWS doc "JSON structure of AWS Secrets Manager secrets" (`reference_secret_json_structure.html`). Keys are case-sensitive; numbers stay numbers.

| Type                  | With a database chosen                                                                                             | With none              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| RDS                   | `username`, `password`, `engine`, `host`, `port`, `dbInstanceIdentifier` (plus `dbname` when the instance has one) | `username`, `password` |
| DocumentDB            | `username`, `password`, `engine: "mongo"`, `host`, `port`, `ssl: true`, `dbClusterIdentifier`                      | `username`, `password` |
| Redshift              | -                                                                                                                  | `username`, `password` |
| Other database        | `username`, `password`, `engine`, `host`, `port`, `dbname` (each only when filled)                                 | -                      |
| Other type, key/value | the rows as a JSON object of strings                                                                               | -                      |
| Other type, plaintext | the text as typed                                                                                                  | -                      |

- RDS `engine` maps the instance engine to the doc's values: `aurora-postgresql` and `postgres` to `postgres`, `aurora-mysql` and `mysql` to `mysql`, `mariadb`, `oracle-*` to `oracle`, `sqlserver-*` to `sqlserver`; other engines are stored as they are.
- RDS `host`: the emulator publishes `0.0.0.0` for its listeners; Playground stores the emulator's host (`127.0.0.1`) instead, as the RDS pages show it, so a client on this machine can dial it.
- With the alternating users strategy, a value that has an `engine` also gets `masterarn`, the ARN of the secret that performs rotation.
- Other database `engine`: `mariadb`, `mysql`, `postgres`, `oracle`, `sqlserver`.

### Step 2: Configure secret

- Container "Secret name and description" (Info):
  - "Secret name", description "A descriptive name that helps you find your secret later.", constraint "Secret name must contain only alphanumeric characters and the characters /_+=.@-". Required, at most 512 characters. A name that already exists sends the user back here with the emulator's message.
  - "Description - optional", placeholder "Access to MYSQL prod database for my AppBeta" (the console's own sample), constraint "Maximum 250 characters."
- "Tags - optional": `TagsEditor`, empty text "No tags associated with the secret.", button "Add". Keys starting with `aws:` are refused (reserved).
- "Resource permissions - optional" (Info): description "Add or edit a resource policy to access secrets across AWS accounts.", button "Edit permissions". It opens the editor of capture 07 inline: buttons "Cancel" and "Save", the JSON editor starting with `{"Version": "2012-10-17", "Statement": []}`. Save checks the policy with ValidateResourcePolicy and lists each error under the editor; only a valid policy is kept. A button "Add new statement" sits under the editor and the "Edit statement" panel next to it (below). The console's Security / Errors / Warnings / Suggestions counters come from IAM Access Analyzer, which needs another SDK package, so they are left out. When a policy is kept, the container shows it read-only with "Edit permissions" and "Remove".
- "Edit statement" panel, in the wizard and on the secret page. Without a selected statement it shows, as captured, the heading, "Select a statement", "Select an existing statement in the policy or add a new statement." and the button. For a selected statement the console has "Remove", "Add actions for Secrets Manager" with "Search actions" and a check box for each action, "Add a principal" and "Add a condition - optional" with an "Add" button each. It can only add principals and conditions. Playground has a form that also shows and changes what the statement has (deviation):
  - The console selects the statement at the cursor. Playground has a select with the Sid of each statement, or "Statement `<n>`".
  - "Add new statement" adds `Statement<n>` with Allow, no principal, no action and Resource `*`, and opens it. "Remove statement" takes the selected one out.
  - The form has "Principals" (type "AWS account, user or role", "AWS service" or "Federated users", and the value; `*` for everyone) and the fields of IAM's visual editor: effect, service (Secrets Manager only, as its policies take no other), actions from the list, resources and request conditions.
  - The text of the editor stays the one that is saved. A change in the form writes only the edited part of the statement, and the form follows what is typed in the editor. `Version` is added only to a policy that has no statements yet.
  - A principal, ARN or condition row that is not complete is not written yet: the text keeps the last complete state, and a line under the rows says so. Save is refused then, with an error at the field and "`<statement>`: complete or remove the rows with an error." under the editor, and so is another statement ("Complete or remove the rows with an error first."). Two conditions with the same operator and key are such an error too. ValidateResourcePolicy finds neither an empty condition nor an action that does not exist.
  - Save also names what a statement still needs, for example "`<statement>`: add a principal.", "`<statement>`: choose at least one action." or "`<statement>`: add an ARN, or choose All.". The emulator only says "This resource policy contains a syntax error." for some of these.
  - Some statements can be edited in JSON only, and the panel says why: `NotPrincipal`, `NotAction`, wildcards such as `secretsmanager:Get*`, other principal types, an empty value next to others in a condition, and condition values with commas or outer spaces, because the form separates values with commas.
  - A policy that has the same key twice in one object, such as two `StringEquals` in a condition, can be edited in the editor only. The form writes the policy again from its parsed form, which has only the last one, so the panel says so and "Add new statement" is off.
  - In the wizard, "Next" is refused while the editor has changes that are not saved: "The resource policy is not saved", "Choose Save to keep your changes, or Cancel to drop them." under the editor. The open editor stays as it is when the user goes back to step 1 and returns.
- "Replicate secret - optional": expandable section, which opens again when "Next" finds an error in it, description "Create read-only replicas of your secret in other Regions. Replica secrets incur a charge." and "Learn more in the User Guide." (an external link to the AWS doc). Inside, "Choose a Region to create a read-only replica of your secret." (Info), "Replica secrets contain the same secret value and metadata.", then rows of "AWS Region" (a select of the commercial Regions except us-east-1) and "Encryption key" (the same select as step 1, with its refresh button; both are disabled until a Region is chosen), the error "Region needs to be selected", and "Add Region". Playground adds an info alert (convention): "Playground runs one Region, us-east-1. The emulator records each replica and reports it as in sync, but no second Region is running, so a replica cannot be opened."

### Step 3: Configure rotation - optional

- Container "Configure automatic rotation" (Info): "Configure AWS Secrets Manager to rotate this secret automatically.", toggle "Automatic rotation" (off by default). While it is off, every field below is disabled, as captured.
- Container "Rotation schedule" (Info): two tiles side by side (group label "Rotation schedule") and the fields of the chosen one:
  - "Schedule expression builder" (default): "Time unit" (select: "Hours", "Days", "Weeks", "Months") and the fields of the unit, side by side:
    - "Hours" and "Days": the number of units, labelled with the unit. It starts at 23 hours, as captured. Builds `rate(<n> hours)` (4 to 23) or `rate(<n> days)` (1 to 999).
    - "Weeks": the number of weeks (empty at first), "Day of week" (a select, "Monday" at first) and "Start time - optional" (placeholder "21", "Use 24-hour format, UTC+0."). Builds `cron(0 <hour> ? * MON *)`, at 0:00 without a start time. Only 1 week is taken, because cron() can't skip weeks (what AWS builds for more is not known); the error names days as the way out.
    - "Months": the number of months (empty at first), "Start day" (a select, "First" at first; "Second", "Third", "Fourth" and "Last" are not captured), "Day of week" and "Start time - optional". Builds `cron(0 <hour> ? * MON#1 *)`, `cron(0 <hour> ? 1/<n> MON#1 *)` or, for the last one, `MONL`. 1, 2, 3, 4, 6 and 12 months are taken: with any other number the distance would not be even, because cron() starts again every January.
    - Another time unit empties the number.
    - A stored expression opens in the builder when the builder writes exactly the same text. Any other one, such as `cron(0 8 ? * MON,SAT *)` or `cron(0 8 15 * ? *)`, opens as "Schedule expression".
  - "Schedule expression": a text field for `rate(...)` or `cron(...)`.
  - "Window duration - optional", placeholder "4h", "Enter the time in hours." (stored as `Duration: "<n>h"`, 1 to 24; the field takes "4" and "4h"). The form also refuses what Secrets Manager refuses: a window longer than the hours between two rotations, and one that goes past midnight UTC after the start time of a cron().
  - Checkbox "Rotate immediately when the secret is stored. The next rotation will begin on your schedule." (checked by default).
- Container "Rotation function" (Info): "Lambda rotation function" (Info), "Choose a Lambda function that can rotate this secret.", a select of the functions from `GET /api/lambda/functions` (placeholder "Lambda rotation function", filter "Search for a Lambda function..."), a refresh button beside it (aria "Refresh Lambda functions") and under it the external link "Create function", which opens the Playground Lambda create page in a new tab. Required when rotation is on. Playground adds a constraint text (convention): "The function needs a resource-based policy that lets secretsmanager.amazonaws.com invoke it, and an execution role that can call Secrets Manager."
- "Rotation strategy" (Info, built without a capture), in the same container: "Single user" (default) or "Alternating users". It shows only when the stored value names a database engine, which is what AWS's rotation functions for databases read first: for "Credentials for other database" with an engine, and for RDS and DocumentDB with a chosen database. Alternating users needs "Secret that performs rotation" (the name on the captured review page), a select of the other secrets with a refresh button. Its ARN is stored in the value as `masterarn`, and a text under the choice says so.

### Step 4: Review

Containers as captured (h2), each value "-" when unset:

- "Secret type": "Secret type" (the tile label), "Encryption key" ("aws/secretsmanager" or the key).
- "Secret configuration": "Secret name", "Description", "Tags" (key = value lines), "Resource permissions" (the policy in a JSON block, or "-"), "Secret replication" ("Disabled", or the Regions).
- "Rotation schedule": "Automatic rotation" ("Disabled" or "Enabled"), "Rotation schedule" (the expression and window).
- "Rotation function": "Lambda rotation function" (the function name), "Secret that performs rotation" (the name of the chosen secret with alternating users, else "-").
- The console's "Sample code" container is left out of the review: the secret does not exist yet. The secret page has it.

### Store sequence

1. `POST /api/secretsmanager/secrets` (CreateSecret with name, description, KMS key, the value, tags and replica Regions). A 409 returns to step 2 with the name error; any other error stays on Review with an error flash.
2. If a policy was kept: `PUT /secrets/<name>/policy` (PutResourcePolicy with `BlockPublicPolicy: true`).
3. If rotation is on: `PUT /secrets/<name>/rotation` (RotateSecret with the function, rules and `RotateImmediately`).
4. Then the secret page opens with a green flash "Secret `<name>` stored." If step 2 or 3 failed, the secret page also shows an error flash that names the part that was not applied and the emulator's message.

## Secret page

- **Header:** h1 the secret name. Breadcrumbs "AWS Secrets Manager" > "Secrets" > `<name>`.
- **Alerts under the header:**
  - Scheduled for deletion (info): "This secret has been scheduled for deletion." The page then shows only "Secret details", with "Cancel deletion" (RestoreSecret, then a green flash) in place of "Actions" and with "Deleted on" ("12/28/2026", the day it was marked). It has no tabs, and the resource policy is not read, as the emulator refuses both the read and every change.
  - Managed by another service (info, built without a capture): "This secret is managed by `<service>`. You can view it, retrieve its value, rotate it immediately, replicate it, and change its tags and resource permissions here. Change everything else in `<service>`." (`rds` reads "Amazon RDS".) The actions the emulator refuses on such a secret are disabled with that reason.
- **"Secret details"** container, above the tabs and so visible from each of them: refresh (icon only, aria "Refresh secret details"; reads the whole secret again) and the "Actions" dropdown (aria "Secret details actions"): "Edit description", "Edit encryption key", "Delete secret". Two columns with a divider: left "Encryption key", "Secret name" and "Secret ARN", each with a copy button; right "Secret description" and "Secret type" (the `Type` of the secret, "-" without one). Playground adds "Owning service" when there is one, and "Primary Region" when the secret has replicas.
- **Tabs** (aria "Secret details tab"): "Overview" (default), "Rotation", "Versions", "Replication", "Tags"; the tab is kept in `?tab=`.

### Overview tab

- **"Secret value"** (Info) container: "Retrieve and view the secret value." and the button "Retrieve secret value". Nothing is fetched before it is clicked. Then the value shows in the tabs "Key/value" (a table "Secret key", "Secret value"; shown only when the value is a flat JSON object) and "Plaintext" (a read-only JSON block), with "Edit" in the header and "Hide secret value" (convention) to hide it again. The value is not cached beyond the page. A binary secret reads "This secret holds binary data, which the console does not show." (convention).
- **Edit secret value** modal: the Key/value and Plaintext editor of step 1, "Cancel" and "Save" (PutSecretValue; the old version becomes AWSPREVIOUS). The save names the version that the shown value came from. When another version is current by then, such as after a rotation, the API answers 409, the modal keeps what was typed and says that a second save replaces the new value; Cancel retrieves the new value. A save without a change stores nothing.
- **"Resource permissions - optional"** (Info) container: the description of step 2, and the policy in a JSON block with a copy button. Without a policy the body is empty, as captured. Buttons "Edit permissions" (the step 2 editor) and "Delete" (DeleteResourcePolicy, after a confirmation modal). When the policy changed since the editor was opened, the save is refused (409), the editor shows the stored policy next to the typed one, and a second save replaces it. The open editor keeps its text while another tab is open. A save without a text asks for a policy and says how to take the stored one away; nothing is sent.
- **"Sample code"** container: "Use these code samples to retrieve the secret in your application.", with the console's tabs "Caching Clients" (Python 3) and "SDK Clients" (JavaScript, Python 3). The samples are Playground's own, hold the name of the secret and do not print the value. Under each sample, a second block has the command that installs its packages and the variables that point it at the emulator: `AWS_ENDPOINT_URL`, `AWS_SHARED_CREDENTIALS_FILE`, and `NODE_EXTRA_CA_CERTS` (JavaScript) or `AWS_CA_BUNDLE` (Python).
- **Left out:**
  - "Recommended actions" in the details header: it reads Security Hub findings, and the emulator has no Security Hub.
  - The editor as a page of its own: the console opens "Edit resource permissions" with "Cancel" and "Save" in the header. Playground edits in the container.
  - "System-managed resource policies": ListResourcePolicies answers policy names only, and on the emulator only the user's own policy ("default"). A cross-account replica needs a second account.
  - The sample code tabs "AWS Workload Credentials Provider", "EKS add-on" and "Lambda Extension": they need software that the emulator does not run.
  - The other languages of "Caching Clients" and "SDK Clients": not tried against the emulator.
- **Edit description** modal: "Description" with "Maximum 250 characters.", "Cancel", "Save" (UpdateSecret).
- **Edit encryption key** modal: the encryption key select, "Cancel", "Save" (UpdateSecret with `KmsKeyId`; versions keep the key they were made with).
- **Disable secret and schedule deletion** modal: "You are attempting to delete the primary secret **`<name>`** in **us-east-1**. This secret has never been accessed. Secrets Manager requires a minimum waiting period of 7 days before deleting a secret. You will not be able to retrieve the secret once it is scheduled for deletion." (for a secret that was read: "This secret was last accessed on `<date>`.", convention), then "Waiting period" with "days" behind the field, "Must be from 7 to 30 days.", default 30. Buttons "Cancel" and "Schedule deletion". Success returns to the list with the flash "Secret `<name>` is scheduled for deletion on `<date>`." (the `DeletionDate` DeleteSecret answers). A secret with replicas is refused by the emulator; the modal shows its message.

### Rotation tab

- Container "Rotation configuration" (Info) with the button "Edit rotation", and "Rotate secret immediately" before it while rotation is on. One column: "Rotation status" ("Enabled" success, or a grey "Disabled"), "Rotation schedule" (the expression, or "Every `<n>` days"), "Last rotated date (UTC)", "Next rotation date (UTC)" ("The next rotation is scheduled to occur on or before this date."; "Tue, December 29, 2026 at 15:59:59 UTC"), "Lambda rotation function" ("The Lambda function that has permissions to rotate this secret.", a link to the Playground function page). Playground adds "Window duration" after the schedule when there is one.
- **Edit rotation configuration** dialog: the three containers of step 3 without their Info links, as wide as the window allows, with "Cancel" and "Save" on the left.
  - "Hours" is empty for a secret without a schedule, as captured, so turning rotation on asks for a number.
  - "Rotate immediately" is checked while rotation is off, as captured. For a secret that rotates already it is not checked (deviation), so that an edit does not rotate by surprise.
- **Saving the dialog:** saving with the toggle on calls RotateSecret with "Rotate immediately" and what changed: the function, or the rules (schedule and window together, as they are replaced together). Turning it off calls CancelRotateSecret, and a save without a change sends nothing. The schedule and its window are one unit. New rules are refused with a 409 when either changed meanwhile, a new function when another one was set, and any change when rotation was switched on or off. Turning rotation on sends the function and the rules, as the modal shows them. After a 409 the modal shows the new settings with the user's changes, names the stored settings that saving again replaces, and a second save goes through.
  - The modal reads its settings from `GET /secrets/<name>/rotation`, which also reads the value for the rotation strategy and answers only the ARN in `masterarn` and the version of the value. This sets "Last retrieved". When the value cannot be read, for example because its key is disabled, the modal says so and shows the other settings.
  - A new strategy is one unit with the version of the value that the modal was opened with (409 when another version is current). The API changes only `masterarn` and leaves the rest of the value as it is. A text says before the save that it adds, changes or removes that key and makes a new version. The value is stored before RotateSecret, because a rotation that starts at once reads it. When Secrets Manager then refuses the rotation, the API puts AWSCURRENT and AWSPREVIOUS back on the versions that had them.
- **Rotate secret** modal: "This secret will be rotated immediately and the rotation schedule will be reset based on the following information:", then "Rotation Schedule" and "Next rotation dates" with their values under them, "Cancel" and "Rotate" on the left. Success: "Rotating your secret `<name>`". The button is not there while automatic rotation is off: RotateSecret turns rotation back on, so rotating would undo the user's choice. A rotation that is still running is refused by the emulator ("A previous rotation isn't complete. That rotation will be reattempted."), shown as the error.

### Versions tab

Table "Secret versions (n)" (Info), read-only, with "Find secret versions" and pages: "Version ID" (with a copy button), "Staging labels" (blue badges, "-" for a deprecated version), "Last accessed" (date only), "Created on (UTC)". Newest first. Lists deprecated versions too (`IncludeDeprecated`). Playground adds a refresh button and the page size.

### Replication tab

- The single-Region info alert from step 2.
- Container "Replicate secret" with the button "Replicate secret to other Regions": "Replication status" ("Disabled", or "Enabled" with replicas), then a table with "Region", "Replication status" (InSync "In sync", InProgress "In progress", Failed "Failed" with the reason under it), "Secret ARN" (the ARN of the primary secret with the Region of the replica), "Encryption key" and "Last accessed date (UTC)". With replicas, Playground adds multi-select and "Remove replicas" (RemoveRegionsFromReplication after a confirmation), and always a refresh button.
- "Replicate secret" modal: "Learn more in the User Guide.", "Choose a Region to create a read-only replica of your secret.", "Replica secrets contain the same secret value and metadata.", the Region rows of step 2, "Cancel" and "Replicate secret", which is disabled until every row has a Region (ReplicateSecretToRegions). The "Info" link is left out, as the dialog would cover the help panel.
- The container "Cross-account replicas" is left out: the emulator has one account.
- "Promote to standalone secret" is left out: it runs in the replica's Region (StopReplicationToReplica refuses a primary secret).

### Tags tab

`TagsTable` of every tag with "Find by key or value..." and sorting by key and value, and "Edit tags": a modal with `TagsEditor` for the tags whose key does not start with `aws:` (those are reserved, shown in the table but kept as they are). Save sends the tags with those the modal was opened with, and only the difference is saved: UntagResource for removed keys, TagResource for added or changed ones. When the second call is refused, the removed tags are set again.

## Emulator behaviour (probed 2026-11-21, release 1.0.553)

Probe scripts kept outside the repo; every resource was named `lc-sm-probe-*` and deleted.

- **Operations:** all 23 work. Release 1.0.1407 also has ListResourcePolicies, which answers names only (`[]` without a policy, "default" with one), and AssociateCrossAccountReplica, which refuses a secret that is not a cross-account replica and does not find a secret in another account.
- **Sample code** (release 1.0.1407): the AWS SDK for JavaScript v3, boto3 and `aws-secretsmanager-caching` read a secret with the variables that the page shows.
- **Errors come back as HTTP 400**, including `ResourceNotFoundException`; Playground maps it by name to 404 and `ResourceExistsException` to 409.
- **Names:** the emulator allows alphanumerics and `-/_+=.@!` (the `!` is for `rds!` names); Playground keeps the console's rule without `!`. Descriptions are not limited to 250 characters by the emulator; Playground keeps the console's limit.
- **UpdateSecret** accepts `KmsKeyId: "alias/aws/secretsmanager"` (how Playground returns a secret to the default key) and an empty description. CancelRotateSecret succeeds on a secret that never had rotation.
- **CreateSecret** accepts any JSON or text without checking a database, a secret with no value, and binary values. A missing KMS key fails with `InvalidParameterException` "The operation failed because of an invalid KMS key". `KmsKeyId` is stored as given (alias name or ARN), and it is absent for the default key.
- **Managed external secrets:** CreateSecret and UpdateSecret accept any `Type` string (even "bogus-type") and store it; DescribeSecret answers it. There is no partner list or validation, and the capture shows only page 1 of 26 partners without their type ids, so the vendor tiles are left out.
- **GetSecretValue** sets `LastAccessedDate` to the day at 00:00 UTC, as AWS does.
- **PutSecretValue** moves AWSCURRENT to the new version and AWSPREVIOUS to the old one; older versions keep no label and show only with `IncludeDeprecated`. `KmsKeyIds` per version reads `DefaultEncryptionKey`.
- **Resource policy:** GetResourcePolicy without a policy answers without `ResourcePolicy`; DeleteResourcePolicy succeeds even without one. PutResourcePolicy with `BlockPublicPolicy: true` refuses a public policy (`PublicPolicyException`). A syntax error, an empty `Statement` included, answers `MalformedPolicyDocumentException` "This resource policy contains a syntax error." The stored policy comes back re-formatted (`"Version" : ...`).
- **Rotation:**
  - RotateSecret answers within milliseconds and invokes the function asynchronously, all four steps (`createSecret`, `setSecret`, `testSecret`, `finishSecret`).
  - Without a resource-based permission for `secretsmanager.amazonaws.com` it fails with `AccessDeniedException` "Secrets Manager cannot invoke the specified Lambda function. Ensure that the function policy grants access to the principal secretsmanager.amazonaws.com."
  - The function runs with its execution role, and IAM is enforced: a role without Secrets Manager permissions fails inside the function. The Node.js runtime ships the AWS SDK and reaches the emulator. A standard rotation function moves AWSCURRENT and sets `LastRotatedDate`; afterwards AWSPENDING stays on the current version.
  - A function that does not finish leaves AWSPENDING on a version with no value, and every later RotateSecret answers "A previous rotation isn't complete. That rotation will be reattempted." CancelRotateSecret turns rotation off (the function ARN and rules stay) and leaves the pending version; RotateSecret with new settings and `RotateImmediately: false` turns it back on.
  - RotateSecret keeps the function when `RotationLambdaARN` is left out and the rules when `RotationRules` is, but it replaces the rules as a whole: without `Duration` the window goes, and `Duration` alone is refused. With `rate(<n> days)` and `cron()` DescribeSecret answers `AutomaticallyAfterDays` too (7 for one day of the week, 31 for one day of the month), so the expression has to be read first.
  - `rate()` takes hours and days only, at most 999 days in the AWS guide (the emulator takes 1000). `cron()` also takes `L`, `SUNL` and `SUN#1`. A window past midnight is refused: "Starting hour and duration must be within a day.", and one longer than the hours of a `rate()`: "Duration cannot be greater than Rate in hour." The emulator accepts minutes other than 0 and a year, which AWS refuses.
  - `rate()` faster than 4 hours is refused: "ScheduleExpression must schedule a rotation no more often than every 4 hours." RotateSecret with no function set: "No Lambda rotation function ARN is associated with this secret."
  - PutSecretValue after a rotation takes AWSPENDING off the version that had AWSCURRENT, so the next RotateSecret works. A rotation function that changes only the password keeps `masterarn`. UpdateSecretVersionStage moves AWSCURRENT back to an older version and labels the newer one AWSPREVIOUS.
- **Replication:** CreateSecret with `AddReplicaRegions` and ReplicateSecretToRegions store the replica, InProgress then InSync "Replication succeeded" after about a second. Any Region string is accepted (`xx-nowhere-9` stayed InProgress), so Playground offers only real Region codes. The primary Region is refused. RemoveRegionsFromReplication works. DeleteSecret refuses a secret with replicas ("You can't delete secret ... that still has replica regions [...]"). StopReplicationToReplica refuses a primary secret. `PrimaryRegion` is null until the secret has a replica, then reads `us-east-1`.
- **Deletion:** DeleteSecret takes a window of 7 to 30 days and answers `DeletionDate`. DescribeSecret and ListSecretVersionIds still answer, so the secret page reads a marked secret but not its policy. A marked secret leaves the default list and shows with `IncludePlannedDeletion`; GetSecretValue, PutSecretValue, UpdateSecret, TagResource, Get, Put and DeleteResourcePolicy, ReplicateSecretToRegions, RemoveRegionsFromReplication, RotateSecret, CancelRotateSecret and CreateSecret with the same name are refused ("You can't perform this operation on the secret because it was marked for deletion."). DeleteSecret on a marked secret moves the date. RestoreSecret works (and succeeds on a secret that is not marked). `ForceDeleteWithoutRecovery` removes the secret within seconds, and the name can be reused. Deleting a missing secret reports success.
- **Secrets managed by RDS:** CreateDBInstance with `ManageMasterUserPassword` creates `rds!db-<uuid>` with `OwningService: "rds"`, the tags `aws:rds:primaryDBInstanceArn` and `aws:secretsmanager:owningService`, rotation every 7 days, and a `username` / `password` value. UpdateSecret, PutSecretValue, RotateSecret with new rules and CancelRotateSecret answer "This secret is managed by Amazon RDS (service ID: rds), and you must use that service to update it."; DeleteSecret answers "Operation is not allowed on secret owned by rds". TagResource, PutResourcePolicy, DeleteResourcePolicy, ReplicateSecretToRegions and RemoveRegionsFromReplication work (probed with an `lc-sm-` instance); UntagResource of an `aws:` tag answers "You can't modify system tags." RotateSecret without arguments asks RDS to rotate the master password (it failed with an internal error while the instance was still creating). Deleting the DB instance deletes the secret.
- **DocumentDB:** CreateDBCluster with `Engine: docdb` works (port 27017), so the DocumentDB table can have rows. DescribeDBClusters returns every engine.
