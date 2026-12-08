# SQS screen specs

Extracted on 2026-11-14 from saved console pages. Labels are verbatim from the real console. This file replaces re-reading the captures.

Not captured (build from console conventions): Delete queue modal, Purge queue modal, message detail modal, poll settings modal, Edit queue page, unit select options.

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

### Dead-letter queue - Optional (+ Info)

- Description: "Send undeliverable messages to a dead-letter queue."
- FormField "Set this queue to receive undeliverable messages.": radio Disabled / Enabled, "Disabled" selected.

### Tags - Optional (+ Info)

- Description: "A tag is a label assigned to an AWS resource. Use tags to search and filter your resources or track your AWS costs."
- AttributeEditor: "Key" (placeholder "Enter key"), "Value - optional" (placeholder "Enter value"), button "Remove". Add button "Add new tag". Info text "You can add 49 more tags." (50 max).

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
- Tabs in order: Queue policies, Monitoring, SNS subscriptions, Lambda triggers, EventBridge Pipes, Dead-letter queue, Tagging, Encryption, Dead-letter queue redrive tasks. Playground shows only the ones it can back with data.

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
- **Metrics (probed 2026-12-08):** AWS/SQS publishes by `QueueName` at once: ApproximateAgeOfOldestMessage, ApproximateNumberOfMessagesDelayed, ApproximateNumberOfMessagesNotVisible, ApproximateNumberOfMessagesVisible, NumberOfEmptyReceives, NumberOfMessagesDeleted, NumberOfMessagesReceived, NumberOfMessagesSent and SentMessageSize.
