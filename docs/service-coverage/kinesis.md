# Kinesis

Playground covers the data streams of Kinesis: the list, the page that creates one, and the page of a stream with its consumers, graphs, settings, data viewer and sharing policy. Each setting has its own edit page.

Column values are explained in the [coverage index](../service-coverage.md).

| Console area                                             | Kind    | Playground   | Emulator | Notes                                                                                                              |
| -------------------------------------------------------- | ------- | ------------ | -------- | ------------------------------------------------------------------------------------------------------------------ |
| Data streams                                             | Nav     | Built        | Works    | -                                                                                                                  |
| Dashboard                                                | Nav     | Out of scope | -        | Numbers of the list and links to the documentation                                                                 |
| Settings                                                 | Nav     | Out of scope | -        | The billing mode of on-demand streams                                                                              |
| Queues                                                   | Nav     | Out of scope | -        | -                                                                                                                  |
| S3 Delivery                                              | Nav     | Out of scope | -        | -                                                                                                                  |
| Streaming tables                                         | Nav     | Out of scope | -        | -                                                                                                                  |
| Data streams list                                        | Page    | Built        | Works    | With search. One stream is chosen at a time                                                                        |
| List - Edit actions                                      | Action  | Built        | Works    | Lead to the edit pages. Off until the stream is active                                                             |
| List - Create a Firehose stream                          | Action  | Built        | Works    | Opens the create page of Amazon Data Firehose with this stream as the source                                       |
| List - Delete                                            | Action  | Built        | Works    | Also deletes the consumers of the stream                                                                           |
| Create data stream                                       | Page    | Built        | Works    | -                                                                                                                  |
| Create - Capacity mode                                   | Setting | Built        | Partial  | An on-demand stream has 4 shards and does not scale                                                                |
| Create - Provisioned shards                              | Setting | Built        | Works    | With the shard estimator and the quota of the account                                                              |
| Create - Warm throughput                                 | Setting | Out of scope | -        | -                                                                                                                  |
| Create - Record distribution strategy                    | Setting | Built        | Works    | For on-demand streams                                                                                              |
| Create - Maximum record size                             | Setting | Built        | Works    | Larger records are refused                                                                                         |
| Create - Tags                                            | Setting | Built        | Works    | -                                                                                                                  |
| Data stream details                                      | Page    | Built        | Works    | The summary with the ARN, and Delete                                                                               |
| Applications                                             | Tab     | Out of scope | -        | Only links to the client libraries of AWS                                                                          |
| Consumers                                                | Tab     | Built        | Works    | Consumers with enhanced fan-out                                                                                    |
| Consumers - Configure enhanced fan-out                   | Action  | Built        | Works    | Registers a consumer; the console leads to the documentation                                                       |
| Consumers - Deregister consumer                          | Action  | Built        | Works    | -                                                                                                                  |
| Consumers - Copy ARN                                     | Action  | Built        | Works    | -                                                                                                                  |
| Consumers - Sharing policy                               | Action  | Built        | Works    | In a JSON editor                                                                                                   |
| Consumers - Queues, Data Analytics and EventBridge Pipes | Page    | Out of scope | -        | -                                                                                                                  |
| Monitoring                                               | Tab     | Built        | Partial  | The emulator writes no latency, so those graphs are left out                                                       |
| Configuration                                            | Tab     | Built        | Works    | -                                                                                                                  |
| Configuration - Capacity mode                            | Setting | Built        | Partial  | A stream that is switched to on-demand keeps its shards and does not scale                                         |
| Configuration - Provisioned shards                       | Setting | Built        | Works    | Up to double and down to half of the open shards at a time, as in AWS                                              |
| Configuration - Warm throughput                          | Setting | Out of scope | -        | -                                                                                                                  |
| Configuration - Record distribution strategy             | Setting | Built        | Works    | For on-demand streams                                                                                              |
| Configuration - Maximum record size                      | Setting | Built        | Works    | -                                                                                                                  |
| Configuration - Tags                                     | Setting | Built        | Works    | -                                                                                                                  |
| Configuration - Encryption                               | Setting | Built        | Works    | With the AWS managed key or a key of the account. A disabled key is accepted, and then every new record is refused |
| Configuration - Data retention                           | Setting | Built        | Partial  | A shard also keeps no more than its last 10,000 records or 16 MiB                                                  |
| Configuration - Enhanced (shard-level) metrics           | Setting | Built        | Partial  | The emulator does not write the two metrics about exceeded throughput                                              |
| Data viewer                                              | Tab     | Built        | Works    | With every starting position. Goes on after the last record, also when the iterator has expired                    |
| Data viewer - Record data                                | Action  | Built        | Works    | As raw data or JSON; bytes that are no text as base64                                                              |
| Data stream sharing                                      | Tab     | Built        | Works    | -                                                                                                                  |
| Data stream sharing - Create, edit and delete policy     | Action  | Built        | Works    | In a JSON editor                                                                                                   |
| Data stream sharing - Visual editor                      | Setting | Out of scope | -        | The JSON editor covers every policy                                                                                |
