# Amazon S3: table buckets

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                         | Playground path                                         | API                                                                                                 |
| ------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Table buckets                  | `/s3/table-buckets`                                     | ListTableBuckets                                                                                    |
| Create table bucket            | `/s3/table-buckets/create`                              | CreateTableBucket                                                                                   |
| Table bucket page              | `/s3/table-buckets/<bucket>`                            | GetTableBucket, encryption, storage class, maintenance, logging, metrics configuration, replication |
| Create table                   | `/s3/table-buckets/<bucket>/create-table`               | CreateTable, CreateNamespace                                                                        |
| Table page                     | `/s3/table-buckets/<bucket>/tables/<namespace>/<table>` | GetTable, encryption, maintenance, job status, RenameTable, table replication and its status        |
| Edit table bucket/table policy | the page's path with `/policy/edit`                     | PutTableBucketPolicy, PutTablePolicy                                                                |

- **List:** columns "Name", "AWS Region", "Creation date". Buttons "Copy ARN", "Delete" and the primary "Create table bucket".
- **Create table bucket:** "General configuration" (Table bucket name, Default storage class), "Default encryption" and "Tags - optional". The name field refuses the reserved prefixes `aws`, `xn--`, `sthree-` and `amzn-s3-demo-` and the reserved suffixes, and a namespace can't start with `aws`. The emulator accepts those names.
- **Table bucket page:** tabs "Tables", "Namespaces", "Properties" (overview with "Edit default storage class", default encryption, "Server access logging", tags), "Metrics" (Request metrics), "Management" (Table bucket replication configuration), "Maintenance" (Unreferenced file removal) and "Permissions" (Table bucket policy).
- **Server access logging:** the shared section of vector and table buckets (see the vector buckets spec), labels from the S3 Tables user guide.
- **Metrics, Request metrics:** from the user guide. "Request metrics" shows Enabled or Disabled; "Edit" opens "Edit request metrics" with "Enabled" / "Disabled" and "Save changes". The console also shows CloudWatch charts, which Playground doesn't.
- **Edit default storage class:** a dialog with "Default storage class" (Standard, Intelligent-Tiering). Built without a capture; it only changes the class of new tables.
- **Management, Table bucket replication configuration:** labels from the user guide. "Create table bucket replication configuration", then "Edit" and "Delete". The dialog has "Destinations" (rows of "Destination table bucket" and "Replication metrics" with "Publish metrics", "Add destination", up to 5) and "IAM role" with the role's ARN. The console uses a page, "Table bucket ARN" with "Browse S3", and an IAM role chooser; Playground uses a dialog, a table bucket select and an ARN field. A stored destination that the select doesn't offer, such as a bucket of another Region, shows with its name and its ARN.
- **Table Management tab:** "Table replication configuration" (the same editor, for this table only) and "Table replication status" ("Destination table bucket", "Destination table ARN", "Status", "Last replicated", "Failure message").
- **Left out:** "Preview" of table data (the emulator never commits written rows), "Disassociate" on a replica's Properties tab (the emulator never creates replicas), and "Migrate existing table" from AWS Glue (it needs AWS Glue tables, and Playground has no AWS Glue console).
- **Create table:** "Namespace" with "Create namespace" beside it, "Table name", "Schema - optional" with one row per column (name, Iceberg type, Required), "Encryption" and tags. The real console sends the user to Athena for this; Playground has the form because the emulator takes the same request directly. A type that isn't an Iceberg type (such as `varchar` or `INT`) shows under its column before the request; the emulator would answer only "The specified metadata is not valid".
- **Table page:** tabs "Properties" (overview, encryption, tags), "Schema", "Maintenance" (Compaction, Snapshot management, and the last job of each) and "Permissions" (Table policy). Buttons "Rename" and "Delete".

## Emulator behaviour

- GetTable returns no schema. The API reads the columns from the metadata file that `metadataLocation` names, with a plain GetObject on the table's own storage. A table made without a schema has no metadata file.
- KMS keys are taken as key ARNs only. An alias or a key ID answers 400, an unknown key 403.
- The compaction strategies Sort and Z-order answer 400 while the table metadata has no sort order.
- Maintenance jobs run: a new table reports compaction, snapshot management and unreferenced file removal as "Not_Yet_Run", then "Successful" with the time of the last run a few seconds later.
- A table bucket or table policy that grants public access (`"Principal": "*"`) is accepted and stored. AWS always blocks public access for table buckets, so the page keeps the console's sentence "Table buckets always block public access.", but the emulator doesn't enforce it.
- Deleting a bucket with namespaces, or a namespace with tables, answers 400.
- The record expiration operations answer 405 for customer tables.
- A policy that was never set answers NotFoundException, the same error as a missing bucket, so the API reads the bucket first.
- Replication of a bucket or a table is stored with one rule and up to 5 destinations (6 answer 400). Destination buckets aren't checked, and the source bucket itself is accepted. The role must look like an IAM role ARN (400 otherwise).
- Replication never runs: every destination stays "pending" in GetTableReplicationStatus and no replica table appears. The status lists the bucket's destinations for a table without its own configuration.
- DeleteTableReplication needs the configuration's current version token; without one the emulator answers 501. The API reads the token first. A put without a token replaces the configuration, and one with an old token answers 409 ConflictException, which the dialogs use to notice a change made elsewhere.
- Request metrics are one configuration with the ID "EntireBucket". None answers 404.
- Server access logging is stored and the destination bucket isn't checked. No log objects are delivered.
- PutRows accepts rows, but they never reach a committed snapshot, so there is no data to preview, and Athena can't see S3 Tables catalogs.
- Migration from an AWS Glue table (StartTableMigration) works: it creates the destination table and writes compatibility reports.
