# DynamoDB screen specs

Extracted on 2026-11-14 from saved console pages of 2026-11-14. Labels are verbatim from the real console. This file replaces re-reading the captures. Wherever a section says "built without a capture", the labels come from console conventions and are not verbatim.

The capture role could not read everything. Three permission errors show up, and Playground does not build them: the table page shows an error flash "Unable to load capacity details of table <table name>" plus an error alert under Read/write capacity (Application Auto Scaling describe calls were denied); Explore items shows an error alert "Access denied to dynamodb:Scan"; Create table shows an info alert "This table will be created with auto scaling deactivated. You do not have permissions to turn on auto scaling.". Each one also has a "Diagnose with AWS assistant" button.

Not captured (build from console conventions): Tables list empty state and preferences, the item lists of every "Actions" dropdown and of the "Create table" split button, the Customize settings containers on Create table, the Indexes tab, Query mode in Explore items, the option lists of every select (key type, table or index, projection, filter condition, filter type), the results grid with items, the "Add new attribute" menu, Edit item, Duplicate item, the Delete items and Delete table confirmations, the Edit capacity, Turn on TTL and Manage tags pages, the deletion protection confirmation, and every popover.

## Shared chrome

- Browser titles: `<page> | Amazon DynamoDB Management Console | DynamoDB | <region>`, with page = "List tables", "Create table", "View table", "Items", "Create item". Playground drops the "Amazon DynamoDB Management Console" part, like S3 and SQS: `List tables | DynamoDB | <region>`.
- Breadcrumb root "DynamoDB" (it links to the console's Dashboard; in Playground it links to Tables).
- Console side nav, verbatim: title "DynamoDB" (link), divider, Dashboard, Tables, Explore items, PartiQL editor, Backups, Exports to S3, Imports from S3, Bulk put items (blue bold "New" badge), Integrations, Reserved capacity, Settings, divider, expandable section "DAX" (expanded): Clusters, Subnet groups, Parameter groups, Events.
- Playground side nav: title "DynamoDB", divider, "Tables", "Explore items". "Tables" is active on the list and table pages, "Explore items" on Explore items. While a table is open, "Explore items" links to that table (`#item-explorer?table=<table name>` in the console).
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
- The split button's items were not captured. Playground uses a plain primary "Create table" button.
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
| Favorite            | star toggle, aria "Add table: <table name> to favorites"                        | omitted           |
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
  - Each row: the table name (row header), then a favorites star (omitted in Playground).
  - Choosing a row opens that table.
- Explore items uses the same picker.

### Header

- h1 = table name. Actions, in order:
  - "Last updated" + time
  - icon-only refresh (aria "Refresh table details")
  - favorites star toggle (omitted)
  - ButtonDropdown "Actions"
  - primary link button "Explore table items" (opens Explore items for this table)
- "Actions" items were not captured. Playground: "Edit capacity", "Manage tags", "Delete table".

### Tabs

- Tabs in the console, in order: Settings, Indexes, Monitor, Global tables, Backups, Exports and streams, Permissions.
- Playground shows Settings and Indexes.

### Settings tab

- The tab opens with a dismissible info alert, which Playground leaves out (no PITR):
  - Header "Protect your DynamoDB table from accidental writes and deletes".
  - Text "When you turn on point-in-time recovery (PITR), DynamoDB backs up your table data automatically so that you can restore to any given second in the preceding 1 to 35 days. Additional charges apply." + external "Learn more".
  - Action "Edit PITR".
- Containers follow in this order.

#### General information (+ Info)

- Header action: normal "Get live item count". In Playground it runs a COUNT scan and updates "Item count" in place; the console's own flow was not captured.
- 4-column grid with vertical dividers, in reading order:

| Label                                | Value                         | Playground        |
| ------------------------------------ | ----------------------------- | ----------------- |
| Partition key                        | `<name> (String)`             | shown             |
| Sort key                             | `<name> (String)` or "-"      | shown             |
| Capacity mode                        | "On-demand" (popover trigger) | shown, plain text |
| Table status                         | success "Active"              | shown             |
| Alarms                               | grey error "Unavailable"      | omitted           |
| Point-in-time recovery (PITR) + Info | stopped "Off"                 | omitted           |
| Item count                           | "1" (popover trigger)         | shown, plain text |
| Table size                           | "403 bytes" (popover trigger) | shown, plain text |
| Average item size                    | "403 bytes" (popover trigger) | shown, plain text |
| Resource-based policy + Info         | stopped "Not active"          | omitted           |

- Below the grid, full width: "Amazon Resource Name (ARN)" with an inline copy icon before the value (aria "Copy ARN"), value `arn:aws:dynamodb:<region>:<account id>:table/<table name>`.
- Footer expandable section "Additional info", collapsed, 4-column grid with dividers:

| Label                     | Value                                                      | Playground                                    |
| ------------------------- | ---------------------------------------------------------- | --------------------------------------------- |
| Table class               | link "DynamoDB Standard" (to Update table class)           | shown, plain text                             |
| Indexes                   | link "0 globals, 0 locals, 0 vectors" (to the Indexes tab) | shown as "<n> globals, <n> locals", link kept |
| Replication Regions       | "0"                                                        | omitted                                       |
| Multi-Region consistency  | "-"                                                        | omitted                                       |
| DynamoDB stream           | stopped "Off"                                              | shown, read-only                              |
| Time to Live (TTL) + Info | stopped "Off" (popover trigger)                            | shown, no popover                             |
| Encryption                | link "AWS-owned key" (to Manage encryption)                | shown, plain text                             |
| Date created              | "May 29, 2026, 11:49:48 (UTC+03:00)"                       | shown                                         |
| Deletion protection       | stopped "Off" (popover trigger)                            | shown, no popover                             |
| Integrations + Info       | "0"                                                        | omitted                                       |

#### Read/write capacity (+ Info)

- Header action: normal link button "Edit" (goes to Edit capacity). Description: "The read/write capacity mode controls how you are charged for read and write throughput and how you manage capacity."
- Content: "Capacity mode" = "On-demand". Below it, a 2-column text grid: "Maximum read request units" = "-", "Maximum write request units" = "-".
- Provisioned tables (built without a capture): "Capacity mode" = "Provisioned", then "Read capacity units" = <n> and "Write capacity units" = <n>.

#### Deletion protection (+ Info)

- Header action: normal "Turn on". Description: "Protects the table from being deleted unintentionally. When this setting is on, you can't delete the table."
- 2-column grid: "Deletion protection" = stopped "Off" with icon.
- When on (built without a capture): success "On" and the button "Turn off".

#### Time to Live (TTL) (+ Info)

- Header actions, in order: "Last updated" + time, icon-only refresh (aria "Refresh table TTL"), normal "Run preview" (left out), normal "Turn on" (opens the Turn on TTL modal in Playground). Description: "Automatically delete expired items from a table."
- KeyValuePairs: "TTL status" = stopped "Off" with icon.
- When on (built without a capture): "TTL status" = success "On", a second pair "TTL attribute" = <attribute name>, and the button "Turn off".

#### Encryption (+ Info)

- Header action: normal link button "Manage encryption" (left out: the emulator only has the AWS-owned key). Description: "Provides enhanced security by encrypting all your data at rest using encryption keys stored in AWS Key Management Service."
- 2-column grid: "Key management" = "AWS-owned key". The second column is empty.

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
- Read-only in Playground: no selection, no "Create index" or "Delete".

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
- Tiles, 3 columns, 8 of 12 wide, radio group aria "Operation type: scan or query items": "Scan" (selected), "Query", "Search" (disabled; left out).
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
  - Saving sends a PutItem with the full item; then the page returns to Explore items with a green flash.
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
  - Footer: link "Cancel", primary "Save changes".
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
  - Footer: link "Cancel", primary "Save changes".

## Left out of Playground

- Side nav: Dashboard, PartiQL editor, Backups, Exports to S3, Imports from S3, Bulk put items, Integrations, Reserved capacity, Settings, and the DAX section.
- Every favorites star (Tables list column, picker rows, table page header). The "Replication Regions" column.
- The "Create table" split-button menu.
- Create table containers: Warm throughput, Secondary indexes, Encryption at rest, Resource-based policy, auto scaling and the cost estimate.
- Table page tabs: Monitor, Global tables, Backups, Exports and streams, Permissions.
- Settings tab:
  - The "Warm throughput" container (description "Prepare your table for planned peak events, without impacting your application performance or availability. Learn more about Amazon DynamoDB pricing", table Name / Status / Type / Read units per second / Write units per second, "Edit").
  - The PITR alert and "Edit PITR".
  - The Alarms, PITR, Resource-based policy, Replication Regions, Multi-Region consistency and Integrations values.
  - "Run preview" in TTL.
  - "Manage encryption".
  - The Update table class page (Table class is plain text).
- Indexes: "Create index" and deleting indexes.
- Explore items: the "Search" tile, CSV downloads, popovers.
- Popovers on Capacity mode, Item count, Table size, Average item size, TTL and Deletion protection.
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
