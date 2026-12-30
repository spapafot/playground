# Amazon Data Firehose screen specs

Firehose streams of Amazon Data Firehose. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/firehose.md` records what is built and what is left out.

## Captures

The saved console pages are of 2026-12-29. They hold account values, so they are private: never copy a value from them. They show the list, the create page for Direct PUT and for a Kinesis data stream with Amazon S3 as the destination (also with every option turned on), the lists of sources and destinations, a stream with the demo data open and with both tabs, five edit pages and the delete dialog.

Built without a capture (from console conventions and the developer guide):

- Everything about an HTTP endpoint: its settings on the create page, on the Configuration tab and on the edit page, and its backup settings.
- The page "Edit backup settings", and the fields of a backup that is turned on.
- The fields below "Multi record deaggregation" and "Inline parsing for JSON" when they are enabled.
- The key fields of the server-side encryption and of "Use SSE-KMS".
- The page "Manage tags".
- The state while demo data is being sent.
- All error messages, and all success messages except the one after the demo data was stopped.

## Shared chrome

- **Name:** "Amazon Data Firehose" in the side navigation, the breadcrumbs and the browser title. Services menu category "Analytics".
- **Side navigation:** "Firehose streams". The console has links to the documentation below it, which are left out.
- **Dates:** "December 1, 2026 at 09:30 GMT+2".
- **Left out everywhere:** record format conversion, every source but Direct PUT and Kinesis Data Streams, every destination but Amazon S3 and an HTTP endpoint, access keys from AWS Secrets Manager, texts about prices.

## Playground routes

| Path                                         | Page                                       |
| -------------------------------------------- | ------------------------------------------ |
| `/firehose`                                  | Redirects to the list                      |
| `/firehose/streams`                          | Firehose streams                           |
| `/firehose/streams/create`                   | Create Firehose stream                     |
| `/firehose/streams/create?sourceStream=name` | The same with a Kinesis data stream chosen |
| `/firehose/streams/details/<name>/<tab>`     | One stream; no tab = Monitoring            |
| `<stream>/edit-transformation`               | Edit transform and convert records         |
| `<stream>/edit-destination`                  | Edit destination settings                  |
| `<stream>/edit-backup`                       | Edit backup settings                       |
| `<stream>/edit-encryption`                   | Edit server-side encryption                |
| `<stream>/edit-error-logging`                | Edit Amazon CloudWatch error logging       |
| `<stream>/edit-service-access`               | Edit service access                        |
| `<stream>/manage-tags`                       | Manage tags                                |

`<stream>` is `/firehose/streams/details/<name>`. Tabs: `monitoring`, `configuration`.

## Firehose streams

- **Table:** "Firehose streams (n)" with "Info", "You can create a Firehose stream to set up a source, destination, and optional transformation for your streaming data delivery." "Delete", "Create Firehose stream". Search "Find Firehose streams". One stream is chosen with a radio button.
- **Columns:** Name, Status, Creation time, Source ("Direct PUT", "Amazon Kinesis Data Streams"), Data transformation ("Enabled", "Not enabled"), Destination type, Destination URL (the bucket as a link, or the URL of the endpoint).
- **Different from the console:** a refresh button.
- The list reads itself again while a stream is being created or deleted.

## Create Firehose stream

The console's "How it works" with its picture is left out.

- **Choose source and destination:** "Specify the source and the destination for your Firehose stream. You cannot change the source and destination of your Firehose stream once it has been created." Source with "Info": "Amazon Kinesis Data Streams", "Direct PUT". Destination with "Info": "Amazon S3", "HTTP Endpoint". Each with the description of the console. The rest of the form appears once both are chosen.
- **Source settings** (Kinesis only): "Kinesis data stream", placeholder "Choose a data stream or enter a data stream ARN", "Create", "Format: arn:aws:kinesis:[Region]:[AccountId]:stream/[StreamName]". The field offers the streams itself, so "Browse" is left out.
- **Firehose stream name:** filled in with "PUT-S3-" or "KDS-S3-" and five letters ("PUT-HTP-" and "KDS-HTP-" for an HTTP endpoint, convention). It follows the source and the destination until the user changes it.
- **Transform and convert records - optional:**
  - "Transform source records with AWS Lambda", "Turn on data transformation": "AWS Lambda function", "Create function", "Buffer size" (MB, 1; "Minimum: 0.2 MB, maximum: 3 MB."), "Buffer interval" (seconds, 60; "Minimum: 0 seconds, maximum: 900 seconds."). There is no separate field for the version or alias: the ARN can end in one, and the field says so.
  - "Decompress source records from Amazon CloudWatch Logs", "Turn on decompression"; "Extract message fields only from log events", "Turn on message extraction". A note says that the stream then takes records from CloudWatch Logs only. Left out for an HTTP endpoint, because the emulator does not decompress the records for it.
- **Destination settings** for Amazon S3: see "Fields of a delivery to Amazon S3".
- **Destination settings** for an HTTP endpoint (convention): "HTTP endpoint name - optional", "HTTP endpoint URL", "Access key - optional", "Content encoding" ("Not enabled", "GZIP"), "Retry duration" (300), "Parameters - optional" with "Add parameter", then the buffer hints (1 to 64 MiB, 5; 0 to 900 seconds, 300). A note says which addresses the emulator reaches.
- **Backup settings:** "Source record backup in Amazon S3", "Not enabled" or "Enabled". For an HTTP endpoint "Failed data only" or "All data", which always need a bucket. The interval of a backup is at least 60 seconds.
- **Advanced settings** (closed at first) with the summary "Server-side encryption not enabled; error logging enabled; IAM role `<name>`; no tags.":
  - "Server-side encryption", "Enable server-side encryption for source records in Firehose stream". For a Kinesis source the text of the console that it is not possible.
  - "Amazon CloudWatch error logging", "Not enabled" or "Enabled", with a note that the emulator writes no error logs.
  - "Service access": the role field that all services of Playground share, with a new role "KinesisFirehoseServiceRole-`<first 13 characters of the name>`-us-east-1-`<number>`" or an existing one. A new role gets the permissions for this stream.
  - "Tags".
- "Cancel", "Create Firehose stream". An error in a closed part opens it, and it stays open while the user corrects the error.

### Fields of a delivery to Amazon S3

- "S3 bucket" with "Browse", "Create", "Format: s3://bucket".
- "New line delimiter", "Dynamic partitioning" with "Info", each "Not enabled" or "Enabled". On the edit page dynamic partitioning can't be changed, and the page says why.
- With dynamic partitioning: "Multi record deaggregation" (then "Multi record deaggregation type" "JSON" or "Delimited" and "Delimiter", convention; `\n`, `\r` and `\t` stand for a new line, a carriage return and a tab, and `\\` for a backslash), "Inline parsing for JSON" (then "Dynamic partitioning keys" with "Key name" and "JQ expression", "Add dynamic partitioning key" and "Apply dynamic partitioning keys", which adds a folder to the prefix for each key that has none yet), "Retry duration" (300 seconds).
- "S3 bucket prefix - optional" ("S3 bucket prefix" with partitioning, where it is needed), "S3 bucket error output prefix - optional", "S3 bucket and S3 error output prefix time zone" with "Info". With partitioning Playground leaves out "optional" at the error output prefix too, which the console shows: the bucket prefix then always has an expression, and Firehose refuses the stream without an error output prefix.
- "Buffer hints, compression, file extension and encryption" (closed at first): "Buffer size" (5 MiB, from 1 to 128; with partitioning 128, from 64), "Buffer interval" (300 seconds, from 0 to 900; with partitioning from 60), "Compression for data records" ("Not enabled", "GZIP", "Snappy", "Zip", "Hadoop-Compatible Snappy"), "File extension format - optional", "Encryption for data records" ("Use the encryption setting of the S3 bucket", "Use SSE-KMS").
- The form refuses a prefix with a key that nobody makes: Firehose takes it, but then every record fails.
- A query for the partition keys that another tool wrote and that is no plain list of keys is shown as it is, in one field.

## One Firehose stream

- **H1:** the name with "Info", "Delete Firehose stream". The console's warning that error logging is not enabled is left out, because the emulator writes no error logs.
- **Firehose stream details:** Status, Source, Destination, ARN with a copy button, Data transformation, Dynamic partitioning, Creation time. The source links to the Kinesis data stream.
- **Test with demo data** (closed at first) with "Info": a sample record, "Step 1" with "Start sending demo data", "Step 2" with "Stop sending demo data". The page sends ten records a second and counts them. It stops when the user leaves the page, and says "You have stopped sending demo data to your Firehose stream `<name>`." Left out for a Kinesis source, and off for a stream with decompression, because the emulator refuses other records than those of CloudWatch Logs.
- **Monitoring:** "Firehose stream metrics" with "Info" and the time ranges from 1 hour to 1 week, 3 hours by default, three graphs per row: "Incoming bytes", "Incoming records" (both per second), "Delivery to Amazon S3 success", "Delivery to Amazon S3 data freshness (Maximum)", "Records delivered to Amazon S3 (Sum)", "Bytes delivered to Amazon S3 (Sum)". "Incoming put requests", "Throttled records (Count)" and the lines for the limits are left out, because the emulator has no such metric. For a Kinesis source the incoming records are left out, and for an HTTP endpoint the delivery.
- **Configuration:** Transform and convert records, Destination settings, Backup settings, Server-side encryption (SSE), Destination error logs, Service access, each with "Edit", and Tags (n) with "Manage tags" (the table that all services share). "Convert record format" is left out. "Edit" is off until the stream is active.
- **Backup settings:** the console turns "Edit" off while there is no transformation. The emulator takes a backup without one, so Playground leaves it on.
- A stream that another tool made with another destination has the details, the tags and the server-side encryption. For the rest the page says that Playground has no settings for this destination.

## Edit pages

Each page has its title, one container, "Cancel" and "Save changes". After a save the Configuration tab opens with a message. A value that was changed elsewhere meanwhile is not overwritten: the page shows the new one and asks to save again. Everything that the user leaves alone stays as another tool stored it, also what the page can't show: the retries of a Lambda function, an own delimiter between the records, a value outside the limits of the form.

Firehose has one switch for all processors (the function, the decompression, the partition keys, the delimiters). While it is off, the pages show them as not enabled. Turning on one of them then removes the others that are stored, because they would start to run too.

| Title                                | Fields                                                                                                                                                                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit transform and convert records   | As on the create page                                                                                                                                                                                                                                                |
| Edit destination settings            | As on the create page, without the choice of partitioning. The access key of an endpoint is never shown. When the URL or the name changes, it has to be entered again. When the endpoint takes the key from a secret, the page names the secret and the field is off |
| Edit backup settings                 | As on the create page. A backup of a delivery to Amazon S3 can't be turned off again                                                                                                                                                                                 |
| Edit server-side encryption          | "Enable server-side encryption for source records in Firehose stream", then "Use AWS owned key" or "Use customer managed key" (convention)                                                                                                                           |
| Edit Amazon CloudWatch error logging | "Not enabled", "Enabled"                                                                                                                                                                                                                                             |
| Edit service access                  | A new or an existing role. For a stream that reads from Kinesis the page says that the role for the source stays. When the backup or the Lambda function has another role, the page names it, because the new role replaces it too                                   |
| Manage tags                          | Tags                                                                                                                                                                                                                                                                 |

**Permissions of the roles:** for a role that Playground made, each save writes one inline policy "PlaygroundFirehose-`<stream>`-`<hash of the name>`" with what the stream needs: its buckets, its function, its source, and the keys of the account that encrypt the objects or the source. After a change of the role the old one loses this policy, or keeps only the right to read the source. When the stream is deleted, all of its roles lose it. Other roles and policies are never touched. The hash is there because Firehose tells "orders" from "Orders", but IAM ignores the case of a policy name.

"Cancel" is a link, as on the other forms of Playground. The console has a button.

## Delete

"Delete `<name>`?", "Deleting a Firehose stream makes it unavailable to all producers and consumers.", "To confirm deletion, type the Firehose stream name in the field and then choose Delete." Records that wait in the buffer are lost.

## Emulator behaviour

- A stream is `CREATING` for about 3 seconds, and `DELETING` for about 3 seconds. Until it is active, `UpdateDestination` and `DeleteDeliveryStream` answer `ResourceInUseException`.
- `UpdateDestination` needs the version and the ID of the destination, and keeps the members that a request leaves out. An empty text clears a prefix and the file extension. `ProcessingConfiguration` and `EndpointConfiguration` are replaced as a whole. An endpoint without its access key loses the key, and no operation tells the key.
- An unknown time zone becomes UTC.
- A prefix with expressions needs an error output prefix with `!{firehose:error-output-type}`.
- With dynamic partitioning the buffer has at least 64 MB and 60 seconds. It can't be turned on or off later.
- `CloudWatchLoggingOptions` are replaced as a whole too. The names of the log group and the log stream stay only when they are sent along, also with `Enabled: false`.
- A backup of a delivery to S3 can't be turned off. Its buffer interval is 60 to 900 seconds, also for an HTTP endpoint. The backup of an HTTP endpoint can change between failed and all data.
- The buffer of an HTTP endpoint has at most 64 MB.
- Records that wait in the buffer are delivered with the settings of the moment when they go out.
- Records that still wait when the stream is deleted are not delivered.
- Even with an interval of 0 the records go out after about a second.
- The new line delimiter comes between the records of an object, not after the last one.
- JQ takes some keys only in quotation marks: one with a hyphen, one with a digit in front and the keywords `as`, `def`, `foreach` and `reduce`. Playground writes every key in quotation marks. A wrong JQ expression is not refused, and neither is a prefix with a key that the query does not make. The records go to `metadata-extraction-failed/`.
- Spaces around a key in a prefix are left out for `partitionKeyFromQuery`. With `partitionKeyFromLambda` such a key is never found, also when the function returns it with the space, so the form refuses it.
- `CloudWatchLogProcessing` without `Decompression` makes Firehose refuse every record that does not come from CloudWatch Logs, whatever its parameter says. Turning the decompression off removes both.
- `MetadataExtraction` and `RecordDeAggregation` do no harm to a stream without dynamic partitioning.
- Records that a function returns as `ProcessingFailed` go to `processing-failed/`, and what an endpoint refused to `http-endpoint-failed/`, both below the error output prefix.
- The delimiter of the deaggregation is sent as base64. Another text is kept, but then the records are not separated.
- A function can be stored by its name instead of its ARN.
- The emulator encrypts and delivers without the KMS permissions that AWS asks of the role.
- When the function does not exist, or when the role may not write to the bucket, the records are lost: no object, not even in the backup, no metric and no log. The same happens when the version or the alias in the ARN does not exist. The function field warns about both.
- Firehose runs the function also when the role may not invoke it.
- Of two parameters with the same key, an HTTP endpoint gets only the last. The form takes each key once.
- A prefix can take a key from a Lambda function while there is none, and then every record fails. The form refuses such a prefix, and the function can't be turned off while the prefix needs one of its keys. The API checks both once more against the stored settings, because the prefix and the function are on two pages.
- Decompression works only with the records of a subscription filter of CloudWatch Logs. Other records are refused with `InvalidSourceException`. An HTTP endpoint gets the records still compressed.
- The time zone counts for the date in the names of the objects too. A compression adds its file extension, for example `.gz`.
- A stream that reads from Kinesis refuses `PutRecord` and server-side encryption.
- Server-side encryption takes about 3 seconds to turn on or off, and the stream stays active. A key that is disabled is refused.
- An endpoint has to be `https`. The emulator reaches its own addresses only, for example the URL of a Lambda function.
- Error logging is kept as a setting. No log group is made and nothing is written.
- Metrics that exist: `IncomingBytes`, `IncomingRecords`, `DeliveryToS3.Bytes`, `.Records`, `.Success` and `.DataFreshness`. A stream that reads from Kinesis has no `Incoming*`, and one with an HTTP endpoint no `DeliveryToS3.*`.
