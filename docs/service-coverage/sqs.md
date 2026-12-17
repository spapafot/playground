# SQS

Playground covers the whole queue lifecycle: create, edit, delete, purge, and send and receive messages. The queue page shows all 9 tabs of the console.

Column values are explained in the [coverage index](../service-coverage.md).

| Console area                                                       | Kind    | Playground | Emulator | Notes                                                                                |
| ------------------------------------------------------------------ | ------- | ---------- | -------- | ------------------------------------------------------------------------------------ |
| Queues                                                             | Nav     | Built      | Works    | The console's only side nav item                                                     |
| Queue list                                                         | Page    | Built      | Works    | Edit, Delete, Send and receive, Actions > Purge, Create queue                        |
| Create queue - Details (Standard or FIFO, Name)                    | Action  | Built      | Works    | -                                                                                    |
| Create queue - Configuration                                       | Setting | Built      | Works    | -                                                                                    |
| Create queue - Encryption                                          | Setting | Built      | Works    | SSE-SQS, or SSE-KMS with a key picker                                                |
| Create queue - Access policy (Basic or Advanced)                   | Setting | Built      | Works    | Generated read-only JSON. Advanced opens the JSON editor                             |
| Create queue - Redrive allow policy                                | Setting | Built      | Works    | Allow all, By queue, Deny all                                                        |
| Create queue - Dead-letter queue                                   | Setting | Built      | Works    | Queue picker and Maximum receives                                                    |
| Create queue - Tags                                                | Setting | Built      | Works    | -                                                                                    |
| Queue details - Details and "More"                                 | Page    | Built      | Works    | Includes the FIFO throughput fields                                                  |
| Queue details - Edit                                               | Action  | Built      | Works    | Edit queue page. It also edits tags                                                  |
| Queue details - Delete                                             | Action  | Built      | Works    | Modal                                                                                |
| Queue details - Purge                                              | Action  | Built      | Works    | Modal                                                                                |
| Queue details - Send and receive messages                          | Action  | Built      | Works    | -                                                                                    |
| Queue details - Start DLQ redrive                                  | Action  | Built      | Works    | To the source queues or a custom destination, with a maximum velocity                |
| Queue policies tab                                                 | Tab     | Built      | Works    | Read-only JSON with copy. Edited through Edit queue                                  |
| Monitoring tab                                                     | Tab     | Built      | Works    | Nine graphs, 1h to 1w                                                                |
| SNS subscriptions tab                                              | Tab     | Built      | Works    | Subscribing adds the queue policy statement that delivery needs                      |
| Lambda triggers tab                                                | Tab     | Built      | Works    | Lists the triggers and links to the function                                         |
| EventBridge Pipes tab                                              | Tab     | Built      | Works    | Lists the pipes that read from the queue. Opens Create pipe with the queue filled in |
| Dead-letter queue tab                                              | Tab     | Built      | Works    | Read-only: queue ARN, Maximum receives                                               |
| Tagging tab                                                        | Tab     | Built      | Works    | Read-only table. Edited through Edit queue                                           |
| Encryption tab                                                     | Tab     | Built      | Works    | Read-only                                                                            |
| Dead-letter queue redrive tasks tab                                | Tab     | Built      | Works    | Progress, destination and velocity of the recent tasks, and Cancel DLQ redrive       |
| Send message (body, group ID, deduplication ID, delay, attributes) | Action  | Built      | Works    | Fields change for FIFO queues                                                        |
| Receive messages - Poll, Stop polling, Edit poll settings          | Action  | Built      | Works    | Poll settings modal                                                                  |
| Messages - View details                                            | Action  | Built      | Works    | Modal with Body, Attributes and Details tabs                                         |
| Messages - Delete                                                  | Action  | Built      | Works    | -                                                                                    |
