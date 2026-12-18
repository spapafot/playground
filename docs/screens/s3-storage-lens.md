# Amazon S3: Storage Lens

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                    | Playground path                    | API                                                                                          |
| ------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------- |
| Dashboards                | `/s3/lens`                         | ListStorageLensConfigurations, DeleteStorageLensConfiguration                                |
| Create dashboard          | `/s3/lens/create`                  | PutStorageLensConfiguration                                                                  |
| Dashboard                 | `/s3/lens/dashboard/:name`         | GetStorageLensConfiguration, Get/Put/DeleteStorageLensConfigurationTagging                   |
| Edit dashboard            | `/s3/lens/dashboard/:name/edit`    | GetStorageLensConfiguration, PutStorageLensConfiguration                                     |
| Storage Lens groups       | `/s3/lens-groups`                  | none (ListStorageLensGroups is not implemented)                                              |
| Create Storage Lens group | `/s3/lens-groups/create`           | CreateStorageLensGroup                                                                       |
| Storage Lens group        | `/s3/lens-groups/group/:name`      | GetStorageLensGroup, ListTagsForResource, TagResource, UntagResource, DeleteStorageLensGroup |
| Edit Storage Lens group   | `/s3/lens-groups/group/:name/edit` | GetStorageLensGroup, UpdateStorageLensGroup                                                  |

- **Dashboards:** columns "Dashboard name", "Home Region", "Status". Buttons "Edit", "Delete" and "Create dashboard".
- **Create dashboard:** the console uses a wizard. Playground shows its steps as sections of one page, which "Edit dashboard" shares: "General" (Home Region, Dashboard name, Status), "Dashboard scope" (all, included or excluded buckets), "Storage Lens tier" (Free tier, Advanced tier with the metric categories), "Metrics aggregation" (Prefix aggregation with delimiter, depth and threshold; Storage Lens group aggregation), "Metrics publishing and export" (CloudWatch publishing, Default metrics report, Expanded prefixes metrics report) and "Tags".
- **Storage Lens group aggregation:** labels from the user guide. "Include Storage Lens groups" or "Exclude Storage Lens groups", "Include all Storage Lens groups in home Region in this account", and "Storage Lens groups to include" / "Storage Lens groups to exclude". The console picks groups from a list; Playground takes their names, because the emulator can't list groups. Advanced tier only.
- **Metrics export:** each report has a "Bucket type", "General purpose bucket" or "Table bucket" (labels from the user guide). A general purpose bucket takes the output format, destination bucket and prefix; a table bucket only the encryption, because AWS keeps the report in its own `aws-s3` table bucket. The expanded prefixes report is advanced tier only. Playground edits one destination per report, as the console does; a configuration that another client stored with both shows both on the dashboard page.
- **Dashboard:** shows the configuration, never charts. An information box says why.
- **Storage Lens groups:** built without a capture. The console lists the groups; the emulator can't, so the page says "Playground can't list Storage Lens groups. Enter a group's name to open it." and has "Create Storage Lens group" and an "Open a Storage Lens group" box that opens a group by its name. A new group opens right after it is created. Dashboards link to the groups they name.
- **Create Storage Lens group:** labels from the user guide. "General" (Home Region, Storage Lens group name), "Scope" (filters "Prefixes" with "Add prefix", "Suffixes" with "Add suffix", "Object tags" with "Add tag", "Age" and "Size", and the logical operator AND or OR for several filters) and "Tags - optional". The console's size filter has a unit; Playground takes bytes.
- **Storage Lens group:** "General" (Home Region, ARN), "Scope" and "Tags", with "Edit" and "Delete".
- Left out: the scope by Region (Playground works in one Region), Billing and Cost Management publishing, and S3 Storage Lens for Tables dashboards (the "Table buckets" tab). "Edit dashboard" keeps settings it doesn't show when another client stored them.

## Emulator behaviour

- The emulator stores and checks configurations but records no metrics. It writes no reports and publishes nothing to CloudWatch.
- There is no `default-account-dashboard` until someone creates it.
- PutStorageLensConfiguration replaces a dashboard of the same name without an error. Playground checks the name first and answers 409.
- An advanced metric category must be enabled for the buckets when it is enabled for the account (400). The form sets both.
- A configuration takes either included or excluded buckets, not both (400).
- Buckets in the scope and the destination of a report are not checked.
- ListStorageLensGroups is not implemented.
- The table bucket destinations of both reports, the expanded prefixes report and the Storage Lens groups of a dashboard are stored as sent. Group ARNs aren't checked: a group that doesn't exist is accepted, a malformed ARN answers 400.
- Storage Lens groups: create, get, update, delete and tags work. A second group with a taken name answers 400. The emulator accepts an empty filter, two conditions without AND or OR, and a minimum above the maximum, which AWS refuses; Playground checks these itself. GetStorageLensGroup returns no Home Region.
