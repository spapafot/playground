import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html',
  topics: {
    'Welcome to Aurora and RDS': `
      Amazon RDS runs relational databases for you: it takes care of the servers, the backups, the
      updates and the failover. Aurora is a database that AWS built itself. It works like MySQL or
      PostgreSQL.
    `,
    'Create database': `
      Full configuration shows every setting. Easy create asks for only a few and uses recommended
      values for the rest. You can change most of them later.
    `,
    'Engine type': `
      The database software. Aurora is compatible with MySQL or PostgreSQL and keeps its data in a
      shared storage that grows by itself. The other engines run the software of their makers.

      The engine cannot be changed later.
    `,
    'Engine version': `
      Choose a version that your application supports. An upgrade to a newer version is possible
      later. A step back is not.
    `,
    'Deployment options': `
      A Multi-AZ DB cluster has a writer and two readable standbys in three Availability Zones. A
      Multi-AZ DB instance has one standby that cannot be read. A Single-AZ DB instance has no
      standby.
    `,
    'Multi-AZ deployment': `
      Keeps a copy of the database in another Availability Zone. When the primary fails, or during
      maintenance, the copy takes over at the same address.
    `,
    'Cluster scalability type': `
      Provisioned uses instance classes that you choose. Serverless changes its capacity by itself,
      between the limits that you set.
    `,
    'Capacity range': `
      The lowest and the highest capacity that Aurora Serverless v2 may use, in Aurora capacity
      units (ACU). One unit is about 2 GiB of memory with matching CPU and network. With a minimum
      of 0 the database can pause.
    `,
    'Cluster storage configuration': `
      Aurora Standard charges for storage and for each read and write (I/O). Aurora I/O-Optimized
      charges more for storage and instances but nothing for I/O. It pays off when I/O is more than
      about a quarter of the cost.
    `,
    'DB instance identifier': `
      The name of the DB instance. It is part of the address of the database and has to be unique in
      the account and the Region. You can change it later, but the address changes with it.
    `,
    'DB cluster identifier': `
      The name of the DB cluster. It is part of the address of the cluster and has to be unique in
      the account and the Region. You can change it later, but the address changes with it.
    `,
    'Master username': `
      The name of the first user of the database, who gets wide permissions. Create other users in
      the database for your applications. The name cannot be changed later.
    `,
    'Master password': `
      The password of the master user. It cannot be shown later, but you can set a new one at any
      time.
    `,
    'Credentials management': `
      Secrets Manager can create the master password, store it encrypted and rotate it. With a
      password of your own, you have to store and change it yourself.
    `,
    'Select the encryption key': `
      The AWS KMS key that encrypts the secret with the master password.
    `,
    'DB instance class': `
      Sets the CPU, the memory and the network of the instance. Burstable classes (t) are cheap and
      fit small or changing loads. Standard classes (m) fit most databases. Memory optimized classes
      (r and x) fit large ones.

      A change of the class restarts the database.
    `,
    'Storage type': `
      General Purpose SSD (gp3) fits most databases, and lets you raise IOPS and throughput on their
      own. Provisioned IOPS SSD (io2) is for databases that need a fast disk all the time. Magnetic
      is only for old databases.
    `,
    'Allocated storage': `
      The size of the disk in GiB. It can grow later but not shrink. With some storage types a
      larger disk is also faster.
    `,
    'Provisioned IOPS': `
      The number of reads and writes per second that the storage can do. How many you can choose
      depends on the size of the disk.
    `,
    'Storage throughput': `
      The amount of data per second that the storage can read and write. With gp3 you can set it
      apart from the size, once the disk is large enough.
    `,
    'Storage autoscaling': `
      Lets RDS make the disk larger when it is almost full. It never makes it smaller.
    `,
    'Maximum storage threshold': `
      The largest size that storage autoscaling may reach. Set it well above the size of today, but
      low enough to limit the cost.
    `,
    Connectivity: `
      Decides who can reach the database over the network: the VPC, the subnets, public access and
      the security groups.
    `,
    'Virtual private cloud (VPC)': `
      The network that the database is in. Applications in the same VPC reach it with its private
      address. The VPC cannot simply be changed after the database exists.
    `,
    'DB subnet group': `
      The subnets that RDS may use for the database. They have to be in at least two Availability
      Zones, so that a standby or a new instance has a place.
    `,
    'Public access': `
      With Yes the database gets a public IP address, and computers outside the VPC can reach it if
      a security group allows it. With No only the VPC, and networks connected to it, can.
    `,
    'VPC security group (firewall)': `
      Security groups decide which addresses and which other groups can open a connection to the
      database. Allow the port of the database for your application only.
    `,
    'Availability Zone': `
      The place inside the Region where the instance runs. An application in the same zone has the
      lowest latency. Without a choice, RDS picks one.
    `,
    'Certificate authority': `
      The authority that signs the server certificate of the database. A client that checks the
      certificate needs the matching root certificate.
    `,
    'Database port': `
      The TCP port on which the database accepts connections, for example 5432 for PostgreSQL or
      3306 for MySQL.
    `,
    'Database authentication': `
      How users prove who they are: with a password, or with a short-lived token from IAM, so that
      no password is stored in the application.
    `,
    'Database authentication options': `
      How users prove who they are: with a password, or also with a short-lived token from IAM, so
      that no password is stored in the application.
    `,
    Monitoring: `
      Database Insights shows what the database spends its time on, and which queries cause the
      load. Enhanced Monitoring adds metrics of the operating system.
    `,
    'Initial database name': `
      RDS creates a database with this name inside the instance. Leave it empty to create your
      databases yourself.
    `,
    'DB parameter group': `
      A list of settings for the engine, such as the number of connections. The default group cannot
      be changed. Create your own to set a value.
    `,
    'DB cluster parameter group': `
      A list of settings for the engine that apply to every instance of the cluster. The default
      group cannot be changed. Create your own to set a value.
    `,
    'Parameter groups': `
      A parameter group is a list of settings for the engine. Static parameters have an effect after
      a restart, dynamic ones at once.

      The default groups cannot be changed. Create a group of your own and give it to the database.
    `,
    'Option group': `
      Adds features of the engine that are not on by default, such as native backups for SQL Server.
    `,
    'Backup retention period': `
      The number of days that RDS keeps automated backups, up to 35. Within this time you can
      restore the database to any second. With 0 there are no automated backups.
    `,
    'Backup window': `
      The time of day, in UTC, when RDS takes the daily backup. Choose a quiet hour.
    `,
    'Backup tags': `
      Copies the tags of the database to its snapshots, so that they show up under the same
      application or owner.
    `,
    Encryption: `
      Encrypts the storage, the backups, the snapshots and the read replicas. It can be chosen only
      when the database is created. To encrypt an existing database, copy a snapshot with encryption
      and restore it.
    `,
    'Encryption key': `
      The AWS KMS key that encrypts the storage of the database. It cannot be changed later. The
      database stops when the key is disabled or deleted.
    `,
    'AWS KMS key': `
      The AWS KMS key that encrypts the data. With your own key you decide who may use it. The data
      cannot be read any more when the key is deleted.
    `,
    'Auto minor version upgrade': `
      RDS installs new minor versions by itself, during the maintenance window. It does not install
      major versions this way. Only when AWS no longer supports a major version, RDS upgrades the
      databases that still use it.
    `,
    'Maintenance window': `
      The time of the week, in UTC, when RDS may change the database, for example to install
      updates. Some of them restart it.
    `,
    'Retention period': `
      The number of days that performance data is kept. A longer period costs money.
    `,
    'Restore time': `
      The moment to restore to. RDS creates a new database with the data of that moment. The latest
      time that you can choose is usually about five minutes ago.
    `,
    'Active backups': `
      The automated backups of databases that exist. RDS takes one every day and keeps it for the
      retention period, together with the logs for a restore to any second.
    `,
    Recommendations: `
      Advice from RDS about your databases, such as an old engine version, missing backups or a
      parameter that slows them down. Apply it now, later or not at all.
    `,
    'Zero-ETL integrations': `
      Copies the data of an Aurora or RDS database to a data warehouse within seconds, without a
      pipeline of your own. You can then analyze it there without loading the database.
    `,
    'Reserved instances': `
      A reserved instance is not a database but a lower price. You commit to an instance class for
      one or three years, and matching databases in the Region cost less. A reservation cannot be
      canceled.
    `,
    'Capacity reservations': `
      Keeps room for DB instances of one engine and class in the Availability Zones that you choose,
      so that you can start them at any time. It is capacity and not a lower price: that is what a
      reserved instance gives. The reservation runs until its end date or until you cancel it.
    `,
  },
};
