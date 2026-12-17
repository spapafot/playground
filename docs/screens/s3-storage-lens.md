# Amazon S3: Storage Lens

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen           | Playground path                 | API                                                                        |
| ---------------- | ------------------------------- | -------------------------------------------------------------------------- |
| Dashboards       | `/s3/lens`                      | ListStorageLensConfigurations, DeleteStorageLensConfiguration              |
| Create dashboard | `/s3/lens/create`               | PutStorageLensConfiguration                                                |
| Dashboard        | `/s3/lens/dashboard/:name`      | GetStorageLensConfiguration, Get/Put/DeleteStorageLensConfigurationTagging |
| Edit dashboard   | `/s3/lens/dashboard/:name/edit` | GetStorageLensConfiguration, PutStorageLensConfiguration                   |

- **Dashboards:** columns "Dashboard name", "Home Region", "Status". Buttons "Edit", "Delete" and "Create dashboard".
- **Create dashboard:** the console uses a wizard. Playground shows its steps as sections of one page, which "Edit dashboard" shares: "General" (Home Region, Dashboard name, Status), "Dashboard scope" (all, included or excluded buckets), "Storage Lens tier" (Free tier, Advanced tier with the metric categories), "Metrics aggregation" (Prefix aggregation with delimiter, depth and threshold), "Metrics publishing and export" (CloudWatch publishing, Default metrics report) and "Tags".
- **Dashboard:** shows the configuration, never charts. An information box says why.
- Left out: the scope by Region (Playground works in one Region), reports to table buckets, the expanded prefixes report, Billing and Cost Management publishing and Storage Lens groups. "Edit dashboard" keeps such settings when another client stored them.

## Emulator behaviour

- The emulator stores and checks configurations but records no metrics. It writes no reports and publishes nothing to CloudWatch.
- There is no `default-account-dashboard` until someone creates it.
- PutStorageLensConfiguration replaces a dashboard of the same name without an error. Playground checks the name first and answers 409.
- An advanced metric category must be enabled for the buckets when it is enabled for the account (400). The form sets both.
- A configuration takes either included or excluded buckets, not both (400).
- Buckets in the scope and the destination of a report are not checked.
- ListStorageLensGroups is not implemented.
