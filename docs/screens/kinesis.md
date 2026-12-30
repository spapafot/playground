# Kinesis screen specs

Data streams of Amazon Kinesis. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/kinesis.md` records what is built and what is left out.

## Captures

The saved console pages are of 2026-12-29. They hold account values, so they are private: never copy a value from them. They show the list with its menu, the create page in both capacity modes with the shard estimator, all tabs of a stream, the data viewer with records and with one record open, the seven edit pages and the delete dialog.

Built without a capture (from console conventions):

- The dialogs "Configure enhanced fan-out", "Deregister consumer" and "Delete policy", and the consumers table with rows.
- The page for a data stream sharing policy, and the tab with a policy.
- The page "Edit record distribution strategy".
- The fields of the starting positions "At sequence number", "After sequence number" and "At timestamp", and the message when there is nothing more to read.
- The key field on "Edit encryption", the field of the custom retention period, and the chosen metrics on "Edit enhanced (shard-level) metrics".
- The graphs below the first six on the Monitoring tab.
- All success and error messages.

## Shared chrome

- **Name:** "Amazon Kinesis" in the side navigation and the breadcrumbs, "Kinesis" in the browser title. Services menu category "Analytics".
- **Side navigation:** "Data streams".
- **Dates:** "December 1, 2026 at 09:30 GMT+2", in the data viewer with seconds.
- **Left out everywhere:** Dashboard, Settings, Queues, S3 Delivery, Streaming tables, warm throughput, notices about prices and new features.

## Playground routes

| Path                                              | Page                                      |
| ------------------------------------------------- | ----------------------------------------- |
| `/kinesis`                                        | Redirects to the list                     |
| `/kinesis/data-streams`                           | Data streams                              |
| `/kinesis/data-streams/create`                    | Create data stream                        |
| `/kinesis/data-streams/details/<name>/<tab>`      | One stream; no tab = the first            |
| `<stream>/edit-capacity-mode`                     | Edit capacity mode                        |
| `<stream>/edit-provisioned-shards`                | Edit provisioned shards                   |
| `<stream>/edit-record-distribution-strategy`      | Edit record distribution strategy         |
| `<stream>/edit-maximum-record-size`               | Edit maximum record size                  |
| `<stream>/edit-encryption`                        | Edit encryption                           |
| `<stream>/edit-data-retention-period`             | Edit data retention period                |
| `<stream>/edit-enhanced-metrics`                  | Edit enhanced (shard-level) metrics       |
| `<stream>/manage-tags`                            | Manage tags                               |
| `<stream>/sharing-policy`                         | Create or edit data stream sharing policy |
| `<stream>/consumers/<name>:<time>/sharing-policy` | The same for a consumer                   |

`<stream>` is `/kinesis/data-streams/details/<name>`. The segment `details` keeps a stream called "create" apart from the create page.

Tabs: `consumers`, `monitoring`, `configuration`, `data-viewer`, `sharing`.

## Data streams

- **Table:** "Data streams (n)" with "Info", "A data stream is an ordered sequence of data records meant to be written to and read from in real time. Data records are distributed into shards." Actions, "Create data stream". Search "Find data streams".
- **Columns:** Name, Status, Capacity mode, Maximum record size ("1024 KiB"), Record distribution strategy ("User set", "Auto", "-" for a provisioned stream), Provisioned shards ("-" for an on-demand stream), Sharing policy ("Yes", "No"), Data retention period ("1 day"), Encryption ("Enabled", "Disabled"), Consumers with enhanced fan-out.
- **Actions:** Edit capacity mode, Edit maximum record size, Edit record distribution strategy (on-demand only), Edit data retention period, Create sharing policy ("Edit sharing policy" when there is one, convention), Create a Firehose stream, Delete. The edit actions are off until the stream is active.
- **Different from the console:** a refresh button, and one stream is chosen at a time with a radio button. The console has checkboxes, but all of its actions are for one stream.
- The list reads itself again while a stream is being created, updated or deleted.

## Create data stream

- **Data stream configuration:** "Data stream name", placeholder "Enter name", "Acceptable characters are uppercase and lowercase letters, numbers, underscores, hyphens and periods."
- **Data stream capacity** with "Info": tiles "On-demand" and "Provisioned" with the console's texts, less the sentence about warm throughput. With "On-demand" a note says that the emulator does not scale the stream and that a new one has 4 shards.
- **Provisioned shards:** number with "Shard estimator" and "Minimum: 1, Maximum available: `<n>`, Account quota limit: `<n>`." from the quota of the emulator, without the link for a higher quota and the texts about prices. "Total data stream capacity" with "Write capacity" ("1 MiB/second and 1,000 records/second" per shard) and "Read capacity" ("2 MiB/second" per shard), both under "Maximum".
- **Shard estimator** (dialog): "Maximum number of records written per second", "Average record size (in KiB)" (1 to 1024), "Total record size", "Total number of consumers", "Number of provisioned shards required for your data stream (estimated)", "Use this shard count". The estimate is the largest of the written size / 1 MiB, the records / 1000 and the read size / 2 MiB.
- **Record distribution strategy** (on-demand only) with "Info": tiles "User set" and "Auto".
- **Maximum record size** with "Info": KiB, "Value must be between 1024-10240", and the console's warning about downstream applications.
- **Data stream settings:** the table with Setting, Value and "Editable after creation".
- **Tags - optional** with "Info", "Cancel", "Create data stream".

## One data stream

- **H1:** the name with "Info", "Delete".
- **Data stream summary:** Status, Capacity mode, Data retention period, Maximum record size, ARN with a copy button, Creation time.
- **Edit buttons** are off while the stream is not active, because Kinesis changes one setting at a time. The page reads the stream again every second until it is active.
- **Consumers:** "Consumers using enhanced fan-out (n)" with "Info", "Consumers with enhanced fan-out receive their own 2 MiB/second of read throughput per shard." Refresh, "Copy ARN", "Deregister consumer", "Create sharing policy" ("Edit sharing policy", convention), "Configure enhanced fan-out", which opens a dialog with the consumer name and "Register consumer" (the console leads to the documentation instead). Columns Consumer name, Registration status, Sharing policy, Registration date. The console has this table under an inner navigation with "Queues", "Data Analytics" and "EventBridge Pipes", which are left out.
- **Monitoring:** "Stream metrics" with "Info" and the time ranges from 1 hour to 1 week, 3 hours by default, two graphs per row. The graphs of the latency are left out, because the emulator has no such metric. So are the lines for the limits: next to them, the numbers of a local stream are too small to see.
- **Configuration:** Data stream capacity ("Edit capacity mode", "Edit provisioned shards"), Record distribution strategy (on-demand only, convention), Maximum record size, Tags (n) ("Manage tags"; the table that all services share, so without "optional" and "Info"), Encryption, Data retention ("24 hours (1 day)"), Enhanced (shard-level) metrics.
- **Data stream sharing:** "Resource based policy" with "Info", "You can attach only one data stream sharing policy to a data stream.", "Create policy"; "No policies", "No policies associated with the data stream." With a policy: its JSON, "Edit policy" and "Delete policy" (convention).
- The tab "Applications" is left out: it only has links to the libraries of AWS.

## Data viewer

- **Shard** ("Choose a shard"), **Starting position** with "Info": Latest, Trim horizon, At sequence number, After sequence number, At timestamp. "Get records". The starting position is off until a shard is chosen.
- A closed shard has "Closed" below its ID in the list (convention). Its records stay readable until they expire.
- **Records (n):** "Next records", "Shard: `<id>`", "Starting position: `<name>`", search "Find records". Columns Partition key, Data, Approximate arrival timestamp, Sequence number.
- "Get records" starts anew and "Next records" adds what came after the last read, up to 100 records at a time. When there is nothing new, the page says "No new records at `<time>`." At the end of a closed shard it says that this is the end, and "Next records" is off.
- **Record data** (dialog): Sequence number and Shard ID with the labels beside the values, "Raw data" and "JSON", "Copy", "Close".
- An iterator ends after 5 minutes. "Next records" then goes on after the last record that was read, or, when "Latest" has brought no record yet, at the time of the first read.
- The records stay while another tab of the stream is open.
- **Bytes that are no text** are shown as base64, and the dialog says so. "JSON" is off when the data is not JSON.

## Edit pages

Each page has its title, one container, "Cancel" and "Save changes". After a save the Configuration tab opens with a message. A value that was changed elsewhere meanwhile is not overwritten: the page shows the new one and asks to save again.

| Title                                            | Fields                                                                                                                                                                                  |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit capacity mode of `<name>`                   | The two tiles; "You can update provisioned shards after updating capacity mode." With "On-demand" a note says that the emulator does not scale the stream and how many shards it keeps. |
| Edit provisioned shards for `<name>`             | Provisioned shards with "Shard estimator"; "Maximum available" is double the number of now; total capacity. The console writes "Totol data stream capacity" here, Playground "Total"    |
| Edit record distribution strategy for `<name>`   | The two tiles                                                                                                                                                                           |
| Edit maximum record size for `<name>`            | KiB from 1024 to 10240, with the warning                                                                                                                                                |
| Edit encryption for `<name>`                     | "Enable server-side encryption", then "Use AWS managed CMK" or "Use customer-managed CMK" with a key of the account (convention)                                                        |
| Edit data retention period for `<name>`          | 1, 7, 30, 90, 180, 365 days, "Custom retention period (in days or hours)"                                                                                                               |
| Edit enhanced (shard-level) metrics for `<name>` | "Choose one or more metrics". A metric that the emulator does not write says so in the list                                                                                             |
| Manage tags for `<name>`                         | Tags                                                                                                                                                                                    |

"Cancel" is a link, as on the other forms of Playground. The console has a button.

## Data stream sharing policy

"Create data stream sharing policy" or "Edit data stream sharing policy": a JSON editor that starts with a policy that lets the account read the stream. The console has a visual editor too, which is left out.

## Delete

"Delete stream `<name>`?", "Deleting a data stream makes it unavailable to all producers and consumers.", type _delete_. When the stream has consumers with enhanced fan-out, the dialog says that they are deleted too.

## Emulator behaviour

- A stream changes its state in less than a second.
- A new on-demand stream has 4 shards. A provisioned stream that is switched to on-demand keeps the shards that it has. Neither scales, not even when writes are throttled, and `UpdateShardCount` is refused in this mode.
- A shard refuses what is over its capacity of 1 MiB or 1,000 records per second with `ProvisionedThroughputExceededException`, and so it does with more than five reads per second.
- A shard keeps its last 10,000 records, or 16 MiB. Records older than the retention period are left out when a shard is read.
- The quota is 1000 shards. `UpdateShardCount` goes up to double and down to half of the open shards.
- `DescribeStreamSummary` leaves out `RecordDistributionStrategy` for a provisioned stream. After a switch to on-demand it is `USER_PARTITION_KEY`.
- With the strategy `AUTO`, records with the same partition key go to the shards in turn.
- `MaxRecordSizeInKiB` counts: a larger record is refused.
- `GetResourcePolicy` answers `{}` without a policy. A policy counts: a user without own permissions may do what it allows. It has to name the ARN of the stream as its resource.
- `StartStreamEncryption` accepts a key that is disabled. Kinesis then refuses every new record with `KMSDisabledException`.
- `DescribeStreamConsumer` answers `ResourceNotFoundException` right after `DeregisterStreamConsumer`.
- At most 5 consumers can be `CREATING` at the same time.
- Metrics that exist: `GetRecords.Bytes`, `.IteratorAgeMilliseconds`, `.Records`, `.Success`, `IncomingBytes`, `IncomingRecords`, `OutgoingBytes`, `OutgoingRecords`, `PutRecord.Bytes`, `.Success`, `PutRecords.Bytes`, `.Success`, `.TotalRecords`, `.SuccessfulRecords`, `.FailedRecords` and `.ThrottledRecords`. No latency and no exceeded throughput. The shard-level metrics have the dimension `ShardId`.
- `UpdateStreamWarmThroughput` is refused without a setting of the account.
