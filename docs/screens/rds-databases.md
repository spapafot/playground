# Aurora and RDS: databases screens

The databases area of Amazon RDS (Wave 4): the Databases list, the DB instance and DB cluster details with their tabs, and the lifecycle actions (stop, start, reboot, delete, promote, failover). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side navigation, scope, routes and the release-wide emulator behaviour are in `rds.md`; `docs/service-coverage/rds.md` records what is built.

## Captures

One saved console page of 2026-11-20, no databases in the account: `rds/02-databases-empty.html` (it wins over an identical page of 2026-11-14). Document title "Databases | Aurora and RDS | <region>", breadcrumbs "Aurora and RDS" > "Databases".

Built without a capture (from the current console's conventions):

- The Databases list with rows: the Role, Size, Recommendations, Maintenance and Multi-AZ values, the nesting of cluster members and read replicas, and the items of the "Actions" dropdown (the menu was closed in the capture).
- The instance and cluster detail pages, every tab on them and every modal (Stop temporarily, Reboot, Delete, Promote, Failover, Manage tags, View log).

## Playground routes and API

| Route                          | Page                                                                                                                              |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `/rds/databases`               | Databases list                                                                                                                    |
| `/rds/databases/instances/:id` | DB instance details; `?tab=connectivity` (default), `logs`, `configuration`, `maintenance`, `zero-etl`, `tags`, `recommendations` |
| `/rds/databases/clusters/:id`  | DB cluster details; the same tabs                                                                                                 |

Document titles: "Databases", and `<id> | Databases` on a detail page, each followed by `| Aurora and RDS | us-east-1`. Breadcrumbs: "Aurora and RDS" > "Databases" > `<id>`.

API (`/api/rds`, the area's routes in `apps/api/src/services/rds/databases/routes.ts`; the list and detail reads are the shared `GET /db-instances[/:id]` and `GET /db-clusters[/:id]`):

| Method and path                                     | Operation                                                                                                   | Answer                |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------- |
| `POST /db-instances/:id/stop`                       | StopDBInstance; body `{ snapshotId? }`                                                                      | 204                   |
| `POST /db-instances/:id/start`                      | StartDBInstance                                                                                             | 204                   |
| `POST /db-instances/:id/reboot`                     | RebootDBInstance; body `{ forceFailover? }`                                                                 | 204                   |
| `POST /db-instances/:id/promote`                    | PromoteReadReplica; body `{ backupRetentionPeriod? }`                                                       | 204                   |
| `DELETE /db-instances/:id`                          | DeleteDBInstance; body `{ finalSnapshotId?, deleteAutomatedBackups }`                                       | 204                   |
| `GET /db-instances/:id/events`                      | DescribeEvents, source type `db-instance`, the last 14 days                                                 | `{ events }`          |
| `GET /db-instances/:id/logs`                        | DescribeDBLogFiles                                                                                          | `{ logFiles }`        |
| `GET /db-instances/:id/logs/content?fileName=`      | DownloadDBLogFilePortion, every portion                                                                     | `{ content }`         |
| `GET /db-instances/:id/snapshots`                   | DescribeDBSnapshots for the instance                                                                        | `{ snapshots }`       |
| `GET /db-instances/:id/pending-maintenance-actions` | DescribePendingMaintenanceActions for the instance's ARN                                                    | `{ actions }`         |
| `GET /db-instances/:id/recommendations`             | DescribeDBRecommendations, the instance's own                                                               | `{ recommendations }` |
| `POST /db-clusters/:id/stop`, `/start`              | StopDBCluster, StartDBCluster                                                                               | 204                   |
| `POST /db-clusters/:id/failover`                    | FailoverDBCluster; body `{ targetInstanceId? }`                                                             | 204                   |
| `DELETE /db-clusters/:id`                           | DeleteDBInstance for each member, then DeleteDBCluster; body `{ finalSnapshotId?, deleteAutomatedBackups }` | 204                   |
| `GET /db-clusters/:id/events`                       | DescribeEvents, source type `db-cluster`                                                                    | `{ events }`          |
| `GET /db-clusters/:id/endpoints`                    | DescribeDBClusterEndpoints, with the cluster's port                                                         | `{ endpoints }`       |
| `GET /db-clusters/:id/snapshots`                    | DescribeDBClusterSnapshots for the cluster                                                                  | `{ snapshots }`       |
| `GET /db-clusters/:id/pending-maintenance-actions`  | DescribePendingMaintenanceActions for the cluster's ARN                                                     | `{ actions }`         |
| `GET /db-clusters/:id/recommendations`              | DescribeDBRecommendations, the cluster's own                                                                | `{ recommendations }` |

Snapshot names follow the RDS identifier rules (1-255 letters, digits and hyphens, starting with a letter, no two hyphens in a row, not ending with a hyphen); the API refuses others with 400 `VALIDATION_ERROR`. Endpoint addresses are rewritten from `0.0.0.0` to the emulator host as in `rds.md` "Endpoints and connecting".

## Databases list

Captured:

- **Header:** "Databases" with the counter "(0)". No "Info" link.
- **Header actions, in order:** a "Group resources" toggle (on by default), a "Recommended actions" icon button, a "Refresh" icon button, "Modify" (disabled until a database is selected), "Actions" (dropdown, disabled until a database is selected), "Create database" (primary; a button dropdown whose items were not in the DOM).
- **Filter:** text filter, placeholder and label "Filter by databases"; pagination and the "Preferences" cog on the right.
- **Table:** single selection (radio buttons, the hidden header "Items selection"), a tree table (cluster members nest under their cluster). Columns, all sortable, sorted by DB identifier ascending: "DB identifier", "Status", "Role", "Engine", "Upgrade rollout order", "Region & AZ", "Size", "Recommendations", "CPU", "Current activity", "Maintenance", "VPC", "Multi-AZ".
- **Empty state:** an illustration, "No resources", "No resources to display", and the "Create database" button.

Playground:

- "Group resources" on: each cluster is a parent row with its member instances under it (ordered by the table's sort, DB identifier by default, so after a failover the writer may not be first; the cluster details "DB instances" table lists the writer first), and a read replica sits under its source instance. Off: every database is a top-level row. Parents start expanded (convention).
- "Create database" is a plain primary button to the create page: the dropdown's other items (Restore from Amazon S3, and the like) are out of scope. The empty state's button is the same.
- **Role** (convention, the console's values): "Regional cluster" (a cluster), "Writer instance" and "Reader instance" (members), "Primary" (an instance with read replicas), "Replica" (a read replica), "Instance" (the rest).
- **Region & AZ:** the instance's Availability Zone (`us-east-1a`); a cluster shows the Region `us-east-1`.
- **Size:** the instance class; a `db.serverless` member shows "Serverless v2 (`<min>` - `<max>` ACUs)" from its cluster's capacity range; a cluster shows "`<n>` instances" (convention).
- **Recommendations:** the resource's active recommendations by severity, for example "2 High, 1 Medium, 2 Low, 1 Informational", "-" when there are none (convention).
- **Maintenance:** "none" when DescribePendingMaintenanceActions has nothing for the resource, otherwise "required" (a forced apply date), "next window" (opted in for the next window) or "available" (convention, the console's values).
- **VPC:** the instance's VPC; a cluster shows its first member's VPC. Plain text: Playground has no VPC console.
- **Multi-AZ:** "Yes" or "No" for an instance; a cluster shows "`<n>` Zones" when its members sit in more than one zone, "No" otherwise (convention).
- **Status** through `RdsStatusIndicator`; the list polls every second while a database is in a transitional status.
- **Actions dropdown** (convention; only the items Playground builds, disabled when the status does not allow them):
  - Instance, primary or replica: "Stop temporarily" (available; not for a read replica or an instance with read replicas, as AWS) or "Start" (stopped), "Reboot" (available), "Delete", "Create read replica" (available), "Promote" (an available read replica), "Take snapshot" (available), "Restore to point in time" (automated backups on).
  - Cluster: "Add reader" (available), "Stop temporarily" (available) or "Start" (stopped), "Delete", "Failover" (available, two or more instances), "Take snapshot" (available), "Restore to point in time".
  - Cluster member: "Reboot" (available), "Delete". Aurora members cannot be stopped one by one (the emulator answers `InvalidDBInstanceState`, as AWS).
  - "Modify", "Create read replica", "Add reader", "Take snapshot" and "Restore to point in time" open the create and backups areas' pages.
- **No-match state:** "No matches" / "No databases match the filter." with "Clear filter" (convention).

Left out:

- "Upgrade rollout order": built by the lead after the build (2026-11-21), from `UpgradeRolloutOrder` with the first letter capitalised ("Second"; convention).
- "CPU" and "Current activity": they come from the AWS/RDS CloudWatch metrics, which the emulator does not publish.
- "Recommended actions": the recommendations panel; the Recommendations page (operations area) lists them.

## DB instance details (built without a capture)

- **Header:** the DB identifier, then "Modify" and "Actions" (the list's instance or member items).
- **"Summary" container:** "DB identifier", "Status", "Role", "Engine", "Recommendations", "Class", "Region & AZ" in four columns. The console's "CPU" and "Current activity" are left out (no metrics).
- **Tabs, in the console's order:** "Connectivity & security", "Logs & events", "Configuration", "Maintenance & backups", "Zero-ETL integrations", "Tags", "Recommendations". Left out: "Monitoring" (no AWS/RDS metrics) and "Data migrations" (it needs AWS DMS, which the emulator does not have).
  - **Zero-ETL integrations** (convention): the table and the actions of the Zero-ETL integrations page with only the integrations that have this database as the source. "Create zero-ETL integration" opens the form with the database as the source. The tab is missing on a database that cannot be a source: MariaDB, and an instance of an Aurora cluster (the cluster has the tab).
  - **Recommendations** (convention): the table of the Recommendations page with only this database, without "Resource identifier".
- A missing instance shows "DB instance not found" / "The DB instance `<id>` does not exist." with "View databases" (convention).

### Connectivity & security

- Container "Connectivity & security" in three columns:
  - "Endpoint & port": "Endpoint" (copy button), "Port".
  - "Networking": "Availability Zone", "VPC", "Subnet group", "Subnets", "Network type".
  - "Security": "VPC security groups" (`<id>` (`<status>`)), "Publicly accessible" ("Yes" / "No"), "Certificate authority", "DB instance certificate expiration date" (the server certificate's `ValidTill`; the console's "Certificate authority date" is left out, the emulator has no CA validity).
- **"Connect from this machine" (convention, Playground only):** an info box under the columns with the endpoint and a ready-to-copy client command:
  - PostgreSQL and Aurora PostgreSQL: `psql "host=<host> port=<port> dbname=<db name or postgres> user=<master user> sslmode=require"`, with the note that the emulator refuses unencrypted PostgreSQL logins. A second command, "To also check the certificate of the server, connect with:", ends in `sslmode=verify-full sslrootcert='<CA file>'`. The file is `caFile` of `GET /api/health`, the certificate that the emulator wrote on this computer; its path is quoted, because it can contain spaces.
  - MySQL, MariaDB and Aurora MySQL: `mysql -h <host> -P <port> -u <master user> -p`.
  - Oracle, SQL Server and Db2 (records only): "The emulator does not serve `<engine>`. It keeps this database as a record, and its endpoint does not accept connections."
  - No endpoint yet: the box is left out.
- **"Replication (`<n>`)"** (a primary or a replica): "DB identifier" (link), "Role" ("Primary" / "Replica"), "Region & AZ", "Replication source", "Replication state" (from the replica's status info, "replicating").
- Left out: "Security group rules" and "Connected compute resources" (EC2 data the RDS console joins in; not in this wave).

### Logs & events

- **"Recent events (`<n>`)":** "Time", "System notes", newest first, the last 14 days, filter "Filter events" (convention).
- **"Logs (`<n>`)":** single selection, "Name", "Last written", "Size", filter "Filter logs"; header buttons "View" and "Download". "View" opens a modal titled with the log name that shows the whole file in a monospace block, with "Download" and "Close" (convention: the console opens a page). "Download" saves the file under its base name (`postgresql.log`). The console's "Watch" (a live tail) is left out.

### Configuration

Container "Instance" in four columns (convention):

- "Configuration": "DB instance ID", "Engine version", "DB name", "License model", "Option groups", "Amazon Resource Name (ARN)" (copy), "Resource ID", "Created time", "DB instance parameter group", "Deletion protection".
- "Instance class": "Instance class".
- "Availability": "Master username", "Master password" ("****", or "Managed in AWS Secrets Manager" with the secret ARN), "IAM DB authentication", "Multi-AZ", "Secondary Zone".
- "Storage": "Encryption", "Storage type", "Storage", "Provisioned IOPS", "Storage throughput", "Storage autoscaling", "Maximum storage threshold".

### Maintenance & backups

- **"Maintenance":** "Auto minor version upgrade" ("Enabled" / "Disabled"), "Maintenance window" (`mon:08:00-mon:08:30 UTC (GMT)`), "Pending modifications" (each pending value from `PendingModifiedValues`, "None" otherwise).
- **"Pending maintenance (`<n>`)":** "Action", "Description", "Opt-in status", "Auto apply after", "Forced apply date"; empty "No pending maintenance" / "There is no pending maintenance for this database." (convention).
- **"Backup":** "Automated backups" ("Enabled (`<n>` Days)" / "Disabled"), "Copy tags to snapshots", "Backup window" (`07:00-07:30 UTC (GMT)`), "Latest restorable time".
- **"Snapshots (`<n>`)":** the instance's manual snapshots: "Snapshot name" (link to the snapshot page), "Status", "Snapshot creation time", "Type"; header button "Take snapshot"; empty "No snapshots" / "This DB instance has no snapshots." (convention).

### Tags

"Tags (`<n>`)" (`TagsTable`) with "Manage tags", which opens a modal with the tag editor and "Save" (convention). Only the changed tags are saved, tags that start with `aws:` are shown but cannot be edited, and a refused save stays in the modal with the reason.

## DB cluster details (built without a capture)

- **Header:** the cluster identifier, "Modify" and "Actions" (the list's cluster items).
- **"Summary":** "DB identifier", "Status", "Role" ("Regional cluster"), "Engine", "Recommendations", "Size" (`<n>` instances), "Region & AZ" (`us-east-1`).
- **Tabs:** the instance page's tabs, with these contents:
  - **Connectivity & security:** a "Connectivity & security" container with "Networking" ("VPC" from the first member, "Subnet group", "Availability Zones") and "Security" ("VPC security groups", "IAM DB authentication", "Data API") and the "Connect from this machine" box for the writer endpoint; then "Endpoints (`<n>`)" ("Endpoint name" with a copy button, "Status", "Type" ("Writer", "Reader", "Custom"), "Port"); then "DB instances (`<n>`)", writer first ("DB identifier" link, "Role", "Status", "Size", "Region & AZ", "Endpoint").
  - **Logs & events:** "Recent events" only: log files belong to each instance.
  - **Configuration** (container "Configuration" with the groups "Configuration", "Capacity" and "Security and storage"): "DB cluster ID", "Engine version", "DB name", "Amazon Resource Name (ARN)", "Resource ID", "Created time", "DB cluster parameter group", "Deletion protection", "Capacity type" ("Provisioned" / "Serverless v2"), "Capacity range" (`<min>` - `<max>` ACUs), "Master username", "Master password", "IAM DB authentication", "Encryption", "Storage type".
  - **Maintenance & backups:** "Maintenance window", the pending maintenance table, "Backup" ("Automated backups", "Copy tags to snapshots", "Backup window", "Earliest restorable time", "Latest restorable time") and the cluster's snapshots.
  - **Tags:** as on the instance page.
- **No "Reboot" for a cluster:** RebootDBCluster answers `InvalidParameterValue` for Aurora (`rds.md`); members reboot one by one from their own rows or pages.

## Modals (built without a capture)

- **Stop temporarily (instance):** title "Stop DB instance temporarily?"; text "You can stop a DB instance for up to 7 days. If you don't start it after 7 days, it's started automatically." (as AWS; the emulator never restarts it); checkbox "Save a snapshot of the DB instance before stopping" with "Snapshot name" (default `<id>-snapshot-<date>`); the acknowledgement "I acknowledge that the DB instance will restart automatically after 7 days."; "Cancel", "Stop temporarily".
- **Stop temporarily (cluster):** "Stop DB cluster temporarily?" with the same text and acknowledgement, without the snapshot (StopDBCluster has none).
- **Reboot:** "Reboot DB instance?", "Are you sure you want to reboot `<id>`?"; a Multi-AZ instance adds "Reboot with failover?" (the emulator refuses `ForceFailover` on a Single-AZ instance); "Cancel", "Confirm".
- **Delete (instance):** title "Delete `<id>` instance?"; "Create final snapshot" (checked) with "Final snapshot name" (default `<id>-final-snapshot`); "Retain automated backups" ("Retains automated backups for `<n>` days after deletion."); when retain is off, the acknowledgement "I acknowledge that upon instance deletion, automated backups, including system snapshots and point-in-time recovery, will no longer be available."; "To confirm deletion, type _delete me_ into the field."; "Cancel", "Delete". A cluster member has neither snapshot nor backup options (its cluster keeps them); a read replica has no final snapshot option (RDS takes none of a replica). With deletion protection on, the modal says so and the button stays disabled.
- **Delete (cluster):** "Delete `<id>` cluster?"; the cluster's DB instances are listed as deleted with it; "Create final snapshot", the acknowledgement and "delete me" as for an instance. "Retain automated backups" is not offered: the emulator never leaves a retained cluster backup (changed by the lead after the verifier's check).
- **Promote:** "Promote read replica?", "Promoting `<id>` makes it a standalone DB instance that no longer replicates from `<source>`. You can't undo this action."; "Cancel", "Promote read replica".
- **Failover:** "Failover DB cluster?", "Are you sure you want to fail over `<id>`? A reader instance becomes the writer."; "Cancel", "Failover".
- **Start:** no modal; the action runs and a flash confirms it.
- Every action shows a green flash on success ("Stopping `<id>`.", "Starting `<id>`.", "Rebooting `<id>`.", "Promoting `<id>`.", "Failing over `<id>`.", "Deleting `<id>`.") and a red one with the emulator's message on failure (convention). After a delete the page returns to the list.

## Emulator behaviour (probed 2026-11-21, release 1.0.553, `lc-rds-databases-probe-*`, deleted afterwards)

Beyond `rds.md`:

- **Stop with a snapshot:** StopDBInstance with `DBSnapshotIdentifier` creates a manual snapshot of the instance before it stops.
- **Wrong states:** Reboot of a stopped instance answers `InvalidDBInstanceStateFault` "Can only reboot db instances with state in: available, storage-optimization, storage-initialization, incompatible-credentials, incompatible-parameters."; Start of an available one "cannot be started as it is not in one of the following statuses: 'stopped, ...'"; Promote of a non-replica "DB Instance is not a read replica."; Failover of a stopped cluster `InvalidDBClusterStateFault` "cannot failover in state:stopped". All map to 409.
- **ForceFailover:** refused on a Single-AZ instance (`InvalidParameterValue` "ForceFailover cannot be specified since the instance is not configured for either MultiAZ or High Availability"); on a Multi-AZ instance the reboot swaps `AvailabilityZone` and `SecondaryAvailabilityZone`.
- **Read replicas:** the emulator lets StopDBInstance stop a read replica (AWS refuses replicas and instances with replicas), so Playground disables "Stop temporarily" for both, as the console. PromoteReadReplica with a retention period settles in about 340 ms; the source loses the id from `ReadReplicaDBInstanceIdentifiers`.
- **Aurora members:** StopDBInstance on a member answers `InvalidDBInstanceState` "... runs engine aurora-postgresql, which can't be stopped with StopDBInstance". RebootDBInstance on a member works. DeleteDBInstance on a member needs no snapshot flag. StopDBCluster stops every member (`stopped`), StartDBCluster starts them. FailoverDBCluster with `TargetDBInstanceIdentifier` makes that reader the writer.
- **Cluster delete:** DeleteDBCluster with members answers `InvalidDBClusterStateFault` "Cluster cannot be deleted, it still contains DB instances in non-deleting state."; members in `deleting` do not block it, so the API deletes the members first and the cluster right after. With `FinalDBSnapshotIdentifier` the cluster goes `backing-up` → `deleting` → gone in about 0.7 s and leaves a manual cluster snapshot. `DeleteAutomatedBackups: false` leaves no retained cluster backup (DescribeDBClusterAutomatedBackups answers `DBClusterAutomatedBackupNotFoundFault`).
- **Instance delete:** both `SkipFinalSnapshot` and `FinalDBSnapshotIdentifier`, or neither, answer `InvalidParameterCombination`; deletion protection answers `InvalidParameterCombination` "Cannot delete protected DB Instance, please disable deletion protection and try again." (400, not 409).
- **Events:** DescribeEvents needs `SourceType` with `SourceIdentifier` (`InvalidParameterCombination` otherwise) and accepts any `Duration`. Instances record "DB instance created", "stopped", "started", "restarted"; clusters record only "DB cluster created" (no stop, start or failover events).
- **Logs:** each instance has one log file, `error/postgresql.log` (PostgreSQL and Aurora PostgreSQL) or `error/mysql-error.log` (MySQL), holding the emulator's lifecycle lines. DownloadDBLogFilePortion answers the whole file with `Marker` "`<line count>`" and `AdditionalDataPending` false.
- **Pending maintenance:** DescribePendingMaintenanceActions answers an empty list for every resource (with or without `ResourceIdentifier` or filters); the Maintenance column reads "none".
- **Recommendations:** every instance gets six (deletion protection, enhanced monitoring, Performance Insights, publicly accessible, single-AZ, storage encryption) and every cluster four; the `dbi-resource-id` filter works.
- **Cluster endpoints:** DescribeDBClusterEndpoints lists `WRITER` and `READER` with `Endpoint` "0.0.0.0", no identifier and no port; Playground shows the cluster's port. Since release 1.0.1111 the READER `Endpoint` is "127.0.0.1:<reader port>" and Playground shows that port.
- **Upgrade rollout order:** instances and clusters answer `UpgradeRolloutOrder` "second".
- **Aurora members (lead, after the verifier):** DescribeDBInstances answers placeholders on an Aurora member: no master username, `StorageEncrypted` false, storage type gp3 with 125 MiBps, and a security group that is not the cluster's. The member's Configuration tab therefore shows the cluster's master user, master password, encryption and Aurora storage type, and its Connectivity tab the cluster's security groups. The emulator's own "Encryption at rest is turned off" recommendation on members comes from the same placeholder.
- **Events cap:** DescribeEvents keeps at most 512 events; the oldest are dropped.
