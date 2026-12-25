import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/sns/latest/dg/welcome.html',
  topics: {
    'Topic type': `
      A standard topic delivers a message at least once, in no fixed order, to every kind of
      endpoint.

      A FIFO topic keeps the order of messages, removes duplicates and delivers to SQS queues. The
      type cannot be changed later.
    `,
    'Display name': `
      The name that receivers see as the sender, for example in the From line of an email. It is
      optional.
    `,
    'Access policy': `
      The access policy is a JSON document on the topic that says who may publish to it and who may
      subscribe to it. By default only the owner of the topic can.

      An AWS service or another account needs a statement here before it can publish.
    `,
    'Content-based message deduplication': `
      When this is on, the topic computes the deduplication ID of a message from its body. A second
      message with the same body within 5 minutes is accepted but not delivered.

      When it is off, the publisher has to send a deduplication ID with every message.
    `,
    'High throughput': `
      Sets whether the publishing quota and the deduplication of a FIFO topic apply to the whole
      topic or to each message group. The scope of a message group gives a much higher throughput.
    `,
    'Archive policy': `
      A FIFO topic can store its messages for up to 365 days. A subscriber can then replay them, for
      example to repeat a failed process or to fill a new application.

      While a topic has an archive policy, it cannot be deleted.
    `,
    'Delivery policy (HTTP/S)': `
      Decides how Amazon SNS tries again when an HTTP or HTTPS endpoint does not answer: how often,
      with which delays, and at most how many messages per second.

      A subscription can have its own delivery policy, which replaces the one of the topic.
    `,
    'Delivery status logging': `
      Amazon SNS can write the result of each delivery to CloudWatch Logs: whether the endpoint
      accepted the message, its answer and how long it took.

      Choose the protocols to log, the IAM roles that may write the logs and the percentage of
      successful deliveries to sample.
    `,
    'Message delivery status logging': `
      Amazon SNS can write the result of each delivery to CloudWatch Logs: whether the endpoint
      accepted the message, its answer and how long it took.

      Choose the protocols to log, the IAM roles that may write the logs and the percentage of
      successful deliveries to sample.
    `,
    'Active tracing': `
      With active tracing, AWS X-Ray follows a message from the publisher through the topic to its
      subscribers. It shows where time is spent and where errors occur.
    `,
    'Maximum message size': `
      The topic refuses messages that are larger than this. The size includes the body and the
      message attributes.
    `,
    'Message attributes': `
      Attributes carry structured data next to the body. Subscribers can use them without reading
      the body, and a subscription filter policy can decide by them which messages to deliver.
    `,
    'Redrive policy (dead-letter queue)': `
      Names an SQS queue that receives the messages that this subscription could not deliver.
      Without it, a message is lost after the last try.

      The queue needs an access policy that allows the topic to send messages to it.
    `,
    'Subscription confirmation': `
      A new subscription starts as Pending confirmation until its endpoint confirms it with the
      token that Amazon SNS sends. This keeps anyone from subscribing an address that is not theirs.

      SQS queues and Lambda functions in the same account are confirmed automatically.
    `,
    'Subscription filter policy': `
      A JSON policy that selects which messages of the topic this subscription receives. It can look
      at the message attributes or at the message body.

      Without a filter policy the subscription receives every message.
    `,
  },
};
