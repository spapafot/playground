const ACCOUNT_ID_POSITION = 4;
const INDENT = 2;

const STREAM_ACTIONS = [
  'kinesis:DescribeStreamSummary',
  'kinesis:ListShards',
  'kinesis:GetShardIterator',
  'kinesis:GetRecords',
];
const CONSUMER_ACTIONS = ['kinesis:DescribeStreamConsumer', 'kinesis:SubscribeToShard'];

/** A policy to start from: the account may read. Kinesis wants its ARN as the only resource. */
export function starterPolicy(arn: string, isConsumer: boolean): string {
  const accountId = arn.split(':')[ACCOUNT_ID_POSITION] ?? '';
  return JSON.stringify(
    {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowRead',
          Effect: 'Allow',
          Principal: { AWS: `arn:aws:iam::${accountId}:root` },
          Action: isConsumer ? CONSUMER_ACTIONS : STREAM_ACTIONS,
          Resource: arn,
        },
      ],
    },
    null,
    INDENT,
  );
}
