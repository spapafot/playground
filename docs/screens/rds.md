# Aurora and RDS screen specs

Amazon RDS (Wave 4). Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/rds.md` records what is built.

This file holds the shared chrome, the side navigation, the scope, the routes, the capture map and the emulator behaviour. Each area's screens are in their own file, written by that area's builder from its captures before its pages:

| Area         | Spec                  | Screens                                                                                                           |
| ------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| databases    | `rds-databases.md`    | Databases list, instance and cluster details with their tabs, the list and detail actions                         |
| create       | `rds-create.md`       | Create database (Standard and Easy create), Modify, Create read replica, Add reader, restores, connection details |
| backups      | `rds-backups.md`      | Snapshots, Take snapshot, snapshot details, Copy, Export to Amazon S3, Exports in Amazon S3, Automated backups    |
| groups       | `rds-groups.md`       | Subnet groups, Parameter groups, Option groups                                                                    |
| operations   | `rds-operations.md`   | Dashboard, Events, Event subscriptions, Recommendations, Certificate update                                       |
| connections  | `rds-connections.md`  | Query editor, Proxies, Zero-ETL integrations, CloudWatch Database Insights                                        |
| reservations | `rds-reservations.md` | Reserved instances, Capacity reservations                                                                         |

## Captures

The captures are git-ignored: they hold the account ID, resource names and ARNs. Never copy a value from them into the repo; write `<account>`, `<name>`, `<arn>` and `<id>` instead. Extract labels with a small Node script kept outside the repo; never read a capture whole. RDS pages are inline: the side nav, breadcrumbs and content are all in the outer document (`<main>`). Database Insights is a CloudWatch page whose content sits in an iframe `srcdoc`.

Three capture rounds, no databases in the account. Where the same page exists twice, the later file wins.

| File                                                            | Screen                                                                                                           | Area         |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| `2026-11-20/rds/01-dashboard.html`                              | Dashboard (wins over `2026-11-14/rds/01`)                                                                        | operations   |
| `2026-11-20/rds/02-databases-empty.html`                        | Databases, empty (wins over `2026-11-14/rds/02`)                                                                 | databases    |
| `2026-11-14/rds/04-create-postgresql-full.html`                 | Create database, Standard create, PostgreSQL                                                                     | create       |
| `2026-11-14/rds/05-create-postgresql-easy.html`                 | Create database, Easy create, PostgreSQL                                                                         | create       |
| `2026-11-14/rds/06-create-mysql-full.html`                      | Create database, Standard create, MySQL                                                                          | create       |
| `2026-11-20/rds/18-create-database-aurora-postgresql-full.html` | Create database, Standard create, Aurora PostgreSQL (wins over `2026-11-14/rds/03`)                              | create       |
| `2026-11-14/rds/07-manual-snapshots-empty.html`                 | Snapshots, Manual tab, empty                                                                                     | backups      |
| `2026-11-14/rds/08-take-snapshot-no-instance.html`              | Take snapshot, no DB instance                                                                                    | backups      |
| `2026-11-20/rds/05-automated-backups-current-region.html`       | Automated backups, Current Region                                                                                | backups      |
| `2026-11-20/rds/06-automated-backups-replicated.html`           | Automated backups, Replicated (not built, see Scope)                                                             | backups      |
| `2026-11-20/rds/07-automated-backups-retained.html`             | Automated backups, Retained                                                                                      | backups      |
| `2026-11-20/rds/08-exports-in-s3.html`                          | Exports in Amazon S3                                                                                             | backups      |
| `2026-11-14/rds/09-subnet-groups-empty.html`                    | Subnet groups, empty                                                                                             | groups       |
| `2026-11-14/rds/10-create-db-subnet-group.html`                 | Create DB subnet group                                                                                           | groups       |
| `2026-11-14/rds/11-custom-parameter-groups-empty.html`          | Parameter groups, Custom tab, empty                                                                              | groups       |
| `2026-11-14/rds/12-create-parameter-group.html`                 | Create parameter group                                                                                           | groups       |
| `2026-11-14/rds/13-default-parameter-groups-empty.html`         | Parameter groups, Default tab                                                                                    | groups       |
| `2026-11-20/rds/13-option-groups.html`                          | Option groups                                                                                                    | groups       |
| `2026-11-20/rds/15-event-subscriptions.html`                    | Event subscriptions                                                                                              | operations   |
| `2026-11-20/rds/16-event-list.html`                             | Events                                                                                                           | operations   |
| `2026-11-20/rds/17-recommendations.html`                        | Recommendations                                                                                                  | operations   |
| `2026-11-20/admin/rds/01-query-editor.html`                     | Query editor with "No databases that support query editor" (wins over `rds/03`, a Secrets Manager denial)        | connections  |
| `2026-11-20/admin/rds/02-database-insights.html`                | CloudWatch Database Insights, Database Instance, "No instances found" (wins over `rds/04`, an alarm-read denial) | connections  |
| `2026-11-20/rds/11-proxies.html`                                | Proxies                                                                                                          | connections  |
| `2026-11-20/rds/14-zero-etl.html`                               | Zero-ETL integrations                                                                                            | connections  |
| `2026-11-20/rds/09-capacity-reservations.html`                  | Capacity reservations, empty                                                                                     | reservations |
| `2026-11-20/rds/10-reserved-instances.html`                     | Reserved instances, empty                                                                                        | reservations |
| `2026-11-20/rds/12-custom-engine-versions-sql-server.html`      | Custom engine versions, SQL Server (not built, see Scope)                                                        | -            |

The dashboard cost widget showed "Unable to load"; Cost Explorer is out of scope, so the widget is left out.

Not captured, because the account had no databases or the page was not opened: instance and cluster details and their tabs, Modify, Create read replica, Take snapshot of an instance, snapshot details, Restore, Copy snapshot, Export to Amazon S3, Express configuration, Restore from S3, Create proxy, Create option group, Create event subscription, Create zero-ETL integration, Create capacity reservation, Purchase Reserved DB Instance, the Certificate update page and Fleet Health. Pages built from these are listed under "Built without a capture" in each area spec.

## Shared chrome

- **Document title:** the console reads `<page> | Aurora and RDS | <region>`: "Dashboard", "Databases", "Create database", "Snapshots", "Take DB Snapshots", "Subnet Groups", "Parameter Groups", "Create Parameter Group", "Automated Backup List", "Exports in Amazon S3", "Proxies", "Option Groups", "Zero-ETL integrations", "Event Subscriptions", "Event List", "Recommendations", "Query editor". Create DB subnet group has only `Aurora and RDS | <region>`. Playground builds `<page> | Aurora and RDS | us-east-1`, with the console's page segment where it has one.
- **Breadcrumbs:** "Aurora and RDS" > `<page>` > `<resource or form>`. Captured: "Databases" > "Create database", "Snapshots" > "Take snapshot", "Subnet groups" > "Create DB subnet group", "Parameter groups" > "Create parameter group", "Exports In Amazon S3" (sic, title case), "Automated backups", "Events", "Event subscriptions", "Query editor". Database Insights is a CloudWatch page ("CloudWatch" > "Database Insights"); Playground keeps it under "Aurora and RDS" > "CloudWatch Database Insights" (convention).
- **Service:** id `rds`, base path `/rds`, home page `/rds/dashboard`, side nav title "Aurora and RDS" (links to the Dashboard), Services menu category "Database", icon `Arch_Databases/Arch_Amazon-RDS`. The dashboard card counts DB instances.

## Side navigation

Captured verbatim (the same on every RDS page):

```text
Aurora and RDS
  Dashboard
  Databases
  Query editor
  CloudWatch Database Insights
  Snapshots
  Exports in Amazon S3
  Automated backups
  Reserved instances
  Capacity reservations   [New]
  Proxies
  Subnet groups
  Parameter groups
  Option groups
  Custom engine versions
  Zero-ETL integrations
  Events
  Event subscriptions
  Recommendations         [0]
  Certificate update
```

Playground shows every item except Custom engine versions (see Scope), in the same order and without dividers (the capture has none). A grey badge at Recommendations counts the active recommendations of the account and is read again on every page change. The "New" badge at Capacity reservations is left out.

## Scope

Decided from the source scan and the write probe below. "Out" items are left out of the side nav, tabs and actions.

| Item                                                                             | In or out                                                                                 | Why                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                                                                        | In                                                                                        | DescribeDBInstances, DescribeDBClusters, DescribeAccountAttributes, recommendations; the cost widget is out (Cost Explorer)                                                                                                                                                      |
| Databases                                                                        | In                                                                                        | Instances and clusters, every lifecycle action probed works and settles in about 330 ms                                                                                                                                                                                          |
| Engines                                                                          | In: Aurora (MySQL Compatible), Aurora (PostgreSQL Compatible), MySQL, PostgreSQL, MariaDB | The emulator serves these wires. Oracle, Microsoft SQL Server and IBM Db2 are records only, with an unresolvable `<id>.<hash>.us-east-1.rds.amazonaws.com` endpoint, so they are left out of the engine picker                                                                   |
| Query editor                                                                     | In                                                                                        | The Data API (rds-data ExecuteStatement) works on a cluster with the HTTP endpoint enabled; credentials come from Secrets Manager                                                                                                                                                |
| CloudWatch Database Insights                                                     | In                                                                                        | Performance Insights (`pi` GetResourceMetrics, DescribeDimensionKeys) answers DB load per instance; there are no AWS/RDS CloudWatch metrics                                                                                                                                      |
| Snapshots                                                                        | In: Manual and System tabs                                                                | Instance and cluster snapshots, copy, restore, upgrade, migrate to an Aurora cluster and export to Amazon S3 work. The System tab lists the automated snapshot that every new DB instance gets. Shared with me and Public need a second account, Backup service needs AWS Backup |
| Exports in Amazon S3                                                             | In                                                                                        | StartExportTask completes in under a second and writes real Parquet files to the bucket; CancelExportTask works                                                                                                                                                                  |
| Automated backups                                                                | In: Current Region, Retained                                                              | DescribeDBInstanceAutomatedBackups and DescribeDBClusterAutomatedBackups list active backups; a deleted instance or cluster can keep a retained one. Replicated needs a second Region                                                                                            |
| Reserved instances                                                               | In                                                                                        | Offerings, purchase and list work. A record: it changes nothing for a DB instance and cannot be deleted                                                                                                                                                                          |
| Capacity reservations                                                            | In, without a future start                                                                | Create, modify and cancel work. A record: DB instances do not use the capacity                                                                                                                                                                                                   |
| Proxies                                                                          | In                                                                                        | Create, modify, delete, targets and target group work; the proxy endpoint is a real listener. More proxy endpoints can be created, renamed and deleted, each with a listener of its own                                                                                          |
| Subnet groups                                                                    | In                                                                                        | Create, modify and delete work on the default VPC's subnets                                                                                                                                                                                                                      |
| Parameter groups                                                                 | In                                                                                        | DB and DB cluster parameter groups: create, modify, reset, copy, delete; default groups are seeded per family                                                                                                                                                                    |
| Option groups                                                                    | In, without Add option                                                                    | Create, copy, delete and ModifyOptionGroup work, and DescribeOptionGroupOptions answers the options of MySQL and MariaDB; the forms are not built yet                                                                                                                            |
| Custom engine versions                                                           | Out                                                                                       | The emulator runs no SQL Server or Oracle, so a version would have nothing to run; custom Oracle answers "Invalid DB engine"                                                                                                                                                     |
| Zero-ETL integrations                                                            | In                                                                                        | Create, describe and delete work and reach `active`; ModifyIntegration exists from 1.0.553. No data flows (no target service)                                                                                                                                                    |
| Events                                                                           | In                                                                                        | DescribeEvents records instance and cluster events                                                                                                                                                                                                                               |
| Event subscriptions                                                              | In                                                                                        | Create, modify, add and remove sources, delete work with an SNS topic                                                                                                                                                                                                            |
| Recommendations                                                                  | In, read-only                                                                             | DescribeDBRecommendations returns the emulator's own findings; ModifyDBRecommendation (dismiss, apply) is a stub                                                                                                                                                                 |
| Certificate update                                                               | In                                                                                        | DescribeCertificates and ModifyDBInstance `CACertificateIdentifier` work                                                                                                                                                                                                         |
| Blue/Green deployments, global databases, Restore from S3, Express configuration | Out                                                                                       | Not captured and not requested in this wave                                                                                                                                                                                                                                      |

## Playground routes

All under `/rds`; paths are in `apps/web/src/services/rds/rds-paths.ts`. Static segments come before params.

| Path                                                                                           | Page                         | Area         |
| ---------------------------------------------------------------------------------------------- | ---------------------------- | ------------ |
| `/dashboard`                                                                                   | Dashboard                    | operations   |
| `/databases`                                                                                   | Databases                    | databases    |
| `/databases/create`                                                                            | Create database              | create       |
| `/databases/instances/:id`                                                                     | Instance details             | databases    |
| `/databases/instances/:id/modify`                                                              | Modify DB instance           | create       |
| `/databases/instances/:id/read-replica`                                                        | Create read replica          | create       |
| `/databases/instances/:id/restore-point-in-time`                                               | Restore to point in time     | create       |
| `/databases/clusters/:id`                                                                      | Cluster details              | databases    |
| `/databases/clusters/:id/modify`                                                               | Modify DB cluster            | create       |
| `/databases/clusters/:id/add-reader`                                                           | Add reader                   | create       |
| `/databases/clusters/:id/restore-point-in-time`                                                | Restore to point in time     | create       |
| `/snapshots`                                                                                   | Snapshots                    | backups      |
| `/snapshots/create`                                                                            | Take snapshot                | backups      |
| `/snapshots/instances/:id`, `/snapshots/clusters/:id`                                          | Snapshot details             | backups      |
| `/snapshots/instances/:id/restore`, `/snapshots/clusters/:id/restore`                          | Restore snapshot             | create       |
| `/snapshots/instances/:id/copy`, `/snapshots/clusters/:id/copy`                                | Copy snapshot                | backups      |
| `/snapshots/instances/:id/export`, `/snapshots/clusters/:id/export`                            | Export to Amazon S3          | backups      |
| `/exports`                                                                                     | Exports in Amazon S3         | backups      |
| `/automated-backups`                                                                           | Automated backups            | backups      |
| `/subnet-groups`, `/subnet-groups/create`, `/subnet-groups/:name`, `/subnet-groups/:name/edit` | Subnet groups                | groups       |
| `/parameter-groups`, `/parameter-groups/create`                                                | Parameter groups             | groups       |
| `/parameter-groups/instance/:name`, `/parameter-groups/cluster/:name` (+ `/edit`)              | Parameter group details      | groups       |
| `/option-groups`, `/option-groups/create`, `/option-groups/:name`                              | Option groups                | groups       |
| `/events`                                                                                      | Events                       | operations   |
| `/event-subscriptions`, `/event-subscriptions/create`, `/event-subscriptions/:name/edit`       | Event subscriptions          | operations   |
| `/recommendations`                                                                             | Recommendations              | operations   |
| `/certificate-update`                                                                          | Certificate update           | operations   |
| `/query-editor`                                                                                | Query editor                 | connections  |
| `/database-insights`                                                                           | CloudWatch Database Insights | connections  |
| `/proxies`, `/proxies/create`, `/proxies/:name`, `/proxies/:name/edit`                         | Proxies                      | connections  |
| `/zero-etl`, `/zero-etl/create`, `/zero-etl/:id`, `/zero-etl/:id/edit`                         | Zero-ETL integrations        | connections  |
| `/reserved-instances`, `/reserved-instances/purchase`, `/reserved-instances/:id`               | Reserved instances           | reservations |
| `/capacity-reservations`, `/capacity-reservations/create`, `/capacity-reservations/:id`        | Capacity reservations        | reservations |

## Endpoints and connecting

- The emulator opens each served engine (and each proxy) on its own TCP listener. `docker-compose.yml` sets `EMULATOR_LISTENER_PORT_RANGE=9300-9396` and publishes that range on `127.0.0.1`, so all listeners are reachable from this machine. Load balancers, HTTP and WebSocket APIs, custom domain names, function URLs and the ECR registry take their ports from the same 97.
- The emulator publishes `Endpoint.Address` `0.0.0.0` (its bind address inside the container) and `Endpoint.Port` the listener's port (9300, 9301, ...), not the requested port. The API rewrites `0.0.0.0` (and `::`) to the emulator's host from `EMULATOR_ENDPOINT` (`127.0.0.1`) and keeps the port, so the console shows an endpoint a client can dial. `DbInstancePort` reads 0 on instances and the requested port on cluster members; snapshots record the requested port.
- PostgreSQL refuses plaintext logins ("no pg_hba.conf entry ... no encryption") on every version probed (16.4, 17.9, 18.3): a client needs `sslmode=require`, and `sslmode=verify-full` works with the emulator CA (`<EMULATOR_DIR>/9297/ca.pem`, by default in `~/.aws/emulator`) and host `127.0.0.1`. MySQL, MariaDB and Aurora MySQL accept plaintext and TLS.
- A cluster publishes `Endpoint` and `ReaderEndpoint` on the same host, each with a listener port of its own (since release 1.0.1407 the port is part of both addresses, see below); each member instance also has its own listener and port. All of them answer SQL.
- The SQL engine behind every listener is SQLite with a PostgreSQL or MySQL dialect layer: `select version()` answers "PostgreSQL 16.4" or "8.4.4", common DDL and DML work, and some statements do not (`insert ignore` on MySQL). The Data API serves a separate database from the wire listener: a table created through one is not visible through the other.

## Emulator behaviour

### Release 1.0.1407 (probed 2026-12-27)

- **Endpoints:** a cluster's `Endpoint` and `ReaderEndpoint` (and the WRITER and READER rows of DescribeDBClusterEndpoints) are `127.0.0.1:<port>` with two different listener ports again, not names under `.localhost`. The cluster's `Port` is the requested one (3306), so the API takes the port from the address. An instance publishes `127.0.0.1` and its listener port in every VPC, with or without public access.
- **Listener ports:** when all ports of the range are taken, creating a database or a cluster answers 500 `InternalFailure` "the engine endpoint could not be opened: listener port range exhausted: ...". Up to 32 deleted HTTP APIs keep a port of the same range (see `apigateway.md`).
- **Public access:** CreateDBInstance (also for a member of an Aurora cluster) and ModifyDBInstance refuse `PubliclyAccessible: true` when the VPC of the subnet group has no internet gateway: `InvalidVPCNetworkStateFault` "Cannot create a publicly accessible DBInstance. The specified VPC has no internet gateway attached.Update the VPC and then try again". The default VPC has one. CreateDBInstanceReadReplica and RestoreDBInstanceFromDBSnapshot still accept it. A restored Aurora cluster gets its writer through CreateDBInstance, so the restore pages of a cluster meet the check too.
- **Storage:** a size outside the range of the engine and storage type answers `InvalidParameterCombination` "Invalid storage size for engine name postgres and storage type gp3: 19". `MaxAllocatedStorage` may be any size from the allocated storage up ("Max storage size must be greater than storage size" below it; there is no 10% rule any more). In ModifyDBInstance a threshold equal to the allocated storage turns autoscaling off, at once and also without `ApplyImmediately`; 0 is refused.
- **Log exports:** a log type that the engine doesn't write answers `InvalidParameterCombination` "You cannot use the log types 'postgresql' with engine version aurora-mysql 8.0.mysql_aurora.3.10.3. ...", now for clusters too. Every type in `ExportableLogTypes` is accepted, and Playground offers only those.
- **Enhanced Monitoring:** a `MonitoringRoleArn` of a role that `monitoring.rds.amazonaws.com` can't assume answers `InvalidParameterValue` "IAM role ARN value is invalid or does not include the required permissions for: ENHANCED_MONITORING". A role that doesn't exist, or no role at all, is accepted.
- **Parameters:** the catalogs of the served engines have 23 (PostgreSQL), 78 to 86 (MySQL, MariaDB, Aurora MySQL) and, for Aurora cluster groups, 49 to 77 rows. A formula may use only the variables of the RDS User Guide (`DBInstanceClassMemory`, `DBInstanceClassHugePagesMem`, `DBInstanceVCPU`, `EndPointPort`); a misspelled variable or a missing brace answers `InvalidParameterValue` "value does not match pattern".
- **Restore to a point in time:** RestoreDBInstanceToPointInTime accepts every time inside the retention period, also one before the instance was created, and the latest restorable time right after the creation. An automated backup has an empty restore window until `LatestRestorableTime` has passed the creation of the instance; then the window starts at the creation.
- **Tags:** a key or value with a control character such as a line break answers `ValidationException` "The input isn't valid. Input can't contain control characters."
- **Snapshot exports:** an `ExportOnly` entry with three parts is refused for a MySQL or MariaDB snapshot (`InvalidParameterValue` "shop.public.orders isn't a valid table path."; Aurora MySQL follows the same rule in the source), as these engines have no schemas. An entry with four parts answers `InvalidExportOnlyFault` for every engine.
- **Engine catalog:** postgres 11.22-rds.20241121 to 18.4 (40 versions, default 18.4), mysql 5.7.44-rds.20250213 to 8.4.4 (22, default 8.4.4), mariadb 10.6.19 to 11.4.4 (6), aurora-postgresql 13.15 to 17.9 (19), aurora-mysql 2.11.1 to 8.4.900 (11, default 3.10.3; `8.4.mysql_aurora.8.4.900` is the first one compatible with MySQL 8.4).

### Release 1.0.1166 (probed 2026-12-09)

- Aurora cluster endpoints are AWS-style names: `Endpoint` `<cluster>.cluster-<id>.us-east-1.rds.localhost` and `ReaderEndpoint` `<cluster>.cluster-ro-<id>.us-east-1.rds.localhost` (also in DescribeDBClusterEndpoints), with no port in the address; the cluster's `Port` answers on 127.0.0.1. Instance endpoints still publish `127.0.0.1`. Only browsers resolve names under `.localhost` (Node and database clients on Windows answer ENOTFOUND), so Playground shows `127.0.0.1` for them too.

### Release 1.0.1111 (probed 2026-12-08)

- Endpoints publish `127.0.0.1` instead of `0.0.0.0`. An Aurora cluster's `ReaderEndpoint` (and the READER row of DescribeDBClusterEndpoints) carries its own port in the address (`127.0.0.1:9304`), different from the cluster's `Port` (the writer's); the API splits it into host and port. The Data API needs a DB instance in the cluster ("Cannot find DBInstance in DBCluster ..." as `DatabaseNotFoundException` otherwise); Playground's Create database always adds a writer.

### Source scan (2026-11-21)

- The container rebuilt on 2026-11-21 runs release **1.0.553** (commit `d587c76`, 2026-11-21).
- At 1.0.553: 168 operation files, **143 implemented, 25 stubs**: CancelDBCapacityReservation, CreateDBCapacityReservation, ModifyDBCapacityReservation, DescribeDBCapacityReservations, CreateDBProxyEndpoint, DeleteDBProxyEndpoint, ModifyDBProxyEndpoint, DescribeDBProxyEndpoints, DeleteDBClusterAutomatedBackup, DescribeDBSnapshotAttributes, ModifyDBSnapshotAttribute, ModifyDBSnapshot, DescribeEngineDefaultClusterParameters, DescribeEngineDefaultParameters, DescribeOptionGroupOptions, DescribeReservedDBInstances, DescribeReservedDBInstancesOfferings, PurchaseReservedDBInstancesOffering, DescribeServerlessV2PlatformVersions, DescribeSourceRegions, ModifyCurrentDBClusterCapacity, ModifyDBRecommendation, ModifyTenantDatabase, StartActivityStream, StopActivityStream.
- No longer stubs (they were at the baseline): StartDBCluster, RebootDBCluster, RestoreDBClusterToPointInTime, RestoreDBInstanceToPointInTime; at 1.0.553 also ModifyIntegration, SwitchoverBlueGreenDeployment and Start/StopDBInstanceAutomatedBackupsReplication.
- DescribeEngineDefaultParameters answers data although its file carries the stub marker; nothing in Playground depends on it.

### Read-only probe (2026-11-21)

- **Engine catalog:** DescribeDBEngineVersions answers 2 pages for every engine, including `docdb` and `neptune` (filter them out) and the RDS Custom engines. Defaults (`DefaultOnly`): postgres 18.3, mysql 8.4.4, mariadb 11.4.4, aurora-postgresql 17.9, aurora-mysql 8.0.mysql_aurora.3.10.3. Versions: postgres 11.22 to 18.3 (8), mysql 5.7.44 to 8.4.4 (22), mariadb 10.6.20 to 11.4.4 (4), aurora-postgresql 13.15 to 17.9 (8, one `-limitless`), aurora-mysql 2.11.1 to 3.10.3 (10).
- **Orderable options are reliable on this release:** postgres 3,744 rows in 278 ms, mysql 10,296 rows in 786 ms (MaxRecords 1000, paged), mariadb 1,872, aurora-postgresql 496, aurora-mysql 620; 117 instance classes for the RDS engines (`db.t3`, `db.t4g`, `db.m5`-`db.m7g`, `db.r5`-`db.r7g`, `db.c6gd`...), `db.r*` plus `db.serverless` for Aurora. Each row has `MinStorageSize`, `MaxStorageSize`, `StorageType` and the feature flags. Filter by `EngineVersion` (and `DBInstanceClass`) to keep pages small.
- **Seeded resources:** a `default` DB subnet group on the default VPC (`vpc-00000000000000001`, three subnets in us-east-1a/b/c), a default DB and DB cluster parameter group per family (`default.postgres16`, `default.aurora-postgresql17`...), a default option group per engine and major version (`default:mysql-8-0`). Once, on the first call after the emulator started, DescribeDBSubnetGroups without a name listed `default` with a different, random VPC id and no subnets; later calls answered the real VPC and subnets (not reproduced by the groups build). Playground reads `default` by name to be safe.
- **Account attributes:** DescribeAccountAttributes answers the quota list (DBInstances 40, DBClusters 40, ManualSnapshots 100, DBParameterGroups 50, DBSubnetGroups 50, OptionGroups 20, EventSubscriptions 20...) with live `Used` counts.
- **Certificates:** `rds-ca-rsa2048-g1` (default for new launches), `rds-ca-rsa4096-g1`, `rds-ca-ecc384-g1`.
- **Event categories:** per source type, as AWS (db-instance has 16 categories, db-cluster 10, db-proxy 4...).

### Write probe (2026-11-21, `lc-rds-probe-*`, deleted afterwards)

- **Instances:** CreateDBInstance (postgres 16.4 and 18.3, mysql 8.4.4, mariadb 11.4.4, `db.t3.micro`, 20 GiB) answers `creating` with the endpoint already set and reaches `available` in 270-530 ms. Defaults: gp3 storage, `PubliclyAccessible` true, the `default` subnet group, one default security group (`sg-<id>`), `us-east-1a`, CA `rds-ca-rsa2048-g1`, backup window 07:00-07:30, maintenance window mon:08:00-mon:08:30.
- **Lifecycle:** every transition settles in about 330 ms: Modify with `ApplyImmediately` (`modifying` → `available`, new class and storage applied), Modify without it (values wait in `PendingModifiedValues`; nothing applies them until a maintenance window, which never comes), Reboot (`rebooting`), Stop (`stopping` → `stopped`), Start (`starting`), Delete (`deleting`, then not found). Stop on a stopped instance: `InvalidDBInstanceStateFault`. Delete needs `SkipFinalSnapshot` or `FinalDBSnapshotIdentifier` (`InvalidParameterCombination` otherwise); a final snapshot is created as a manual snapshot.
- **Replicas and restores:** CreateDBInstanceReadReplica (status info "replicating", listed in the source's `ReadReplicaDBInstanceIdentifiers`), PromoteReadReplica, RestoreDBInstanceFromDBSnapshot and RestoreDBInstanceToPointInTime (latest) all work; each restored instance gets its own listener.
- **Snapshots:** CreateDBSnapshot (`creating` → `available` within a second), CopyDBSnapshot (`copying`), duplicate name `DBSnapshotAlreadyExistsFault`. DescribeDBSnapshots with `SnapshotType: automated` answers nothing, even with a retention period.
- **Automated backups:** every instance with a retention period has an `active` automated backup with a one-day restore window. Deleting an instance with `DeleteAutomatedBackups: false` leaves a `retained` backup.
- **Logs and events:** DescribeEvents keeps at most 512 events (the oldest are dropped; seen by the verifier). DescribeDBLogFiles answers `error/postgresql.log` (size, `LastWritten` epoch ms); DownloadDBLogFilePortion answers the emulator's own lifecycle lines. DescribeEvents records created, restarted, stopped, started, modified and deleted.
- **Clusters:** CreateDBCluster (aurora-postgresql 17.9 and aurora-mysql 3.10.3, Serverless v2 0.5-2 ACU) reaches `available` in 330 ms, before any instance; CreateDBInstance with `DBClusterIdentifier` and `db.serverless` adds the writer, a second one a reader. FailoverDBCluster swaps the writer (`failing-over`). StopDBCluster and StartDBCluster work. **RebootDBCluster answers `InvalidParameterValue` "Rebooting cluster isn't supported for DB engine aurora-postgresql"** (as AWS, where it applies to Multi-AZ DB clusters only), so the console reboots Aurora members one by one. ModifyDBCluster, CreateDBClusterSnapshot, RestoreDBClusterFromSnapshot, RestoreDBClusterToPointInTime and CreateDBClusterEndpoint work; DescribeDBClusterEndpoints lists WRITER and READER.
- **Data API:** EnableHttpEndpoint, then rds-data ExecuteStatement with a Secrets Manager secret works (`records`, `columnMetadata`, named `parameters`), on a SQLite-flavoured PostgreSQL ("no such function: current_database"). It does not check the secret's password. Multistatements answer `ValidationException` "Multistatements aren't supported." A cluster without the HTTP endpoint answers `HttpEndpointNotEnabledException`.
- **Managed master password:** `ManageMasterUserPassword: true` creates a Secrets Manager secret `rds!db-<uuid>` with `username` and `password`, shown as `MasterUserSecret` (ARN, status, KMS key).
- **Subnet groups:** create, modify and delete work. One AZ: `DBSubnetGroupDoesNotCoverEnoughAZs`; duplicate: `DBSubnetGroupAlreadyExistsFault`; in use: `InvalidDBSubnetGroupStateFault`.
- **Parameter groups:** create, copy, modify, reset and delete work for DB and DB cluster groups. The parameter catalog is the emulator's own and short (23 parameters for postgres16, 70 for aurora-mysql5.7, 2 for an aurora-postgresql17 cluster group). Static parameter with `immediate`: `InvalidParameterCombination`; modifying a default group: `InvalidParameterValue` "Cannot modify a default parameter group."; deleting a group in use: `InvalidDBParameterGroupStateFault`.
- **Option groups:** create, copy and delete work; ModifyOptionGroup with `OptionsToInclude` works for a name the emulator knows (`MARIADB_AUDIT_PLUGIN` on mysql 8.0, with its settings); DescribeOptionGroupOptions answers 501.
- **Event subscriptions:** create (status `active`), add source identifier and delete work. ModifyEventSubscription with categories but no `SourceType` answers `InvalidParameterCombination` "If SourceType is null, Categories must also be null", so the edit form always sends the source type. `SubscriptionCreationTime` is a string ("2026-11-21 07:30:28.074").
- **Proxies:** CreateDBProxy (POSTGRESQL, a secret, a role, two subnets) reaches `available`; its endpoint is `0.0.0.0:<port>` (host and port in one string) on its own listener. Registered targets report `UNAVAILABLE` / `AUTH_FAILURE` until the role allows `secretsmanager:GetSecretValue`, then `AVAILABLE`, and a TLS session through the proxy works. ModifyDBProxy and ModifyDBProxyTargetGroup work.
- **Exports:** StartExportTask (a snapshot ARN, an S3 bucket, an IAM role, a KMS key) goes `STARTING` → `COMPLETE` in about 0.6 s and writes `export_info_<id>.json`, `export_tables_info_*.json` and one `.gz.parquet` per table under `<bucket>/<id>/`. The role's policy is evaluated: without S3 permissions on the bucket the export fails with `IamRoleMissingPermissionsFault` (the probe's role had `s3:*`; see `rds-backups.md`).
- **Zero-ETL:** CreateIntegration from an Aurora cluster to any Redshift Serverless namespace ARN goes `creating` → `active`; the target is not checked.
- **Recommendations:** the emulator creates its own (for example `deletion-protection-turned-off`, severity low) for each resource.
- **Certificates:** ModifyDBInstance `CACertificateIdentifier` with `ApplyImmediately` updates `CACertificateIdentifier`. `CertificateDetails.ValidTill` is the instance create time plus one year and does not change with the CA (corrected by the operations build; the first probe read it wrongly). ModifyCertificates overrides the default CA for new instances.
- **Metrics:** CloudWatch has no AWS/RDS metrics. Performance Insights answers GetResourceMetrics (`db.load.avg`, one-minute points) and ListAvailableResourceMetrics (`os.*`, `db.*`) for an instance's `DbiResourceId`, but every value is 0, even under SQL load and even for an unknown `db-` id. `GroupBy` and `Filter` answer 501, and DescribeDimensionKeys answers no keys (the first probe's "wait event CPU" did not reproduce; see `rds-connections.md`).
- **Errors:** not found answers 404 (`DBInstanceNotFoundFault`, `DBSnapshotNotFoundFault`...); already exists answers 400 `*AlreadyExistsFault`; a wrong state answers 400 `Invalid*StateFault` (or `InvalidDBInstanceState`). Playground maps already-exists and wrong-state faults to 409 (`apps/api/src/emulator/errors.ts`). Validation errors are 400 `InvalidParameterValue` and `InvalidParameterCombination`.
