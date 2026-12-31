# DynamoDB screen specs

Extracted on 2026-11-14 from saved console pages of 2026-11-14. Labels are verbatim from the real console. This file replaces re-reading the captures. Wherever a section says "built without a capture", the labels come from console conventions and are not verbatim.

The capture role could not read everything. Three permission errors show up, and Playground does not build them: the table page shows an error flash "Unable to load capacity details of table <table name>" plus an error alert under Read/write capacity (Application Auto Scaling describe calls were denied); Explore items shows an error alert "Access denied to dynamodb:Scan"; Create table shows an info alert "This table will be created with auto scaling deactivated. You do not have permissions to turn on auto scaling.". Each one also has a "Diagnose with AWS assistant" button.

Not captured (build from console conventions): Tables list empty state and preferences, the item lists of every "Actions" dropdown and of the "Create table" split button, the Customize settings containers on Create table, the Indexes tab, Query mode in Explore items, the option lists of every select (key type, table or index, projection, filter condition, filter type), the results grid with items, the "Add new attribute" menu, Edit item, Duplicate item, the Delete items and Delete table confirmations, the Edit capacity, Turn on TTL and Manage tags pages, the deletion protection confirmation, and every popover.

## Shared chrome

- Browser titles: `<page> | Amazon DynamoDB Management Console | DynamoDB | <region>`, with page = "List tables", "Create table", "View table", "Items", "Create item". Playground drops the "Amazon DynamoDB Management Console" part, like S3 and SQS: `List tables | DynamoDB | <region>`.
- Breadcrumb root "DynamoDB" (it links to the Dashboard).
- Console side nav, verbatim: title "DynamoDB" (link), divider, Dashboard, Tables, Explore items, PartiQL editor, Backups, Exports to S3, Imports from S3, Bulk put items (blue bold "New" badge), Integrations, Reserved capacity, Settings, divider, expandable section "DAX" (expanded): Clusters, Subnet groups, Parameter groups, Events.
- Playground side nav: title "DynamoDB", divider, Dashboard, Tables, Explore items, PartiQL editor, Backups, Exports to S3, Imports from S3, Bulk put items (no "New" badge). "Tables" is active on the list and table pages, "Explore items" on Explore items. While a table is open (table pages, Explore items and the item editor), "Explore items" links to that table (`#item-explorer?table=<table name>` in the console).
- Favorites stars are kept in this browser only (local storage), not in the account.
- The side nav is open on Tables, View table and Explore items. It is closed on Create table and Create item.
- Every "Info" is an info-variant link next to a heading or a key label.
- "Last updated" pattern: small grey text "Last updated", a line break, then a time like "November 14, 2026, 11:58 (UTC+2:00)" (no seconds), followed by an icon-only refresh button. It sits on the left of a header's actions.
- Key types: the Tables list abbreviates them, `<name> (S)`. The table page spells them out, `<name> (String)`. The Explore items column headers show the name, then the type in italics: `<name>` _(String)_. Types are String / Number / Binary (S / N / B).
- Status indicators: success "Active"; stopped "Off" (with the stopped icon); "On" is success (built without a capture). "Not active" is stopped.
- Sizes are spelled out: "403 bytes", "440.8 kilobytes", "1 megabyte", "10.6 megabytes". Large counts get a thousands separator: "12,000".
- "Date created" format: "May 29, 2026, 11:49:48 (UTC+03:00)".
- Console routes, for reference: `#tables`, `#create-table`, `#table?name=<table name>&tab=<tab id>`, `#item-explorer?table=<table name>`, `#edit-item?itemMode=1&route=ROUTE_ITEM_EXPLORER&table=<table name>` (create item). Tab ids: overview (Settings), indexes, monitoring, globalTables, backups, streams, permissions.

## Tables

- Title "List tables | ...". Breadcrumbs: DynamoDB > Tables.
- Full-page table with a sticky header. Header h1 "Tables", counter "(n)", Info. No description.
- Header actions, in order:
  - "Last updated" + time
  - icon-only refresh button (aria "Refresh")
  - ButtonDropdown "Actions" (disabled without a selection)
  - normal "Delete" (disabled without a selection)
  - primary split button "Create table" with a dropdown arrow
- The split button's items were not captured. Playground: main action "Create table", one item "Import from S3" (aria of the arrow "More create options").
- "Actions" items were not captured. Playground: "Explore items", "Edit capacity", "Manage tags", each enabled only with exactly one selection.
- Filter row, a 3-column grid:
  - text filter, placeholder "Find tables"
  - select with inline label "Filter by tag", default "Any tag key"
  - select with inline label "Filter by tag value", default "Any tag value" (disabled until a key is chosen)
- Pagination and the preferences cog on the right. The preferences content was not captured. Use page size, wrap lines and column visibility.
- Multi selection (checkboxes, header checkbox "0 items selected"). Default sort: Name ascending. Every column is sortable.

| Column              | Example values                                                                  | Playground        |
| ------------------- | ------------------------------------------------------------------------------- | ----------------- |
| Name                | link to the table page                                                          | shown             |
| Status              | success "Active" (also Creating / Updating / Deleting, built without a capture) | shown             |
| Partition key       | `<name> (S)`                                                                    | shown             |
| Sort key            | `<name> (S)` or "-"                                                             | shown             |
| Indexes             | "0", "5" (right-aligned)                                                        | shown             |
| Replication Regions | "0"                                                                             | omitted           |
| Deletion protection | stopped "Off" with icon (popover trigger); "On" when on                         | shown, no popover |
| Favorite            | star toggle, aria "Add table: <table name> to favorites"                        | star before Name  |
| Read capacity mode  | "On-demand"; "Provisioned (<units>)" (built without a capture)                  | shown             |
| Write capacity mode | same as read                                                                    | shown             |
| Total size          | "403 bytes", "440.8 kilobytes"                                                  | shown             |
| Table class         | "Standard" (also "Standard-IA")                                                 | shown             |

- Empty state (built without a capture): bold "No tables", "You don't have any tables in this Region.", normal button "Create table".

## Create table

- Title "Create table | ...". Breadcrumbs: DynamoDB > Tables > Create table.
- Full-page form. Header h1 "Create table", no Info, no description. Footer: link button "Cancel", primary "Create table".
- Containers in order: Table details, Table settings, Tags. When "Customize settings" is selected, its containers sit between Table settings and Tags.

### Table details (+ Info)

- Description: "DynamoDB is a schemaless database that requires only a table name and a primary key when you create the table."
- FormField "Table name":
  - Description "This is used to identify your table."
  - Input, full width, placeholder "Enter name for table".
  - Constraint: "Between 3 and 255 characters, containing only letters, numbers, underscores (_), hyphens (-), and periods (.)."
- A divider.
- FormField "Partition key":
  - Description: "The partition key is part of the table's primary key. It is a hash value that is used to retrieve items from your table and allocate data across hosts for scalability and availability."
  - Control (8 of 12 columns): an input (8 of 12), placeholder "Enter the partition key name", and beside it a type Select (3 of 12), default "String".
  - Constraint: "1 to 255 characters and case-sensitive."
- FormField "Sort key - _optional_" (the word "optional" in italics):
  - Description: "You can use a sort key as the second part of a table's primary key. The sort key allows you to sort or search among all items sharing the same partition key."
  - Same layout as the partition key: placeholder "Enter the sort key name", Select default "String".
  - Same constraint as the partition key.
- Type select options (not captured, the only valid key types): "String", "Number", "Binary".

### Table settings

- Container header "Table settings", no Info, no description.
- Tiles, 2 columns, "Default settings" selected:
  - "Default settings" - "The fastest way to create your table. You can modify most of these settings after your table has been created. To modify these settings now, choose 'Customize settings'."
  - "Customize settings" - "Use these advanced features to make DynamoDB work better for your needs."
- When "Default settings" is selected: a divider, then an embedded h2 "Default table settings" with the description "These are the default settings for your new table. You can change some of these settings after creating the table." Below it, an embedded-variant read-only table:

| Setting                            | Value             | Editable after creation |
| ---------------------------------- | ----------------- | ----------------------- |
| Table class                        | DynamoDB Standard | Yes                     |
| Capacity mode                      | On-demand         | Yes                     |
| Maximum read capacity units (RCU)  | -                 | Yes                     |
| Maximum write capacity units (WCU) | -                 | Yes                     |
| Local secondary indexes (LSI)      | -                 | No                      |
| Global secondary indexes (GSI)     | -                 | Yes                     |
| Encryption key management          | AWS-owned key     | Yes                     |
| Deletion protection                | Off               | Yes                     |
| Resource-based policy              | Not active        | Yes                     |

### Customize settings (built without a capture)

When "Customize settings" is selected, the default-settings table is hidden and these containers appear. Defaults match the default-settings table.

1. **Table class** + Info. Tiles, 2 columns:
   - "DynamoDB Standard" (selected) - "The default general-purpose table class. Recommended for the vast majority of tables that store frequently accessed data, with throughput (reads and writes) as the dominant table cost."
   - "DynamoDB Standard-IA" - "Helps you reduce your DynamoDB total costs for tables that store infrequently accessed data such as logs, old social media posts, e-commerce order history, and past gaming achievements."
2. **Read/write capacity settings** + Info.
   - FormField "Capacity mode", Tiles, 2 columns:
     - "On-demand" (selected) - "Simplify billing by paying for the actual reads and writes your application performs."
     - "Provisioned" - "Manage and optimize your costs by allocating read/write capacity in advance."
   - With "Provisioned" only: FormField "Read capacity units" and FormField "Write capacity units". Each is a number input, default 5, with the constraint "Must be at least 1.".
   - The console's auto scaling settings and cost estimate are left out (the emulator has no auto scaling).
3. **Deletion protection** + Info.
   - Checkbox "Turn on deletion protection", unchecked, with the description "Protects the table from being deleted unintentionally. When this setting is on, you can't delete the table." (that sentence is the captured description from the table page).

### Customize settings containers added by Playground (built without a capture)

With Customize settings, the containers are, in order: Table class, Read/write capacity settings, Warm throughput, Secondary indexes, Encryption at rest, Deletion protection, Resource-based policy.

- **Warm throughput** + Info, description "Prepare your table for planned peak events, without impacting your application performance or availability.". Checkbox "Increase warm throughput" (description "Without it, the table starts with DynamoDB's default warm throughput."); when checked, "Read units per second" and "Write units per second".
- **Secondary indexes** + Info. A table with columns Name, Type, Partition key, Sort key, Projected attributes; actions "Delete", "Create local index", "Create global index". Empty state "No secondary indexes". Each create button opens a modal with the fields of the Create index page (local indexes use the table's partition key). Local indexes can only be added here, when the table is created.
- **Encryption at rest** + Info, description "All user data stored in Amazon DynamoDB is fully encrypted at rest. When creating a new table, you can choose the key that encrypts it.". Tiles "Owned by Amazon DynamoDB" (default), "AWS managed key", "Stored in your account, and owned and managed by you"; the last shows the shared AWS KMS key field.
- **Resource-based policy** + Info. FormField "Policy - optional" with the JSON editor. Empty creates the table without a policy.

- A taken table name shows on the Table name field. If the create fails, nothing is left behind.

### Tags (+ Info)

- Container header "Tags" + Info (no "- optional" suffix). Description: "Tags are pairs of keys and optional values, that you can assign to AWS resources. You can use tags to control access to your resources or track your AWS spending."
- AttributeEditor:
  - Empty text "No tags are associated with the resource."
  - Add button "Add new tag"; info "You can add 50 more tags."
  - Row labels were not captured. Use "Key" (placeholder "Enter key"), "Value - optional" (placeholder "Enter value") and the button "Remove".

## Table detail (View table)

- Title "View table | ...". Breadcrumbs: DynamoDB > Tables > <table name>.

### Layout and table picker

- A split view with a table picker panel on the left and the table content on the right. The picker is resizable (drag handle) and has an icon-only "Close" button at its top right. How it reopens was not captured; use an icon button at the left edge of the content.
- The picker is a borderless table:
  - Header h2 "Tables", counter "(n)". No actions.
  - Tools, stacked: select "Filter by tag" ("Any tag key"), select "Filter by tag value" ("Any tag value", disabled), search input placeholder "Find tables". Pagination and the preferences cog on the right.
  - Single selection (radio, aria "Table: <table name>"). The open table's row is selected. Column headers are hidden.
  - Each row: the table name (row header), then a favorites star. Playground puts the star before the name, with the aria "Add <table name> to favorites" / "Remove <table name> from favorites".
  - Choosing a row opens that table.
- Explore items uses the same picker.

### Header

- h1 = table name. Actions, in order:
  - "Last updated" + time
  - icon-only refresh (aria "Refresh table details")
  - favorites star toggle (Playground puts it before the name in the h1)
  - ButtonDropdown "Actions"
  - primary link button "Explore table items" (opens Explore items for this table)
- "Actions" items were not captured. Playground: "Edit capacity", "Update table class", "Create index", "Create backup", "Export to S3", "Manage tags", "Delete table".

### Tabs

- Tabs in the console, in order: Settings, Indexes, Monitor, Global tables, Backups, Exports and streams, Permissions.
- Playground shows every tab except Global tables. The tab is kept in the URL (`?tab=<id>`, ids overview, indexes, monitor, backups, exports, permissions).

### Settings tab

- The tab opens with a dismissible info alert while PITR is off:
  - Header "Protect your DynamoDB table from accidental writes and deletes".
  - Text "When you turn on point-in-time recovery (PITR), DynamoDB backs up your table data automatically so that you can restore to any given second in the preceding 1 to 35 days. Additional charges apply." + external "Learn more".
  - Action "Edit PITR" (opens Edit point-in-time recovery settings).
- Containers follow in this order. Playground adds "Warm throughput" after "Read/write capacity" (its place in the console was not captured).

#### General information (+ Info)

- Header action: normal "Get live item count". In Playground it runs a COUNT scan and updates "Item count" in place; the console's own flow was not captured.
- 4-column grid with vertical dividers, in reading order:

| Label                                | Value                         | Playground        |
| ------------------------------------ | ----------------------------- | ----------------- |
| Partition key                        | `<name> (String)`             | shown             |
| Sort key                             | `<name> (String)` or "-"      | shown             |
| Capacity mode                        | "On-demand" (popover trigger) | shown, popover    |
| Table status                         | success "Active"              | shown             |
| Alarms                               | grey error "Unavailable"      | shown (see below) |
| Point-in-time recovery (PITR) + Info | stopped "Off"                 | shown             |
| Item count                           | "1" (popover trigger)         | shown, popover    |
| Table size                           | "403 bytes" (popover trigger) | shown, popover    |
| Average item size                    | "403 bytes" (popover trigger) | shown, popover    |
| Resource-based policy + Info         | stopped "Not active"          | shown, link       |

- Alarms (built without a capture, the capture role couldn't read alarms): success "No active alarms", or a warning "<n> in alarm" counting the CloudWatch alarms on this table's AWS/DynamoDB metrics.
- Resource-based policy: success "Active" or stopped "Not active"; Playground links it to the Permissions tab.
- Popover texts (built without a capture): Capacity mode explains on-demand or provisioned billing; Item count, Table size and Average item size say DynamoDB updates them about every six hours; TTL and Deletion protection repeat their containers' descriptions.
- Below the grid, full width: "Amazon Resource Name (ARN)" with an inline copy icon before the value (aria "Copy ARN"), value `arn:aws:dynamodb:<region>:<account id>:table/<table name>`.
- Footer expandable section "Additional info", collapsed, 4-column grid with dividers:

| Label                     | Value                                                                                                                   | Playground       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Table class               | link "DynamoDB Standard" (to Update table class)                                                                        | shown, link      |
| Indexes                   | link "0 globals, 0 locals, 0 vectors" (to the Indexes tab; Playground uses the singular for one index, e.g. "1 global") | shown, link      |
| Replication Regions       | "0"                                                                                                                     | omitted          |
| Multi-Region consistency  | "-"                                                                                                                     | omitted          |
| DynamoDB stream           | stopped "Off"                                                                                                           | shown, read-only |
| Time to Live (TTL) + Info | stopped "Off" (popover trigger)                                                                                         | shown, popover   |
| Encryption                | link "AWS-owned key" (to Manage encryption)                                                                             | shown, link      |
| Date created              | "May 29, 2026, 11:49:48 (UTC+03:00)"                                                                                    | shown            |
| Deletion protection       | stopped "Off" (popover trigger)                                                                                         | shown, popover   |
| Integrations + Info       | "0"                                                                                                                     | omitted          |

#### Read/write capacity (+ Info)

- Header action: normal link button "Edit" (goes to Edit capacity). Description: "The read/write capacity mode controls how you are charged for read and write throughput and how you manage capacity."
- Content: "Capacity mode" = "On-demand". Below it, a 2-column text grid: "Maximum read request units" = "-", "Maximum write request units" = "-".
- Provisioned tables (built without a capture): "Capacity mode" = "Provisioned", then "Read capacity units" = <n> and "Write capacity units" = <n>.

#### Warm throughput (+ Info)

- Header action: normal "Edit". Description: "Prepare your table for planned peak events, without impacting your application performance or availability." (the captured text continues with a pricing link, left out).
- A container-variant table, columns: Name, Status, Type, Read units per second, Write units per second. Playground shows the table's row (Type "Table") first, then one row per global index (Type "Global secondary index"; rows for index Type and order built without a capture). Local indexes share the table's warm throughput and get no row. Status: success "Active" or in-progress "Updating".

#### Deletion protection (+ Info)

- Header action: normal "Turn on". Description: "Protects the table from being deleted unintentionally. When this setting is on, you can't delete the table."
- 2-column grid: "Deletion protection" = stopped "Off" with icon.
- When on (built without a capture): success "On" and the button "Turn off".

#### Time to Live (TTL) (+ Info)

- Header actions, in order: "Last updated" + time, icon-only refresh (aria "Refresh table TTL"), normal "Run preview", normal "Turn on" (opens the Turn on TTL modal in Playground). Description: "Automatically delete expired items from a table."
- KeyValuePairs: "TTL status" = stopped "Off" with icon.
- When on (built without a capture): "TTL status" = success "On", a second pair "TTL attribute" = <attribute name>, and the button "Turn off".

#### Encryption (+ Info)

- Header action: normal link button "Manage encryption". Description: "Provides enhanced security by encrypting all your data at rest using encryption keys stored in AWS Key Management Service."
- 2-column grid: "Key management" = "AWS-owned key", "AWS managed key" or "Customer managed key". With a KMS key the second column shows "Key ARN" (built without a capture).

#### Tags (+ Info)

- A container-variant table. Header h2 "Tags", counter "(0)", Info.
- Actions: "Last updated" + time, icon-only refresh (aria "Refresh table tags"), normal link button "Manage tags".
- Description: "Tags are labels you assign to AWS resources that allow you to manage, identify, organize, search for, and filter those resources."
- Search input placeholder "Find tags". Pagination and preferences on the right.
- Columns, both sortable: "Key", "Value". No selection.
- Empty state: bold "No tags are associated with the resource." + normal button "Manage tags".

### Indexes tab (built without a capture)

- Container-variant table "Global secondary indexes (n)" + Info:
  - Columns: Name, Status (indicator), Partition key, Sort key, Read capacity, Write capacity, Projected attributes, Size, Item count.
  - Empty state: bold "No global secondary indexes", "No global secondary indexes to display.".
- Container-variant table "Local secondary indexes (n)" + Info:
  - Columns: Name, Partition key, Sort key, Projected attributes, Size, Item count.
  - Empty state: bold "No local secondary indexes", "No local secondary indexes to display.".
- Keys use the `<name> (String)` format. Projected attributes is "All", "Keys only", or "Include" + the attribute names.
- Global secondary indexes: single selection; header actions normal "Delete" and primary "Create index". Both are disabled while the table or an index is changing, because DynamoDB runs one index change at a time.
- Third container-variant table "Vector indexes (n)" + Info, description "Vector indexes find the items whose vectors are most similar to a search vector.":
  - Columns: Name, Status, Vector attribute, Dimensions, Distance function, Projected attributes, Item count.
  - Header actions: "Delete", "Create vector index". Vector indexes need on-demand capacity, so "Create vector index" is disabled for provisioned tables.
  - Empty state: bold "No vector indexes", "No vector indexes to display.".
- Delete uses the shared typed confirmation modal "Delete index" (type "delete").

### Monitor tab (built without a capture)

- Container-variant table "CloudWatch alarms (n)", description "CloudWatch alarms on the metrics of this table.", columns Name (link to the alarm), State, Metric name, Conditions; header action "Create alarm" (to CloudWatch). Empty state "No alarms".
- Container "CloudWatch metrics" with the shared time range control, an icon-only refresh (aria "Refresh metrics") and a 3-column grid of line charts on AWS/DynamoDB with the TableName dimension:
  - "Read usage (units)" and "Write usage (units)": Consumed (Sum), plus Provisioned for provisioned tables.
  - "Get latency", "Put latency", "Query latency", "Scan latency" (milliseconds, Average of SuccessfulRequestLatency by Operation).
  - "Returned item count" (Query and Scan).
  - "Conditional check failed requests".
- The console's throttling charts are left out: the emulator publishes no throttle metrics.

### Backups tab (built without a capture)

- Container "Point-in-time recovery (PITR)" + Info, actions "Edit" and "Restore to point in time" (disabled while PITR is off). Key-value pairs: Status, Backup recovery period ("<n> days"), Earliest restore date, Latest restore date.
- The Backups table of the Backups page, filtered to this table (container variant).

### Exports and streams tab (built without a capture)

- The Exports table of the Exports to S3 page, filtered to this table, with "Export to S3".
- Container-variant table for Amazon Kinesis data stream destinations, description "Send the table's item changes to a Kinesis data stream.". Columns: Destination Kinesis data stream, Status, Approximate creation date time precision. Status "Enable failed" also shows the reason DynamoDB gives. Actions "Turn on", "Edit", "Turn off". Empty state "Streaming to Kinesis is off".
  - Turn on modal: "Destination Kinesis data stream" (the data streams of the account or a typed ARN, with a refresh button and "Create data stream" in a new tab, placeholder `arn:aws:kinesis:<region>:<account id>:stream/<name>`), "Approximate creation date time precision" (Millisecond, Microsecond).
- Container "DynamoDB stream details" + Info, description "Capture item-level changes in your table, and push the changes to a DynamoDB stream. You then can access the change information through the DynamoDB Streams API.":
  - Key-value pairs: Stream status, View type, Latest stream ARN (copyable).
  - Action "Turn on" opens a modal "Turn on DynamoDB stream" with the radio "View type": Key attributes only, New image, Old image, New and old images (each with a description). "Turn off" asks "Turn off DynamoDB stream?".
- Container-variant table "Triggers": Lambda event source mappings on this table's stream. Columns Function name (link), State, Batch size, Last processing result. Actions "Delete" and "Create trigger" (disabled while the stream is off). Empty state "No triggers". A mapping on an earlier stream of the table (the stream was turned off and on again) shows a warning "Reads an earlier stream" under its State.

### Permissions tab (built without a capture)

- Container "Resource-based policy for table" + Info, description "A resource-based policy controls which principals can access the table and what they can do.", actions "Delete" and "Edit". The policy shows as formatted JSON.
- Without a policy: empty state "No resource-based policy", "This table has no resource-based policy. Access depends on identity-based policies only.", button "Create table policy".
- "Delete" asks "Delete resource-based policy?".

## Explore items

- Title "Items | ...". Breadcrumbs: DynamoDB > Explore items (link) > <table name>.
- Layout: the same table picker on the left, then the content.
- With no table chosen (side nav link without a table; not captured): Playground opens the first table in the picker.

### Header

- h1 = table name.
- Actions:
  - a toggle labelled "Autopreview", on by default (its label is a popover trigger in the console; Playground uses a plain label). When it is on, the page runs a Scan when it opens.
  - normal link button "View table details".

### Scan, query or search items (+ Info)

- A container-variant expandable section, expanded, header h2 "Scan, query or search items" + Info.
- Tiles, 3 columns, 8 of 12 wide, radio group aria "Operation type: scan or query items": "Scan" (selected), "Query", "Search". Search is disabled with "Needs an active vector index." until the table has an ACTIVE vector index.
- Search (built without a capture): FormField "Vector index" (select), "Search vector" (textarea, placeholder `[0.1, 0.2, 0.3]`, constraint "A JSON array of numbers, such as [0.1, 0.2, 0.3]."), "Number of results" (default 10, 1-100), then "Run". Results: a table "Search results" with the item attributes (without the vector attribute, which the emulator leaves out) and a Score column (rounded to 4 significant digits); empty "No items matched the search vector.". A vector that isn't a JSON array of numbers gives "Enter the vector as a JSON array of numbers, such as [0.1, 0.2, 0.3].".
- FormField "Select a table or index": select, value "Table - <table name>". Options (built without a capture): "Table - <table name>", then one "Index - <index name>" per index.
- FormField "Select attribute projection": select, value "All attributes". Options (built without a capture):
  - "All attributes"
  - "Specific attributes", which shows a field "Attribute names" (placeholder "Enter attribute names separated by commas")
- A divider.
- Footer-variant expandable section "Filters _- optional_" ("- optional" in italics), collapsed. It holds one empty filter row by default:
  - "Attribute name": input with an icon at the start, placeholder "Enter attribute name" (aria "1- Attribute name"; rows are numbered). Playground may suggest attribute names seen in results.
  - "Condition": select, default "Equal to".
  - "Type": select, default "String".
  - "Value": input, placeholder "Enter attribute value" (aria "1- Value").
  - normal "Remove".
  - Below the rows: normal "Add filter".
- Condition options (built without a capture): Equal to, Not equal to, Less than or equal to, Less than, Greater than or equal to, Greater than, Between, Exists, Not exists, Contains, Not contains, Begins with. "Between" shows two value inputs; "Exists" and "Not exists" hide Type and Value.
- Type options (built without a capture): String, Number, Binary, Boolean, Null.
- A divider, then primary "Run" and link button "Reset". "Reset" restores the defaults above.

### Query mode (built without a capture)

- The "Select a table or index" and "Select attribute projection" fields stay.
- FormField "<partition key name> (Partition key)": input, placeholder "Enter partition key value". Required.
- If the table or index has a sort key, FormField "<sort key name> (Sort key)": a condition select and an input (placeholder "Enter sort key value"), side by side.
  - Condition options: Equal to, Less than or equal to, Less than, Greater than or equal to, Greater than, Between, Begins with. "Between" shows two inputs.
- Checkbox "Sort descending", unchecked.
- Filters, "Run" and "Reset" as for Scan.

### Items returned

- A container-variant table with a sticky header.
- Header h2 "Table: <table name> - Items returned", counter "(0)". When an index is chosen: "Index: <index name> - Items returned" (built without a capture).
- Actions, in order:
  - icon-only refresh (aria "Refresh")
  - ButtonDropdown "Actions"
  - normal link button "Create item" (goes to Create item)
- "Actions" items were not captured. Playground:
  - "Edit item" (exactly one selected)
  - "Duplicate item" (exactly one selected)
  - "Delete items" (one or more selected)
  - "Download selected items to CSV" (one or more selected)
  - "Download results to CSV" (the loaded items)
- CSV files have one header row with the attribute names in column order. Strings, numbers and binary values are written as text, booleans as true/false, null as empty, and sets, lists and maps as DynamoDB JSON. A cell that starts with =, +, -, @, a tab or a carriage return gets a leading quote so spreadsheets don't run it as a formula; plain numbers such as -5 are left as they are.
- Pagination on the right, then an icon-only "Preferences" button.
- Multi selection, header checkbox "Select all items" (disabled while the table is empty).
- Columns as captured with no items: one sortable, resizable column per key attribute, header `<name>` _(String)_.
- Empty state: bold "No items", "No items to display.", normal link button "Create item".

### Results grid (built without a capture)

- Columns: the partition key, then the sort key, then every other attribute name found in the current page, in alphabetical order. Only key headers carry the italic type.
- The partition key value is a link that opens Edit item.
- Cell values:
  - Strings and numbers: as text.
  - Booleans: "true" / "false".
  - Null: "null".
  - Sets, lists and maps: compact DynamoDB JSON, truncated with an ellipsis.
  - Attribute missing from the item: empty cell.
- Pagination follows the API: page numbers with an open end. "Next" stays enabled while the last response returned a LastEvaluatedKey.
- Preferences: page size 50 / 100 / 200 / 300 (default 50), wrap lines.
- Below the form, a status line like "Completed. Items returned: <n>. Items scanned: <n>." is fine; the console's wording was not captured.

### Delete items (built without a capture)

- Modal, header "Delete items?". Text: "Delete <n> item(s) from <table name>? You can't undo this action."
- Footer: "Cancel" (link), primary "Delete".
- On success: green flash "<n> item(s) deleted", then the scan reruns.

## Create item

- Title "Create item | ...". Breadcrumbs: DynamoDB > "Explore items: <table name>" (link back) > Create item. Side nav closed.
- Header h1 "Create item". Description: "You can add, remove, or edit the attributes of an item. You can nest attributes inside other attributes up to 32 levels deep." + external link "Learn more".
- Header action: SegmentedControl (aria "Choose the type of editor"), segments "Form" | "JSON view". "Form" is selected by default.
- Footer, right-aligned: normal "Cancel" (normal variant here, not a link button), primary "Create item".

### Form view

- A container with a sticky header, h2 "Attributes". Action: ButtonDropdown "Add new attribute".
- Table columns:
  - "Attribute name", with a disabled icon button "Expand" before the label (it expands nested rows)
  - "Value"
  - "Type"
  - "Remove"
- Key rows come first and are fixed:
  - The name is plain text followed by small italic "- Partition key" (or "- Sort key").
  - Value is an auto-growing, resizable textarea, placeholder "Empty value".
  - Type is plain text ("String").
  - The Remove cell is empty.
- "Add new attribute" items (built without a capture): String, Number, Binary, Boolean, Null, String set, Number set, Binary set, List, Map.
- Each added row (built without a capture):
  - Name input, placeholder "Enter attribute name".
  - Value control by type:
    - String, Number, Binary: a textarea, placeholder "Empty value".
    - Boolean: a select "False" / "True" (default "False").
    - Null: the fixed text "null".
    - Sets: one nested row per element.
    - List and Map: nested rows, added with a button "Insert a field" that offers the same type list.
  - Type: plain text.
  - Remove: normal "Remove".

### JSON view

- A container, h2 "Attributes". Next to the heading (in the Info slot): a toggle labelled "View DynamoDB JSON", on by default (the label is a popover trigger in the console; plain in Playground). Header action: normal "Copy" with a copy icon.
- Cloudscape CodeEditor, language JSON, height 480 px, resizable.
  - Status bar: "JSON", "Ln 1, Col 1", tabs "Errors: 0" and "Warnings: 0" (disabled at zero), preferences cog.
  - Screen-reader description "0 Errors, 0 Warnings".
- Initial content with the toggle on, indented 2 spaces:

```json
{
  "<partition key>": {
    "S": ""
  }
}
```

- With the toggle off (built without a capture), the same item as plain JSON: `{ "<partition key>": "" }`. Switching the toggle or the Form/JSON segment converts the current content. Invalid JSON blocks the switch and shows the error in the Errors tab.

### Edit item and Duplicate item (built without a capture)

- **Edit item**: same page as Create item.
  - Header h1 "Edit item"; breadcrumbs end with "Edit item".
  - Opens with all of the item's attributes. Key values are read-only.
  - Footer: normal "Cancel", primary "Save and close".
  - Saving changes only the attributes that the user edited, added or removed (UpdateItem), so a value that an application changed meanwhile stays. The page then returns to Explore items with a green flash. Without a change it returns without a request.
  - When an edited attribute has another stored value by now, nothing is saved: a warning "The item changed since you opened this page" stands above the buttons, with the stored item in "Stored item". The typed values stay, and saving again replaces only the edited attributes.
  - In plain JSON, an attribute that was not edited keeps its type (a set, a binary value).
  - In plain JSON, a number is shown and saved with every digit, also one longer than a browser can calculate with.
- **Duplicate item**: the Create item page (h1 "Create item"), prefilled with every attribute of the selected item. Key values can be edited. Footer as for Create item.

## Other pages built without a capture

- **Delete table** (from "Delete" on the list, or "Actions" > "Delete table" on the table page): a modal.
  - Header "Delete table" ("Delete <n> tables" for several).
  - Text "Delete the following table(s)? You can't undo this action." with the names listed.
  - FormField "To confirm the deletion, type _confirm_ in the box.", input placeholder "confirm". Primary "Delete" stays disabled until the text matches.
  - If a selected table has deletion protection on: a warning alert "Deletion protection is turned on for <table name>. Turn it off before deleting the table." and Delete stays disabled.
  - The console's CloudWatch alarm and backup checkboxes are left out.
- **Edit capacity** (`Edit` on Read/write capacity): full-page form.
  - Breadcrumbs: DynamoDB > Tables > <table name> > Edit capacity. h1 "Edit read/write capacity".
  - One container "Read/write capacity settings" holding the same Capacity mode tiles and Provisioned fields as Create table.
  - Footer: link "Cancel", primary "Save changes". Saving sends only what changed: the units that the user left alone keep their current value.
- **Turn on TTL**: a modal in Playground (the console uses a full page, which was not captured).
  - Header "Turn on Time to Live (TTL)".
  - FormField "TTL attribute name", description "The name of the attribute that will be stored in the TTL timestamp.", placeholder "Enter attribute name".
  - Footer: link "Cancel", primary "Turn on TTL".
  - "Turn off" on the container uses a modal "Turn off TTL?" with "Cancel" / "Turn off".
- **Deletion protection**: "Turn on" / "Turn off" open a modal "Turn on deletion protection?" / "Turn off deletion protection?", body text as in the container description, footer "Cancel" / primary "Turn on" or "Turn off". On success: green flash.
- **Manage tags**: a modal in Playground (the console uses a full page, which was not captured), opened from the Tags container and from "Actions" on the Tables list.
  - Header "Manage tags", AttributeEditor:
    - "Key" (placeholder "Enter key"), "Value - optional" (placeholder "Enter value"), "Remove".
    - Add button "Add new tag"; info "You can add <n> more tags." (50 max).
  - Tags whose key starts with "aws:" stand above the editor, for reading only.
  - Footer: link "Cancel", primary "Save changes". Saving changes only the tags that the user edited. A refused save shows inside the dialog.

- **Turn on TTL preview** ("Run preview" on TTL): a modal "Preview Time to Live (TTL)". FormFields "TTL attribute name" (prefilled when TTL is on) and "Simulated date and time" (date and time, "In UTC."), then "Run preview". It scans for up to 25 items whose attribute is a number of epoch seconds before that time, and lists them with an "Expires" column in UTC ("December 19, 2026, 09:04:39 (UTC)"), like the time typed. Empty: "No items would be expired by then."
- **Edit point-in-time recovery settings** (Edit PITR): full-page form, one container. Checkbox "Turn on point-in-time recovery"; when on, "Backup recovery period" (days, 1 to 35, default 35, description "The number of days DynamoDB keeps the continuous backups."). Footer "Cancel", primary "Save changes".
- **Manage encryption**: full-page form with the Encryption at rest tiles of Create table (description "All user data stored in Amazon DynamoDB is fully encrypted at rest. Choose the key that encrypts this table."). Owned by Amazon DynamoDB, AWS managed key, or a customer managed key with the KMS key field.
- **Update table class**: full-page form with the Table class tiles of Create table.
- **Edit warm throughput**: full-page form. The "Warm throughput" container holds the table's "Read units per second" and "Write units per second"; below it, one container per global index (header: the index name, description "Global secondary index") with the same two fields. Saving sends only the values that changed, the table's and the indexes' in one update. Values can only be increased (the form refuses lower values with "Warm throughput can only be increased. Enter <n> or more.").
- **Resource-based policy** (Edit, or Create table policy): full-page form "Resource-based policy" with the JSON editor "Policy document" (description "The policy must name the table's ARN as its resource."). A new policy starts from a template that allows the account root to read the table. Primary "Create policy" or "Save changes"; it returns to the Permissions tab. When the policy changed since the page was opened, nothing is saved and a warning above the buttons shows the stored policy; saving again replaces it.
- **Create global secondary index** (Create index): full-page form. Container "Index details": "Partition key" and "Sort key - optional" (name and type), "Index name", "Attribute projections" tiles All / Only keys / Include (Include asks for "Projected attributes", comma separated). Provisioned tables give the index the table's capacity. Primary "Create index".
- **Create vector index**: full-page form. On a provisioned table (opened by URL; the button is disabled) the page shows "Vector indexes need an on-demand table" instead. "Vector attribute", "Dimensions" (1 to 4096), "Distance function" (Cosine, Euclidean, Dot product), "Index name", the projection tiles. Description "Items without the vector attribute, or with a vector of another size, are left out of the index.". Primary "Create vector index".
- **Create a trigger** (from the Triggers container): full-page form. "Lambda function" (shared function field), "Batch size" (1 to 10000, default 100), checkbox "Turn on trigger". Description "The function's execution role needs dynamodb:DescribeStream, GetRecords, GetShardIterator and ListStreams on the stream.". Primary "Create trigger". With the stream off the page shows "The DynamoDB stream is off".
- **Restore table** (from a backup, or "Restore to point in time"): full-page form, description "DynamoDB restores the data to a new table. Tags, TTL, streams and deletion protection aren't restored.". FormFields "Name of restored table", "Secondary indexes" (Restore the entire table / Restore the table without secondary indexes), the Encryption at rest tiles. Point-in-time only: "Restore point" (Latest restorable time / Specify date and time; its description gives the earliest and latest restorable times in UTC) and "Date and time to restore" ("In UTC."), checked against the restore window. A malformed backup ARN in the URL shows "Backup not found". A taken name shows on the name field. Primary "Restore".
- **Dashboard**: h1 "Dashboard". Containers:
  - "Resources" (description "The DynamoDB resources in this Region."): counts linking to Tables, Backups, Exports to S3, Imports from S3 and Bulk operations.
  - "Alarms" + Info (description "CloudWatch alarms on DynamoDB metrics.", action "View alarms"): counts by state (In alarm, OK, Insufficient data) of the alarms on AWS/DynamoDB metrics.
  - "Create resources": primary "Create table", normal "Import from S3".
- **PartiQL editor**: the table picker, then h1 "PartiQL editor" + Info. A container with FormField "Query" (textarea, aria "PartiQL statement", placeholder `SELECT * FROM "table-name"`, constraint "Press Ctrl+Enter to run."), primary "Run", normal "Clear". Choosing a table writes `SELECT * FROM "<table name>"`.
  - A SELECT asks for up to 1,000 items at a time. Results: a container "Items returned" (counter "(n)", "(n+)" while there are more) with a "Result view" segmented control (Table / JSON), pagination of 50 items per page over the loaded items, and "Retrieve next page" while DynamoDB returns a NextToken (description "DynamoDB has more results. Each page you retrieve adds up to 1,000 items."). The key columns of the table named after FROM come first, then the other attributes in alphabetical order.
  - A write statement that returns nothing shows a success alert "The statement ran successfully."; an error shows an error alert "The statement failed" with DynamoDB's message.
  - "Run" on an empty statement shows "Enter a PartiQL statement." on the field and removes the last result or error. "Clear" empties the statement and removes the last result or error.
- **Backups**: full-page table "Backups (n)" + Info, description "An on-demand backup keeps a full copy of a table until you delete it. Restore it to a new table.". Single selection; actions "Delete", "Restore", primary "Create backup". Columns: Backup name, Status, Source table (link), Backup type, Size, Creation time, Expiration time. Empty state "No backups".
  - **Create backup**: h1 "Create backup", container "Backup settings" with "Source table" (select) and "Backup name" (3 to 255 letters, numbers, underscores, hyphens and periods). Primary "Create backup".
- **Exports to S3**: full-page table, columns Export ID (link), Status, Source table (link), Destination S3 bucket, Export type, Export job start time. Primary "Export to S3". A malformed export ARN in the URL shows "Export not found". The export page ("Export details") lists Status, Source table, Destination S3 bucket, Export type, Output format, Encryption, Export time, Start time, End time, Item count, Billed size, Manifest file, Failure message and the Export ARN.
  - **Export table to Amazon S3**: container "Source and destination" with "Source table" (description "The table needs point-in-time recovery.") and "Destination S3 bucket" (shared S3 location field). Container "Export settings": "Export type" tiles Full export / Incremental export. Full export: "Export from a specific point in time" (Current time / Specify date and time). Incremental export: "Export period start", "Export period end" (15 minutes to 24 hours), "Exported view type" (New and old images / New images). Times are in UTC and checked in the form: "The export time can't be in the future.", "The export period can't end in the future.", "The export period must end after it starts.", "The export period must be at least 15 minutes." and "The export period can be at most 24 hours.". "Output format" (DynamoDB JSON / Amazon Ion), "Encryption key type" (Amazon S3 key (SSE-S3) / AWS KMS key (SSE-KMS) with the KMS key field). Primary "Export".
- **Imports from S3**: full-page table, columns Import ID (link), Status, Destination table (link), Source S3 URL, Import file format, Start time. Primary "Import from S3". A malformed import ARN in the URL shows "Import not found". The import page ("Import details") lists Status, Destination table, Source S3 URL, format, compression, times, Processed items, Imported items, Processed size, Errors, Failure message and the Import ARN.
  - **Import from S3**: container "Import options" with "Source S3 URL" (description "The bucket and the key prefix of the files to import. The emulator reads at most 100,000 items and 128 MiB of files per import."), "Import file compression" (No compression / GZIP / ZSTD), "Import file format" (DynamoDB JSON / CSV; the console's Amazon Ion is left out because the emulator doesn't support it). CSV adds "CSV header" (Use the first line of the files as the header / Customize the header with "Column names") and "CSV delimiter character". Then the Table details, capacity, global secondary indexes (no local ones) and Encryption at rest of Create table. A taken table name shows on the Table name field. Primary "Import".
- **Bulk put items**: full-page table "Bulk operations", description "Write the items of DynamoDB JSON files in S3 into an existing table.". The list and the operation page refresh while an operation is in progress or cancelling. Columns: Operation ID (link), Status, Destination table, Source S3 URL, Processed items, Start time. Actions "Cancel operation" (in-progress only, confirm modal "Cancel bulk operation?" with "Keep running" / "Cancel operation") and primary "Bulk put items". The operation page ("Operation details") lists Status, Destination table, Source and Report S3 URLs, Reported records, Performance tier, Maximum write request units, times, Processed items, Failed items, Processed input, Failure message and the Operation ARN.
  - **Start bulk put**: "Source S3 URL" (description "The emulator reads at most 100,000 items and 128 MiB of files per bulk put."), "Input file format" (shows "DynamoDB JSON", the only format the emulator reads; the console's Amazon Ion is left out), "Input file compression", "Destination table", "Report S3 URL", "Reported records" (Items that failed with an error / Items that failed a condition check), "Performance tier" (Standard / Accelerated), "Maximum write request units - optional" (at least 1024). Primary "Start bulk put".

## Left out of Playground

- Side nav: Integrations (zero-ETL integrations target Amazon Redshift, which Playground doesn't have), Reserved capacity (billing), Settings (its account settings have no API in the AWS SDK), and the DAX section (a separate service).
- The "Replication Regions" column, the Global tables tab, and the Replication Regions, Multi-Region consistency and Integrations values.
- Create table: auto scaling and the cost estimate.
- Monitor tab throttling charts (the emulator publishes no throttle metrics).
- The help panel and Console-to-Code drawers, and every "Diagnose with AWS assistant" button.

## Emulator behaviour (probed 2026-11-14)

What the emulator does that shapes these screens:

- **Item count and size:** `ItemCount` and `TableSizeBytes` stay 0 after writes, like the periodic values on AWS. Item count, Table size and Average item size therefore show 0; "Get live item count" (a COUNT scan) gives the real number.
- **Deletion protection:** `DeleteTable` on a protected table fails with `ValidationException` (400), not `ResourceInUseException`.
- **TTL:**
  - It reports ENABLING for about 4 seconds, then ENABLED. Playground shows ENABLING as "Turning on".
  - Turning TTL off right after a change fails with `ValidationException` "Time to live has been modified multiple times within a fixed interval", as on AWS. Playground shows that message as an error flash.
- **Tags:**
  - `TagResource` and `UntagResource` take about 3 seconds to show in `ListTagsOfResource`.
  - The API's PUT /tags waits until the new tags are visible (up to 10 s), so the page shows the saved tags right away.
  - Tags given to `CreateTable` show at once.
- **Default descriptions:** a default table has no `SSEDescription` (AWS-owned key) and no `TableClassSummary` (Standard). A table created as provisioned has no `BillingModeSummary`.
- **UpdateTable:**
  - It rejects a throughput update that equals the current values. The API only sends what changes.
  - Billing mode switches, capacity changes, table class and deletion protection all work.
- **Requests DynamoDB rejects:**
  - `BatchWriteItem` with more than 25 requests or with repeated keys. The API dedupes keys and sends chunks of 25.
  - Unused `ExpressionAttributeValues`. The expression builder only adds what it uses.
  - Empty sets, repeated set members and non-numeric `N` values, with `ValidationException`.
- **Error statuses:** a failed `ConditionExpression` returns `ConditionalCheckFailedException` with status 400. The API maps it to 409 for item create (key exists) and replace (key missing).
- **Supported operations:** `DeleteTable` keeps the table DELETING for about 3 seconds. Nothing Playground uses returned 501: GSIs, LSIs, streams, SSE-KMS, binary keys, Query/Scan on indexes, `Select: COUNT` and `ExclusiveStartKey` paging all work.

## Emulator behaviour (probed 2026-12-18)

- **Indexes:** index names need at least 3 characters. A new global index keeps the table UPDATING for about 2 seconds and the index CREATING for about 6. Only one index change runs at a time; a second one fails with `LimitExceededException`. Vector indexes need on-demand capacity and 1 to 4096 dimensions. Vector search returns each item with a score. It leaves the vector attribute out, even when the index projects all attributes; the vector comes back only when `ProjectionExpression` names it, and the item then holds only the named attributes.
- **Encryption:** "AWS managed key" is the `aws/dynamodb` KMS key.
- **Warm throughput:** defaults to 12,000 reads and 4,000 writes per second, for the table and for each global index (set at create, on a new index, or later). The table's and several indexes' values can change in one `UpdateTable`; an index update keeps the table UPDATING for about 2 seconds. The emulator also accepts lower values; the form only offers increases, as on AWS.
- **Streams:** turning a stream off keeps `LatestStreamArn`. A Lambda trigger needs a role with `dynamodb:DescribeStream`, `GetRecords`, `GetShardIterator` and `ListStreams`.
- **Resource-based policy:** `PutResourcePolicy` with an `ExpectedRevisionId` that is not the current one (or `NO_POLICY` when there is a policy) fails with `PolicyNotFoundException`. Playground shows it as a policy that changed.
- **Kinesis destinations:** Enable answers ENABLING. With a stream ARN that doesn't exist, the destination turns ENABLE_FAILED about a second later, with the description "Failed to enable Kinesis streaming destination: there is no Kinesis data stream with ARN <arn>". Update and Disable on a failed destination fail with `ValidationException` (the destination must be ACTIVE).
- **Resource-based policies:** a saved policy shows in `GetResourcePolicy` after about 2 seconds. Invalid policies fail with a readable `ValidationException`.
- **Backups:** a backup is CREATING for about 2 seconds. Restoring it meanwhile fails with `BackupInUseException`; restoring over an existing table fails as already exists. A restored table has no tags and deletion protection off.
- **PITR:** `RecoveryPeriodInDays` works. Right after PITR is turned on, the earliest and latest restorable times are both the time it was turned on. A few seconds later the earliest restorable time is the recovery period before that time (even before the table was created) and the latest trails the current time by about 2 seconds. A restore to any time in that window succeeds, even one before the table existed or PITR was turned on.
- **Exports:** need PITR. An S3 prefix shorter than 3 characters fails with `ValidationException`. A bucket that doesn't exist makes the export FAILED with "The specified bucket does not exist". An export time in the future or within the last second fails with "Export Time is invalid". Incremental exports need a period of at least 15 minutes that ends before now; a period from before the table existed also completes.
- **Imports:** CSV and DynamoDB JSON work; Amazon Ion input answers 501 (not supported). A taken table name fails as already exists. One import reads at most 100,000 items and 128 MiB (134,217,728 bytes) of source data; a larger source fails with "one import reads at most 100000 items and 134217728 bytes of source data".
- **Bulk put:** `MaxWriteRequestUnits` must be at least 1024. Amazon Ion input answers 501 (not supported). The same 100,000-item and 128 MiB source limit as imports applies. Cancelling moves the operation through CANCELLING to CANCELLED; items already written stay.
- **PartiQL:** a syntax error answers 400, a missing table 404. `Limit` and `NextToken` work; without a limit a SELECT returns the whole table in one answer. As on AWS, the limit counts items read before the WHERE filter, so a filtered page can hold fewer items and still have a NextToken.
- **Malformed ARNs:** DescribeExport, DescribeImport and DescribeBackup refuse a malformed ARN with `ValidationException` ("Invalid Export ARN"), not as missing.
- **Metrics:** AWS/DynamoDB has ConsumedRead/WriteCapacityUnits, ConditionalCheckFailedRequests (by TableName), ReturnedItemCount and SuccessfulRequestLatency (by Operation and TableName), UserErrors (no table dimension) and the provisioned and on-demand maximum metrics. There are no throttle metrics.
- **DAX:** the emulator answers DAX calls (clusters, subnet groups, parameter groups, events).
