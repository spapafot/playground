# Aurora and RDS connections screen specs

The query editor, RDS Proxy, CloudWatch Database Insights and zero-ETL integrations of the Amazon RDS console (Wave 4, area `connections`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side nav, scope and routes are in `rds.md`; `docs/service-coverage/rds.md` records what is built.

## Captures

Git-ignored (account ids, ARNs, names). Extracted with small Node scripts kept outside the repo; never read whole.

| File                                             | Screen                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `2026-11-20/admin/rds/01-query-editor.html`      | Query editor with the "No databases that support query editor" dialog                      |
| `2026-11-20/admin/rds/02-database-insights.html` | CloudWatch Database Insights, Database Instance view, "No instances found" (iframe srcdoc) |
| `2026-11-20/rds/11-proxies.html`                 | Proxies, empty                                                                             |
| `2026-11-20/rds/14-zero-etl.html`                | Zero-ETL integrations, empty                                                               |

`2026-11-20/rds/03-query-editor-secrets-manager-denied.html` (a Secrets Manager denial) and `04-database-insights-describe-alarms-denied.html` (an alarm-read denial) are superseded by the admin captures.

Built without a capture (from console conventions and the AWS documentation):

- The "Connect to database" dialog with a database to offer, the result sets, the Recent, Saved queries and Sample queries tabs, and the "Save query" dialog.
- Create proxy, proxy details, Modify proxy and the Delete proxy dialog; every proxy list with rows.
- The Database Instance dashboard of a selected instance (DB load chart, Top SQL and Top waits).
- Create zero-ETL integration, integration details, Modify zero-ETL integration and the Delete dialog; the integrations list with rows.

## Playground routes and API

| Path                                  | Page                         | API (`/api/rds`)                                                                                                            |
| ------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/rds/query-editor`                   | Query editor                 | `GET /db-clusters` (shared), `GET /query-editor/secrets`, `POST /query-editor/credentials`, `POST /query-editor/statements` |
| `/rds/database-insights`              | CloudWatch Database Insights | `GET /db-instances` (shared), `GET /insights/:resourceId/db-load`, `GET /insights/:resourceId/top`                          |
| `/rds/proxies`                        | Proxies                      | `GET /proxies`, `DELETE /proxies/:name`                                                                                     |
| `/rds/proxies/create`                 | Create proxy                 | `POST /proxies`, `GET /proxies/options/secrets`, `GET /proxies/options/service-roles`                                       |
| `/rds/proxies/:name`                  | Proxy details                | `GET /proxies/:name`, `GET /proxies/:name/target-groups`, `GET /proxies/:name/targets`                                      |
| `/rds/proxies/:name/edit`             | Modify proxy                 | `PATCH /proxies/:name`                                                                                                      |
| `/rds/zero-etl`                       | Zero-ETL integrations        | `GET /integrations`, `DELETE /integrations/:name`                                                                           |
| `/rds/zero-etl/create`                | Create zero-ETL integration  | `POST /integrations`                                                                                                        |
| `/rds/zero-etl/:id`                   | Integration details          | `GET /integrations/:name`                                                                                                   |
| `/rds/zero-etl/:id/edit` (area-local) | Modify zero-ETL integration  | `PATCH /integrations/:name`                                                                                                 |

The integration `:id` is the integration name: DescribeIntegrations, ModifyIntegration and DeleteIntegration take the name or the ARN, not the UUID at the end of the ARN.

## Shared chrome

- **Document titles:** "Query editor | Aurora and RDS" and "Proxies", "Zero-ETL integrations" as captured. Database Insights is a CloudWatch page ("CloudWatch | <region>"); Playground titles it "Database Insights | Aurora and RDS" (convention). Detail pages read `<name> | Proxies` and `<name> | Zero-ETL integrations`; forms "Create proxy", "Modify proxy", "Create zero-ETL integration", "Modify zero-ETL integration" (convention).
- **Breadcrumbs:** "Aurora and RDS" > "Query editor" (captured), > "Proxies" (> "Create proxy", > `<name>` (> "Modify")), > "Zero-ETL integrations" (> "Create zero-ETL integration", > `<name>` (> "Modify")), > "CloudWatch Database Insights" (convention: the console shows "CloudWatch" > "Database Insights").

## Query editor

### Page (captured)

- A container with tabs (aria label "Query editor tabs"): "Editor", "Recent", "Saved queries", "Sample queries".
- **Editor** tab: a toolbar on the right with "Change database" (opens "Connect to database"), after the connection text "Connected to `<cluster>` (`<database>`)" or "Not connected" (convention); the query tabs ("Query editor tabs"), the first "Query 1", each with a close button "Close Query `<n>`" and an "Add new tab" button after them; the SQL editor (aria label "Query Editor Textarea", as captured); then "Run" (primary, disabled until connected), "Save", "Clear".
  - Default text of a new query tab, two lines: `select * from information_schema.tables;` and `# Press run and see the current database tables below`.
  - Playground uses the shared `JsonEditor` (the Cloudscape code editor) with `language="sql"` (ace `mode-sql`, loaded on first use), so the status bar reads "SQL" as captured. The console's undo, redo, settings, keyboard shortcut and action palette buttons are left out.
  - "Run" needs a connection; "Clear" empties the current query tab (convention: the console clears the editor).
- **Result tabs** ("Result tabs"): "Output", then one "Result set `<n>`" tab per statement that returned rows (convention: the capture has no results).
  - Output: a table "Statements (`<n>`)" with "Export to csv" (disabled while empty), a text filter "Search rows", pagination and preferences. Columns "Start", "Statement", "Status", "Response", "Duration". Empty state "Empty results" / "You haven't finished running any queries yet."
  - Status (convention): "Success" (green) or "Failed" (red). Response (convention): "`<n>` rows returned" for a result set, "`<n>` rows affected" otherwise, or the error message. Duration in ms (convention). Start: the run time (`formatDateTime`).
  - Result set `<n>` (convention): a table "Rows (`<n>`)" with "Export to csv" and "Search rows", one column per result column, `NULL` for SQL nulls.
- **Run** (convention, from the console's behaviour): the editor text is split into statements on `;` outside quotes (`'...'`, `"..."`, `` `...` ``, `$tag$...$tag$`) and comments (`-- ...`, `/* ... */`, and `# ...` at the start of a line, as the default text uses). Statements that hold only comments are dropped; text with only comments shows the info flash "There is no statement to run: the editor holds only comments." (convention). Each statement runs on its own through the Data API (ExecuteStatement with `includeResultMetadata`), one Statements row each, in order; the run stops at the first failure.
- **Recent** (convention): the statements run in this browser tab, newest first, in a table "Recent queries (`<n>`)" with "Start", "Database", "Statement", "Status", and "Open in editor" for the selected one. Kept in memory: it is the session's history.
- **Saved queries** (convention): "Save" opens "Save query" with "Query name" ("Up to 100 characters.") and "Description - optional"; the queries are kept in this browser's `localStorage` (the console keeps them in its own storage). The tab lists "Saved queries (`<n>`)" with "Name", "Description", "Database", "Saved", and "Open in editor" and "Delete" for the selected one. Empty: "No saved queries" / "Save a query from the editor to run it again later."
- **Sample queries** (convention): a few statements that the emulator's Data API answers ("List tables", "Create a table", "Insert rows", "Query rows", "Drop the table"), each with "Open in editor".

### "No databases that support query editor" (captured)

Shown when the page opens (and on "Change database") while no Aurora cluster has the Data API enabled: a modal with that header and a close button, the text "Currently, query editor only supports Aurora Serverless databases. Only Aurora Serverless database that you have access to will be displayed." and "To use the query editor for a database, the database must have the Data API enabled.", then "Cancel" (link) and "Create database" (primary, to Create database).

### "Connect to database" (built without a capture, from the AWS documentation)

Opened on page load when there is no connection, and by "Change database". Lists the Aurora clusters (Aurora MySQL and Aurora PostgreSQL) whose `HttpEndpointEnabled` is true: Playground offers every such cluster, serverless or provisioned, because the emulator's Data API serves both.

- "Database instance or cluster": a select of those clusters ("Choose a database", engine as the description).
- "Database username": "Add new database credentials", "Connect with a Secrets Manager ARN", then the credentials saved earlier for that cluster (the secrets named `rds-db-credentials/<cluster resource id>/<username>/...`), labelled with the username.
- Add new database credentials: "Enter database username" (default: the cluster's master username) and "Enter database password". On connect Playground stores them as a Secrets Manager secret `rds-db-credentials/<cluster resource id>/<username>/<timestamp>`, as the console does, and uses it.
- Connect with a Secrets Manager ARN: "Secrets manager ARN", an autosuggest that lists the account's secrets (the cluster's managed master user secret first, tagged "Managed by RDS" (convention)); any ARN can be typed.
- "Enter the name of the database": optional, sent as the Data API `database` (convention constraint: "Leave empty to use the default database.").
- "Cancel" and "Connect to database" (primary). The connection is checked with `select 1` before the dialog closes; an error stays in the dialog.
- After connecting, the toolbar reads the cluster name and the database (convention).

## Proxies

### List (captured)

- Table in a container, header "Proxies" with counter "(0)"; actions refresh, "Actions" (normal dropdown: "Modify", "Delete" (convention), disabled until a proxy is selected), "Create proxy" (primary). Single selection (radio).
- Filter placeholder "Filter by proxies"; pagination and preferences.
- Columns: "Proxy identifier" (sorted ascending, link to the details), "Status", "Engine family".
- Empty: "No proxies" / "You don't have any proxies." / "Create proxy".
- Values (convention): Status as the emulator answers it, capitalised ("Available", "Creating", "Modifying", "Deleting"); Engine family "PostgreSQL", "MariaDB and MySQL".

### Create proxy (built without a capture, from the current console)

- Header "Create proxy". Footer "Cancel", "Create proxy".
- **Proxy configuration**
  - "Engine family" with "Info", "The type of database engine that the proxy can connect to.": "MariaDB and MySQL" (`MYSQL`) and "PostgreSQL" (`POSTGRESQL`, default). SQL Server is left out (no SQL Server wire).
  - "Proxy identifier", "Specify a name that is unique for all proxies owned by your AWS account in the current AWS Region." Constraint "The proxy identifier is not case sensitive. Constraints: 1 to 60 alphanumeric characters or hyphens. First character must be a letter. Can't end with a hyphen or contain two consecutive hyphens."
  - "Idle client connection timeout", "The amount of time that a client connection can be inactive before the proxy disconnects it.", hours and minutes ("hours", "minutes"); constraint "Between 1 minute and 8 hours." Default 30 minutes.
- **Target group configuration**
  - "Database", "Choose a database that the proxy can connect to.": the instances and Aurora clusters of the chosen family (PostgreSQL: postgres and aurora-postgresql; MariaDB and MySQL: mysql, mariadb and aurora-mysql) that are not members of a cluster, with their engine as description. The emulator registers any engine on any proxy, so Playground filters.
  - "Connection pool maximum connections", "The maximum allowed connections, as a percentage of the maximum connection limit of your database.", constraint "Must be from 1 to 100." Default 100.
  - "Additional target group configuration" (expandable): "Connection borrow timeout" (seconds, 0 to 300, default 120), "Initialization query - optional", "Maximum idle connections" (percentage, 0 to the maximum connections, default half of it).
- **Authentication**
  - "IAM role", "Choose an IAM role that has permission to access the Secrets Manager secrets.": the shared `ServiceRoleField` ("Create and use a new service role" / "Use an existing service role"; roles trusting `rds.amazonaws.com` first). A new role trusts `rds.amazonaws.com` and gets an inline policy that allows `secretsmanager:GetSecretValue` on the chosen secrets and `kms:Decrypt` through Secrets Manager: without it the emulator reports the targets `UNAVAILABLE` / `AUTH_FAILURE`.
  - "Secrets Manager secrets", "Choose at least one Secrets Manager secret that contains the database credentials.": a multiselect of the account's secrets; the chosen database's managed master user secret is tagged "Managed by RDS" (convention).
  - "Client authentication type", "The authentication type the proxy uses for connections from clients.": PostgreSQL "SCRAM SHA 256" (default) and "MD5"; MariaDB and MySQL "MySQL Native Password" (default) and "MySQL Caching SHA2 Password".
  - "IAM authentication", "Choose whether to require or disallow IAM authentication for connections to the proxy.": "Not allowed" (default), "Required".
- **Connectivity**
  - "Require Transport Layer Security" checkbox, "Requires TLS connections to the proxy."
  - "Subnets", "Choose the subnets in the database's VPC that the proxy can use.": a multiselect of the VPC's subnets, all preselected; at least two.
  - "Additional connectivity configuration" (expandable): "VPC security group", the EC2 `SecurityGroupMultiselect` of the VPC (optional; the emulator does not check the ids).
- **Advanced configuration**: "Activate enhanced logging" checkbox, "Enhanced logging records the proxy's activity to help you debug connection issues." (`DebugLogging`).
- **Tags** (shared `TagsEditor`).
- Create sends CreateDBProxy (with the role, the secrets as `Auth` entries, subnets, groups, TLS, timeout, logging, tags), then ModifyDBProxyTargetGroup when the pool settings differ from the defaults, then RegisterDBProxyTargets with the database. When a step fails, the new proxy and the new role are deleted again and the error is shown; it also says what stays when a delete fails.

### Proxy details (built without a capture)

- Header: the proxy name; "Delete" and "Modify" (primary).
- "Proxy configurations": "Proxy identifier", "Engine family", "Status", "Proxy endpoint" (the dialable `127.0.0.1:<port>`, copyable), "Port", "VPC", "Subnets", "VPC security groups", "IAM role", "Require Transport Layer Security", "Idle client connection timeout", "Enhanced logging", "Proxy ARN", "Created". PostgreSQL proxies need TLS from the client (see `rds.md` "Endpoints and connecting").
- "Target groups (1)": "Target group", "Status", "Connection pool maximum connections", "Maximum idle connections", "Connection borrow timeout", "Initialization query".
- "Targets (`<n>`)": "Target", "Type" ("RDS instance", "Aurora cluster"), "Role" ("Read/write", "Read only"), "Endpoint", "Port", "State" ("Available", "Unavailable", "Registering"), "Reason", "Description". The page refreshes the targets while one is not available.
- "Authentication (`<n>`)": "Secrets Manager secret", "Client authentication type", "IAM authentication".
- "Tags": the shared `RdsTags` with "Manage tags".
- "Proxy endpoints (`<n>`)", above the target groups: single selection, "Proxy endpoint name" (link to the endpoint), "Status", "Target role" ("Read/write", "Read only"), "Default" ("Yes", "No"), "Endpoint" (copyable), "VPC"; actions refresh, "Edit", "Delete", "Create proxy endpoint". "Edit" and "Delete" are off for the default endpoint, which RDS makes with the proxy and which can be neither changed nor deleted.

### Create proxy endpoint, proxy endpoint details (built without a capture, from the console's documentation)

- **Create proxy endpoint**: "Proxy endpoint name" (1 to 63 characters, the rule of the proxy identifier), "Target role" ("Read/write", "Read only"), "Virtual Private Cloud (VPC)", "Subnets" and "VPC security group", which start with the network of the proxy. Another VPC preselects all its subnets and no group. "Read only" is off while every target is a DB instance: it has no reader. Footer "Cancel", "Create proxy endpoint".
- The console's "Endpoint network type" is left out: the listener has an IPv4 address of the local machine only. Tags are left out too: the emulator takes them at creation and cannot list or change them.
- **Details**: "Proxy endpoint configuration" with the name, status, proxy, endpoint, port, target role, default endpoint, VPC, subnets, security groups, ARN and creation time; "Actions" with "Edit" and "Delete".
- **Edit proxy endpoint** (dialog): the name and the security groups, the two settings that ModifyDBProxyEndpoint takes. Only what changed is sent. RDS replaces the groups as a whole list, so the API adds and removes only what the user added and removed. The last group can be replaced but not taken away: "Choose at least one security group." RDS names the default group of the VPC only for a new endpoint.
- **Delete** asks for "delete me", as for a proxy.

### Modify proxy (built without a capture)

- Header "Modify proxy: `<name>`" (convention). Footer "Cancel", "Modify proxy".
- "Proxy configuration": "Proxy identifier" (ModifyDBProxy `NewDBProxyName`), "Idle client connection timeout".
- "Target group configuration": the pool fields of Create (ModifyDBProxyTargetGroup).
- "Authentication": "IAM role" (an existing role), "Secrets Manager secrets", "Client authentication type", "IAM authentication". The role must allow every chosen secret, or the targets turn `AUTH_FAILURE`: Playground does not change role policies on modify.
- It sends only the changed settings. RDS replaces the secrets and the security groups as whole lists, so the API adds and removes only what the user added and removed; a secret that stays keeps its description and its own authentication settings. The pool is saved first, under the current name, and is put back when the proxy cannot be modified.
- The maximum connections and the maximum idle connections are one unit, as the idle ones are a part of all. When either changed since the form was opened, a save of one of them is refused (409). The form then shows "The proxy changed since you opened this page" with the stored settings that saving again replaces.
- A secret, role or group that is not in the lists stays visible. A proxy without a role or a secret can still be modified.
- "Connectivity": "Require Transport Layer Security", "VPC security group". The last group cannot be taken away, as on an endpoint; the closed section opens to show the error.
- "Advanced configuration": "Activate enhanced logging".
- Only changed values are sent.

### Delete proxy (convention)

"Delete `<name>`?" with "To confirm deletion, type `delete me`." ("delete me", as RDS databases), "Cancel" and "Delete". On success: back to the list with "Successfully deleted proxy `<name>`."

## CloudWatch Database Insights

### Page (captured)

- Header "Database Insights".
- Time range (captured): "5m", "30m", "3h" (default), "12h", "Custom"; Custom opens an absolute date range picker (convention). The capture labels the quick picks "5m (5 Minutes)" and so on; the Cloudscape segmented control has no per-option aria label, so Playground's read "5m". Left out: the time zone select (Playground graphs in UTC, as `MetricChart`), the refresh rate menu and full screen; a refresh button stays.
- Left panel: "Database Views" (expandable) with the tiles "Database Instance" only; "Fleet Health" is left out (not captured). "Filters" (expandable) with "Search by properties and tags" / "You can search by tags, clusters, instances and more." (Playground: a text filter on the instance name, engine and cluster). Left out: "Cross-account cross-region mode" (one account), "Select alarm states to show on dashboard" and "Sort by: alarms" (no CloudWatch alarms or AWS/RDS metrics).
- The left panel has no container, as captured. The instance cards (Cards, one per row, with pagination): one per DB instance, its name, "Engine" and "Status" (convention); the first is selected. Empty: "No instances found".
- "Database Instance Dashboard" (a heading, no container, as captured): "No instances found" when there are none; otherwise the selected instance's dashboard.

### Database Instance Dashboard (built without a capture)

- "DB load" (convention: the console's "Database load"): Performance Insights GetResourceMetrics `db.load.avg` for the instance's `DbiResourceId`, as an area chart, period 1 s for 5m, 60 s up to 3h, 300 s up to 1 day, 3,600 s beyond. Y axis "Average active sessions". The console slices the load by wait event; the emulator answers 501 for `GroupBy` (and for `Filter`), so Playground graphs the total as one series "DB load".
- Tabs "Top SQL" and "Top waits" (DescribeDimensionKeys `db.sql_tokenized` and `db.wait_event`): "SQL statements" / "Waits" with "Load by waits (AAS)"; empty "No data" / "No data was recorded for the selected time range." (convention). The emulator answers no keys, so both tables stay empty.

## Zero-ETL integrations

### List (captured)

- Page header "Zero-ETL integrations" with "Info" and a refresh button.
- Info alert "The zero-ETL integration requires the source database and the target data warehouse to be configured correctly." / "Specific parameter values must be set for the source database and target data warehouse. In addition, the correct permissions must be set for the target data warehouse." with "Learn more" (AWS documentation, new tab) and dismissible.
- Expandable container "What is a zero-ETL integration?" (expanded): "Amazon RDS zero-ETL integrations make transactional data available in Amazon Redshift within seconds of it being written to a source database." then three steps:
  - "1: Prepare source database", "Specific parameter values must be set in the database parameter group that's associated with your source database. To check or update them, choose Parameter groups.", "Learn more about required parameter values", button "Parameter groups".
  - "2: Prepare target data warehouse", "You can create an integration with a Redshift target in the current AWS account or a different account. Your Redshift target must be encrypted and have the correct permissions and parameters set.", "Learn more about configuring your target". The "Go to Redshift console" button is left out (Playground has no Redshift).
  - "3: Create a zero-ETL integration", "To create a zero-ETL integration, specify a source database and a target Redshift data warehouse. Data that you add to the source database will be replicated into the Redshift data warehouse.", button "Create zero-ETL integration".
- Container "Zero-ETL integrations overview", "Your account has the following integrations.": "Total", "Active", "Inactive", "Needs attention" ("-" while loading; Inactive counts every status other than active and needs-attention ones (convention); "Needs attention" counts `needs_attention` and `failed`).
- Table "Zero-ETL integrations (`<n>`)", "View the integrations in your account.", actions "Modify", "Delete", "Create zero-ETL integration" (primary); single selection. Modify and Delete stay disabled while the selected integration is creating, modifying or deleting (the emulator refuses both then). Filter "Filter integrations". Columns "Integration name" (link), "Status", "Creation date", "Source ARN", "Destination AWS account", "Destination type", "Destination ARN". Empty "No integrations" with "Create zero-ETL integration".
- Values (convention): Status capitalised ("Active", "Creating", "Modifying", "Deleting"); Destination type "Amazon Redshift Serverless" or "Amazon Redshift" from the target ARN; Destination AWS account the account in the target ARN.

### Create zero-ETL integration (built without a capture)

- One page (the console is a five-step wizard; Playground keeps the same sections on one page, convention). Footer "Cancel", "Create zero-ETL integration".
- "Integration identifier": "Integration name", constraint "1 to 63 alphanumeric characters or hyphens. First character must be a letter. Can't end with a hyphen or contain two consecutive hyphens."; "Integration description - optional".
- "Source": "Source database", the Aurora clusters and the RDS instances outside a cluster (PostgreSQL, MySQL; MariaDB is not a zero-ETL source), with the engine as description. "Data filtering options - optional" (`DataFilter`, for example `include: mydb.*.*`).
- "Target" (convention): "Target data warehouse ARN", a text field, with the note "Playground has no Amazon Redshift. Enter the ARN of a Redshift Serverless namespace or a provisioned cluster; the emulator does not check it and no data is replicated." Constraint "At least 20 characters."
- "Tags" (shared `TagsEditor`).
- "Encryption", with the description "By default, RDS encrypts all integrations with an AWS owned key. You can't change the encryption settings after you create the integration." and the checkbox "Customize encryption settings" (off). "Encryption", "Customize encryption settings" and the first sentence are the words of the AWS documentation. When on:
  - "AWS KMS key": the enabled customer managed keys, with "Create an AWS KMS key" next to it (the select of Export to Amazon S3). Description "In AWS, the key policy has to allow redshift.amazonaws.com the action kms:CreateGrant. The emulator doesn't check this." Error "Choose an AWS KMS key."
  - "Encryption context - optional": up to 6 key-value pairs ("Add encryption context"), because RDS adds `aws:redshift:integration:arn` and `aws:servicename:id` to the 8 that KMS takes. Under the pairs "You can add up to `<n>` more.", and with all six "You have added all 6 pairs that an integration can have." Errors "Enter a key.", "Keys must be unique.", "RDS adds this pair itself."
- CreateIntegration; the integration goes `creating` → `active` within a second.

### Integration details (built without a capture)

- Header: the integration name; "Delete" and "Modify" (primary).
- "Details": "Integration name", "Status", "Description", "Integration ARN", "Creation date", "Source ARN", "Destination ARN", "Destination type", "Destination AWS account", "Data filter", "KMS key" (the key's ARN, or "AWS owned key"), "Encryption context" (a line `<key>: <value>` per pair, or "-"). "Errors" lists `Errors` when there are any.
- "Tags": the shared `TagsTable`.

### Modify zero-ETL integration (built without a capture)

ModifyIntegration works from 1.0.553: "Integration name", "Integration description - optional", "Data filtering options - optional". Footer "Cancel", "Save changes". A rename moves to the new name's page. Only the changed settings are sent. The data filter is one text with all filters: when it changed since the form was opened, a save of another one is refused (409), and the form shows "The data filter changed since you opened this page" with the stored filter.

### Delete (convention)

"Delete zero-ETL integration?" with "Delete `<name>`? This action can't be undone." and "To confirm deletion, type `confirm`."; "Cancel", "Delete".

## Left out

| Item                                                                                                                  | Why                                                                                              |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| SQL Server engine family                                                                                              | The emulator has no SQL Server wire (records only), although CreateDBProxy accepts `SQLSERVER`.  |
| "Create a new secret" link on Create proxy                                                                            | Secrets Manager has no Playground console page.                                                  |
| Database Insights: Fleet Health, alarm filter and states, sort by alarms, cross-account mode, time zone, refresh rate | Not captured (Fleet Health) or no backing: no CloudWatch alarms or AWS/RDS metrics, one account. |
| DB load sliced by waits, SQL, hosts or users                                                                          | GetResourceMetrics `GroupBy` and `Filter` answer 501.                                            |
| "Go to Redshift console"                                                                                              | Playground has no Redshift.                                                                      |
| Zero-ETL target picker                                                                                                | Playground has no Redshift console, so the ARN of the target is typed.                           |

## Emulator behaviour

Probed on release 1.0.553 (2026-11-21, `lc-rds-connections-probe-*`, deleted afterwards), beyond `rds.md`:

- **Data API needs no instance:** ExecuteStatement works on an Aurora cluster with `HttpEndpointEnabled` and no member instances, on Aurora PostgreSQL and Aurora MySQL alike.
- **Data API credentials:** the secret must be JSON (`InvalidSecretException` "The secret retrieved isn't valid JSON.") and its `username` must be the cluster's master username (`DatabaseErrorException` "Access denied for user '`<name>`'@'127.0.0.1' (using password: YES); Error code: 1045; SQLState: 28000"); the password is not checked. A missing secret: `SecretsErrorException` "The secret `<arn>` wasn't found."
- **Data API database:** the `database` parameter must name an existing database: the cluster's `DatabaseName`, `postgres` and (MySQL) `mysql` work; others answer "ERROR: database "`<name>`" does not exist; SQLState: 3D000". The Data API database is separate from the wire listener's (see `rds.md`).
- **Data API statements:** one statement per call; a trailing `;` is accepted, comments before or after the statement too, but a call with only a comment (`-- x`, `# x`) answers "Multistatements aren't supported.", so Playground drops comment-only statements. The SQL is SQLite underneath: `select version()` and `current_database()` answer "no such function", `show databases` is a syntax error, `pg_catalog.pg_tables` does not exist; `information_schema.tables` answers its four columns with no rows. Errors are `DatabaseErrorException` with the database's message ("ERROR: syntax error at or near "selec"; Position: 1; SQLState: 42601"). DDL and DML answer `numberOfRecordsUpdated` (0 for DDL); values come as `longValue`, `doubleValue`, `stringValue` (numeric, timestamps), `booleanValue` or `isNull`.
- **Missing cluster:** ExecuteStatement on an unknown cluster ARN answers `HttpEndpointNotEnabledException`, not a not-found error.
- **Proxy validation:** CreateDBProxy accepts no secrets, one subnet, unknown security group ids and the `SQLSERVER` family; it refuses other families with the enum message. RegisterDBProxyTargets registers a MySQL instance on a PostgreSQL proxy. A cluster target is `TRACKED_CLUSTER`; an instance `RDS_INSTANCE`, both `READ_WRITE`, with `Endpoint` "0.0.0.0" and the listener port.
- **Proxy endpoints:** each one gets a listener with its own port and turns `available` within seconds. The endpoint that a proxy starts with is `IsDefault` and has the proxy's name, also after a rename of the proxy; changing or deleting it answers `InvalidDBProxyEndpointStateFault`. One subnet is enough, unknown security group ids and an empty group list are accepted, and a read-only endpoint is accepted for a DB instance too. The tag operations refuse the ARN of an endpoint ("Invalid resource name").
- **Proxy target health** is computed on each describe: a target is `AVAILABLE` only when the role may read every secret in the proxy's `Auth`; one secret the role cannot read keeps all targets `UNAVAILABLE` / `AUTH_FAILURE` with "The proxy's IAM role is not authorized to retrieve the secret `<arn>` from Secrets Manager." `secretsmanager:GetSecretValue` on the secret ARNs is enough.
- **Proxy states:** CreateDBProxy answers `creating` and is `available` on the next describe; ModifyDBProxy answers `modifying`. ModifyDBProxy takes `NewDBProxyName` (rename), `Auth`, `RequireTLS`, `IdleClientTimeout`, `DebugLogging`; a renamed proxy keeps its listener port. The proxy listener answers the PostgreSQL SSLRequest with `S`. DeleteDBProxy answers `deleting` and the proxy is listed as `deleting` for a moment, then gone. Missing proxies answer 404 `DBProxyNotFoundFault`; a duplicate name `DBProxyAlreadyExistsFault`.
- **Target group:** one `default` group (`MaxConnectionsPercent` 100, `MaxIdleConnectionsPercent` 50, `ConnectionBorrowTimeout` 120). ModifyDBProxyTargetGroup checks that idle is not above the maximum ("Invalid value 40 for MaxIdleConnectionsPercent. Must be between 0 and 10.") and stores `SessionPinningFilters` and `InitQuery`.
- **Performance Insights:** answers for every `db-...` identifier, even unknown ones, and for instances without `PerformanceInsightsEnabled`; the instance name answers `NotAuthorizedException`. GetResourceMetrics without `GroupBy` answers one point per period, all 0 even under SQL load; with `GroupBy` or `Filter` it answers 501 ("operation GetResourceMetrics with MetricQuery.GroupBy is scaffolded but not implemented in this emulator"). DescribeDimensionKeys answers no keys for any group (`rds.md`'s "wait event CPU" was not reproduced). `PeriodInSeconds` 1, 60, 300 and 3600 work; without it the period is 60 s. GetResourceMetadata reports every feature `DISABLED`.
- **Zero-ETL:** CreateIntegration works from an Aurora cluster and from RDS PostgreSQL and MySQL instances; it checks the name (`^[a-zA-Z](?:-?[a-zA-Z0-9]+)*$`), the target length (at least 20 characters, any ARN), the source (404 `DBClusterNotFoundFault`) and duplicates (`IntegrationAlreadyExistsFault`). `creating` becomes `active` within 1.5 s. ModifyIntegration renames and changes the description and data filter (`modifying` → `active`). ModifyIntegration and DeleteIntegration need an `active` integration (`InvalidIntegrationStateFault` "Integration `<name>` is in modifying state but must be active to be deleted", 409), so Playground disables Modify and Delete while an integration is creating or modifying. DeleteIntegration answers `deleting` and the integration is gone at once; a missing one answers 404 `IntegrationNotFoundFault`. Tags given on create are returned in `Tags`.
- **Zero-ETL encryption:** `KMSKeyId` is answered as it was given (ID, ARN or alias), and is absent without one. A key that is missing or disabled answers `KMSKeyNotAccessibleFault` (400); the key policy is not checked. `AdditionalEncryptionContext` is stored as given: more than 6 pairs, names that RDS uses itself and pairs without a key are accepted (AWS takes a context only together with a key), so Playground checks them. ModifyIntegration keeps both.
