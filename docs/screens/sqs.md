# SQS screen specs

Extracted on 2026-11-14 from saved console pages. Labels are verbatim from the real console. This file replaces re-reading the captures.

Not captured (build from console conventions): Delete queue modal, Purge queue modal, message detail modal, poll settings modal, Edit queue page, unit select options, the content of the Monitoring, SNS subscriptions, Lambda triggers and EventBridge Pipes tabs, the "Subscribe to Amazon SNS topic" page and the "Configure Lambda function trigger" page.

## Shared chrome

- Breadcrumb root "Amazon SQS", then "Queues".
- Side nav: title "Amazon SQS", a divider, and one item "Queues". Nothing else.
- Every "Info" is an info-variant link next to a heading.

## Create queue

- Title: "Create queue | Simple Queue Service | <region>". Breadcrumbs: Amazon SQS > Queues > Create queue.
- Full-page Form, header h1 "Create queue", no description. Footer: link button "Cancel", primary "Create queue".
- Seven plain Containers in this order (none are expandable sections).

### Details

- FormField "Type", description "Choose the queue type for your application or cloud infrastructure." Tiles, 2 columns, "Standard" selected.
  - "Standard" + Info. "At-least-once delivery, message ordering isn't preserved", then lines "At-least once delivery" and "Best-effort ordering".
  - "FIFO" + Info. "First-in-first-out delivery, message ordering is preserved", then lines "First-in-first-out delivery" and "Exactly-once processing".
- Info alert: "You can't change the queue type after you create a queue."
- FormField "Name": input, placeholder "MyQueue". Constraint: "A queue name is case-sensitive and can have up to 80 characters. You can use alphanumeric characters, hyphens (-), and underscores ( _ )."

### Configuration (+ Info)

- Description: "Set the maximum message size, visibility to other consumers, and message retention."
- Two columns (Grid: 5 columns left, 5 columns right with offset 2). Fields fill left, right, left, right, left. Each field has an Info link and is a number input plus a unit, side by side (6/6).

| Field                     | Default | Unit             | Constraint                                    |
| ------------------------- | ------- | ---------------- | --------------------------------------------- |
| Visibility timeout        | 30      | Select "Seconds" | "Should be between 0 seconds and 12 hours."   |
| Message retention period  | 4       | Select "Days"    | "Should be between 1 minute and 14 days."     |
| Delivery delay            | 0       | Select "Seconds" | "Should be between 0 seconds and 15 minutes." |
| Maximum message size      | 1024    | static "KiB"     | "Should be between 1 KiB and 1024 KiB."       |
| Receive message wait time | 0       | static "Seconds" | "Should be between 0 and 20 seconds."         |

Unit select options were not captured. Use Seconds / Minutes / Hours for visibility timeout, Seconds / Minutes / Hours / Days for retention, Seconds / Minutes for delay.

### Encryption (+ Info)

- Description: "Amazon SQS provides in-transit encryption by default. To add at-rest encryption to your queue, enable server-side encryption."
- FormField "Server-side encryption": radio Disabled / Enabled, "Enabled" selected.
- FormField "Encryption key type": radio
  - "Amazon SQS key (SSE-SQS)" (selected) - "An encryption key that Amazon SQS creates, manages, and uses for you."
  - "AWS Key Management Service key (SSE-KMS)" - "An encryption key protected by AWS Key Management Service (AWS KMS)."

### Access policy (+ Info)

- Description: "Define who can access your queue."
- FormField "Choose method": Tiles, 2 columns.
  - "Basic" (selected) - "Use simple criteria to define a basic access policy."
  - "Advanced" - "Use a JSON object to define an advanced access policy."
- Two columns below.
  - Left: two radio groups.
    - "Define who can send messages to the queue": "Only the queue owner" (selected) - "Only the owner of the queue can send messages to the queue."; "Only the specified AWS accounts, IAM users and roles" - "Only the specified AWS account IDs, IAM users and roles can send messages to the queue."
    - "Define who can receive messages from the queue": same two options with "receive ... from".
  - Right: FormField "JSON (read-only)", a read-only JSON viewer (no line numbers, wraps, max height about 20 lines) showing the generated policy:

```json
{
  "Version": "2012-10-17",
  "Id": "__default_policy_ID",
  "Statement": [
    {
      "Sid": "__owner_statement",
      "Effect": "Allow",
      "Principal": { "AWS": "<account id>" },
      "Action": ["SQS:*"],
      "Resource": "arn:aws:sqs:<region>:<account id>:<queue name>"
    }
  ]
}
```

### Redrive allow policy - Optional (+ Info)

- Description: "Identify which source queues can use this queue as the dead-letter queue."
- FormField "Select which source queues can use this queue as the dead-letter queue.": radio Disabled / Enabled, "Disabled" selected.
- "By queue" also lists the stored queues that the account doesn't have, such as a deleted one, with their ARN.

### Dead-letter queue - Optional (+ Info)

- Description: "Send undeliverable messages to a dead-letter queue."
- FormField "Set this queue to receive undeliverable messages.": radio Disabled / Enabled, "Disabled" selected.

### Tags - Optional (+ Info)

- Description: "A tag is a label assigned to an AWS resource. Use tags to search and filter your resources or track your AWS costs."
- AttributeEditor: "Key" (placeholder "Enter key"), "Value - optional" (placeholder "Enter value"), button "Remove". Add button "Add new tag". Info text "You can add 49 more tags." (50 max).

## Edit queue (built without a capture)

- The Create queue form, prefilled, with the type and the name for reading only. h1 "Edit <queue name>", footer "Cancel" / primary "Save".
- **Changes made elsewhere (convention, DESIGN.md "Saves and changes made elsewhere"):** a save sends only the attributes and tags that the user changed, in one request. When SQS refuses the attributes, the tags are set back. The access policy, the redrive allow policy and the dead-letter queue are JSON documents that SQS replaces as a whole: when one that the user edited changed since the page was opened, nothing is saved, an alert above the buttons shows the stored one ("The access policy changed since you opened this page"), and a second save goes through. A save without a change goes back and sends nothing.
- "Maximum message size" shows a part of a KiB when the CLI set a size that is not a whole number of KiB.
- The tags of AWS services are listed for reading only.

## Send and receive messages

- Title: "Send and receive messages | Simple Queue Service | <region>". Breadcrumbs: Amazon SQS > Queues > <queue name> > Send and receive messages.
- Header h1 "Send and receive messages". Description: "Use this page to send, retrieve and view messages, helping you experiment with various queue features."

### Container "Send message" (+ Info)

- FormField "Message body", description "Enter the message to send to the queue." Textarea, placeholder "Enter message", 8 of 12 columns wide.
- FormField "Message group ID - optional" + Info. Description: "A group identifier for the message to allow fair processing across message groups in a standard queue." Input, 8 of 12 columns. Constraint: "Message group ID must be 1 to 128 characters. Valid characters are a-z, A-Z, 0-9, and punctuation (!"#$%&'()*+,-./:;<=>?@[\]^_`{|}~)."
- FormField "Delivery delay" + Info. Description: "The duration (in seconds) that SQS will postpone the initial delivery of the message. During this delay period, the message is not visible to consumers, allowing you to create a wait time before the message becomes available for processing." Number input (default 0, 3 columns) + Select "Seconds" (3 columns). Constraint: "Should be between 0 seconds and 15 minutes."
- ExpandableSection, collapsed, "Message attributes - optional" + Info. Body: "Message attributes allow you to provide structured metadata items (such as timestamps, geospatial data, signatures, and identifiers) about the message, allowing the receiver to understand the message's context." AttributeEditor with 4 field columns + Remove; empty text "No message attributes defined for this message."; add button "Add new attribute"; info "You can add up to 10 message attributes."
- Container footer actions: normal "Clear content", primary "Send message".

### Container "Receive messages" (+ Info)

- Header actions, all normal variant: "Edit poll settings", "Stop polling" (disabled unless polling), "Poll for messages".
- KeyValuePairs, 4 columns: "Messages available" (0), "Polling duration" (30), "Maximum message count" (10), "Polling progress" (progress bar, "0%", additional info "0 receives/second").
- Borderless table in the same container:
  - Header h3 "Messages (0)". Actions: "View details" (disabled without one selection), "Delete" (disabled without selection).
  - Multi selection. Text filter placeholder "Search messages". Pagination. Preferences (page size 25, wrap lines).
  - Columns, all sortable: "ID", "Sent" (default sort, ascending), "Size", "Receive count".
  - Empty state: "No messages. To view messages in the queue, poll for messages." + normal button "Poll for messages".

## Queue details

- Title: "Queue details | Simple Queue Service | <region>". Breadcrumbs: Amazon SQS > Queues > <queue name>.
- Header h1 = queue name. Actions, all normal variant, in order: "Edit", "Delete", "Purge", "Send and receive messages", "Start DLQ redrive".
- Container "Details" + Info: KeyValuePairs, 3 columns: Name (copy), Type, ARN (copy), Encryption, URL (copy), Dead-letter queue. Copy is an inline icon before the text.
- ExpandableSection "More" (collapsed) in the same container, KeyValuePairs 3 columns, in this order: Created, Maximum message size ("1024 KiB"), Last updated, Message retention period ("14 Days"), Default visibility timeout ("30 Seconds"), Messages available, Delivery delay ("0 Seconds"), "Messages in flight (not available to other consumers)", Receive message wait time ("0 Seconds"), Messages delayed, Content-based deduplication, High throughput FIFO, Deduplication scope, FIFO throughput limit, Redrive allow policy. Missing values show "-". Units are capitalised. Dates look like "2026-07-03T16:46+03:00".
- Tabs in order: Queue policies, Monitoring, SNS subscriptions, Lambda triggers, EventBridge Pipes, Dead-letter queue, Tagging, Encryption, Dead-letter queue redrive tasks. Playground shows all of them. The open tab is kept in the URL (`?tab=monitoring`, `sns-subscriptions`, `lambda-triggers`, ...), so the subscribe and trigger pages return to their tab.

### Monitoring tab (built without a capture)

- Container h2 "Monitoring", description "Amazon SQS sends metrics for this queue to Amazon CloudWatch." Actions: the "1h 3h 12h 1d 3d 1w" segmented control (default 1h) and a refresh icon ("Refresh metrics").
- Nine graphs, three per row, each an h3 with the metric name spaced out, the unit as the y axis title and the metric name as the legend, in order: Approximate Number Of Messages Visible (Count, Average), Approximate Age Of Oldest Message (Seconds, Maximum), Approximate Number Of Messages Not Visible (Count, Average), Approximate Number Of Messages Delayed (Count, Average), Number Of Messages Sent (Count, Sum), Number Of Messages Received (Count, Sum), Number Of Messages Deleted (Count, Sum), Number Of Empty Receives (Count, Sum), Sent Message Size (Bytes, Average). Read from CloudWatch `AWS/SQS` by `QueueName` through `GET /api/sqs/queues/<name>/metrics`. A graph without data shows "No data available.".

### SNS subscriptions tab (built without a capture)

- Table "SNS subscriptions" with counter + Info. Actions: refresh icon, "Subscribe to Amazon SNS topic". Columns: "Subscription ARN" (link to the SNS subscription, "-" while pending), "Topic ARN" (link to the SNS topic), "Status".
- Lists `GET /api/sns/subscriptions` filtered to protocol `sqs` with this queue's ARN as the endpoint (SNS has no list by endpoint).
- Empty state: bold "No SNS subscriptions", "This queue is not subscribed to any Amazon SNS topic.", button "Subscribe to Amazon SNS topic".

#### Subscribe to Amazon SNS topic (built without a capture)

- Route `/sqs/queues/<name>/subscribe-to-sns-topic`. Breadcrumbs: Amazon SQS > Queues > <queue> > Subscribe to Amazon SNS topic. h1 "Subscribe to Amazon SNS topic". Footer: "Cancel", primary "Save".
- Container h2 "Specify an Amazon SNS topic available for this queue" + Info. Select "Amazon SNS topic" (placeholder "Choose a topic", filterable, name with the ARN as description) and a refresh icon. A FIFO queue is offered only FIFO topics, a standard queue only standard topics. Error "Choose a topic.".
- Info alert: "Amazon SQS adds a statement to the access policy of queue <name> that lets the topic send messages to it. Without it, the topic drops the messages."
- Save posts `{ topicArn, protocol: 'sqs', endpoint: <queue ARN>, allowQueueAccess: true }` to `/api/sns/subscriptions`; flash "Queue <name> was subscribed to the topic <topic>."

### Lambda triggers tab (built without a capture)

- Table "Lambda triggers" with counter + Info. Actions: refresh icon, "Configure Lambda function trigger". Columns: "UUID", "Lambda function ARN" (links to the function's Configuration > Triggers), "Status" (status indicator: Enabled success, Disabled stopped, transitional states pending), "Batch size", "Last modified".
- Lists `GET /api/lambda/event-source-mappings?eventSourceArn=<queue ARN>`.
- Empty state: bold "No Lambda triggers", "No Lambda function is configured to process messages from this queue.", button "Configure Lambda function trigger".

#### Configure Lambda function trigger (built without a capture)

- Route `/sqs/queues/<name>/configure-lambda-trigger`. h1 "Configure Lambda function trigger", description "Choose a Lambda function to process the messages in queue <name>.". Footer: "Cancel", primary "Save".
- Container h2 "Lambda function" + Info: the shared Lambda function picker (offers the functions, takes a typed name or ARN), description "The function's execution role must allow sqs:ReceiveMessage, sqs:DeleteMessage and sqs:GetQueueAttributes on this queue.". Error "Choose a function.".
- Container h2 "Event poller configuration": checkbox "Activate trigger" (checked), "Batch size - optional" (10), "Batch window - optional" (0), "Maximum concurrency - optional", with the Lambda Add trigger page's descriptions, limits and errors. A FIFO queue also refuses a batch size over 10: "Enter a batch size between 1 and 10 for a FIFO queue.".
- When the role lacks the SQS permissions, an error alert "The function's execution role can't read this queue" shows the emulator's message and "Allow sqs:ReceiveMessage, sqs:DeleteMessage and sqs:GetQueueAttributes on this queue in the execution role, then try again. The role is on the function's Permissions page." (link to Configuration > Permissions). Success flash: "Lambda function <function> was configured to process messages from queue <queue>."

### Dead-letter queue redrive (built without a capture)

- Route `/sqs/queues/<name>/dlq-redrive`, opened by "Start DLQ redrive" on the queue page and on the tasks tab. Breadcrumbs: Amazon SQS > Queues > <queue> > Dead-letter queue redrive. h1 "Dead-letter queue redrive", description "Move the messages of queue <name> to other queues. Messages available: <n>.". Footer: "Cancel", primary "Redrive messages".
- Container h2 "Redrive configuration" + Info. Radio "Message destination": "Redrive to source queue(s)" (default, names the source queues) and "Redrive to custom destination", which shows the select "Destination queue" with the other queues of the same type. Error "Choose a destination queue.".
- Radio "Velocity control settings": "System optimized" (default) and "Custom max velocity", which shows "Messages per second" (1 to 500). Error "Enter a whole number between 1 and 500.".
- When no queue uses this one as its dead-letter queue, a warning alert "This queue is not a dead-letter queue" explains it and the primary button is disabled.
- Success flash "Started the redrive from queue <name>.", then the queue page opens on its redrive tasks tab.

### EventBridge Pipes tab (built without a capture)

- Table "EventBridge Pipes (<n>)" of the pipes whose source is the queue. Columns: Pipe name (link) | Status | Enrichment | Target (link) | Last modified.
- Button "Connect to EventBridge Pipes" opens Create pipe with the queue as the source.

### Dead-letter queue redrive tasks tab (built without a capture)

- Table "Dead-letter queue redrive tasks" with counter + Info. Actions: refresh icon, "Cancel DLQ redrive" (only while a task runs), "Start DLQ redrive". Columns: "Date started", "Status" (Running, Completed, Cancelling, Cancelled, Failed with its reason), "Messages moved" ("1 of 4"), "Message destination" ("Source queue(s)" or the queue ARN), "Velocity control settings" ("System optimized", "1 message per second" or "<n> messages per second").
- The list refreshes itself while a task runs. Cancel flash: "The redrive from queue <name> was cancelled after <n> messages."
- Empty state: bold "No redrive tasks", "No messages have been moved out of this queue recently.".

## Global menus (captured on these pages)

### Services menu

- Opens under the top bar, full remaining height. Border, bottom corners rounded 8px, soft shadow.
- Left panel, 175px: "Recently visited" (active), "Favorites", "All applications", "All services", a divider, then service categories.
- Right panel, 420px, scrolls: heading "Recently visited" (18/22 bold, padding 20px 40px, bottom border), then rows. Each row: a star toggle (visible on hover when not a favorite), service name (heading), one-line description (14px, clamps at 3 lines, 4px above). Rows are 16px apart. A close (X) button at the top right.
- Example descriptions: Simple Queue Service - "SQS Managed Message Queues"; S3 - "Scalable Storage in the Cloud"; DynamoDB - "Managed NoSQL Database"; Amazon EventBridge - "Serverless service for building event-driven applications."

### Account menu

- Panel min width 300px, padding 20px 0.
- Fields with copy buttons: "Account ID", "Account name", then "Account color", "Federated user".
- Divider, menu items, divider, then right-aligned buttons ("Switch role" normal, "Sign out" primary).
- Playground keeps: Account ID (copy), Region, Endpoint (copy). It has no sign-in, so no sign-out or role items.

## Emulator behaviour

- **Queue URLs (probed 2026-12-08 on release 1.0.1111):** CreateQueue, GetQueueUrl and ListQueues answer `https://127.0.0.1:9297/000000000000/<name>`, on the emulator's own endpoint. Up to release 1.0.553 they named the real `sqs.us-east-1.amazonaws.com` host. The API keeps `useQueueUrlAsEndpoint: false`, so either form works.
- **Subscriptions (probed 2026-12-08):** an SNS topic delivers to the queue only when the queue policy allows it; the subscribe page asks the API to add that statement (`allowQueueAccess`), and a published message reaches the queue within a few seconds.
- **Lambda triggers (probed 2026-12-08):** CreateEventSourceMapping answers 400 `InvalidParameterValueException` "The function execution role does not have permissions to call ReceiveMessage on SQS" until the execution role allows sqs:ReceiveMessage, sqs:DeleteMessage and sqs:GetQueueAttributes. A function writes to `/aws/lambda/<name>` only when its role also allows logs:CreateLogGroup, logs:CreateLogStream and logs:PutLogEvents.
- **Metrics (probed 2026-12-08):** AWS/SQS publishes by `QueueName` at once: ApproximateAgeOfOldestMessage, ApproximateNumberOfMessagesDelayed, ApproximateNumberOfMessagesNotVisible, ApproximateNumberOfMessagesVisible, NumberOfEmptyReceives, NumberOfMessagesDeleted, NumberOfMessagesReceived, NumberOfMessagesSent and SentMessageSize.
- **Dead-letter queue redrive:** StartMessageMoveTask, ListMessageMoveTasks and CancelMessageMoveTask work and really move the messages. A start answers 400 `InvalidParameterValue` "Source queue must be configured as a Dead Letter Queue." when no queue points at the source, and 400 "There is already a task running" while another task is active. A task has a `TaskHandle` only while it runs.
