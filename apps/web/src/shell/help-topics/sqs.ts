import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl:
    'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/welcome.html',
  topics: {
    'Queue details': `
      The name, type, ARN and URL of the queue, with the number of messages that wait for a
      consumer, are in flight or are delayed.

      Applications send and receive messages with the URL. IAM policies and other services use the
      ARN. The message counts are approximate.
    `,
    Configuration: `
      These settings decide how long the queue keeps a message, how long a received message stays
      hidden, and how long the queue waits for messages before it answers a consumer.

      You can change them at any time. A change can take up to a minute to reach the whole queue,
      and up to 15 minutes for the message retention period. A shorter retention period also
      applies to the messages that are in the queue already.
    `,
    'Visibility timeout': `
      After a consumer receives a message, the queue hides it from other consumers for this time.
      The consumer deletes the message when it is done. If it does not, the message becomes visible
      again and can be received a second time.

      Choose a time that is longer than your consumer normally needs for one message. The maximum is
      12 hours.
    `,
    'Message retention period': `
      How long the queue keeps a message that nobody deletes. After this time the queue removes the
      message for good.

      The range is 1 minute to 14 days, and the default is 4 days. A message keeps its original age
      when it moves to a dead-letter queue of a standard queue.
    `,
    'Delivery delay': `
      New messages stay invisible for this time before a consumer can receive them. Use it when a
      consumer needs a moment before it can work on the message.

      The maximum is 15 minutes. A standard queue also accepts a delay for one single message.
    `,
    'Maximum message size': `
      The queue refuses messages that are larger than this. The size includes the body and the
      message attributes.

      For larger content, store it in Amazon S3 and send a reference to it.
    `,
    'Receive message wait time': `
      How long a receive request waits for a message when the queue is empty. With 0 the request
      returns at once (short polling). With 1 to 20 seconds it waits (long polling), which gives
      fewer empty answers and lower costs.
    `,
    Encryption: `
      The queue can encrypt the body of its messages while it stores them. With an Amazon SQS key
      (SSE-SQS) there is nothing to manage. With an AWS KMS key (SSE-KMS) you control who may use
      the key, and its use can be audited.

      The queue name, its attributes and the message metadata are not encrypted.
    `,
    'Access policy': `
      The access policy is a JSON document on the queue that says which accounts, users, roles and
      services may use it, and for which actions.

      You need it when another account or an AWS service, such as an SNS topic or an S3 bucket,
      sends messages to the queue. Access for your own users can also come from their IAM policies.
    `,
    'Dead-letter queue': `
      A dead-letter queue collects messages that consumers could not process. When a message was
      received more often than the maximum receives value and was not deleted, the source queue
      moves it there.

      It must have the same type as the source queue: standard for standard, FIFO for FIFO.
    `,
    'Redrive allow policy': `
      This setting on a dead-letter queue decides which source queues may use it: all queues, only
      the queues that you name, or none.
    `,
    'Redrive configuration': `
      A redrive moves messages out of a dead-letter queue, for example after you fixed the consumer.
      Messages go back to their source queue or to another queue that you choose.

      The velocity limits how many messages are moved per second.
    `,
    'Dead-letter queue redrive tasks': `
      Each time you start a redrive, a task moves the messages out of this dead-letter queue. The
      table shows recent tasks, how many messages they moved and whether they finished.

      One queue can have one active task at a time.
    `,
    'Send message': `
      Sends one message to the queue. The body can be any text, for example JSON. Use it to test a
      consumer or to put a message back that was lost.
    `,
    'Receive messages': `
      Polls the queue and lists the messages that it returns. A received message is in flight until
      its visibility timeout ends, so other consumers do not see it while you look at it.

      Each poll also raises the receive count of a message. A message can therefore reach its
      dead-letter queue because of polling here.
    `,
    'Message attributes': `
      Attributes carry structured data next to the body, such as a timestamp or a signature. Each
      has a name, a type (String, Number or Binary) and a value. A message can have up to 10.
    `,
    'Message group ID': `
      A FIFO queue delivers the messages of one group in the order in which they were sent, one
      after the other. Messages of different groups can be processed at the same time.

      On a standard queue a group ID turns on fair queues, which keep one busy tenant from delaying
      the others.
    `,
    'Message deduplication ID': `
      A FIFO queue accepts a second message with the same ID within 5 minutes but does not deliver
      it.

      With content-based deduplication the queue computes the ID from the body, so you can leave the
      field empty.
    `,
    'SNS subscriptions': `
      The Amazon SNS topics that send their messages to this queue. The queue receives them only
      when its access policy allows the topic to send messages.
    `,
    'Amazon SNS topic': `
      Choose the topic whose messages the queue should receive. The console also adds a statement to
      the access policy of the queue, so that the topic may send messages to it.
    `,
    'Lambda triggers': `
      The Lambda functions that process messages of this queue. Lambda polls the queue, calls the
      function with a batch of messages and deletes the messages of a batch that succeeded.
    `,
    'Lambda function': `
      Choose the function that processes the messages. Its execution role needs permission to
      receive and delete messages of this queue and to read the queue attributes.
    `,
  },
};
