# Aurora and RDS: backups screens

The backups area of Amazon RDS (Wave 4): Snapshots, Take snapshot, the snapshot details, Copy snapshot, Export to Amazon S3, Exports in Amazon S3 and Automated backups. Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side navigation, scope, routes and the release-wide emulator behaviour are in `rds.md`; `docs/service-coverage/rds.md` records what is built. Restore snapshot and Restore to point in time are the create area's pages (`rds-create.md`); this area links to them.

## Captures

No databases in the account, so every list is empty:

| File                                                      | Screen                                                           |
| --------------------------------------------------------- | ---------------------------------------------------------------- |
| `2026-11-14/rds/07-manual-snapshots-empty.html`           | Snapshots, Manual tab                                            |
| `2026-11-14/rds/08-take-snapshot-no-instance.html`        | Take snapshot, with "You don't appear to have any available ..." |
| `2026-11-20/rds/05-automated-backups-current-region.html` | Automated backups, Current Region                                |
| `2026-11-20/rds/06-automated-backups-replicated.html`     | Automated backups, Replicated (not built, see "Left out")        |
| `2026-11-20/rds/07-automated-backups-retained.html`       | Automated backups, Retained                                      |
| `2026-11-20/rds/08-exports-in-s3.html`                    | Exports in Amazon S3                                             |

Built without a capture (from the current console's conventions and the AWS documentation):

- The Take snapshot fields (the capture shows only the no-database state).
- The rows of every list, the items of each "Actions" dropdown (closed in the captures) and every modal.
- The snapshot details page, Copy snapshot, Migrate database, Upgrade snapshot and Export to Amazon S3.

## Playground routes and API

| Route                                                                   | Page                                                             |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `/rds/snapshots`                                                        | Snapshots; `?tab=manual` (default), `system` or `exports`        |
| `/rds/snapshots/create`                                                 | Take snapshot; `?instance=<id>` or `?cluster=<id>` preselects    |
| `/rds/snapshots/instances/:id`, `/rds/snapshots/clusters/:id`           | DB snapshot and DB cluster snapshot details                      |
| `/rds/snapshots/instances/:id/copy`, `/rds/snapshots/clusters/:id/copy` | Copy snapshot                                                    |
| `/rds/snapshots/instances/:id/migrate`                                  | Migrate database                                                 |
| `/rds/snapshots/instances/:id/upgrade`                                  | Upgrade snapshot                                                 |
| `/rds/snapshots/instances/:id/export`, `.../clusters/:id/export`        | Export to Amazon S3                                              |
| `/rds/exports`                                                          | Exports in Amazon S3                                             |
| `/rds/automated-backups`                                                | Automated backups; `?tab=current-region` (default) or `retained` |

Document titles (each followed by `| Aurora and RDS | us-east-1`): "Snapshots", "Take DB Snapshots", `<id> | Snapshots`, "Copy snapshot", "Migrate database", "Upgrade snapshot", "Export to Amazon S3", "Exports in Amazon S3", "Automated Backup List". Breadcrumbs: "Aurora and RDS" > "Snapshots" > "Take snapshot" (captured), "Snapshots" > `<id>` > "Copy snapshot", "Migrate database", "Upgrade snapshot" or "Export to Amazon S3" (convention), "Exports In Amazon S3" (captured, sic), "Automated backups" (captured).

API (`/api/rds`, `apps/api/src/services/rds/backups/routes.ts`):

| Method and path                                         | Operation                                                                                                         | Answer                 |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `GET /db-snapshots`, `GET /db-cluster-snapshots`        | DescribeDBSnapshots, DescribeDBClusterSnapshots without a `SnapshotType`: manual and automated ones               | `{ snapshots }`        |
| `GET /db-snapshots/:id`, `/db-cluster-snapshots/:id`    | The same for one snapshot; 404 when it is missing                                                                 | `{ snapshot }`         |
| `POST /db-snapshots`                                    | CreateDBSnapshot; body `{ snapshotId, instanceId }`                                                               | 201 `{ snapshot }`     |
| `POST /db-cluster-snapshots`                            | CreateDBClusterSnapshot; body `{ snapshotId, clusterId }`                                                         | 201 `{ snapshot }`     |
| `POST /db-snapshots/:id/copy`, `.../copy` (cluster)     | CopyDBSnapshot, CopyDBClusterSnapshot; body `{ targetSnapshotId, copyTags, kmsKeyId? }`                           | 201 `{ snapshot }`     |
| `GET /db-snapshots/:id/upgrade-targets`                 | DescribeDBEngineVersions of the snapshot's engine and version: its `ValidUpgradeTarget`                           | `{ upgradeTargets }`   |
| `PATCH /db-snapshots/:id`                               | ModifyDBSnapshot; body `{ engineVersion }`                                                                        | `{ snapshot }`         |
| `DELETE /db-snapshots/:id`, `/db-cluster-snapshots/:id` | DeleteDBSnapshot, DeleteDBClusterSnapshot                                                                         | 204                    |
| `GET /export-tasks`                                     | DescribeExportTasks, every page                                                                                   | `{ exportTasks }`      |
| `POST /export-tasks`                                    | StartExportTask; body `{ exportTaskId, sourceArn, s3Bucket, s3Prefix?, iamRoleArn, kmsKeyId, exportOnly? }`       | 201 `{ exportTask }`   |
| `POST /export-tasks/:id/cancel`                         | CancelExportTask                                                                                                  | 204                    |
| `GET /automated-backups`                                | DescribeDBInstanceAutomatedBackups and DescribeDBClusterAutomatedBackups, merged with a `kind`                    | `{ automatedBackups }` |
| `DELETE /automated-backups/instances/:resourceId`       | DeleteDBInstanceAutomatedBackup by `DbiResourceId`                                                                | 204                    |
| `DELETE /automated-backups/clusters/:resourceId`        | DeleteDBClusterAutomatedBackup by `DbClusterResourceId`                                                           | 204                    |
| `GET /export/s3-buckets`                                | S3 ListBuckets, for the export's S3 picker                                                                        | `{ buckets }`          |
| `GET /export/service-roles`                             | IAM ListRoles with each trust policy's service principals                                                         | `{ roles }`            |
| `POST /export/service-roles`                            | CreateRole trusting `export.rds.amazonaws.com`, then PutRolePolicy on the bucket; body `{ roleName, bucketName }` | 201 `{ role }`         |
| `DELETE /export/service-roles/:name`                    | DeleteRole with its inline policies, only for a role that the route above made (400 for another one)              | 204                    |
| `GET /export/kms-keys`                                  | KMS ListKeys, DescribeKey and ListAliases: the enabled symmetric encryption keys                                  | `{ keys }`             |
| `POST /export/kms-keys`                                 | KMS CreateKey, then CreateAlias when an alias is given; body `{ alias?, description? }`                           | 201 `{ key }`          |

Snapshot identifiers follow the RDS rules (1-255 letters, digits and hyphens, a letter first, no two hyphens in a row, no hyphen at the end), export identifiers the same rules with at most 60 characters; the API refuses others with 400 `VALIDATION_ERROR` (the emulator itself accepts any export identifier).

## Snapshots

Captured:

- **Page header:** h1 "Snapshots", no "Info" link.
- **Tabs** ("Snapshots table tabs"): "Manual", "System", "Shared with me", "Public", "Backup service", "Exports in Amazon S3".
- **Manual tab:** a table container "Manual snapshots" with the counter "(0)"; header actions in order: "Refresh" (icon), "Actions" (dropdown, disabled until a snapshot is selected), "Take snapshot" (primary). Filter "Filter by manual snapshots"; pagination and "Preferences" on the right. Multi selection (checkboxes).
- **Columns, in order, sorted by "Snapshot name" ascending:** "Snapshot name", "Engine version", "DB instance or cluster", "Snapshot creation time", "DB Instance created time", "Status", "Progress", "VPC", "Snapshot type", "Storage", "Storage Type", "Zone", "Owner", "Port", "Encrypted", "Timezone", "Engine", "Snapshot database time", "Full snapshot size".
- **Empty state:** one line, "No Snapshots found, you can take a snapshot using Take Snapshot button".

Playground:

- **Tabs:** "Manual", "System" and "Exports in Amazon S3" (the Exports in Amazon S3 table, the same as its own page, with an h2 title). `?tab=system` and `?tab=exports` open the others. Shared with me, Public and Backup service are not there (see "Left out").
- **System tab (built without a capture):** the same table with the snapshots that RDS took itself, `rds:<database>-<date>`. Title "System snapshots", filter "Filter by system snapshots", no "Take snapshot". Empty: "No system snapshots found. RDS takes them itself, the first one for a new DB instance."
- **Rows:** DB snapshots and DB cluster snapshots together, as the console lists them.
  - "Snapshot name" links to the snapshot details.
  - "DB instance or cluster" links to the database while it exists, plain text after it was deleted.
  - Times with `formatDateTime`; "DB Instance created time" is the instance's or cluster's create time.
  - "Status" through `RdsStatusIndicator` ("Available", "Creating", "Copying"); the list polls every second while a snapshot is creating or copying.
  - "Progress": "Completed" once the snapshot is available, otherwise "`<n>`%" (convention).
  - "VPC", "Storage" (`<n>` GiB), "Storage Type", "Zone", "Port": "-" when the snapshot does not record one (cluster snapshots have no storage, zone or port; instance snapshots have no VPC, see "Emulator behaviour").
  - "Snapshot type": "Manual" or "Automated". "Owner": the account ID from the snapshot ARN. "Encrypted": "Yes" / "No". "Engine": the console's engine name ("PostgreSQL", "Aurora PostgreSQL").
- **Actions dropdown** (convention, the console's items that Playground builds): "Restore snapshot", "Copy snapshot", "Migrate snapshot", "Upgrade snapshot", "Export to Amazon S3" (one available snapshot each; "Migrate snapshot" is off for a DB cluster snapshot and for MariaDB, "Only DB instance snapshots of MySQL and PostgreSQL can be migrated to Aurora."; "Upgrade snapshot" is off for a DB cluster snapshot, "Only DB instance snapshots can be upgraded.") and "Delete snapshot" (one or more available snapshots). For a system snapshot "Upgrade snapshot" is off ("A system snapshot can't be upgraded. Copy it and upgrade the copy."), and so is "Delete snapshot" ("RDS deletes a system snapshot itself, when its retention period ends or its database is deleted."), here and on the snapshot's page. "Restore snapshot" opens the create area's page.
- **No-match state:** "No matches" / "No snapshots match the filter." with "Clear filter" (convention).

### Delete snapshot (convention)

- Title "Delete snapshot?" (one) or "Delete `<n>` snapshots?"; text "The following snapshots will be permanently deleted:" with the names; "To confirm deletion, type _delete me_ into the field."; "Cancel", "Delete".
- Flash "Successfully deleted snapshot `<name>`." (or "`<n>` snapshots"); a failure shows the emulator's message.

## Take snapshot

Captured (the account had no DB instance):

- h1 "Take DB Snapshot"; one container "Preferences" with the description "To take a DB Snapshot, choose a database and name your DB Snapshot."; without a database its content is "You don't appear to have any available DB Instances."; footer "Cancel" (link) and "Take snapshot" (primary).

Playground (fields by convention):

- **"Snapshot type"** radio: "DB instance" / "DB cluster".
- **"DB instance"** (or **"DB cluster"**) select, placeholder "Choose a DB instance" / "Choose a DB cluster": the available standalone instances (Aurora members are left out: their cluster is snapshotted instead) or the available clusters. None of the chosen type: "You don't appear to have any available DB Instances." / "... DB Clusters." (the second by convention) in place of the select and the name.
- With no available database of either type the container holds only the captured message, as in the capture.
- **"Snapshot name"**, description "Identifier for the DB Snapshot.", constraint "The snapshot identifier is case-insensitive, but is stored as all lowercase. Constraints: 1 to 255 alphanumeric characters or hyphens. First character must be a letter. Can't contain two consecutive hyphens. Can't end with a hyphen."
- `?instance=<id>` or `?cluster=<id>` (from the databases area's "Take snapshot") chooses the type and the database.
- "Take snapshot" creates it and returns to the Snapshots list with "Successfully started creating snapshot `<name>`." (convention).

## Snapshot details (built without a capture)

- **Header:** the snapshot name with the list's "Actions" dropdown; a delete returns to the list.
- **"Details"** in three columns:
  - DB snapshot: "Snapshot name", "Amazon Resource Name (ARN)" (copy), "Status", "Progress", "Snapshot type", "Snapshot creation time"; "DB instance" (link while it exists), "DB instance created time", "Engine", "Engine version", "License model", "Master username"; "Storage", "Storage type", "Storage throughput", "Port" (the port the instance was created with), "Availability Zone", "VPC", "Encryption" ("Enabled" / "Not enabled"), "AWS KMS key", "Option group", "IAM DB authentication".
  - DB cluster snapshot: the same, with "DB cluster", "DB cluster created time", "Engine mode", "Availability Zones" and "Source snapshot" (a copy's source) instead of storage, port, zone and option group.
- **"Tags (`<n>`)"** (`TagsTable`) with "Manage tags", the modal of the database pages.
- A missing snapshot shows "Snapshot not found" / "The snapshot `<id>` does not exist." with "View snapshots".

## Copy snapshot (built without a capture)

- h1 "Copy snapshot"; container "Settings": "Source DB snapshot" (read only), "New DB snapshot identifier" (description "Identifier for the copy of the snapshot.", the snapshot name constraint), "Copy tags" checkbox ("Copy all tags from the source snapshot to the new snapshot.").
- Container "Encryption": "Enable encryption" checkbox ("Encrypt the copy with an AWS KMS key."); checked and locked when the source is encrypted, as AWS keeps an encrypted copy encrypted. With it, "AWS KMS key": every enabled symmetric key, "(default) aws/rds" first; default the source's key, otherwise aws/rds. When the source's key can't be used, for example because it is disabled, a warning under the field says that aws/rds is selected instead, until a key is chosen (Migrate snapshot too). "(default) aws/rds" is offered before the key exists too, with "Created when it is first used" under it, and is sent as `alias/aws/rds`.
- Footer "Cancel" and "Copy snapshot"; success returns to the Snapshots list with "Successfully started copying `<source>` to `<target>`.".
- Left out: "Destination Region" and "Target option group" (one Region only).

## Migrate database (built without a capture)

"Migrate snapshot" (the menu item), "Migrate database", "Migrate to DB engine", "DB engine version" and "Migrate" are the labels of the Aurora User Guide's console steps. The page makes a new Aurora cluster with the data of a DB instance snapshot; the snapshot stays as it is. The form is the create area's "Restore snapshot" form for Aurora (`rds-create.md`), with the differences below.

- h1 "Migrate database"; container "Settings": "Migrate to DB engine" (Aurora MySQL for a MySQL snapshot, Aurora PostgreSQL for a PostgreSQL one; there is no choice), "DB snapshot", "Snapshot engine", "Snapshot engine version", "Snapshot creation time", then the select "DB engine version" and "DB cluster identifier". The guide calls the last field "DB instance identifier", but describes the name of the cluster, so Playground names it as its other cluster forms do.
- **"DB engine version"** offers only the versions that AWS migrates the snapshot to, and starts with the newest one of the snapshot's own major version. PostgreSQL: the same major version with the same or a later minor version (description "The major version of the snapshot, with the same or a later minor version."). MySQL: the same or a later major version. An Aurora MySQL version must also be compatible with the snapshot's minor version or a later one, which the engine catalog doesn't say, so the description asks for it: "Choose a version that is compatible with MySQL `<version>` or later.". Aurora PostgreSQL Limitless versions are left out.
- No version for the snapshot (PostgreSQL 18, MySQL 8.4): "There is no version of `<Aurora engine>` for a snapshot of `<engine>` `<version>`." in place of the form. Another engine, opened by its address: "Only snapshots of MySQL and PostgreSQL can be migrated to Aurora. `<id>` is a snapshot of `<engine>`."
- "Cluster scalability type" starts with "Provisioned". "Connectivity" also has "Availability Zone", and "Additional configuration" also has "Auto minor version upgrade".
- Container "Encryption" of Copy snapshot: "Enable encryption" ("Encrypt the storage of the cluster with an AWS KMS key."), off for an unencrypted snapshot; checked and locked for an encrypted one ("A cluster from an encrypted snapshot is always encrypted."), with its own key preselected.
- Footer "Cancel" and "Migrate". Success opens the new cluster's page with "Successfully started migrating `<snapshot>` to DB cluster `<cluster>`.".

## Upgrade snapshot (built without a capture)

"Upgrade snapshot", "New engine version" and "Save changes" are the labels of the AWS documentation's console steps.

- h1 "Upgrade snapshot"; container "Settings": "DB snapshot", "Engine", "Current engine version", then the select "New engine version" (placeholder "Choose an engine version", description "DB instances that you restore from this snapshot run this version."). It lists the versions the emulator names as upgrade targets of the snapshot's version, with "Major version upgrade" under a new major version.
- Note: "The upgrade changes this snapshot itself, and you can't undo it. To keep a snapshot with the current engine version too, copy it first." ("copy it" opens Copy snapshot).
- A snapshot with the newest version shows "There is no newer engine version for this snapshot." in place of the select, and "Save changes" is off.
- Footer "Cancel" and "Save changes"; without a version "Choose an engine version.". Success opens the snapshot's page with "Successfully started upgrading `<id>` to `<version>`."; the page shows "Upgrading" until the snapshot is available again.

## Export to Amazon S3 (built without a capture)

Labels from the AWS documentation's console steps where it has them:

- h1 "Export to Amazon S3" with the source snapshot under it.
- **"Export identifier"** container: "Export identifier", description "Enter a name to identify the export task. It also names the folder the export writes to in the S3 bucket.", constraint "1 to 60 alphanumeric characters or hyphens. First character must be a letter. Can't contain two consecutive hyphens. Can't end with a hyphen."
- **"Exported data"** container: "Data to be exported" radio "All" ("Export all data in the snapshot.") / "Partial" ("Export specific databases, schemas or tables."); with Partial, "Identifiers": "Enter one or more databases, schemas or tables, separated by spaces, as database[.schema][.table].". A MySQL, MariaDB or Aurora MySQL database has no schemas: "Export specific databases or tables." and "Enter one or more databases or tables, separated by spaces, as database[.table].".
- **"S3 destination"** container: "S3 bucket" (`S3LocationField`, an `s3://bucket/prefix/` URI with "Browse S3"), description "Choose the bucket to export to. Add an optional S3 prefix to export into a folder path.".
- **"IAM role"** container: Playground's shared service role field ("Create and use a new service role" with "Service role name", or "Use an existing service role"), description "The role needs write access to the S3 bucket. A new role trusts export.rds.amazonaws.com and gets a policy for the chosen bucket." The console has an "IAM role" select with "Create a new role" and "IAM role name"; Playground keeps its shared field (convention).
- **"Encryption"** container: "AWS KMS key" select, description "The customer managed symmetric key that encrypts the exported data.", the customer managed keys only (AWS managed keys are left out as in AWS); "Create an AWS KMS key" opens a modal with "Alias - optional" and creates the key in the emulator (description "Created by Playground for Amazon RDS"), then selects it. An alias that is taken is refused before a key is made.
- Footer "Cancel" and "Export to Amazon S3". Success goes to Exports in Amazon S3 with "Successfully started export task `<id>`." (convention).
- A new role is created only when the export is submitted, with the inline policy "ExportPolicy" allowing `s3:PutObject*`, `s3:ListBucket`, `s3:GetObject*`, `s3:DeleteObject*` and `s3:GetBucketLocation` on the bucket and its objects, as the console creates it. When the export is refused, the new role is deleted again, so that a second try can use the same name.

## Exports in Amazon S3

Captured:

- **Header:** a table container whose title is the page's h1, "Exports In Amazon S3" (sic), with the counter "(0)"; actions "Refresh" (icon) and "Cancel" (disabled until an export is selected). Filter "Filter exports in Amazon S3" with a select "All Source Types" next to it; pagination and "Preferences". Multi selection (checkboxes).
- **Columns:** "Name", "Source type", "Status", "S3 bucket", "Source", "Source creation time" (sorted descending), "Export task start time", "Export task end time".
- **Empty state:** "No exports created, create an export from a specific snapshot".

Playground:

- "Source type": "Snapshot" or "Cluster" (convention); the select offers "All Source Types", "Snapshot", "Cluster".
- "Status": "Starting", "In progress", "Complete", "Canceling", "Canceled", "Failed" (convention) with the status icon; a failed task shows its failure cause under the status. The list polls every second while an export is running.
- "S3 bucket": the bucket name, linked to the export's folder `<prefix>/<id>/` on Playground's S3 bucket page.
- "Source": the snapshot name, linked to its details page.
- "Cancel" is enabled when every selected export is starting or in progress; a modal "Cancel export?" ("The data already written to Amazon S3 stays in the bucket.", "Close", "Cancel export") cancels each. Completed exports cannot be removed from the list: RDS has no API to delete an export task.

## Automated backups

Captured:

- **Page header:** h1 "Automated Backups" (sic); tabs "Current Region", "Replicated", "Retained".
- **Each tab:** a table container "Current Region backups" / "Replicated backups" / "Retained backups" with the counter and an "Info" link; actions "Refresh" (icon) and "Actions" (dropdown, disabled until a backup is selected); filter "Filter by current region backups" / "Filter by replicated backups" / "Filter by retained backups"; pagination and "Preferences". Single selection.
- **Columns (all three tabs):** "DB instance or cluster" (sorted ascending), "Earliest restorable time", "Latest restorable time", "Engine", "Zone", "Replicated to", "Source Region", "Encrypted".
- **Empty states:** "No current region backups found", "No replicated backups found", "No retained backups found".

Playground:

- Tabs "Current Region" (status `active`) and "Retained" (status `retained`); instance and cluster backups together.
- "DB instance or cluster" links to the database on the Current Region tab; retained backups belong to deleted databases and stay plain text. "Zone": the instance's Availability Zone, "-" for a cluster. "Source Region": `us-east-1`. "Encrypted": "Yes" / "No".
- **Actions** (convention): Current Region "Restore to point in time" (the create area's page). Retained "Delete", for a DB instance's and a cluster's backup.
- **Delete** (convention): "Delete automated backups?", "The retained automated backups of `<id>` will be permanently deleted. You can't restore the DB instance from them afterwards." ("DB cluster" for a cluster's), "To confirm deletion, type _delete me_ into the field.", "Cancel", "Delete"; flash "Successfully deleted the automated backups of `<id>`.".
- Left out: the "Replicated to" column and the Replicated tab (see "Left out").

## Left out

| Item                                                               | Why                                                                                                                                                                                 |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Snapshots, Shared with me and Public tabs; "Share snapshot"        | One account per emulator, so there is nobody to share with. ModifyDBSnapshotAttribute stores the accounts                                                                           |
| Snapshots, Backup service tab                                      | No AWS Backup in the emulator                                                                                                                                                       |
| Columns "Timezone", "Snapshot database time", "Full snapshot size" | The emulator records none of them (Timezone is SQL Server only, which it does not serve)                                                                                            |
| Copy snapshot, "Destination Region" and "Target option group"      | One Region only                                                                                                                                                                     |
| Automated backups, Replicated tab and "Replicated to" column       | StartDBInstanceAutomatedBackupsReplication answers `InvalidParameterValue` "The source DB instance ... is located in the Region this request was made to." in a one-Region emulator |
| "Manage cross-Region replication"                                  | The same                                                                                                                                                                            |
| Retained backups, "Restore to point in time"                       | The create area's page restores from a live source database; a retained backup has none                                                                                             |
| Deleting an export task                                            | RDS has no such API                                                                                                                                                                 |

## Emulator behaviour (probed 2026-11-21, release 1.0.553, `lc-rds-backups-probe-*`, deleted afterwards)

Beyond `rds.md`:

- **Snapshot timing:** CreateDBSnapshot answers `creating` with `PercentProgress` 0 and reaches `available` / 100 in about 330 ms; CopyDBSnapshot and CopyDBClusterSnapshot go `copying` → `available` in the same time.
- **Snapshot fields:** an instance snapshot records `Port` (the requested port, 5433 in the probe, not the listener's), `AvailabilityZone`, `AllocatedStorage`, `StorageType`, `StorageThroughput`, `InstanceCreateTime`, `MasterUsername`, `LicenseModel`, `DbiResourceId` and its tags, but no `VpcId`, `OptionGroupName`, `SnapshotDatabaseTime` or `OriginalSnapshotCreateTime`. A cluster snapshot records `Port` 0, `AllocatedStorage` 1 while creating and 0 once available, `AvailabilityZones`, a `VpcId` (a random `vpc-<id>` that is not the default VPC's), `ClusterCreateTime` and `EngineMode`. The automated backups report the same random `VpcId`.
- **Snapshots of what:** CreateDBSnapshot of a stopped instance answers `InvalidDBInstanceState` "Cannot create a snapshot because the database instance ... is not currently in the available state." (AWS allows it). CreateDBSnapshot of an Aurora cluster member is accepted and makes an instance snapshot (AWS refuses it), so Take snapshot offers only standalone instances.
- **Copies:** `CopyTags: true` copies the source's tags; `Tags` replaces them. A `KmsKeyId` makes the copy `Encrypted` (cluster copies `StorageEncryptionType` `sse-kms`); a key that does not exist answers `KMSKeyNotAccessibleFault`. Instance copies carry the source's ARN as `SourceDBSnapshotIdentifier`, cluster copies as `SourceDBClusterSnapshotArn`. Duplicate names answer `DBSnapshotAlreadyExistsFault` (409).
- **Upgrade:** ModifyDBSnapshot sets the new `EngineVersion` at once, with the status `upgrading` and `available` a moment later. It takes MySQL, MariaDB and PostgreSQL snapshots, over several major versions too (MySQL 5.7 to 8.4), and a DB instance restored from the snapshot runs the new version with its data and the default groups of that version. The same version or an older one answers `InvalidParameterCombination` "You can't upgrade the DB snapshot from the engine version ... to ...", an unknown one "Cannot find version ... for mysql", and an automated snapshot is refused.
- **Migrate:** RestoreDBClusterFromSnapshot takes the ARN of a MySQL or PostgreSQL DB snapshot, manual or system; its name answers `DBClusterSnapshotNotFoundFault`. The cluster has the data, the master user and the password of the snapshot. A MariaDB snapshot and an unknown Aurora version are refused, an older major version is accepted (AWS refuses it). Without `KmsKeyId` the cluster keeps the snapshot's encryption, with one it is encrypted with that key; a key that does not exist answers `KMSKeyNotAccessibleFault`.
- **Snapshots outlive their database:** deleting an instance leaves its manual snapshots listed with the old `DBInstanceIdentifier`.
- **System snapshots:** the emulator takes one automated snapshot, `rds:<instance>-<date>`, when a DB instance is created or restored, and removes it with the instance. It takes none for a DB cluster and no further ones. Copy (the copy is manual and names its source), restore, export and tags work on it; ModifyDBSnapshot refuses it. DeleteDBSnapshot deletes it, which AWS refuses, so Playground doesn't offer it.
- **Export checks:** StartExportTask needs `KmsKeyId` (`InvalidParameterValue` "Value null at 'kmsKeyId' ..."); a missing bucket answers `InvalidS3BucketFault`; a key that does not exist `KMSKeyNotAccessibleFault`; a role that does not exist also `KMSKeyNotAccessibleFault` (misleading); **a role without S3 permissions answers `IamRoleMissingPermissionsFault` "The IAM role ... isn't authorized to call s3:GetBucketLocation on the S3 bucket ..."**, so the role needs the console's policy (no KMS permission is needed). The key may be given as ID, ARN or alias, `alias/aws/rds` included. The export identifier and `ExportOnly` are not validated (`1bad--id` and an unknown table are accepted); since release 1.0.1407 an entry with three parts is refused for MySQL, MariaDB and Aurora MySQL (see `rds.md`).
- **Export lifecycle:** `STARTING` → `IN_PROGRESS` (about 330 ms) → `COMPLETE` with `PercentProgress` 100 (about 660 ms); `TotalExtractedDataInGB` stays 0. Files land under `<bucket>/<prefix>/<id>/` (`export_info_<id>.json`, `export_tables_info_<id>_from_1_to_1.json`, one `.gz.parquet` per table). DescribeExportTasks for a missing identifier answers an empty list, not 404. A cluster snapshot export has `SourceType` `SNAPSHOT`.
- **Cancel:** CancelExportTask right after the start answers `CANCELING` and the task ends `CANCELED` about 300 ms later, but the export files are still written. Cancelling a completed task answers `InvalidExportTaskStateFault` (409); a missing one `ExportTaskNotFoundFault` (404). A duplicate identifier answers `ExportTaskAlreadyExistsFault` (409). Export tasks cannot be deleted, so every probe and test leaves its tasks listed until the emulator restarts.
- **Automated backups:** an active instance backup reports a restore window from the instance's creation to now, and an empty one for the first seconds (up to release 1.0.1341 a window of the retention period ending now); the active cluster backup's window runs from the cluster's creation to now. Aurora members have no instance backup of their own (`DBInstanceAutomatedBackupNotFoundFault`). After DeleteDBInstance with `DeleteAutomatedBackups: false` the backup turns `retained` with the window from the instance's creation to its deletion; DeleteDBInstanceAutomatedBackup by `DbiResourceId` removes it (a missing one answers `DBInstanceAutomatedBackupNotFoundFault`, 404). DeleteDBCluster with `DeleteAutomatedBackups: false` leaves a `retained` backup with an empty restore window; DeleteDBClusterAutomatedBackup by `DbClusterResourceId` removes it. Playground starts the window at the instance's creation time, as there is no data before it.
- **Replication:** StartDBInstanceAutomatedBackupsReplication refuses a source in the same Region (see "Left out"); StopDBInstanceAutomatedBackupsReplication answers `InvalidDBInstanceState` "Automated backup replication is not enabled ...".
- **KMS:** ListKeys lists keys pending deletion too, so the key pickers check each key with DescribeKey. The emulator has the AWS managed `alias/aws/rds` and `alias/aws/secretsmanager` once something used them; CopyDBSnapshot and RestoreDBClusterFromSnapshot with the alias as `KmsKeyId` create the key, as in AWS. Keys cannot be deleted at once: ScheduleKeyDeletion leaves them `PendingDeletion` for at least 7 days, so the tests and the smoke script leave their keys behind in that state.
- **Cluster snapshots (verifier, 2026-11-21):** a cluster snapshot taken from a running cluster recorded the cluster's listener port (9302) and the random `VpcId` the cluster automated backups report, not the default VPC; Playground shows them as the emulator answers.
