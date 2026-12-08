# SQS

This file is the SQS part of the service coverage. Read this file when working on SQS. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when SQS changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Playground covers the whole queue lifecycle: list, create and edit (all seven form sections, Standard and FIFO), delete, purge, and send and receive with polling, message details and message deletes. The queue page shows 7 of the console's 9 tabs: Queue policies, Monitoring (nine CloudWatch graphs), SNS subscriptions (with a subscribe page that also grants the topic access in the queue policy), Lambda triggers (with a configure page), Dead-letter queue, Tagging and Encryption.

| Console area                                                       | Kind    | Playground | Emulator | Notes                                                                                                                                                                                           |
| ------------------------------------------------------------------ | ------- | ---------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Queues                                                             | Nav     | Built      | Works    | The console's only side nav item                                                                                                                                                                |
| Queue list                                                         | Page    | Built      | Works    | Edit, Delete, Send and receive, Actions > Purge, Create queue. List not written up in sqs.md                                                                                                    |
| Create queue - Details (Standard or FIFO, Name)                    | Action  | Built      | Works    | -                                                                                                                                                                                               |
| Create queue - Configuration                                       | Setting | Built      | Works    | Unit options not captured. FIFO content-based deduplication                                                                                                                                     |
| Create queue - Encryption                                          | Setting | Built      | Works    | SSE-SQS, or SSE-KMS with a key input. KMS behaviour not probed                                                                                                                                  |
| Create queue - Access policy (Basic or Advanced)                   | Setting | Built      | Works    | Generated read-only JSON. Advanced opens the JSON editor                                                                                                                                        |
| Create queue - Redrive allow policy                                | Setting | Built      | Works    | Allow all, By queue, Deny all                                                                                                                                                                   |
| Create queue - Dead-letter queue                                   | Setting | Built      | Works    | Queue picker and Maximum receives                                                                                                                                                               |
| Create queue - Tags                                                | Setting | Built      | Works    | -                                                                                                                                                                                               |
| Queue details - Details and "More"                                 | Page    | Built      | Works    | Includes FIFO throughput fields. Since 1.0.1111 queue URLs are `https://127.0.0.1:9297/000000000000/<name>`, no longer amazonaws.com (probed 2026-12-08)                                        |
| Queue details - Edit                                               | Action  | Built      | Works    | Edit queue page built without a capture. It also edits tags                                                                                                                                     |
| Queue details - Delete                                             | Action  | Built      | Works    | Modal built without a capture                                                                                                                                                                   |
| Queue details - Purge                                              | Action  | Built      | Works    | Modal built without a capture                                                                                                                                                                   |
| Queue details - Send and receive messages                          | Action  | Built      | Works    | -                                                                                                                                                                                               |
| Queue details - Start DLQ redrive                                  | Action  | Missing    | Probe    | The button only shows a "Not supported by Playground yet" flash                                                                                                                                 |
| Queue policies tab                                                 | Tab     | Built      | Works    | Read-only JSON with copy. Edited through Edit queue                                                                                                                                             |
| Monitoring tab                                                     | Tab     | Built      | Works    | Built without a capture. Nine graphs by QueueName, 1h to 1w, refresh. Probed 2026-12-08: all nine AWS/SQS metrics are published at once                                                         |
| SNS subscriptions tab                                              | Tab     | Built      | Works    | Built without a capture. Lists the sqs subscriptions whose endpoint is the queue; "Subscribe to Amazon SNS topic" page adds the queue policy statement (allowQueueAccess), which delivery needs |
| Lambda triggers tab                                                | Tab     | Built      | Works    | Built without a capture. ListEventSourceMappings by queue ARN, links to the function; "Configure Lambda function trigger" page explains the missing role permissions error                      |
| EventBridge Pipes tab                                              | Tab     | Missing    | Probe    | Pipes is not in 1.1a                                                                                                                                                                            |
| Dead-letter queue tab                                              | Tab     | Built      | Works    | Read-only: queue ARN, Maximum receives                                                                                                                                                          |
| Tagging tab                                                        | Tab     | Built      | Works    | Read-only table. Edited through Edit queue                                                                                                                                                      |
| Encryption tab                                                     | Tab     | Built      | Works    | Read-only                                                                                                                                                                                       |
| Dead-letter queue redrive tasks tab                                | Tab     | Missing    | Probe    | Message move tasks not probed                                                                                                                                                                   |
| Send message (body, group ID, deduplication ID, delay, attributes) | Action  | Built      | Works    | Fields change for FIFO queues                                                                                                                                                                   |
| Receive messages - Poll, Stop polling, Edit poll settings          | Action  | Built      | Works    | Poll settings modal built without a capture                                                                                                                                                     |
| Messages - View details                                            | Action  | Built      | Works    | Modal with Body, Attributes and Details tabs (not captured)                                                                                                                                     |
| Messages - Delete                                                  | Action  | Built      | Works    | -                                                                                                                                                                                               |

**Top improvements**

1. Start DLQ redrive and the redrive tasks tab - the button is on the page but leads nowhere (effort M, emulator: Probe)
2. Capture the Monitoring, SNS subscriptions and Lambda triggers tabs and their subscribe and configure pages - built without a capture (effort S, emulator: -)
3. Capture the queue list and the dialogs built without a capture (Delete, Purge, message detail, poll settings, Edit queue) - their labels are not verbatim yet (effort S, emulator: -)
