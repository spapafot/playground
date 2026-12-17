# Amazon S3: table buckets

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                         | Playground path                                         | API                                                        |
| ------------------------------ | ------------------------------------------------------- | ---------------------------------------------------------- |
| Table buckets                  | `/s3/table-buckets`                                     | ListTableBuckets                                           |
| Create table bucket            | `/s3/table-buckets/create`                              | CreateTableBucket                                          |
| Table bucket page              | `/s3/table-buckets/<bucket>`                            | GetTableBucket, encryption, storage class, maintenance     |
| Create table                   | `/s3/table-buckets/<bucket>/create-table`               | CreateTable, CreateNamespace                               |
| Table page                     | `/s3/table-buckets/<bucket>/tables/<namespace>/<table>` | GetTable, encryption, maintenance, job status, RenameTable |
| Edit table bucket/table policy | the page's path with `/policy/edit`                     | PutTableBucketPolicy, PutTablePolicy                       |

- **List:** columns "Name", "AWS Region", "Creation date". Buttons "Copy ARN", "Delete" and the primary "Create table bucket".
- **Create table bucket:** "General configuration" (Table bucket name, Default storage class), "Default encryption" and "Tags - optional".
- **Table bucket page:** tabs "Tables", "Namespaces", "Properties" (overview, default encryption, tags), "Maintenance" (Unreferenced file removal) and "Permissions" (Table bucket policy).
- **Create table:** "Namespace" with "Create namespace" beside it, "Table name", "Schema - optional" with one row per column (name, Iceberg type, Required), "Encryption" and tags. The real console sends the user to Athena for this; Playground has the form because the emulator takes the same request directly.
- **Table page:** tabs "Properties" (overview, encryption, tags), "Schema", "Maintenance" (Compaction, Snapshot management, and the last job of each) and "Permissions" (Table policy). Buttons "Rename" and "Delete".

## Emulator behaviour

- GetTable returns no schema. The API reads the columns from the metadata file that `metadataLocation` names, with a plain GetObject on the table's own storage. A table made without a schema has no metadata file.
- KMS keys are taken as key ARNs only. An alias or a key ID answers 400, an unknown key 403.
- The compaction strategies Sort and Z-order answer 400 while the table metadata has no sort order.
- Maintenance settings are stored, but no job ever runs: the job status stays "Not_Yet_Run" (or "Disabled").
- Deleting a bucket with namespaces, or a namespace with tables, answers 400.
- The record expiration operations answer 405 for customer tables.
- A policy that was never set answers NotFoundException, the same error as a missing bucket, so the API reads the bucket first.
