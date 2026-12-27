# Aurora and RDS groups screen specs

Subnet groups, parameter groups and option groups of the Amazon RDS console (Wave 4, area `groups`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side nav, scope and routes are in `rds.md`; `docs/service-coverage/rds.md` records what is built.

## Captures

Git-ignored (account ids, ARNs, names). Extracted with small Node scripts kept outside the repo; never read whole.

| File                                                    | Screen                               |
| ------------------------------------------------------- | ------------------------------------ |
| `2026-11-14/rds/09-subnet-groups-empty.html`            | Subnet groups, empty                 |
| `2026-11-14/rds/10-create-db-subnet-group.html`         | Create DB subnet group               |
| `2026-11-14/rds/11-custom-parameter-groups-empty.html`  | Parameter groups, Custom tab, empty  |
| `2026-11-14/rds/12-create-parameter-group.html`         | Create parameter group               |
| `2026-11-14/rds/13-default-parameter-groups-empty.html` | Parameter groups, Default tab, empty |
| `2026-11-20/rds/13-option-groups.html`                  | Option groups, empty                 |

Built without a capture (from console conventions):

- Subnet group details and Edit DB subnet group, and the Delete subnet group dialog.
- The Tags tab of a group, and the comparison of two parameter groups.
- The list items and dialogs of the parameter groups "Actions" menu (Edit, Copy, Reset, Delete), the parameter group details page with its Parameters table, the Edit parameters page and the Copy and Reset dialogs.
- Create option group, option group details, Add option, Modify option, the Copy option group, Delete option group and Delete option dialogs.
- Every list with rows, and the empty state of the Default parameter groups tab with rows filtered out.

## Playground routes

Group names can hold `.` and `:` (`default.postgres16`, `default:mysql-8-0`) and subnet group names spaces; each name is one URL-encoded path segment.

| Path                                                                  | Page                              |
| --------------------------------------------------------------------- | --------------------------------- |
| `/rds/subnet-groups`                                                  | Subnet groups                     |
| `/rds/subnet-groups/create`                                           | Create DB subnet group            |
| `/rds/subnet-groups/:name`                                            | Subnet group details              |
| `/rds/subnet-groups/:name/edit`                                       | Edit DB subnet group              |
| `/rds/parameter-groups`                                               | Parameter groups (`?tab=default`) |
| `/rds/parameter-groups/compare`                                       | Compare parameter groups          |
| `/rds/parameter-groups/create`                                        | Create parameter group            |
| `/rds/parameter-groups/instance/:name`, `.../cluster/:name`           | Parameter group details           |
| `/rds/parameter-groups/instance/:name/edit`, `.../cluster/:name/edit` | Edit parameters                   |
| `/rds/option-groups`                                                  | Option groups                     |
| `/rds/option-groups/create`                                           | Create option group               |
| `/rds/option-groups/:name`                                            | Option group details              |
| `/rds/option-groups/:name/options/add`                                | Add option                        |
| `/rds/option-groups/:name/options/:option/modify`                     | Modify option                     |

## Shared chrome

- **Document titles:** "Subnet Groups | Aurora and RDS", "Parameter Groups", "Create Parameter Group", "Option Groups" as captured. Create DB subnet group has only "Aurora and RDS | <region>"; Playground names it "Create DB subnet group". Detail pages read `<name> | Subnet Groups` (and so on), edit pages "Edit DB subnet group", "Edit parameter group" (convention).
- **Breadcrumbs:** "Aurora and RDS" > "Subnet groups" (> "Create DB subnet group"), "Aurora and RDS" > "Parameter groups" (> "Create parameter group"), "Aurora and RDS" > "Option groups". Detail pages add `<name>`, edit pages `<name>` > "Edit" (convention).
- **Lists:** each list is a table in a container with an h2 header and a counter, not a full-page table (captured: `variant-container`, h2). Multi selection (checkboxes, "0 items selected"), a refresh icon button first in the actions, a text filter, pagination and the preferences cog.

## Subnet groups

### List

- Header "Subnet groups" with the counter "(0)", no "Info".
- Actions in order: refresh, "Edit", "Delete", "Create DB subnet group" (primary). "Edit" needs one selected group, "Delete" one or more.
- Filter placeholder "Filter by subnet group".
- Columns: "Name" (link to the details page), "Description", "Status", "VPC".
- Empty state: "No db subnet groups" (sic), "You don't have any db subnet groups.", "Create DB subnet group".
- Values: Status "Complete" as the emulator answers it; VPC the VPC id.
- The seeded `default` group is listed. Its details are always read by name (see "Emulator behaviour").

### Delete (convention)

- A modal "Delete DB subnet group?" ("Delete `<n>` DB subnet groups?" for several) listing the names, "Cancel" / "Delete". Groups are deleted one by one; a group in use answers 409 and its message ("Cannot delete the subnet group '`<name>`' because at least one database instance: `<id>` is still using it.") is shown in a red flash, the others still go.
- Success: "Successfully deleted DB subnet group `<name>`." (convention).

### Create DB subnet group

- h1 "Create DB subnet group", description "To create a new subnet group, give it a name and a description, and choose an existing VPC. You will then be able to add subnets related to that VPC."
- Container "Subnet group details":
  - "Name", description "You won't be able to modify the name after your subnet group has been created.", constraint "Must contain from 1 to 255 characters. Alphanumeric characters, spaces, hyphens, underscores, and periods are allowed."
  - "Description" (required by the emulator, see "Emulator behaviour").
  - "VPC", description "Choose a VPC identifier that corresponds to the subnets you want to use for your DB subnet group. You won't be able to choose a different VPC identifier after your subnet group has been created." The console's placeholder is "Choose a VPC"; Playground uses the EC2 `VpcSelect` ("Select a VPC", the VPC id with "(default)"), with nothing selected at first as captured.
- Container "Add subnets":
  - "Availability Zones", description "Choose the Availability Zones that include the subnets you want to add.", multiselect placeholder "Choose an availability zone". Playground lists the zones of the chosen VPC's subnets and keeps the field disabled until a VPC is chosen (the console's is enabled); "Subnets" stays disabled until a zone is chosen, as captured.
  - "Subnets", description "Choose the subnets that you want to add. The list includes the subnets in the selected Availability Zones.", multiselect placeholder "Select subnets". Each option: the subnet id, with its CIDR block and zone (convention).
  - An info alert: "For Multi-AZ DB clusters, you must select 3 subnets in 3 different Availability Zones."
  - Table "Subnets selected (0)" with the columns "Availability zone", "Subnet name", "Subnet ID", "CIDR block"; empty "No subnets added to this group".
- Footer: "Cancel", "Create" (primary).
- Playground validation (convention): a name and a description are required, the name follows the constraint text, and the subnets must cover at least two Availability Zones ("Select subnets in at least two Availability Zones.", the emulator's `DBSubnetGroupDoesNotCoverEnoughAZs`).
- Success opens the list with "Successfully created `<name>`. View subnet group" (convention).
- Edit success returns to the details page with "Successfully modified `<name>`." (convention).

### Subnet group details (built without a capture)

- Title `<name>`; actions "Delete", "Edit" (primary).
- Container "Subnet group details": "Name", "Description", "VPC", "Status", "ARN" (copy), "Supported network types" ("IPv4").
- Table "Subnets (`<n>`)": "Availability zone", "Subnet name", "Subnet ID", "CIDR block", "Status" (name and CIDR come from EC2).
- Not found: "Subnet group not found", "The DB subnet group `<name>` does not exist.", "Go to Subnet groups".

### Edit DB subnet group (built without a capture)

- The create form with the name and VPC read-only ("Edit DB subnet group"); Description, Availability Zones and Subnets editable; "Cancel", "Save" (primary). ModifyDBSubnetGroup replaces the description and the full subnet list, so the API applies only what the user changed to the current ones. A subnet that is gone from the VPC stays selected until the user removes it. "Save" without a change sends nothing.

## Parameter groups

### List

- h1 "Parameter groups" with "Info", then tabs "Custom" and "Default" (aria label "Parameter groups table tabs"). Playground keeps the tab in `?tab=` (`custom` default, `default`).
- One list for DB parameter groups and DB cluster parameter groups; the "Type" column tells them apart.
- **Custom tab:** table header "Custom parameter groups (0)"; actions refresh, "Actions" (dropdown, disabled until a row is selected, as captured), "Create parameter group" (primary). Filter placeholder "Filter by custom parameter groups". Selection label "0 Custom parameter groups selected".
  - "Actions" items were not in the DOM. Playground lists (convention): "Edit" (one group), "Copy" (one group), "Compare" (exactly two groups of one type), "Reset" (one group: every parameter back to its default), "Delete" (one or more).
- **Default tab:** table header "Default parameter groups (0)", only the refresh button. Playground adds "Actions" with "Compare", because the RDS user guide compares a default group with a custom one by choosing one on each tab; the selection of one tab stays while the other is open. Filter placeholder "Filter by default parameter groups".
- Columns (both tabs): "Name" (link to the details page), "Family", "Type" ("DB Parameter Group" / "DB Cluster Parameter Group", the create form's words), "Description", "ARN".
- Empty state (both tabs): "No parameter group found". Playground adds "Create parameter group" on the Custom tab (convention).
- A group is a default group when its name starts with `default.`. The Default tab lists the default groups of the served engines' families (`aurora-mysql*`, `aurora-postgresql*`, `mysql*`, `postgres*`, `mariadb*`); the emulator also seeds docdb, neptune, Oracle, SQL Server and Db2 families, which Playground does not offer (`rds.md` Scope).

### Create parameter group

- h1 "Create parameter group"; container "Parameter group details":
  - "Parameter group name", constraint "The name must have 1 to 255 characters and begin with a letter. The name can't end with a hyphen or contain two consecutive hyphens. Valid characters: A-Z, a-z, 0-9, and - (hyphen)"
  - "Description", description (above the input) "This description appears in the Parameter groups dashboard. You can use it to quickly identify the purpose of the parameter group." Required (see "Emulator behaviour").
  - "Engine type": a select, captured "Aurora MySQL". Playground offers the served engines in the console's order with the console's names ("Aurora MySQL", "Aurora PostgreSQL", "MySQL Community", "PostgreSQL", "MariaDB").
  - "Parameter group family", description "You can associate a DB parameter group with only one DB parameter group family. You can apply the parameter group only to a DB instance whose DB engine is compatible with the parameter group family." Captured "aurora-mysql5.7", the engine's first family; the families come from the engine catalog.
  - "Type", description "Type for the DB parameter group", captured "DB Parameter Group". Aurora engines also offer "DB Cluster Parameter Group".
- Footer "Cancel", "Create" (primary). Success opens the list with "Successfully created `<name>`." (convention).

### Parameter group details (built without a capture)

- Title `<name>`; actions "Delete", "Copy", "Edit" (primary). On a default group they are disabled (the emulator refuses to change, reset, copy or delete one), the table has no selection and an info alert reads "Default parameter groups can't be modified, reset, copied or deleted. Create a parameter group to change parameter values." (convention).
- Container "Parameter group details": "Parameter group name", "Description", "Family", "Type", "ARN" (copy).
- Table "Parameters (`<n>`)": "Name", "Values", "Allowed values", "Modifiable", "Source", "Apply type", "Data type", "Description". Text filter "Filter parameters", pagination, preferences (page size and "Wrap lines", off by default). Name, value and type columns have fixed widths; the table scrolls sideways. Multi selection on custom groups, with "Reset" in the table header: a modal "Reset parameters" lists the selected parameters, "Cancel" / "Reset".
  - A parameter without a value shows "-". "Modifiable" reads "true" / "false" as the console's parameter tables do.

### Compare parameter groups (built without a capture)

- Path `/rds/parameter-groups/compare?type=<instance|cluster>&first=<name>&second=<name>`, title "Compare parameter groups".
- Container "Parameter groups": both names (links) with their family and type.
- Table "Parameters (`<n>`)": "Name", one column for each group with its name as the header, "Description". Toggle "Show only differences", on at first. A parameter that only one group has reads "Not in this group" in the other column.
- RDS compares two DB parameter groups or two DB cluster parameter groups, not one of each; the families may differ. A default group holds the engine's defaults, so comparing with it shows what a custom group changes.

### Tags (all three kinds of group, built without a capture)

- A custom group shows its table ("Parameters", "Options", "Subnets") and "Tags" as tabs, with "Manage tags" as on a database. A default group has no tabs: RDS keeps no tags for it (the tag operations answer 404).

### Edit parameters (built without a capture)

- Title `<name>`, description "Edit the values of modifiable parameters. Dynamic parameters apply immediately; static parameters apply after the DB instances that use the group reboot." (convention).
- The Parameters table with an input in "Values" for each modifiable parameter; non-modifiable ones stay plain text. Filter and pagination as on the details page; edited values survive paging.
- An edited value is checked against "Allowed values" (a list such as `0,1` or a range such as `1-65535`): "Enter one of: `<values>`." / "Enter a value from `<min>` to `<max>`." (convention).
- Values that break the rule are listed in a red alert "Some values are not allowed" above the table (they may sit on another page) and nothing is sent.
- Footer "Cancel", "Save changes" (primary, disabled until a value changes). Only changed parameters are sent: dynamic ones with `immediate`, static ones with `pending-reboot`, in calls of 20. When a later call fails, the error says how many parameters were saved. Success returns to the details page with "Successfully modified `<name>`." (convention).

### Copy (convention)

- A modal "Copy parameter group" with "New parameter group name" (the create form's name constraint) and "Description"; "Cancel" / "Copy". Success opens the new group's details page.

### Reset all and Delete (convention)

- "Reset" in the list's "Actions" opens "Reset parameter group": "All parameters in `<name>` are reset to their default values." with "Cancel" / "Reset".
- "Delete" opens "Delete parameter group?" ("Delete `<n>` parameter groups?") listing the names; "Cancel" / "Delete". A group in use answers 409 with the emulator's message.

## Option groups

### List

- Header "Option groups" with the counter "(0)", no "Info".
- Captured actions: refresh, "Add option", "Modify option", "Delete option", "Delete option group", "Create group" (primary). Playground has all of them: "Add option" for one selected group (off for a default group, with the reason), "Modify option" and "Delete option" for one selected group that has options, "Delete option group" for one or more, not default groups. "Modify option" opens the first option of the group; the page switches to the others.
- Filter placeholder "Filter by option groups".
- Columns: "Name" (link), "Description", "Engine", "Engine version", "Options" (the option names, comma separated; "-" when none, convention).
- Empty state: "No option groups found". Playground adds "Create group" (convention).
- The emulator seeds a `default:<engine>-<major>` group per engine and major version; Playground lists those of MySQL, PostgreSQL and MariaDB (the engines whose option groups the emulator accepts and serves) and every custom group.

### Create option group (built without a capture)

- h1 "Create option group"; container "Option group details":
  - "Name", constraint "Must contain from 1 to 255 letters, numbers, or hyphens. The first character must be a letter. It can't end with a hyphen or contain two consecutive hyphens." (convention).
  - "Description" (required).
  - "Engine": the engine names as the API and the list's "Engine" column write them, "mariadb", "mysql", "postgres" (the emulator refuses Aurora engines for option groups).
  - "Major engine version": the engine's major versions from the engine catalog, newest first.
- Footer "Cancel", "Create" (primary); success opens the new group.

### Option group details (built without a capture)

- Title `<name>`; actions "Delete", "Copy" ("Delete" disabled on default groups).
- Container "Details": "Name", "Description", "Engine", "Engine version", "ARN" (copy), "Copied from" and "Copy time" (only on a copy).
- Table "Options (`<n>`)": "Option name", "Description", "Settings" ("`<name>`: `<value>`" per line), "Port", "Security groups", "Persistent", "Permanent" ("Yes"/"No"). Multi selection with "Add option", "Modify option" (one selected option) and "Delete option" in the header. Empty "No options", "This option group has no options."

### Add option (built without a capture)

- The RDS User Guide names the choice of the option, its port and security groups, its settings and "Apply immediately"; the layout follows console conventions. Path `/rds/option-groups/<name>/options/add`, primary button "Add option".
- Container "Option details":
  - "Option name": the options that DescribeOptionGroupOptions answers for the engine and major version of the group, with their descriptions. One that the group has is off ("The group has this option already."). A persistent or permanent option says below the field when it can be removed again.
  - "Port" (only when the option needs one, with the default port of RDS) and "Security groups - optional".
  - "Apply immediately": "Yes" / "No" (default). An option with a port is always applied now, as in RDS.
- Container "Option settings": one field per setting, named as RDS names it, with its description, default and allowed values. A list of allowed values is a select, or a multiselect when the setting takes several; a range or a free text is an input. Settings that RDS sets itself come last and are off. The page checks a changed value against the allowed values, because the emulator takes any.
- Sends ModifyOptionGroup `OptionsToInclude` with the settings that differ from the default. An option that somebody else added meanwhile answers 409, because RDS would change that one.
- An engine without options (PostgreSQL) shows "RDS has no options for `<engine>` `<version>`." A default group shows why it has no form.

### Modify option (built without a capture)

- Path `/rds/option-groups/<name>/options/<option>/modify`: "Installed options" (another option opens its own page), then the fields of "Add option" with the stored values. Primary button "Modify option".
- Sends only the changed values: RDS keeps the port and settings that a request leaves out. Security groups are replaced as a whole, so the API applies the added and removed ones to the current list. A port or setting that was changed elsewhere too answers 409, and the form names the stored values that the next save replaces. An option removed meanwhile answers 404, because RDS would add it again.
- A changed port sets "Apply immediately" to "Yes".

### Delete option (convention)

- A modal "Delete option" with "Options" (a multiselect of the group's options, preselected from the table; a permanent option is off) and "Apply immediately" ("Yes" / "No"); "Cancel" / "Delete". Sends ModifyOptionGroup `OptionsToRemove`. A refusal shows inside the dialog.

### Copy and Delete option group (convention)

- "Copy option group": "New option group name" and "Description"; "Cancel" / "Copy". Copying a default group works.
- "Delete option group?" lists the names; "Cancel" / "Delete". A group in use answers 409 ("The option group '`<name>`' cannot be deleted because it is in use.").

## Left out

| Item                                                      | Why                                                                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy, edit, reset and delete of a default parameter group | The emulator refuses copy ("you can't copy a default DB parameter group" / "DB cluster parameter group"), modify and reset; AWS refuses delete. |
| Default groups of docdb, neptune, Oracle, SQL Server, Db2 | Not RDS engines Playground offers (`rds.md` Scope).                                                                                             |
| Option groups for Aurora engines                          | The emulator refuses `aurora-mysql` and `aurora-postgresql` as option group engines.                                                            |

## Emulator behaviour

Probed on release 1.0.553 (2026-11-21, `lc-rds-groups-probe-*`, deleted afterwards), beyond `rds.md`:

- **Names:** subnet group and parameter group names are stored lowercase (`Up Case.x` becomes `up case.x`); option group names keep their case. Subnet group names allow spaces and periods; `default` is reserved ("Subnet group name default is reserved. Please specify another name."). Parameter group names follow the identifier rule (letter first, letters, digits and hyphens, no trailing or double hyphen); option group names too ("Invalid option group name: `<name>`").
- **Descriptions are required** for all three: a blank one answers `InvalidParameterValue` "The parameter `<Field>` must be provided and must not be blank."
- **Subnet group list:** on this release DescribeDBSubnetGroups without a name answered `default` with the real VPC and its three subnets on every call; `rds.md` saw a random VPC id and no subnets. Playground reads `default` by name in the list too.
- **ModifyDBSubnetGroup** without a description keeps the old one; one AZ answers `DBSubnetGroupDoesNotCoverEnoughAZs`; an unknown subnet `InvalidSubnet`. Missing groups answer 404 `DBSubnetGroupNotFoundFault` on describe and delete.
- **Default parameter groups:** 68 DB parameter groups and 28 DB cluster parameter groups, one per family, including docdb, neptune, Oracle, SQL Server, custom SQL Server and Db2. Cluster defaults exist for the `mysql*` and `postgres*` families too (Multi-AZ DB clusters), and CreateDBClusterParameterGroup accepts those families.
- **Default groups refuse** modify and reset ("Cannot modify a default parameter group.") and copy ("invalid value 'default.mysql8.0' for SourceDBParameterGroupIdentifier: you can't copy a default DB parameter group; create a new custom group for the family instead"; the same for DB cluster parameter groups with "default DB cluster parameter group"). Deleting a default group was not probed (it would remove a seeded group others use); Playground disables it.
- **Parameters:** DescribeDBParameters pages with `MaxRecords` and `Marker` (the 23 rows of an aurora-postgresql17 DB parameter group come as 20 + 3); mysql8.0 has 75 parameters, an aurora-mysql8.0 cluster group 6 (86 and 77 in release 1.0.1407). Every parameter reports `ApplyMethod` `pending-reboot`, dynamic ones included. Some have no value (`back_log`) or a formula (`{DBInstanceClassMemory*3/4}`).
- **ModifyDBParameterGroup** takes at most 20 parameters per call (`ValidationException` "Parameters carries 21 entries: a maximum of 20 parameters can be modified in a single request"); Playground sends changes in batches of 20. A non-modifiable parameter: "The parameter `<name>` cannot be modified."; unknown: "Could not find parameter with name: `<name>`"; out of range: "Value: -5 is outside of range: 1-65535 for parameter: `<name>`"; an empty value for a boolean: "Invalid boolean value: ". A static parameter with `pending-reboot` works.
- **ResetDBParameterGroup** with named parameters works with or without `ApplyMethod`; afterwards the parameters no longer list under `Source` `user`.
- **Option groups:** valid engines are db2-ae, db2-ce, db2-se, mariadb, mysql, oracle-ee, oracle-ee-cdb, oracle-se2, oracle-se2-cdb, postgres and the SQL Server editions; an unknown major version answers `InvalidParameterCombination` "Cannot find major version 9.9 for mysql". 38 default option groups, all without options. CopyOptionGroup of a default group works and records `SourceOptionGroup`, `SourceAccountId` and `CopyTimestamp`. ModifyOptionGroup `OptionsToRemove` with an option the group lacks succeeds silently. `OptionsToInclude` changes one setting at a time and keeps the others; it refuses an unknown option or setting and one that can't be changed, but takes any value, port and security group. A change with `ApplyImmediately` false is stored right away too. MySQL has the options `MARIADB_AUDIT_PLUGIN` and `MEMCACHED`, MariaDB the first one, PostgreSQL none. Deleting a group an instance uses answers `InvalidOptionGroupStateFault` "The option group '`<name>`' cannot be deleted because it is in use." (400, Playground 409).
- **Tags:** ListTagsForResource answers the tags given on create for subnet groups, and an empty list for parameter and option groups. AddTagsToResource and RemoveTagsFromResource work for every custom group; for a default group all three answer 404.
- **Engine defaults:** DescribeEngineDefaultParameters and DescribeEngineDefaultClusterParameters answer the same parameters as the default group of the family, so the comparison reads the default group.
