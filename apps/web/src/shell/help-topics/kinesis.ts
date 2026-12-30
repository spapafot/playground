import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/streams/latest/dev/introduction.html',
  topics: {
    'Data streams': `
      A data stream takes records from producers and keeps them in order for one or more consumers.
      A record has a partition key and any data. It stays in the stream until the retention period is
      over, also after it was read. The records are spread over the shards of the stream, and the
      order holds within one shard.
    `,
    'Create data stream': `
      A stream needs only a name and a capacity mode. The other settings start with the values in the
      table on this page, and you can change each of them later. Applications find the stream by its
      name or its ARN, for example with the PutRecord operation of the Kinesis API.
    `,
    'Data stream capacity': `
      In provisioned mode you set the number of shards yourself. Each one takes up to 1 MiB and 1,000
      records per second, and gives up to 2 MiB per second. A write above that is refused, and the
      producer has to try again. In on-demand mode AWS adjusts the shards to the traffic. The emulator
      does not: a new on-demand stream has 4 shards there and keeps them. You can switch between the
      modes later. A stream that you switch to on-demand keeps the shards that it has.
    `,
    'Provisioned shards': `
      One change can at most double the number of open shards, or halve it. For a larger step, save
      several times. Kinesis splits or merges shards for it: the old ones are closed, and their
      records stay readable until the retention period is over. The data viewer lists the closed
      shards too.
    `,
    'Record distribution strategy': `
      Decides which shard a record goes to. With "User set", all records with the same partition key
      go to the same shard, so their order is kept. With "Auto", Kinesis spreads the records evenly
      over the shards, whatever their partition key is, and their order is not kept.
    `,
    'Maximum record size': `
      The largest record that the stream takes, with 1024 KiB at first and 10240 KiB at most. Kinesis
      refuses a larger record. Check the consumers before you raise the value: a consumer has to be
      able to handle records of that size.
    `,
    'Data stream': `
      The state and the settings of one stream. Kinesis changes one setting at a time, so the edit
      buttons are off until the stream is active again. The data viewer shows the records in a shard,
      and the monitoring tab shows how much was written and read.
    `,
    'Consumers using enhanced fan-out': `
      Applications that read with GetRecords share the 2 MiB per second of a shard. A consumer with
      enhanced fan-out has its own 2 MiB per second, and Kinesis pushes the records to it. Register
      the consumer here and give its ARN to the application, which then calls SubscribeToShard.
    `,
    'Stream metrics': `
      What was written to the stream and read from it. The numbers come from CloudWatch, one value a
      minute, and can be a minute late. The emulator does not write the latencies and the exceeded
      throughput, so the graphs for them are missing here. Reading with the data viewer counts too.
    `,
    Encryption: `
      Kinesis encrypts new records with an AWS KMS key before it stores them, and decrypts them when
      they are read. Records that were in the stream before stay as they are. Take care of the key: when
      it is disabled or deleted, Kinesis refuses every new record.
    `,
    'Data retention': `
      How long a record can be read after it arrived, from 24 hours up to 365 days. A longer period
      also counts for the records that are in the stream already. With a shorter one, older records are
      no longer available. The emulator keeps at most 10,000 records or 16 MiB in a shard, and drops the
      oldest ones above that, whatever the period is.
    `,
    'Enhanced (shard-level) metrics': `
      CloudWatch always gets the metrics of the whole stream. Choose metrics here to get them for each
      shard as well, with the dimensions StreamName and ShardId. You find them in the CloudWatch
      console under the namespace AWS/Kinesis. That helps to find a shard with more traffic than the
      others.
    `,
    'Resource based policy': `
      Lets users, roles and other accounts use the stream or the consumer without a policy of their
      own. The policy is JSON, and its Resource has to be the ARN of this stream or consumer. There is
      one policy for each of them, with as many statements as you need.
    `,
    'Starting position': `
      Where in the shard the reading starts. Latest shows only records that arrive from now on: choose
      Get records first, then Next records for what came since. Trim horizon starts with the oldest
      record. A sequence number starts at or after that record, and a timestamp with the first record
      that arrived then or later.
    `,
  },
};
