# SNS

This file is the SNS part of the service coverage. Read this file when working on SNS. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when SNS changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Playground covers topics: create and edit with every captured section except archive policy and delivery status logging, plus publish, tags and delete. It also covers subscriptions: create and edit with filter and redrive policies, a detail page and delete. Not built: the Dashboard, the Mobile section, delivery status logging and subscription confirmation.

| Console area                                  | Kind    | Playground | Emulator | Notes                                                                                               |
| --------------------------------------------- | ------- | ---------- | -------- | --------------------------------------------------------------------------------------------------- |
| Dashboard                                     | Nav     | Missing    | -        | Spec: left out                                                                                      |
| Topics                                        | Nav     | Built      | Works    | Active on topic pages                                                                               |
| Subscriptions                                 | Nav     | Built      | Works    | Active on subscription pages                                                                        |
| Mobile > Push notifications                   | Nav     | Missing    | Probe    | Platform application ops are not stubs (1.1a 42/42). No real push providers                         |
| Mobile > Text messaging (SMS)                 | Nav     | Missing    | Probe    | SMS and sandbox ops are not stubs. No real SMS delivery                                             |
| Topics list                                   | Page    | Built      | Works    | Name, Type, ARN. Refresh button added (the console has none)                                        |
| Edit / Delete / Publish message (list)        | Action  | Built      | Works    | Delete needs typed "delete me"                                                                      |
| Create topic: Details                         | Setting | Built      | Works    | Standard and FIFO, high throughput, deduplication, maximum message size                             |
| Create topic: Encryption                      | Setting | Partial    | Works    | KMS key is a plain input, not the console's "AWS KMS key" Select                                    |
| Create topic: Access policy                   | Setting | Built      | Works    | Basic (three options per Select) and Advanced JSON                                                  |
| Create topic: Delivery policy (HTTP/S)        | Setting | Built      | Works    | Standard topics only                                                                                |
| Create topic: Archive policy (FIFO)           | Setting | Missing    | Probe    | Left out                                                                                            |
| Create topic: Message delivery status logging | Setting | Missing    | Probe    | Left out                                                                                            |
| Create topic: Tags                            | Setting | Built      | Works    | Up to 50 tags                                                                                       |
| Create topic: Active tracing                  | Setting | Built      | Works    | TracingConfig Active or PassThrough                                                                 |
| Topic details container                       | Page    | Built      | Works    | Adds content-based deduplication for FIFO                                                           |
| Edit topic                                    | Action  | Built      | Works    | Built without a capture. Type and name are read-only                                                |
| Delete topic                                  | Action  | Built      | Works    | Built without a capture. Also removes the topic's subscriptions                                     |
| Publish message                               | Action  | Built      | Works    | Identical or custom payload, attributes, FIFO group and deduplication IDs. No TTL                   |
| Topic: Subscriptions                          | Tab     | Built      | Works    | Pending subscriptions have no ARN or link                                                           |
| Topic: Access policy                          | Tab     | Built      | Works    | Read-only, with a copy button added                                                                 |
| Topic: Delivery policy (HTTP/S)               | Tab     | Built      | Works    | Built without a capture                                                                             |
| Topic: Delivery status logging                | Tab     | Missing    | Probe    | Left out. CloudWatch Logs is now built                                                              |
| Topic: Encryption                             | Tab     | Built      | Works    | Built without a capture                                                                             |
| Topic: Tags                                   | Tab     | Built      | Works    | Manage tags modal                                                                                   |
| Topic: Integrations                           | Tab     | Missing    | Probe    | Not captured                                                                                        |
| Subscriptions list                            | Page    | Built      | Works    | ID, Endpoint, Status, Protocol, Topic                                                               |
| Create subscription                           | Action  | Built      | Partial  | 9 protocols. SQS and Lambda confirm at once. Email and HTTP/S stay pending                          |
| Endpoint field                                | Setting | Partial    | Works    | Queue Autosuggest only. Lambda and other ARNs are typed. SQS queue policy is a warning, never added |
| Subscription filter policy                    | Setting | Built      | Works    | Message attributes or body scope                                                                    |
| Redrive policy (dead-letter queue)            | Setting | Built      | Partial  | Queue Select. The emulator cannot remove a policy once set                                          |
| Raw message delivery                          | Setting | Built      | Works    | SQS, HTTP/S and Firehose. The emulator rejects it for Lambda                                        |
| Request confirmation / Confirm subscription   | Action  | Partial    | Probe    | Buttons only show a "Not supported by Playground yet" flash                                         |
| Edit subscription                             | Action  | Built      | Works    | Topic, protocol and endpoint are read-only                                                          |
| Delete subscription                           | Action  | Built      | Works    | Disabled for pending subscriptions (the emulator refuses)                                           |
| Subscription details                          | Page    | Built      | Works    | Built without a capture. ARN, endpoint, topic, principal, status, protocol, raw delivery            |
| Subscription: filter policy                   | Tab     | Built      | Works    | Read-only JSON with Edit                                                                            |
| Subscription: redrive policy                  | Tab     | Built      | Works    | Shows the dead-letter queue ARN                                                                     |

**Top improvements**

1. Pending subscriptions: make Request confirmation and Confirm subscription work - email and HTTP/S subscriptions are stuck pending and cannot be deleted (effort M, emulator: Probe)
2. Lambda function picker for Lambda endpoints, and an opt-in "allow this topic" queue policy for SQS endpoints - without that policy messages are dropped silently, and EventBridge already adds it (effort S, emulator: Works)
3. Delivery status logging (create section plus topic tab) - pairs with the CloudWatch Logs pages that now exist (effort M, emulator: Probe)
4. KMS key Select for topic encryption (and for CloudWatch Create log group) - matches the console. 1.1a says KMS is fine for key pickers (effort S, emulator: Works)
5. Mobile section: SMS sandbox numbers and push platform applications as records only (effort M, emulator: Probe)
6. FIFO archive policy - the last create topic section missing for FIFO (effort S-M, emulator: Probe)
