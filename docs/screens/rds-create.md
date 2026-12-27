# Aurora and RDS create screen specs

Create database (Full configuration and Easy create), View connection details, Modify DB instance, Modify DB cluster, Create read replica, Add reader, Restore to point in time and Restore snapshot (Wave 4, area `create`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side nav, scope, routes and the shared emulator behaviour are in `rds.md`; `docs/service-coverage/rds.md` records what is built.

## Captures

Git-ignored (account ids, ARNs, VPC ids, the signed-in role). Extracted with small Node scripts kept outside the repo, never read whole. Values seen in them are written here as `<account>`, `<id>` and `<role>`.

| File                                                            | Screen                                                                                                          |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `2026-11-20/rds/18-create-database-aurora-postgresql-full.html` | Create database, Full configuration, Aurora PostgreSQL, Production, Provisioned (wins over `2026-11-14/rds/03`) |
| `2026-11-14/rds/04-create-postgresql-full.html`                 | Create database, Full configuration, PostgreSQL, Production, Multi-AZ DB cluster                                |
| `2026-11-14/rds/05-create-postgresql-easy.html`                 | Create database, Easy create, PostgreSQL                                                                        |
| `2026-11-14/rds/06-create-mysql-full.html`                      | Create database, Full configuration, MySQL, Production, Multi-AZ DB cluster                                     |

The captures hold only what the console rendered for the options chosen at the time (Production template, Managed in AWS Secrets Manager). What appears for other choices is built from console conventions and marked "(convention)" below: the password fields of "Self managed", the Single-AZ Availability Zone, the gp2/gp3/io1 storage types, the storage autoscaling threshold, Aurora Serverless v2 capacity, the backup and maintenance window pickers and the Easy create choices for Aurora.

Built without a capture (from console conventions):

- The flash after Create database and the "Connection details to your database" modal.
- Modify DB instance and Modify DB cluster with their "Summary of modifications" step.
- Create read replica, Add reader, Restore to point in time (instance and cluster) and Restore snapshot (instance and cluster snapshot).
- Every inline validation message, except the constraint texts quoted below.

## Playground routes

| Path                                                 | Page                                                             |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| `/rds/databases/create`                              | Create database                                                  |
| `/rds/databases/instances/:id/modify`                | Modify DB instance (built without a capture)                     |
| `/rds/databases/clusters/:id/modify`                 | Modify DB cluster (built without a capture)                      |
| `/rds/databases/instances/:id/read-replica`          | Create read replica (built without a capture)                    |
| `/rds/databases/clusters/:id/add-reader`             | Add reader (built without a capture)                             |
| `/rds/databases/instances/:id/restore-point-in-time` | Restore to point in time, DB instance (built without a capture)  |
| `/rds/databases/clusters/:id/restore-point-in-time`  | Restore to point in time, DB cluster (built without a capture)   |
| `/rds/snapshots/instances/:id/restore`               | Restore snapshot, DB instance snapshot (built without a capture) |
| `/rds/snapshots/clusters/:id/restore`                | Restore snapshot, DB cluster snapshot (built without a capture)  |

API routes (under `/api/rds`):

| Method and path                                                                        | Operation                                                                                     |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `POST /db-instances`                                                                   | CreateDBInstance; with `clusterId` it adds a cluster member (Add reader)                      |
| `POST /db-clusters`                                                                    | CreateDBCluster, then CreateDBInstance for the writer and the optional Aurora Replica         |
| `PATCH /db-instances/:id`, `PATCH /db-clusters/:id`                                    | ModifyDBInstance, ModifyDBCluster (`applyImmediately`)                                        |
| `GET /db-instances/:id/valid-modifications`                                            | DescribeValidDBInstanceModifications (storage limits of Modify)                               |
| `POST /db-instances/:id/read-replicas`                                                 | CreateDBInstanceReadReplica                                                                   |
| `POST /db-instances/:id/restore-point-in-time`                                         | RestoreDBInstanceToPointInTime                                                                |
| `POST /db-clusters/:id/restore-point-in-time`                                          | RestoreDBClusterToPointInTime, then the writer instance                                       |
| `POST /db-snapshots/:id/restore`                                                       | RestoreDBInstanceFromDBSnapshot                                                               |
| `POST /db-snapshots/:id/migrate`                                                       | RestoreDBClusterFromSnapshot with the ARN of the DB snapshot, then CreateDBInstance           |
| `POST /db-cluster-snapshots/:id/restore`                                               | RestoreDBClusterFromSnapshot, then the writer instance                                        |
| `GET /create-options/subnet-groups`                                                    | DescribeDBSubnetGroups (DB subnet group picker, with the VPC of each)                         |
| `GET /create-options/parameter-groups?family=`                                         | DescribeDBParameterGroups, filtered by family in the API (the emulator refuses `Filters`)     |
| `GET /create-options/cluster-parameter-groups?family=`                                 | DescribeDBClusterParameterGroups, filtered the same way                                       |
| `GET /create-options/option-groups?engine=&majorVersion=`                              | DescribeOptionGroups (`EngineName`, `MajorEngineVersion`); Aurora has none                    |
| `GET /create-options/kms-keys`                                                         | KMS ListKeys and ListAliases (the encryption and Performance Insights key pickers)            |
| `GET /create-options/certificates`                                                     | DescribeCertificates (Certificate authority picker)                                           |
| `GET /create-options/storage-options?engine=&engineVersion=&instanceClass=`            | DescribeOrderableDBInstanceOptions: storage size, IOPS and throughput limits per storage type |
| `GET /create-options/db-snapshots/:id`, `GET /create-options/db-cluster-snapshots/:id` | DescribeDBSnapshots, DescribeDBClusterSnapshots (the restore pages' source)                   |

The engine versions and instance classes come from the shared `/engine-versions` and `/orderable-instance-classes` routes; VPCs, Availability Zones and security groups from `/api/ec2/network/*`.

## Create database

- **Browser title:** "Create database | Aurora and RDS | us-east-1". **Breadcrumbs:** "Aurora and RDS" > "Databases" > "Create database". The side navigation starts closed.
- **Header:** "Create database" with "Info".
- **Footer:** "You are responsible for ensuring that you have all of the necessary rights for any third-party products or services that you use with AWS services." (info alert), then "Cancel" and "Create database" (primary).

### Engine options

- Container "Engine options". Field "Engine type" with "Info", tiles (with engine images in the console; Playground shows no images): "Aurora (MySQL Compatible)", "Aurora (PostgreSQL Compatible)", "MySQL", "PostgreSQL", "MariaDB", "Oracle", "Microsoft SQL Server", "IBM Db2".
- Playground lists the first five. Oracle, Microsoft SQL Server and IBM Db2 are left out: the emulator keeps them as records only, with an endpoint no client can resolve (`rds.md` Scope).
- MySQL: "Edition" "MySQL Community" (one fixed value, shown as text).

### Choose a database creation method

- Tiles: "Full configuration" ("You set all of the configuration options, including ones for availability, security, backups, and maintenance.") and "Easy create" ("Use recommended best-practice configurations. Some configuration options can be changed after the database is created.").
- For Aurora PostgreSQL the 2026-11-20 console offers "Express configuration" ("Create and query an Aurora PostgreSQL serverless database with pre-configured settings to get started in seconds.") instead of Easy create. Express configuration is out of scope (`rds.md`); Playground offers Easy create for every served engine (convention for both Aurora engines).

### Templates (Full configuration)

- "Templates", "Choose a sample template to meet your use case." Tiles: "Production" ("Use defaults for high availability and fast, consistent performance."), "Dev/Test" ("This instance is intended for development use outside of a production environment."), "Sandbox" ("To develop new applications, test existing applications, or gain hands-on experience with Amazon RDS.", RDS engines only).
- What a template sets: Production (captured): Standard classes (RDS) or Provisioned with Memory optimized classes (Aurora), Provisioned IOPS SSD (io2), an Aurora Replica, Aurora I/O-Optimized, Database Insights - Advanced, deletion protection on; Playground uses Multi-AZ DB instance for RDS (the captured Multi-AZ DB cluster is left out) and 100 GiB with 3,000 IOPS (convention). Dev/Test (convention): Single-AZ, Burstable classes, General Purpose SSD (gp3) 20 GiB, Aurora Standard, Database Insights - Standard, deletion protection off. Sandbox: as Dev/Test with `db.t4g.micro`, Burstable classes only.

### Availability and durability (RDS engines)

- "Deployment options" with "Info", "Choose the deployment option that provides the availability and durability needed for your use case. AWS is committed to a certain level of uptime depending on the deployment option you choose. Learn more in the Amazon RDS service level agreement (SLA)." Tiles:
  - "Multi-AZ DB cluster deployment (3 instances)": "Creates a primary DB instance with two readable standbys in separate Availability Zones. This setup provides:" 99.95% uptime, Redundancy across Availability Zones, Increased read capacity, Reduced write latency. **Left out**: the emulator records the DB cluster with no member instances (see "Emulator behaviour").
  - "Multi-AZ DB instance deployment (2 instances)": "Creates a primary DB instance with a non-readable standby instance in a separate Availability Zone. This setup provides:" 99.95% uptime, Redundancy across Availability Zones. Sends `MultiAZ: true`.
  - "Single-AZ DB instance deployment (1 instance)": "Creates a single DB instance without standby instances. This setup provides:" 99.5% uptime, No data redundancy.

### Cluster scalability type (Aurora)

- "Cluster scalability type" with "Info". Tiles: "Aurora serverless" ("Automated vertical scaling to meet the needs of your most demanding workloads."), "Limitless Database" ("Automated horizontal scaling, including vertical scaling, to expand beyond the limits of a single database cluster."), "Provisioned" ("Provides a fixed-capacity cluster with dedicated writer and reader instances for predictable compute, memory, and networking resources.").
- Limitless Database is left out (DB shard groups are not part of this wave).
- Provisioned: "Type of provisioned configuration" with "Info", "Choose a configuration type that aligns with your workload requirements." Radios: "Memory optimized classes (includes r classes)" ("Instances accelerate performance for workloads that process large data sets in memory."), "Burstable classes (includes t classes)" ("Instances provide a baseline level of CPU performance with the ability to burst above the baseline."), "Optimized Reads classes - new" ("Instances use local storage to automatically cache data evicted from database memory."). Then the instance class select (`db.r7g.large`, "2 vCPUs", "16 GiB RAM", "EBS Bandwidth: Up to 10,000 Mbps", "Network: Up to 12.5 Gbps"). Playground lists the orderable classes of the chosen version and shows vCPUs and RAM; it has no bandwidth figures. The Optimized Reads radio appears only when the emulator lists such a class (`db.r*gd`, `db.r*id`); at 1.0.553 it lists none, so it is hidden.
- Aurora serverless (convention): "Capacity range" ("Choose a minimum and maximum capacity for your Aurora Serverless v2 instances. 1 ACU provides 2 GiB of memory and corresponding compute and networking."), "Minimum capacity (ACUs)" (default 0.5) and "Maximum capacity (ACUs)" (default 16), 0 to 256 in steps of 0.5, minimum not above maximum. Instances are `db.serverless`.

### Settings

- "Engine version" ("Info" on RDS), RDS: "View the engine versions that support the following database features." with a "Hide filters" section holding "Show only versions that support the Multi-AZ DB cluster" and, for MySQL, "Show only versions that support the Amazon RDS Optimized Writes". Aurora: "View the engine versions based on your selected database and cluster scalability type." Select options are the version descriptions ("PostgreSQL 18.3-R2", "Aurora PostgreSQL (Compatible with PostgreSQL 17.9)"); Playground shows the emulator's description ("PostgreSQL 18.3") with the default version tagged "Default" (convention). The filters are left out (no Multi-AZ DB cluster, no Optimized Writes data).
- "Enable RDS Extended Support" checkbox: left out (paid offering, no emulator behaviour).
- "DB cluster identifier" (Aurora) / "DB instance identifier" (RDS, convention for Full configuration; captured on Easy create) with "Info": "Type a name for your DB cluster. The name must be unique across all DB clusters owned by your AWS account in the current AWS Region." / "Type a name for your DB instance. The name must be unique across all DB instances owned by your AWS account in the current AWS Region." Constraint: "The DB cluster identifier is case-insensitive, but is stored as all lowercase (as in "mydbcluster"). Constraints: 1 to 63 alphanumeric characters or hyphens. First character must be a letter. Can't contain two consecutive hyphens. Can't end with a hyphen." (instance: "The DB instance identifier ... (as in "mydbinstance")"). Default value "database-1" (convention, from the Easy create table).
- "Credentials Settings" (a heading):
  - "Master username" with "Info", "Type a login ID for the master user of your DB instance." Constraint "1 to 16 alphanumeric characters. The first character must be a letter." Default `postgres` for PostgreSQL engines, `admin` otherwise (convention).
  - "Credentials management" ("Info" on Aurora), "You can use AWS Secrets Manager or manage your master user credentials." Tiles "Managed in AWS Secrets Manager - most secure" ("RDS generates a password for you and manages it throughout its lifecycle using AWS Secrets Manager.") and "Self managed" ("Create your own password or have RDS create a password that you manage."). The Aurora capture has no "- most secure".
  - Secrets Manager: info alert "If you manage the master user credentials in AWS Secrets Manager, additional charges apply. See AWS Secrets Manager pricing Additionally, some RDS features aren't supported. See limitations here." Then "Select the encryption key" with "Info", "You can encrypt using the KMS key that Secrets Manager creates or a customer managed KMS key that you create.", select "aws/secretsmanager (default)" plus the account's keys; "Add new key" (link) is left out.
  - Self managed (convention): "Auto generate password" checkbox, "Amazon RDS can generate a password for you, or you can specify your own password." When off: "Master password" with "Info", constraint "Minimum constraints: At least 8 printable ASCII characters. Can't contain any of the following symbols: / ' " @", and "Confirm master password". A generated password is 16 letters and digits (Playground generates it in the browser; RDS would too).

### Database authentication

- RDS ("Additional credentials settings" expandable on Aurora, a field in Settings on RDS): "Database authentication options" with "Info". Radios "Password authentication" ("Authenticates using database passwords."), "Password and IAM database authentication" ("Authenticates using the database password and user credentials through AWS IAM users and roles."), "Password and Kerberos authentication (not available for Multi-AZ DB cluster)" ("Choose a directory in which you want to allow authorized users to authenticate with this DB instance using Kerberos Authentication.").
- Aurora: "Database authentication", "Manage your database user's credentials, Password authentication is always active for your database engine. You can turn on additional authentication methods for your database below." Checkboxes "IAM database authentication" ("Authenticates using IAM database authentication.") and "Kerberos authentication" ("Authenticates using Kerberos authentication through an AWS Directory Service for Microsoft Active Directory.").
- Kerberos is left out (no Directory Service).

### Instance configuration (RDS engines)

- "Instance configuration", "The DB instance configuration options below are limited to those supported by the engine that you selected above."
- "DB instance class" with "Info"; MySQL has a "Hide filters" section "Show instance classes that support Amazon RDS Optimized Writes" (left out). Radios: "Standard classes (includes m classes)", "Memory optimized classes (includes r classes)", "Compute optimized classes (includes c classes)"; "Burstable classes (includes t classes)" with Dev/Test and Sandbox (convention). Then the class select ("Instance type"): "db.m5d.large", "2 vCPUs", "8 GiB RAM", "EBS Bandwidth: Up to 4,750 Mbps", "Instance storage: 75 GiB NVMe SSD", "Network: Up to 10 Gbps". Playground shows vCPUs and RAM. Memory optimized also lists the `db.x2*` classes (convention).

### Storage (RDS engines)

- "Storage". "Storage type" with "Info", "Provisioned IOPS SSD (io2) storage volumes are now available." Options (convention except io2): "General Purpose SSD (gp2)" ("Baseline performance determined by volume size"), "General Purpose SSD (gp3)" ("Performance scales independently from storage"), "Provisioned IOPS SSD (io1)" ("Flexibility in provisioning I/O"), "Provisioned IOPS SSD (io2)" ("Low latency, highly durable, I/O intensive storage"). Only the types the orderable class lists.
- "Allocated storage" with "Info", unit "GiB", constraint "Allocated storage value must be 100 GiB to 65,536 GiB" (the range of the chosen class and storage type).
- io1/io2: "Provisioned IOPS" with "Info", unit "IOPS", constraint "Provisioned IOPS value must be 1,000 IOPS to 256,000 IOPS. The IOPS to GiB ratio must be between 0.5 and 1,000"; info alert "Your actual IOPS might vary from the amount that you provisioned based on your database workload and instance type." (the "Learn more" link is left out).
- gp3 at 400 GiB or more (convention): "Advanced settings" with "Provisioned IOPS" and "Storage throughput" ("MiBps"), each with its range; below 400 GiB the baseline is 3,000 IOPS and 125 MiBps.
- "Additional storage configuration" (expandable): "Storage autoscaling" with "Info", "Provides dynamic scaling support for your database’s storage based on your application’s needs." Checkbox "Enable storage autoscaling" ("Enabling this feature will allow the storage to increase after the specified threshold is exceeded."; the capture's "(not available for Multi-AZ DB cluster)" is dropped with that option). When on (convention): "Maximum storage threshold" with "Info", "Charges will apply when your database autoscales to the specified threshold", constraint "The minimum value is 22 GiB and the maximum value is 65,536 GiB" (allocated storage + 10%, at least 1 GiB more).

### Cluster storage configuration (Aurora)

- "Cluster storage configuration" with "Info", "Choose the storage configuration for the Aurora DB cluster that best fits your application’s price predictability and price performance needs." "Configuration options", "Database instance, storage, and I/O charges vary depending on the configuration." Tiles "Aurora I/O-Optimized" (`aurora-iopt1`: "Predictable pricing for all applications. Improved price performance for I/O-intensive applications (I/O costs >25% of total database costs)." and "No additional charges for read/write I/O operations. DB instance and storage prices include I/O usage.") and "Aurora Standard" (`aurora`: "Cost-effective pricing for many applications with moderate I/O usage (I/O costs less than 25% of total database costs)." and "Pay-per-request I/O charges apply. DB instance and storage prices don’t include I/O usage.").

### Availability & durability (Aurora)

- "Multi-AZ deployment" with "Info". Radios "Create an Aurora Replica or Reader node in a different AZ (recommended for scaled availability)" ("Creates an Aurora Replica for fast failover and high availability.") and "Don't create an Aurora Replica". The replica is a second CreateDBInstance in another Availability Zone, named `<cluster>-instance-1-<az>` (convention); the writer is `<cluster>-instance-1`.

### Connectivity

- "Connectivity" with "Info".
- "Compute resource" tiles "Don’t connect to an EC2 compute resource" / "Connect to an EC2 compute resource": left out (the console then creates security group rules between the database and an instance; Playground does not set that up).
- Aurora only: "Network access type" ("Determines how your database connects to the network.") tiles "VPC" / "Internet access gateway", and "Network type" with "Info" ("To use dual-stack mode, make sure that you associate an IPv6 CIDR block with a subnet in the VPC you specify.") tiles "IPv4" / "Dual-stack mode": left out (the emulator's subnet groups are IPv4 only).
- "Virtual private cloud (VPC)" with "Info", "The virtual networking environment for this DB cluster." (instance: "this DB instance"). Option "Default VPC (<id>)" with "3 Subnets, 3 Availability Zones". Constraint "After a database is created, you can't change its VPC. Only VPCs with a corresponding DB subnet group are listed." (Aurora: "Only VPCs with a corresponding DB subnet group are listed."). Playground uses the EC2 `VpcSelect` and keeps only the VPCs that have a DB subnet group.
- "DB subnet group" with "Info", "Defines which subnets and IP ranges the DB cluster can use in the VPC that you selected." Options: the DB subnet groups of the chosen VPC ("default").
- "Public access" with "Info": radios "Yes" ("RDS assigns a public IP address to the cluster. Amazon EC2 instances and other resources outside of the VPC can connect to your cluster. Resources inside the VPC can also connect to the cluster. Choose one or more VPC security groups that specify which resources can connect to the cluster.") and "No" ("RDS doesn't assign a public IP address to the cluster. Only Amazon EC2 instances and other resources inside the VPC can connect to your cluster. Choose one or more VPC security groups that specify which resources can connect to the cluster."). Default "No". Every endpoint is reachable on `127.0.0.1` either way.
- "VPC security group (firewall)" with "Info", "Allows access to your database. Make sure that the security group rules allow the appropriate incoming traffic." Tiles "Choose existing" ("VPC security groups that are already in your account.") and "Create new" ("Create new VPC security group"): Create new is left out; Playground shows "Existing VPC security groups" with the EC2 `SecurityGroupMultiselect` ("Choose one or more options" in the console), preselecting the VPC's `default` group.
- "Availability Zone" with "Info" (convention, Single-AZ and the Aurora writer): "No preference" and the zones of the subnet group.
- "RDS Proxy" ("RDS Proxy is a fully managed, highly available database proxy that improves application scalability, resiliency, and security.") checkbox "Create an RDS Proxy": left out (it creates an IAM role and a secret on the side; the Proxies page creates proxies).
- "Certificate authority - optional" with "Info", "Using a server certificate provides an extra layer of security by validating that the connection is being made to an Amazon database. It does so by checking the server certificate that is automatically installed on all databases that you provision." Option "rds-ca-rsa2048-g1 (default)" with "Expiry: May 22, 2061". Constraint "If you don't select a certificate authority, RDS chooses one for you."
- Aurora: "RDS Data API", checkbox "Enable the RDS Data API" with "Info", "Enable the SQL HTTP endpoint for the Data API. With this endpoint enabled, you can run SQL queries against this database over HTTP. You can do so by using the CLI, an AWS SDK, or the RDS query editor. For information about pricing, see Amazon RDS pricing". Sends `EnableHttpEndpoint`; the query editor needs it.
- "Additional configuration" (expandable): "Database port" with "Info", "TCP/IP port that the database will use for application connections." Default 5432 (PostgreSQL engines) or 3306. The emulator records it but serves each database on its own listener port (`rds.md` "Endpoints and connecting").

### Left out of the middle of the page

- "Capacity reservations" ("Specify capacity reservation - optional", "Specify a capacity reservation for your database.", "No capacity reservation", "Specify capacity reservation for Aurora Replica - optional"): the emulator accepts any reservation there and ignores it.
- "Read replica write forwarding" ("Turn on local write forwarding", "Issues write operations from reader DB instances within the same DB cluster."): no emulator behaviour.
- "IAM roles - optional" ("Add existing IAM roles to associate with this cluster when it's created. Your account quota allows up to 5 roles.", "Feature", "IAM role", "Add role"): out of scope for this wave.
- "Babelfish settings" ("Turn on Babelfish"): the emulator serves no SQL Server wire.
- "Estimated monthly costs": no pricing.

### Tags

- "Tags - optional", "A tag consists of a case-sensitive key-value pair.", "No tags associated with the resource.", "Add new tag", "You can add up to 50 more tags." (`TagsEditor`).

### Monitoring

- "Monitoring" with "Info". RDS: "Choose the monitoring configuration for this database. The Standard mode of Database Insights offers seven days of retention for detailed database metrics at no additional charge. The Advanced mode offers fleet-level monitoring and premium features, including the long-term retention of database metrics. Database Insights pricing is separate from RDS monthly estimates. See Amazon CloudWatch pricing." Aurora: "Choose monitoring tools for this database. CloudWatch Database Insights provides a combined view of detailed per-query and database counter metrics and Enhanced Monitoring for your fleet of databases."
- Tiles "Database Insights - Advanced" ("Fleet-level monitoring", "Integration with CloudWatch Application Signals", "Detailed database and per-query metrics (extended retention at no additional charge)") and "Database Insights - Standard" ("Detailed database and per-query metrics (free for 7 days of retention)", "Option to retain detailed metrics up to 24 months for an additional charge"). Sends `DatabaseInsightsMode`.
- Advanced: checkbox "Collect detailed database and per-query metrics" checked and disabled, "Collecting detailed per-query and database counter metrics is included with Advanced mode and can't be turned off.", "Retention period" "15 months" (fixed, 465 days).
- Standard (Aurora wording, used for both): checkbox "Enable collecting detailed per-query and database counter metrics" ("By collecting detailed per-query and database counter metrics, you can visualize the database load on your Amazon RDS DB instance and filter the load by waits, SQL statements, hosts, or users."), then "Retention period" with "Info": "7 days (free tier)", "1 month", "3 months", "6 months", "12 months", "15 months", "24 months" (convention). Sends `EnablePerformanceInsights` and `PerformanceInsightsRetentionPeriod`.
- "AWS KMS key" with "Info" ("(default) aws/rds" and the account's keys); info alert "You can't change the KMS key after you create your database."
- "Additional monitoring settings" ("Enhanced Monitoring and CloudWatch Logs", expandable):
  - "Enhanced Monitoring", "Enable Enhanced monitoring" / "Enable Enhanced Monitoring", "OS metrics granularity", "Monitoring role for OS metrics" ("Create default role" / "Use another role"): left out; the emulator stores the interval but produces no OS metrics, and the default role would be created in IAM on the side.
  - "Log exports", "Select the log types to publish to Amazon CloudWatch Logs": one checkbox per `ExportableLogTypes` of the chosen version: "Audit log", "Error log", "General log", "iam-db-auth-error log", "instance log", "PostgreSQL log", "Slow query log", "Upgrade log". "IAM role", "The following service-linked role is used for publishing logs to CloudWatch Logs." with the read-only value "RDS service-linked role".

### Additional configuration

- Expandable container "Additional configuration", collapsed. Its description: RDS "Database options, encryption turned on, backup turned on, backtrack turned off, capacity reservation, maintenance, CloudWatch Logs, delete protection turned on."; Aurora "Database options, encryption turned on, backup turned on, maintenance, delete protection turned on." Playground words it from the current choices ("encryption turned off" when off).
- "Database options" (h3, RDS):
  - "Initial database name" with "Info", constraint "If you do not specify a database name, Amazon RDS does not create a database."
  - "DB parameter group" with "Info" (RDS instance; the capture shows "DB cluster parameter group" because Multi-AZ DB cluster was chosen): the groups of the version's family, default first (`default.postgres18`).
  - "Option group" with "Info" (RDS): the option groups of the engine and major version (`default:postgres-18`).
- Aurora: "Initial database name", "DB cluster parameter group" (`default.aurora-postgresql17`), "DB parameter group" (`default.aurora-postgresql17`), "Failover priority" ("No preference", then "tier-0" to "tier-15", convention).
- "Backup" (h3):
  - RDS: checkbox "Enable automated backup" ("Creates a point-in-time snapshot of your DB cluster"; "DB instance" for instances, convention); MySQL adds "Please note that automated backups are currently supported for InnoDB storage engine only. If you are using MyISAM, refer to details here." Off sends retention 0.
  - "Backup retention period" with "Info", "The number of days (1-35) for which automatic backups are kept." select 1 to 35 "days", default 7 (Sandbox 1, convention).
  - "Backup window" with "Info": RDS "Select the period for which you want automated backups of the DB cluster to be created by Amazon RDS."; Aurora "The daily time range (in UTC) during which RDS takes automated backups." Radios "Choose a window" / "No preference" (default). Choose a window (convention): "Start time" (`time-input`, hh:mm, UTC) and "Duration" (0.5 to 3 hours in half hours).
  - "Backup tags" with "Info", "Copies tags from the source database to the automated backup and snapshots respectively." Checkboxes "Copy tags to automated backup" ("This is a one-time setting. Future tag modifications need manual updates."; left out, no API field in this SDK) and "Copy tags to snapshots" (checked).
- "Encryption":
  - RDS (in Database options): checkbox "Enable encryption" (checked), "Choose to encrypt the given cluster. Master key IDs and aliases appear in the list after they have been created using the AWS Key Management Service (KMS) console." then "AWS KMS key" with "Info", "(default) aws/rds" and the account's keys, with "Account" `<account>` and "KMS key ID" under it.
  - Aurora (h3 "Encryption" with "Info"): "Encryption key" with "Info", radios "AWS owned KMS key (SSE-RDS)", "AWS managed KMS key (SSE-KMS)" (default), "Customer managed KMS key (SSE-KMS)". The last shows "AWS KMS key" with "Info", placeholder "Enter KMS Key ARN", constraint "Example: arn:aws:kms:region:accountID:key/key-id"; Playground lists the account's keys in a select instead. SSE-RDS sends `StorageEncrypted: false` (the data is still encrypted with an AWS owned key); SSE-KMS sends `StorageEncrypted: true` with or without `KmsKeyId`.
  - The Aurora capture's "Typical user cost" (Backtrack) is left out: Backtrack is Aurora MySQL only and has no emulator behaviour.
- "Maintenance" (h3): "Auto minor version upgrade" with "Info", checkbox "Enable auto minor version upgrade" ("Enabling auto minor version upgrade will automatically upgrade your database minor version. For limitations and more details, see Automatically upgrading the minor engine version documentation."). "Maintenance window" with "Info", "Select the period you want pending modifications or maintenance applied to the database by Amazon RDS." Radios "Choose a window" / "No preference"; Choose a window (convention): "Start day", "Start time", "Duration".
- Checkbox "Enable deletion protection", "Protects the database from being deleted accidentally. While this option is enabled, you can’t delete the database." (RDS: "... the database cluster.", for a DB instance Playground says "the database").

### Easy create

- No engine version picker, as captured: Easy create uses the default version, which the defaults table lists.

- "Configuration": "DB instance size" tiles "Production" (`db.r7g.xlarge`, "4 vCPUs", "32 GiB RAM", "400 GiB"), "Dev/Test" (`db.r7g.large`, "2 vCPUs", "16 GiB RAM", "200 GiB"), "Sandbox" (`db.t4g.micro`, "2 vCPUs", "1 GiB RAM", "20 GiB"). Aurora (convention): "Production" (`db.r7g.xlarge`) and "Dev/Test" (`db.t4g.medium`, "2 vCPUs", "4 GiB RAM"), no storage size.
- "DB instance identifier" (Aurora: "DB cluster identifier"), "Master username", "Credentials management" with the same texts as Full configuration.
- "Set up EC2 connection - optional" ("You can also set up a connection to an EC2 instance after creating the database. ..."): left out with the compute resource.
- "View default settings for Easy create" (expandable): "Easy create sets the following configurations to their default values, some of which can be changed later. If you want to change any of these settings now, use Standard create." Table "Configuration", "Value", "Editable after database is created": Encryption Enabled No; VPC Default VPC (<id>) No; Option group `default:postgres-18` No; Multi-AZ No Yes; Subnet group "Create new DB Subnet Group" Yes; Automatic backups Enabled Yes; VPC security group default Yes; Publicly accessible No Yes; Database port 5432 Yes; DB instance identifier database-1 Yes; DB engine version 18.3 Yes; DB parameter group `default.postgres18` Yes; Monitoring type Database Insights - Standard Yes; Database counter metrics Not enabled Yes; Monitoring Enabled Yes; Maintenance Auto minor version upgrade enabled Yes; Delete protection Not enabled Yes. Playground fills the table from the chosen engine's defaults; the subnet group is the existing `default` (the emulator's default VPC has one) and Monitoring (Enhanced Monitoring) is left out.

### Validation (convention)

On submit, inline under the field:

- Identifier: "The DB instance identifier is required." / "The DB cluster identifier is required.", or "Must be 1 to 63 letters, digits or hyphens, start with a letter, not end with a hyphen and not contain two consecutive hyphens."
- Master username: "Master username is required." or "Must be 1 to 16 letters or digits and start with a letter."
- Master password (self managed, not generated): "Master password is required.", "Must be at least 8 printable ASCII characters.", "Can't contain / ' \" @ or spaces." (MySQL engines also at most 41 characters, PostgreSQL 99); Confirm: "Passwords must match."
- Allocated storage, IOPS, throughput, maximum storage threshold: the constraint text of the field when out of range. Serverless capacity: "Minimum capacity must be less than or equal to maximum capacity."
- Initial database name (convention): letters, digits and underscores, starting with a letter, at most 63 (PostgreSQL) or 64 characters.

### Submit

- RDS: CreateDBInstance with the identifier lowercased. Aurora: CreateDBCluster, then the writer `CreateDBInstance` (`db.serverless` for Aurora serverless), then the Aurora Replica when chosen. If the writer fails, the cluster is deleted again and the error shown.
- After success the page goes to the Databases list with the console's flash (convention): info "Creating database `<id>`", "Your database might take a few minutes to launch.", and the button "View connection details". The header turns to "Successfully created database `<id>`" once the database is available (the flash stays blue); the button stays.

## View connection details (convention)

- A modal "Connection details to your database `<id>`" with key-value pairs:
  - "Master username": the username typed.
  - "Master password": self managed only, the password typed or generated, masked with a "Show password" toggle and a copy button; info alert "This is the only time you will be able to view this password. Copy and save the password for your reference, otherwise you will have to modify your database to change the password." Secrets Manager: "Master credentials ARN" with the secret ARN and copy, "Manage in Secrets Manager" is left out.
  - "Endpoint" and "Port": the dialable `127.0.0.1` and listener port from the API (copy buttons). While the emulator has not published them yet the modal shows "Creating" and polls each second.
- Footer: "Close".
- The password lives only in the flash: it is never sent anywhere else, and it is gone once the flash is dismissed or the next page change removes it.

## Modify DB instance (convention)

- Title "Modify DB instance: `<id>`". Breadcrumbs "Databases" > `<id>` > "Modify".
- Sections reused from Create database, prefilled from DescribeDBInstances, only modifiable fields:
  - "Settings": "DB engine version" (versions of the same engine, current and later), "DB instance identifier" (renaming sends `NewDBInstanceIdentifier`), "Credentials management" when the instance has no managed secret: "Managed in AWS Secrets Manager" (`ManageMasterUserPassword`) or "Self managed" with the checkbox "Change the master password" opening "New master password" and "Confirm new master password". An instance whose password Secrets Manager already keeps shows no credentials fields.
  - "Instance configuration": class filter and class.
  - "Storage": storage type, allocated storage (at least the current size; DescribeValidDBInstanceModifications gives each type's ranges), IOPS, throughput, storage autoscaling. Clearing "Enable storage autoscaling" sends the allocated storage as the threshold, which turns it off: the size of the same save, else the current one, not one that waits for the maintenance window (that would only lower the threshold).
  - "Availability & durability": "Multi-AZ deployment" radios "Create a standby instance (recommended for production usage)" / "Do not create a standby instance".
  - "Connectivity": DB subnet group, security groups, Public access, Certificate authority, Database port.
  - "Database authentication", "Monitoring" (mode, Performance Insights, retention), "Additional configuration": DB parameter group, option group, backup (retention, window, copy tags), log exports, maintenance (auto minor version upgrade, window), deletion protection.
- "Continue" goes to the "Summary of modifications" step: "You are about to submit the following modifications. Only values that will change are displayed. Carefully verify your changes and choose Modify DB instance." Table "Attribute", "Current value", "New value"; nothing changed: "No modifications". Then "Schedule modifications": "When to apply modifications" radios "Apply during the next scheduled maintenance window - Current maintenance window: `<window>`" and "Apply immediately" ("The modifications in this request and any pending modifications will be asynchronously applied as soon as possible, regardless of the maintenance window setting for this database instance."). Buttons "Cancel", "Back", "Modify DB instance".
- The emulator applies everything at once with "Apply immediately". Without it, class, storage, Multi-AZ, password and log export changes only wait in `PendingModifiedValues`; no maintenance window ever runs, so they are never applied (retention, deletion protection and the parameter group apply at once, as AWS).
- With pending modifications, the class, storage and Multi-AZ fields show the pending values, and an info alert "This DB instance has pending modifications" lists them (convention). They count as the current values in the summary.
- A new major version changes the DB parameter group, the DB cluster parameter group and the option group to the default ones of that version, in the fields, in the summary and in the request (RDS keeps the old groups when the request names none). A database that kept the groups of an old major version shows them in the fields.

## Modify DB cluster (convention)

- Title "Modify DB cluster: `<id>`". Settings: "DB engine version", "New master password" / Secrets Manager, "Cluster storage configuration", "Capacity range" (Serverless v2), "Connectivity" (security groups, Database port, "Enable the RDS Data API"), "Database authentication" (IAM), "Monitoring" (Database Insights mode), "Additional configuration": DB cluster parameter group, backup retention and window, copy tags to snapshots, log exports, maintenance window, deletion protection.
- Only the changed settings are sent, on both Modify pages. RDS replaces the security groups as a whole, so the API adds and removes only what the user added and removed. Of the capacity range only the changed end is sent, and of the monitoring settings only the changed ones; another "Database Insights" mode decides the other settings too.
- Settings that make sense only together are one unit: storage (type, size, IOPS, throughput, threshold; with the pending values), capacity range, monitoring. When any part of a unit changed since the form was opened, a save that touches the unit is refused (409). The same goes for a retention period or window when the automated backups were switched on or off, and for a password when Secrets Manager started to manage it. The summary then shows the alert "The DB instance changed since you opened this page" and compares the form with the new values, so it lists everything that saving again replaces. The unit that the user edited stays as the form shows it, and everything else shows the new values.
- The same summary step ("Modify cluster"). The emulator applies cluster modifications at once with or without "Apply immediately" and keeps no pending values.

## Create read replica (convention)

- Title "Create read replica DB instance". "Source DB instance" (read-only `<id>`), "DB instance identifier" (`<source>-replica`), "Instance configuration", "Storage" (type, allocated storage, autoscaling), "Availability" (Multi-AZ radios), "Availability Zone", "Public access", "Database port", "Monitoring", "Additional configuration": DB parameter group, log exports, auto minor version upgrade, deletion protection, copy tags. Button "Create read replica".
- The emulator needs automated backups on the source: a replica (retention 0) cannot be the source of another replica ("Automated backups are not enabled for this database instance."), so the page shows the error.

## Add reader (convention)

- Title "Add reader". "DB cluster identifier" (read-only), "Reader instance settings": "DB instance identifier" (`<cluster>-instance-<n+1>`, the next member number), "Instance configuration" (class filter and class, `db.serverless` for Serverless v2 clusters), "Availability Zone", "Public access", "Failover priority", "Monitoring", "DB parameter group", "Auto minor version upgrade". Button "Add reader".

## Restore to point in time (convention)

- Title "Restore to point in time". "Restore time" with "Info", "Specify the date and time to restore your DB instance from" (cluster: "DB cluster"), radios "Latest restorable time" (`<latest restorable time>`) and "Custom date and time" ("Specify a date and time within the window: `<earliest>` - `<latest>`" in UTC), with `date-picker` ("YYYY/MM/DD") and `time-input` ("hh:mm:ss", UTC).
- Then the settings of a new database: "DB instance identifier" (instance) or "DB cluster identifier" (cluster), instance class, storage (instance), Multi-AZ (instance), Connectivity (subnet group, Public access, security groups, port), Database authentication, Monitoring, DB parameter group or DB cluster parameter group, deletion protection, copy tags. Button "Restore to point in time".
- Window: instances from `InstanceCreateTime` (there is no data before it; the emulator refused an earlier time up to release 1.0.1341) to `LatestRestorableTime`; clusters from `EarliestRestorableTime`, rounded up to the next second, to `LatestRestorableTime`. Cluster restores then add a writer instance (`<cluster>-instance-1`, the source writer's class).

## Groups of an upgraded source (convention)

- A database that was upgraded to a new major version keeps the parameter and option groups of the old one, and so do its snapshots. "Restore to point in time", "Restore snapshot", "Create read replica" and "Add reader" read the groups of the source's engine version before the form opens. A group of the source that is among them is kept; any other one is replaced by the default group of the version. The fields show the group that is sent, except for the option group of a read replica, which has no field. When the groups can't be read, the page shows "Failed to load parameter and option groups" with "Retry" instead of the form.
- "Restore snapshot" of a cluster and "Migrate snapshot" start with the default groups: a cluster snapshot records none, and Aurora has groups of its own.

## Restore snapshot (convention)

- Title "Restore snapshot". "Snapshot ID" (read-only), "DB engine" and "DB engine version" (read-only), then a new database's settings as Restore to point in time. Instance snapshots: RestoreDBInstanceFromDBSnapshot. Cluster snapshots: RestoreDBClusterFromSnapshot (with the snapshot's engine and version, Serverless v2 capacity or a provisioned class) and the writer instance. Button "Restore DB instance" / "Restore DB cluster".
- After any restore or replica: the new database's details page with a green flash; after Add reader: the cluster's details page with "Adding reader `<id>` to `<cluster>`."; each flash ("Successfully started restore of DB instance `<id>`", "Creating read replica `<id>`"; convention).

## Emulator behaviour

Probed against release 1.0.553 on 2026-11-21 with `lc-rds-create-*` resources, deleted afterwards. `rds.md` has the changes of later releases. Beyond `rds.md`:

- **Engine versions:** CreateDBInstance refuses a version the catalog does not list ("Cannot find version 17.6 for postgres", `InvalidParameterCombination`); PostgreSQL 17 was only `17.2` here while Aurora PostgreSQL 17 was `17.9` (release 1.0.1407 lists 17.2 to 17.9 for PostgreSQL).
- **Validation the emulator does:** identifier rules (`InvalidParameterValue` "The parameter DBInstanceIdentifier is not a valid identifier. ..."), password shorter than 8 ("... is shorter than 8 characters."), password together with `ManageMasterUserPassword` ("MasterUserPassword and ManageMasterUserPassword are mutually exclusive."), unknown class ("Invalid DB Instance class: db.x99.huge"), reserved username (`rdsadmin`), missing subnet group (404 `DBSubnetGroupNotFoundFault`), duplicate identifier (`DBInstanceAlreadyExistsFault`), Serverless v2 minimum above maximum ("Serverless v2 minimum capacity must be less than or equal to maximum capacity").
- **Validation it does not do**, so Playground checks these in the form: io1 without IOPS, an option group of another engine, an Aurora member class that is not orderable (`db.t3.micro`), a cluster or instance without a master password. Release 1.0.1407 refuses what earlier ones accepted here: storage outside the range of the storage type, log types the engine does not write, and a security group id that does not exist ("Invalid security group , groupId= sg-..., groupName=.").
- **Storage types:** the orderable catalog lists gp2, gp3, io1 and io2 for every RDS class (no `standard` magnetic). io1 and io2 start at 100 GiB, gp2 and gp3 at 20 GiB, all up to 65,536 GiB. gp3 IOPS 3,000-64,000 (0.5-500 per GiB), throughput 125-4,000 MiBps (at most 0.25 MiBps per IOPS); io1 1,000-256,000 IOPS (0.5-50 per GiB); io2 1,000-256,000 (0.5-1,000 per GiB). DescribeValidDBInstanceModifications answers the same ranges per type, from the current size up.
- **Defaults it fills:** `PubliclyAccessible` true when not sent (the console sends false), gp3 storage, backup retention 1 day, backup window 07:00-07:30, maintenance window mon:08:00-mon:08:30, `DatabaseInsightsMode` standard. MultiAZ puts the standby in the next zone (`SecondaryAvailabilityZone` us-east-1b). Encryption with no key uses the AWS managed `aws/rds` key (an ARN); `KmsKeyId: "alias/aws/rds"` is stored as the alias text.
- **Managed master password:** the secret's password can hold quotes, backslashes and other symbols. It is deleted with the instance.
- **Aurora:** CreateDBCluster takes `EnableHttpEndpoint` at creation (no separate EnableHttpEndpoint call needed). `PubliclyAccessible` is per member instance. Members default to promotion tier 1. CreateDBCluster with engine `postgres` or `mysql` and `DBClusterInstanceClass` (a Multi-AZ DB cluster) answers `available` but creates no member instances and reports `MultiAZ: false`, so that deployment option is left out. CreateDBInstance for a cluster member without `EngineVersion` takes the engine's default version, not the one of the cluster, and refuses the parameter groups of the cluster's version, so Playground always sends the version of the cluster.
- **Modify:** ModifyDBInstance without `ApplyImmediately` applies backup retention and deletion protection at once and puts class, storage, password, Multi-AZ and log export changes in `PendingModifiedValues`; a later modify with `ApplyImmediately` applies those too. A new `Port` keeps the same listener port. ModifyDBCluster applies everything at once and never has pending values. Its `ServerlessV2ScalingConfiguration` merges: a setting that is left out keeps its value, but a minimum above 0 drops `SecondsUntilAutoPause`, and going back to 0 sets it to 300. An empty `VpcSecurityGroupIds` list is ignored.
- **Major version upgrades and groups:** an instance keeps `default.postgres16` and `default:postgres-16` after an upgrade from 16.4 to 17.9, and an Aurora cluster keeps its cluster parameter group (its writer gets the new default group). Restores to a point in time and read replicas then copy these groups when the request names none; a snapshot restore takes the default ones of the version. A request may name an option group of another major version, which is stored, but a DB parameter group of another family is refused ("The parameter group ... can't be used for this instance."). Groups that are sent together with an upgrade that waits for the maintenance window apply at once.
- **Read replicas:** CreateDBInstanceReadReplica takes class, zone, storage, Multi-AZ, public access, parameter group, log exports and tags; the replica has backup retention 0, so a replica of a replica fails with `InvalidDBInstanceStateFault` "Automated backups are not enabled for this database instance."
- **Point in time:** RestoreDBInstanceToPointInTime refuses a time after `LatestRestorableTime` ("cannot be restored to a time later than ...") or before the retention period ("cannot be restored to a time earlier than <time> because its backup retention period is set to 5 days"; up to release 1.0.1341 this was the instance's creation). `LatestRestorableTime` is whole seconds and trails the clock by a few seconds. RestoreDBClusterToPointInTime checks against microsecond times, so restoring to `EarliestRestorableTime` as listed (milliseconds) fails ("must be a time from ...204028Z"). Restored clusters copy the Data API setting and have no members until an instance is added.
- **Point in time right after create (lead, 2026-11-21):** `LatestRestorableTime` moves in 5-second steps (:45, :50, :00 ...) and starts at the creation second truncated, so up to release 1.0.1341 even `UseLatestRestorableTime` was refused for about 5 s after an instance was created ("cannot be restored to a time earlier than ..."); since 1.0.1407 it works at once. The live test waits for `LatestRestorableTime` to pass `InstanceCreateTime`.
- **Snapshot restores:** RestoreDBInstanceFromDBSnapshot and RestoreDBClusterFromSnapshot take the new class, storage, zone, public access, parameter group and tags; the managed master secret is not carried over (the restored database keeps the snapshot's password). A cluster snapshot records the listener port as `Port`, so Playground sends the engine's default port on restore.
- **Listener ports:** each new database takes the lowest free listener port from 9300, so ports are reused after deletes and stay in the published range.
- **Security groups:** RDS gives a database without `VpcSecurityGroupIds` its own default group (`sg-<id>`), which is not an EC2 security group, so the EC2 picker shows only its id on Modify (an unchanged selection is not sent). RestoreDBClusterToPointInTime checks `VpcSecurityGroupIds` against EC2 and refuses that group ("Invalid security group , groupId= sg-<id>, groupName=."), so the restore and replica forms start with no group and send none unless one is chosen; CreateDBInstance accepts any id.
- **Pickers:** DescribeDBParameterGroups and DescribeDBClusterParameterGroups refuse `Filters` ("Filters is not currently supported"; 68 groups answer in one page), so the API filters by family. DescribeOptionGroups refuses the Aurora engine names (Aurora has no option groups). KMS ListAliases lists only the aliases created so far (`aws/secretsmanager` after a managed secret); DescribeKey `alias/aws/rds` creates the AWS managed key on first use.
