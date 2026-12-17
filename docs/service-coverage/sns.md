# SNS

Playground covers topics (create, edit, publish, tags, delete) and subscriptions (create, edit, filter and redrive policies, delete).

Column values are explained in the [coverage index](../service-coverage.md).

| Console area                                  | Kind    | Playground | Emulator   | Notes                                                                                                                              |
| --------------------------------------------- | ------- | ---------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                                     | Nav     | Missing    | -          | -                                                                                                                                  |
| Topics                                        | Nav     | Built      | Works      | Active on topic pages                                                                                                              |
| Subscriptions                                 | Nav     | Built      | Works      | Active on subscription pages                                                                                                       |
| Mobile > Push notifications                   | Nav     | Missing    | Unverified | The emulator has no real push providers                                                                                            |
| Mobile > Text messaging (SMS)                 | Nav     | Missing    | Unverified | SMS and sandbox ops are not stubs. No real SMS delivery                                                                            |
| Topics list                                   | Page    | Built      | Works      | Name, Type, ARN. Refresh button added (the console has none)                                                                       |
| Edit / Delete / Publish message (list)        | Action  | Built      | Works      | Delete needs typed "delete me"                                                                                                     |
| Create topic: Details                         | Setting | Built      | Works      | Standard and FIFO, high throughput, deduplication, maximum message size                                                            |
| Create topic: Encryption                      | Setting | Partial    | Works      | KMS key is a plain input, not the console's "AWS KMS key" Select                                                                   |
| Create topic: Access policy                   | Setting | Built      | Works      | Basic (three options per Select) and Advanced JSON                                                                                 |
| Create topic: Delivery policy (HTTP/S)        | Setting | Built      | Works      | Standard topics only                                                                                                               |
| Create topic: Archive policy (FIFO)           | Setting | Missing    | Unverified | -                                                                                                                                  |
| Create topic: Message delivery status logging | Setting | Missing    | Unverified | -                                                                                                                                  |
| Create topic: Tags                            | Setting | Built      | Works      | Up to 50 tags                                                                                                                      |
| Create topic: Active tracing                  | Setting | Built      | Works      | TracingConfig Active or PassThrough                                                                                                |
| Topic details container                       | Page    | Built      | Works      | Adds content-based deduplication for FIFO                                                                                          |
| Edit topic                                    | Action  | Built      | Works      | Type and name are read-only                                                                                                        |
| Delete topic                                  | Action  | Built      | Works      | Also removes the topic's subscriptions                                                                                             |
| Publish message                               | Action  | Built      | Works      | Identical or custom payload, attributes, FIFO group and deduplication IDs. No TTL                                                  |
| Topic: Subscriptions                          | Tab     | Built      | Works      | Pending subscriptions have no ARN or link                                                                                          |
| Topic: Access policy                          | Tab     | Built      | Works      | Read-only, with a copy button added                                                                                                |
| Topic: Delivery policy (HTTP/S)               | Tab     | Built      | Works      | -                                                                                                                                  |
| Topic: Delivery status logging                | Tab     | Missing    | Unverified | -                                                                                                                                  |
| Topic: Encryption                             | Tab     | Built      | Works      | -                                                                                                                                  |
| Topic: Tags                                   | Tab     | Built      | Works      | Manage tags modal                                                                                                                  |
| Topic: Integrations                           | Tab     | Missing    | Unverified | -                                                                                                                                  |
| Subscriptions list                            | Page    | Built      | Works      | ID, Endpoint, Status, Protocol, Topic                                                                                              |
| Create subscription                           | Action  | Built      | Partial    | 9 protocols. SQS and Lambda confirm at once. Email and HTTP/S stay pending                                                         |
| Endpoint field                                | Setting | Built      | Works      | Queue and Lambda function pickers; other endpoints are typed. Can add the queue or function policy the emulator needs for delivery |
| Subscription filter policy                    | Setting | Built      | Works      | Message attributes or body scope                                                                                                   |
| Redrive policy (dead-letter queue)            | Setting | Built      | Partial    | Queue Select. The emulator cannot remove a policy once set                                                                         |
| Raw message delivery                          | Setting | Built      | Works      | SQS, HTTP/S and Firehose. The emulator rejects it for Lambda                                                                       |
| Request confirmation / Confirm subscription   | Action  | Partial    | Unverified | Buttons only show a "Not supported by Playground yet" flash                                                                        |
| Edit subscription                             | Action  | Built      | Works      | Topic, protocol and endpoint are read-only                                                                                         |
| Delete subscription                           | Action  | Built      | Works      | Disabled for pending subscriptions (the emulator refuses)                                                                          |
| Subscription details                          | Page    | Built      | Works      | ARN, endpoint, topic, principal, status, protocol, raw delivery                                                                    |
| Subscription: filter policy                   | Tab     | Built      | Works      | Read-only JSON with Edit                                                                                                           |
| Subscription: redrive policy                  | Tab     | Built      | Works      | Shows the dead-letter queue ARN                                                                                                    |
