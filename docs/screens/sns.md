# SNS screen specs

Extracted on 2026-11-14 from saved console pages of 2026-11-14. Labels are verbatim from the real console. This file replaces re-reading the captures. Text marked "(convention)" was not in the captures and comes from console conventions or the SNS API, so it is not verbatim.

Not captured (build from console conventions): Topics and Subscriptions empty states, Delete topic modal, Delete subscription modal, Edit topic page, Edit subscription page, Subscription details page, topic tabs other than Subscriptions and Access policy, the options of every Select (Protocol, message attribute Type, Publishers, Subscribers), table preferences contents, and every "switched on" state: Encryption on, custom delivery policy, Advanced access policy, custom payload, filter policy on, redrive policy on, raw message delivery, Endpoint texts for protocols other than Email, FIFO-only publish fields.

Capture limitations, not features: the create topic captures show a red flash "Couldn't retrieve KMS keys." (kms:DescribeKey access denied), and every page shows a dismissible info flash "New Feature" about 1 MiB payloads. Neither is built.

## Shared chrome

- Breadcrumb root "Amazon SNS", then "Topics" or "Subscriptions". Every crumb but the last is a link.
- Browser titles: `Topics | Simple Notification Service | <region>`, `Create topic | Topics | Simple Notification Service | <region>`, `<topic name> | Topics | Simple Notification Service | <region>`, `Publish message | <topic name> | Topics | Simple Notification Service | <region>`, `Subscriptions | Simple Notification Service | <region>`, `Create subscription | Subscriptions | Simple Notification Service | <region>`.
- Console side nav, verbatim: title "Amazon SNS", divider, "Dashboard", "Topics", "Subscriptions", expandable section "Mobile" (expanded) with "Push notifications", "Text messaging (SMS)".
- Playground side nav: the same items. "Topics" is active on topic pages, "Subscriptions" on subscription pages, "Push notifications" on platform application pages.
- The side nav is open on list and detail pages and closed on form pages (Create topic, Publish message, Create subscription).
- Optional fields and sections render as "Label - _optional_" with "optional" in italics. "Info" is an info-variant link next to a label or heading. "Learn more" is an external link with the new-tab icon.
- The console routes detail pages by ARN: `#/topic/<topic arn>`, `#/subscription/<subscription arn>`.
- Tables: single selection (radio), every column sortable and resizable, text filter placeholder "Search", pagination, preferences cog. No refresh button in the console.

## Topics

- Breadcrumbs: Amazon SNS > Topics.
- Full-page table, sticky header. Header h1 "Topics" with counter "(3)". No description, no Info.
- Actions in order: "Edit", "Delete", "Publish message" (normal, disabled without a selection), primary "Create topic".
- Columns: Name (default sort, ascending) | Type | ARN.
  - Name: link to the topic page.
  - Type: "Standard" or "FIFO".
  - ARN: plain text, `arn:aws:sns:<region>:<account id>:<topic name>`, no copy.
- Empty state (convention): bold "No topics", "To get started, create a topic.", normal button "Create topic".

## Create topic

- Breadcrumbs: Amazon SNS > Topics > Create topic.
- Full-page Form, header h1 "Create topic", no description, no Info. Footer: link button "Cancel", primary "Create topic".
- Sections in order. Details is a plain Container. All the others are container-variant expandable sections, collapsed on load, with an h2 header and the description under it.

| #   | Standard                                   | FIFO                        |
| --- | ------------------------------------------ | --------------------------- |
| 1   | Details                                    | Details                     |
| 2   | Encryption - optional                      | Encryption - optional       |
| 3   | Access policy - optional                   | Access policy - optional    |
| 4   | Delivery policy (HTTP/S) - optional        | Archive policy - _optional_ |
| 5   | Message delivery status logging - optional | same, fewer protocols       |
| 6   | Tags - optional                            | Tags - optional             |
| 7   | Active tracing - optional                  | Active tracing - optional   |

### Details

- FormField "Type" + Info, description "Topic type cannot be modified after topic is created". Tiles, 2 columns, FIFO first. FIFO is selected on page load (the two captures are one page session and the FIFO-only fields have the initial-render ids). Each tile has a label and a bullet list:
  - "FIFO (first-in, first-out)": "Strictly-preserved message ordering", "Exactly-once message delivery", "Subscription protocols: SQS".
  - "Standard": "Best-effort message ordering", "At-least once message delivery", "Subscription protocols: SQS, Lambda, Data Firehose, HTTP, SMS, email, mobile application endpoints".
- Fields in order. Standard: Name, Display name, Maximum message size. FIFO: Name, High throughput, Display name, Maximum message size, Content-based message deduplication.

| Field                                           | Info | Description                                                                                                                                   | Control and default                                                                                | Constraint                                                                                                                                                                    |
| ----------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name                                            | no   | -                                                                                                                                             | Input, empty, placeholder "MyTopic". FIFO only: a static ".fifo" suffix to the right of the input. | Standard: "Maximum 256 characters. Can include alphanumeric characters, hyphens (-) and underscores (_)." FIFO: the same text plus ` FIFO topic names must end with ".fifo".` |
| High throughput (FIFO only)                     | yes  | "Configure your FIFO topic for maximum throughput. Once enabled, this configuration cannot be modified."                                      | Radio group, see below.                                                                            | -                                                                                                                                                                             |
| Display name - optional                         | yes  | "To use this topic with SMS subscriptions, enter a display name. Only the first 10 characters are displayed in an SMS message."               | Input, empty, placeholder "My Topic".                                                              | "Maximum 100 characters."                                                                                                                                                     |
| Maximum message size                            | yes  | "The largest message size this topic accepts."                                                                                                | Number input, 256, static "KiB" to the right.                                                      | "Should be between 1 KiB and 1024 KiB."                                                                                                                                       |
| Content-based message deduplication (FIFO only) | yes  | "Enable default message deduplication based on message content. If unchecked, a deduplication ID must be provided for every publish request." | Checkbox "Turn on message deduplication", unchecked.                                               | -                                                                                                                                                                             |

- High throughput radio options (value in brackets), each with two bullet lines:
  - "Message group scope (Recommended for highest throughput)" (selected) [MessageGroup] - "Throughput: Maximum regional limits." / "Deduplication: Message deduplication is only verified within a message group."
  - "Topic scope" [Topic] - "Throughput: 3000 message per second and a bandwidth of 20MB per second." / "Deduplication: Message deduplication is verified on the entire FIFO topic."
- Playground appends ".fifo" to a FIFO name that lacks it.

### Encryption - optional

- No Info. Description: "Amazon SNS provides in-transit encryption by default. Enabling server-side encryption adds at-rest encryption to your topic."
- Toggle "Encryption" (aria-label "Enable encryption"), off, with an inline "Learn more" link after the label. Toggle description: "Enabling server side encryption adds at-rest encryption to your topic. Amazon SNS encrypts your message as soon as it is received. The message is decrypted immediately prior to delivery."
- When on (convention): a KMS key Select "AWS KMS key", default "(Default) alias/aws/sns", stored as `KmsMasterKeyId`.

### Access policy - optional (+ Info)

- Description: "This policy defines who can access your topic. By default, only the topic owner can publish or subscribe to the topic."
- FormField "Choose method": Tiles, 2 columns.
  - "Basic" (selected) - "Use simple criteria to define a basic access policy."
  - "Advanced" - "Use a JSON object to define an advanced access policy."
- Basic: two columns (6/6).
  - Left, two Selects (not radio groups as in SQS). Each shows the option label with its description:
    - "Publishers", description "Specify who can publish messages to the topic." Selected "Only the topic owner" - "Only the owner of the topic can publish to the topic".
    - "Subscribers", description "Specify who can subscribe to this topic." Selected "Only the topic owner" - "Only the owner of the topic can subscribe to the topic".
    - Other options (convention): "Everyone", "Only the specified AWS accounts" (the last shows an input for account IDs).
  - Right: FormField "JSON preview", a read-only code view (no line numbers, wraps, syntax colours, 2-space indent):

```json
{
  "Version": "2008-10-17",
  "Id": "__default_policy_ID",
  "Statement": [
    {
      "Sid": "__default_statement_ID",
      "Effect": "Allow",
      "Principal": {
        "AWS": "*"
      },
      "Action": [
        "SNS:Publish",
        "SNS:RemovePermission",
        "SNS:SetTopicAttributes",
        "SNS:DeleteTopic",
        "SNS:ListSubscriptionsByTopic",
        "SNS:GetTopicAttributes",
        "SNS:AddPermission",
        "SNS:Subscribe"
      ],
      "Resource": "arn:aws:sns:<region>:<account id>:<topic name>",
      "Condition": {
        "StringEquals": {
          "AWS:SourceAccount": "<account id>"
        }
      }
    }
  ]
}
```

- With an empty Name, the Standard preview shows the ARN ending in ":" and the FIFO preview shows `"Resource": ""`.
- Advanced (convention): an editable JSON code editor prefilled with the same policy.

### Delivery policy (HTTP/S) - optional (+ Info), Standard only

- Description: "The policy defines how Amazon SNS retries failed deliveries to HTTP/S endpoints. To modify the default settings, expand this section."
- Two columns (6/6).
  - Left: checkbox "Use the default delivery policy" (checked), then read-only label/value pairs:

| Label                        | Default                   | JSON key                                                              |
| ---------------------------- | ------------------------- | --------------------------------------------------------------------- |
| Number of retries            | 3                         | `numRetries`                                                          |
| Retries without delay        | 0                         | `numNoDelayRetries`                                                   |
| Minimum delay                | 20 seconds                | `minDelayTarget`                                                      |
| Maximum delay                | 20 seconds                | `maxDelayTarget`                                                      |
| Minimum delay retries        | 0                         | `numMinDelayRetries`                                                  |
| Maximum delay retries        | 0                         | `numMaxDelayRetries`                                                  |
| Maximum receive rate         | -                         | `throttlePolicy.maxReceivesPerSecond` (convention, absent by default) |
| Content-Type                 | text/plain; charset=UTF-8 | `headerContentType`                                                   |
| Retry-backoff function       | Linear                    | `backoffFunction`                                                     |
| Override subscription policy | False                     | `disableSubscriptionOverrides`                                        |

- Right: grey text "JSON preview" and a read-only code view:

```json
{
  "http": {
    "defaultHealthyRetryPolicy": {
      "numRetries": 3,
      "numNoDelayRetries": 0,
      "minDelayTarget": 20,
      "maxDelayTarget": 20,
      "numMinDelayRetries": 0,
      "numMaxDelayRetries": 0,
      "backoffFunction": "linear"
    },
    "disableSubscriptionOverrides": false,
    "defaultRequestPolicy": {
      "headerContentType": "text/plain; charset=UTF-8"
    }
  }
}
```

- Unchecked (convention): the same labels become inputs; "Retry-backoff function" is a Select with Arithmetic, Exponential, Geometric, Linear; "Override subscription policy" is a checkbox.

### Archive policy - new, optional (+ Info), FIFO only

- Description: "This policy tells Amazon SNS how long to store your messages so that they can be resent to a subscription. By default, Amazon SNS does not retain your messages."
- Toggle "Archive policy", off. Description "Activate archive policy and select the desired retention period." + external link "Archive policy has additional pricing" (the pricing link and the "new" mark are left out).
- When on (built without a capture): "Retention period (days)", a number input, 30, constraint "From 1 to 365 days.". Errors: "Enter a whole number of days. From 1 to 365 days." for text, "Keep messages from 1 to 365 days." for a number out of range. Stored as `ArchivePolicy` `{"MessageRetentionPeriod": <days>}`; Edit topic sends `{}` to turn it off.

### Message delivery status logging - optional (+ Info)

- Description: "These settings configure the logging of message delivery status to CloudWatch Logs."
- FormField "Choose protocols for log delivery status", checkboxes, all unchecked. Standard: AWS Lambda, Amazon SQS, HTTP/S, Platform application endpoint, Amazon Data Firehose. FIFO: Amazon SQS only.
- With a protocol checked (built without a capture): "Success sample rate" (0 to 100, starts at 100), then the radio group "Service role" with "Create new service role" and "Use existing service role". The first one uses the roles `SNSSuccessFeedback` and `SNSFailureFeedback` and creates them when they do not exist (trust `sns.amazonaws.com`, permission to write CloudWatch Logs). The second one shows "IAM role for successful deliveries" and "IAM role for failed deliveries": the roles that trust Amazon SNS, or a typed ARN; one of the two may stay empty.
- Stored per protocol as `<prefix>SuccessFeedbackRoleArn`, `<prefix>SuccessFeedbackSampleRate` and `<prefix>FailureFeedbackRoleArn`, with the prefixes Lambda, SQS, HTTP, Application and Firehose. One set of values applies to every checked protocol, as in the console.

### Tags - optional

- No Info. Description: "A tag is a metadata label that you can assign to an Amazon SNS topic. Each tag consists of a key and an optional value. You can use tags to search and filter your topics and track your costs." + "Learn more".
- AttributeEditor, no rows: empty text "No tags associated with the resource.", normal button "Add new tag", info "You can add up to 50 tags." Row fields were not captured; use the SQS ones: "Key" (placeholder "Enter key"), "Value - optional" (placeholder "Enter value"), "Remove".

### Active tracing - optional (+ Info)

- Description: "Use AWS X-Ray active tracing for this topic to view its traces and service map in Amazon CloudWatch. Additional costs apply."
- Radio group (aria-label "Active tracing"), stored as `TracingConfig`:
  - "Use active tracing" + "Learn more" [Active] - "AWS X-Ray active tracing helps you analyze and debug the end-to-end request paths of your application. When you activate active tracing on this topic, the Amazon SNS console verifies your AWS X-Ray resource policies. If your policies do not have the required permissions, the Amazon SNS console attempts to automatically create a policy that allows the Amazon SNS service to send data to AWS X-Ray. Additional costs apply, check AWS X-Ray pricing for more information."
  - "Don't use active tracing" (selected) [PassThrough].

### FIFO vs Standard, in short

- FIFO adds: ".fifo" name suffix and longer constraint, High throughput, Content-based message deduplication, Archive policy section.
- Standard adds: Delivery policy (HTTP/S) section, four more delivery status logging protocols.
- Identical: Display name, Maximum message size, Encryption, Access policy (apart from the empty-name Resource), Tags, Active tracing.

## Edit topic (not captured)

- **Changes made elsewhere (convention, DESIGN.md "Saves and changes made elsewhere"):** a save sends only the attributes and tags that the user changed, all in one request: when SNS refuses one of them, the others are set back. When the access policy or the delivery policy that the user edited changed since the page was opened, nothing is saved: "The access policy changed since you opened this page" stands above the buttons with the stored policy, the typed text stays, and a second save goes through. "Edit subscription" does the same for the filter policy. The delivery policy fields go into the stored JSON, so members without a field, such as `defaultSicklyRetryPolicy`, stay, and the JSON preview shows them. A save without a change goes back and sends nothing.
- Reuse the Create topic form, prefilled. Header h1 "Edit topic", breadcrumbs Amazon SNS > Topics > `<topic name>` > Edit, footer "Cancel" / primary "Save changes" (convention).
- Type tiles and Name are read-only. High throughput is read-only once set ("Once enabled, this configuration cannot be modified.").

## Delete topic (not captured)

- Modal (convention): header "Delete topic?", text naming the topic, then "To confirm this deletion, type "delete me" in the field." with an input, placeholder "delete me". Buttons "Cancel" and primary "Delete", disabled until the input equals "delete me".
- Opened from the Topics list (one selected) and the topic page. On success, go to the Topics list with a green flash.

## Topic details

- Breadcrumbs: Amazon SNS > Topics > `<topic name>`.
- Header h1 = topic name, no Info. Actions, all normal variant, in order: "Edit", "Delete", "Publish message".
- Container "Details", no Info, no actions. KeyValuePairs, 4 columns, row by row:

| Label                | Value                                                      |
| -------------------- | ---------------------------------------------------------- |
| Name                 | topic name, inline copy icon before the text ("Copy Name") |
| ARN                  | topic ARN, inline copy icon ("Copy ARN")                   |
| Display name         | "-" when empty                                             |
| Maximum message size | "256 KiB"                                                  |
| Type                 | "Standard" / "FIFO"                                        |
| Topic owner          | `<account id>`                                             |

- Console tabs in order: Subscriptions, Access policy, Delivery policy (HTTP/S), Delivery status logging, Encryption, Tags, Integrations. Playground shows Subscriptions, Access policy, Delivery policy (HTTP/S), Encryption, Tags.

### Subscriptions tab

- Container-variant table, header h2 "Subscriptions" with counter "(1)", no Info.
- Actions in order: "Edit", "Delete", "Request confirmation", "Confirm subscription" (normal, disabled without a selection), primary "Create subscription". "Request confirmation" and "Confirm subscription" only apply to subscriptions pending confirmation (convention).
- Text filter "Search", pagination, preferences.
- Columns: ID (default sort, ascending) | Endpoint | Status | Protocol.
  - ID: the subscription UUID (last ARN segment), link to the subscription page.
  - Endpoint: plain text (email address, queue ARN, URL).
  - Status: StatusIndicator, success "Confirmed". Others (convention): pending "Pending confirmation", stopped "Deleted".
  - Protocol: upper case, e.g. "EMAIL".
- "Create subscription" here opens Create subscription with Topic ARN prefilled.
- Empty state (convention): bold "No subscriptions", "No subscriptions found.", normal button "Create subscription".

### Access policy tab

- Container, header h2 "Access policy" + Info, no actions. Description: "This policy defines who can access your topic. By default, only the topic owner can publish or subscribe to the topic."
- Content: read-only code view of the topic's `Policy` attribute, pretty-printed, 2-space indent, syntax colours, wraps, no line numbers. The console has no copy button (DESIGN.md section 7 adds one). The policy is changed from Edit topic.
- The captured topic had a custom policy (an owner statement with Sid "AccountOwnerControl", Principal `"AWS": "arn:aws:iam::<account id>:root"`, the eight SNS actions; plus a service statement). A new topic shows the default policy from Create topic.

### Delivery policy (HTTP/S), Encryption, Tags tabs (not captured)

- Delivery policy (HTTP/S): container with "Edit", showing the label/value pairs and JSON from the create form.
- Encryption: container with "Edit", "Encryption" = "Disabled" / "Enabled" and the KMS key when enabled.
- Tags: table "Tags" with Key | Value and "Manage tags" (convention). The dialog lists the tags of AWS services for reading only, and saves only the tags that the user changed.

## Publish message

- Breadcrumbs: Amazon SNS > Topics > `<topic name>` > Publish message.
- Full-page Form, header h1 "Publish message to topic", no description. Footer: link button "Cancel", primary "Publish message".

### Container "Message details"

- KeyValuePairs: "Topic ARN" = topic ARN, plain text, no copy.
- "Subject - optional": input, placeholder "Enter message subject". Constraint: "Maximum 100 printable ASCII characters".
- "Message group ID - optional": description "An optional token for SQS fair queue usage. Propagated only to standard SQS queue subscriptions." Input, placeholder "Enter message group ID". Constraint: "Maximum 128 characters. Can include alphanumeric characters and punctuation."
- "Time to Live (TTL) - optional" + Info (left out): description "This setting applies only to mobile application endpoints. The number of seconds that the push notification service has to deliver the message to the endpoint." The console placeholder is the raw key "publish.ttlPlaceholder".
- FIFO topics (convention): "Message group ID" is required, and "Message deduplication ID" appears, required unless content-based deduplication is on.

### Container "Message body"

- FormField "Message structure": Tiles, 2 columns.
  - "Identical payload for all delivery protocols." (selected) - "The same payload is sent to endpoints subscribed to the topic, regardless of their delivery protocol."
  - "Custom payload for each delivery protocol." - "Different payloads are sent to endpoints subscribed to the topic, based on their delivery protocol."
- FormField "Message body to send to the endpoint": code editor, empty, line numbers, status bar "1:1", language "Text", "Editor has no errors and no warnings." Playground uses the Cloudscape code editor (language text).
- Custom payload (convention): the editor switches to JSON, the body must be an object with a "default" key plus optional protocol keys, sent with `MessageStructure=json`.

### Container "Message attributes" (+ Info)

- Description: "Message attributes let you provide structured metadata items (such as timestamps, geospatial data, signatures, and identifiers) for the message."
- AttributeEditor with one empty row on load:
  - "Type": Select, placeholder "Select attribute type". Options (convention): String, String.Array, Number, Binary.
  - "Name": input, placeholder "Enter attribute name".
  - "Value": input, placeholder `value or ["value1", "value2"]`.
  - Normal button "Remove".
- Add button "Add another attribute". No limit text.

## Subscriptions

- Breadcrumbs: Amazon SNS > Subscriptions.
- Full-page table, sticky header. Header h1 "Subscriptions" with counter "(3)". No description, no Info.
- Actions: same as the topic Subscriptions tab ("Edit", "Delete", "Request confirmation", "Confirm subscription", primary "Create subscription").
- Text filter "Search", pagination, preferences.
- Columns: ID (default sort, ascending) | Endpoint | Status | Protocol | Topic. The first four as on the topic tab. Topic: topic name, link to the topic page.
- Empty state (convention): bold "No subscriptions", "No subscriptions found.", normal button "Create subscription".

## Create subscription

- Breadcrumbs: Amazon SNS > Subscriptions > Create subscription (also when started from a topic).
- Full-page Form, header h1 "Create subscription", no description. Footer: link button "Cancel", primary "Create subscription".

### Container "Details"

- "Topic ARN": Autosuggest (aria-label "Enter topic"), placeholder "MyTopic", clear (X) button. Prefilled with the topic ARN when opened from a topic. Suggestions are the existing topic ARNs (convention).
- "Protocol": description "The type of endpoint to subscribe". Select; the capture had "Email" chosen.
- Protocol options (convention), in console order: Amazon Data Firehose, Amazon SQS, AWS Lambda, Email, Email-JSON, HTTP, HTTPS, Platform application endpoint, SMS. A FIFO topic offers only Amazon SQS.
- "Endpoint": for Email, description "An email address that can receive notifications from Amazon SNS.", placeholder "test@example.com". Other protocols (convention): an SQS queue ARN, a Lambda function ARN, an http:// or https:// URL, a phone number, a Firehose stream ARN. The queues, functions and Firehose streams of the account are offered; a typed ARN works too.
  - Amazon SQS: Autosuggest of the queue ARNs, typed ARNs accepted.
  - AWS Lambda: the shared Lambda function picker (the function list from the Lambda pages, "No functions found" when empty); choosing a function fills in its ARN, typed ARNs are accepted. Description "An AWS Lambda function ARN.". The API answers 400 "Enter a Lambda function ARN" for anything else.
- Playground additions, built without a capture: a checkbox under the endpoint, checked by default, because the emulator drops every delivery silently when the endpoint's resource policy does not let the topic deliver (see "Emulator behaviour"). Neither box is shown when editing.
  - Amazon SQS: "Allow this topic to send messages to the queue", description "Adds a statement to the queue's access policy that lets sns.amazonaws.com call sqs:SendMessage for this topic." Sends `allowQueueAccess`; the API merges the statement `topic-subscription-<topic arn>` (condition `aws:SourceArn` = topic ARN) into the queue's `Policy` before `Subscribe`, leaving its other statements alone. When the box is cleared, an info alert explains: "Amazon SNS delivers to this queue only if the queue's access policy allows the topic to send messages: the sns.amazonaws.com service principal needs sqs:SendMessage for this topic. Otherwise messages are not delivered."
  - AWS Lambda: "Allow this topic to invoke the function", description "Adds a statement to the function's resource-based policy that lets sns.amazonaws.com call lambda:InvokeFunction for this topic." Sends `allowFunctionInvoke`; the API calls `AddPermission` (principal `sns.amazonaws.com`, `SourceArn` = topic ARN, statement ID `playground-sns-<topic name>`) before `Subscribe`. Topic names run to 256 characters and Lambda statement IDs to 100, so a longer ID is cut and ends in `_<8 hex characters>` of a SHA-256 of the whole one. An existing statement with that ID counts as granted; a missing function fails the request and nothing is subscribed. When the box is cleared, an info alert explains: "Amazon SNS delivers to this function only if the function's resource-based policy allows the topic to invoke it: the sns.amazonaws.com service principal needs lambda:InvokeFunction for this topic. Otherwise messages are not delivered."
- Info alert: "After your subscription is created, you must confirm it." + Info. Shown for protocols that need confirmation (Email, Email-JSON, HTTP, HTTPS).
- Raw message delivery (convention): checkbox "Enable raw message delivery" for Amazon SQS, HTTP/S and Amazon Data Firehose only. Not on the Email capture.

### Subscription filter policy - optional (+ Info)

- Container-variant expandable section, collapsed. Description: "This policy filters the messages that a subscriber receives."
- Toggle "Subscription filter policy", off.
- When on (convention): radio "Filter policy scope" with "Message attributes" (selected) / "Message body", then a JSON code editor. Stored as `FilterPolicy` and `FilterPolicyScope`.

### Redrive policy (dead-letter queue) - optional (+ Info)

- Container-variant expandable section, collapsed. Description: "Send undeliverable messages to a dead-letter queue."
- Toggle "Redrive policy (dead-letter queue)", off, in the left half of a 2-column layout.
- When on (convention): Select or Autosuggest of SQS queue ARNs for the dead-letter queue. Stored as `RedrivePolicy` (`{"deadLetterTargetArn": "<queue arn>"}`).

## Subscription details (not captured)

- Conventions: breadcrumbs Amazon SNS > Subscriptions > `<subscription id>`. Header h1 = subscription ID. Actions "Edit", "Delete".
- Container "Details", KeyValuePairs: ARN (copy), Endpoint, Topic (link), Subscription Principal, Status, Protocol.
- Tabs: "Subscription filter policy", "Redrive policy (dead-letter queue)". Each is a container with "Edit" showing the JSON in a read-only code view, or "No ... policy" text when unset.
- Edit subscription reuses Create subscription with Topic ARN, Protocol and Endpoint read-only.

## Topic tabs added without a capture

- Tab order of the console: Subscriptions, Access policy, Delivery policy (HTTP/S), Delivery status logging, Encryption, Tags, Integrations. FIFO topics have "Archive policy" after "Delivery status logging" and no delivery policy.
- "Delivery status logging": a table with Protocol, Success sample rate, IAM role for successful deliveries, IAM role for failed deliveries, and "Edit", which opens Edit topic. Empty state "No delivery status logging".
- "Archive policy": Retention period and Archive starts at, with "Edit". Empty state "No archive policy".
- "Integrations": the resources of other services that send messages to the topic. Columns Name (link), Type, Event bus or schedule group. Types: Amazon CloudWatch alarm, Amazon EventBridge rule, pipe and schedule, Amazon S3 event notification.

## Subscription confirmation and replay (built without a capture)

- "Request confirmation" (Subscriptions tables, one pending subscription selected) subscribes the same endpoint again, which sends the confirmation message once more. Flash "Confirmation request sent to <endpoint>.".
- "Confirm subscription" opens a dialog with one field, "Enter the subscription confirmation URL". It takes the `SubscribeURL` of the message or its `Token`.
- Subscriptions of a FIFO topic have a "Replay" menu: "Start replay", "Edit existing replay", "Stop replay". The dialog asks for a start date and time (prefilled with the start of the archive) and an optional end, in UTC. An end before the start gives "The end time must come after the start time." on the end field. Stored as `ReplayPolicy`. The details show Replay status and the time frame, and refresh every 2 seconds while the status is Pending or Replaying.

## Dashboard (built without a capture)

- h1 "Dashboard". Container "Resources for <region>" with the number of Topics, Platform applications and Subscriptions, each a link to its list. Container "Overview of Amazon SNS" with "Application-to-application (A2A)" and "Application-to-person (A2P)".

## Push notifications (built without a capture)

- List "Platform applications": Name, Push notification platform, ARN. Actions "Delete" (typed "delete") and primary "Create platform application".
- "Create platform application": Application name (errors for an empty name, more than 256 characters, or characters other than letters, numbers, ".", "-" and "_"), Push notification platform (Amazon Device Messaging (ADM), Apple iOS/VoIP/macOS with the checkbox "Use for development in sandbox", Baidu Cloud Push, Firebase Cloud Messaging (FCM), Microsoft Push Notification Service (MPNS), Windows Push Notification Services (WNS)), then the credentials of that platform. Apple and Firebase offer two authentication methods.
- Application page: Details, tabs "Endpoints" (Endpoint ID, Token, Status, User data; "Create application endpoint", "Edit", "Delete") and "Event notifications" (the topics for endpoint created, updated and deleted).
- "Edit platform application": the event topics, and a checkbox "Replace the credentials", because SNS never returns the saved ones. Only the event topics that changed are sent.

## Text messaging (SMS) (built without a capture)

- h1 "Mobile text messaging (SMS)". Containers "Account information" (the SMS sandbox status) and "Text messaging preferences" (Default message type, Default sender ID, Account spend limit, IAM role for delivery status logging, Success sample rate, Amazon S3 bucket for usage reports) with "Edit".

## Left out of Playground

- Publish message: Time to Live (TTL).
- Publishing to a device or a phone number, SMS sandbox destination phone numbers, origination numbers and opted-out numbers (see "Emulator behaviour").
- The event notification "Delivery failure" and the delivery status logging of platform applications: nothing is ever delivered to a device.
- The "New Feature" flash, the KMS error flash, the AWS assistant and Console-to-Code drawers, the help panel.

## Emulator behaviour (probed 2026-11-14)

Checked against the running emulator with the SDK; Playground is built around these.

- **Lambda subscriptions (probed 2026-12-08 on 1.0.1111):** Publish reaches a Lambda endpoint only when the function's resource-based policy allows `sns.amazonaws.com` with `AWS:SourceArn` set to the topic ARN. Without that statement nothing is delivered and nothing reports an error. With it, the function runs about 300 ms after `Publish`. `AddPermission` statement IDs must match `[a-zA-Z0-9-_]+` (no dots) and be at most 100 characters; a second statement with the same ID fails with `ResourceConflictException`.
- Topic attributes are strings. `GetTopicAttributes` on a new topic returns only Policy, Owner, TopicArn, DisplayName, EffectiveDeliveryPolicy and the SubscriptionsConfirmed / Pending / Deleted counts; KmsMasterKeyId, TracingConfig, DeliveryPolicy and MaximumMessageSize appear only once set. FIFO topics add FifoTopic, ContentBasedDeduplication and FifoThroughputScope.
- "Maximum message size" is the `MaximumMessageSize` attribute in bytes (absent means 256 KiB). Publishing above it fails "Message too long".
- The default topic policy differs from the console preview: condition key `AWS:SourceOwner` (not `AWS:SourceAccount`) and another action order.
- `SetTopicAttributes` takes one attribute per call. An empty value clears KmsMasterKeyId, DisplayName, DeliveryPolicy and ArchivePolicy, and brings back the default Policy. MaximumMessageSize, TracingConfig and the sample rates refuse an empty value: `PassThrough` and `0` make the last two disappear again, and a size stays in the answer once set. A DeliveryPolicy is stored and answered as it was sent, with members that SNS does not know. ContentBasedDeduplication on a Standard topic is rejected.
- `CreateTopic` with an existing name returns the existing ARN (Playground answers 409 instead). A FIFO topic name without ".fifo" is rejected. `DeleteTopic` succeeds for a topic that does not exist and removes the topic's subscriptions.
- FIFO topics accept only the `sqs` protocol, require MessageGroupId, and require MessageDeduplicationId unless content-based deduplication is on. Publishing returns a SequenceNumber.
- `Subscribe` with `ReturnSubscriptionArn: true` returns a real ARN even for subscriptions that wait for confirmation (email, email-json, http, https); without it the answer is "pending confirmation". `ListSubscriptions` and `ListSubscriptionsByTopic` show those as `SubscriptionArn: "PendingConfirmation"`, so the console list has no ID or link for them. sqs and lambda subscriptions are confirmed at once.
- A pending subscription cannot be unsubscribed ("Cannot unsubscribe a subscription that is pending confirmation"). Unknown ARNs answer NotFound 404.
- Subscription attributes: `FilterPolicyScope` defaults to MessageAttributes and is only returned with a FilterPolicy; FilterPolicy "" removes both. RedrivePolicy "" and "{}" fail "missing required value"; a `SetSubscriptionAttributes` without an `AttributeValue` removes it. FilterPolicyScope and RawMessageDelivery refuse an empty value. A change of the scope to MessageAttributes is refused while a nested policy is stored, so the policy is set first. RawMessageDelivery is rejected for lambda.
- SNS to SQS delivery needs a queue policy that allows `sns.amazonaws.com` to call `sqs:SendMessage` (condition `aws:SourceArn` = topic ARN); without it messages are dropped silently. Filter policies on message attributes work. Raw delivery sends the bare body with the message attributes; otherwise the body is the SNS JSON envelope.
- **HTTP/S subscriptions:** the confirmation message and later notifications go only to endpoints the emulator serves itself (a Lambda function URL, an API Gateway stage). Nothing is sent to other hosts, and no email is sent. Subscribing the same endpoint again sends the same token once more. `ConfirmSubscription` works with it; another token answers 400 "Invalid parameter: Token".
- **Delivery status logging** works: entries appear in the log group `sns/<region>/<account id>/<topic name>`. An empty role ARN clears it; an empty sample rate is refused.
- **Archive policy:** only FIFO topics accept it, with 1 to 365 days. `GetTopicAttributes` then adds `BeginningArchiveTime`. A topic with an active archive policy cannot be deleted (400 "Topic cannot be deleted as it has an active archive policy."). A `ReplayPolicy` on a subscription delivers the archived messages again and sets `ReplayStatus`; an empty value clears it.
- **Mobile push:** applications and endpoints are stored, and the topics for endpoint events receive their messages. Credentials are checked by form only: a Firebase API key must start with `AIza` and have 39 characters, Apple and MPNS need PEM text. `Publish` to an endpoint answers 501.
- **SMS:** the preferences are stored and checked. `SetSMSAttributes` keeps the attributes that a request leaves out. The account is always in the sandbox. `CreateSMSSandboxPhoneNumber` answers 400 "No origination entities available to send" and the number can never be verified. `Publish` to a phone number answers 501.
