import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl:
    'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Introduction.html',
  topics: {
    Tables: `
      A table holds items, and each item is a set of attributes. Every item needs the primary key
      that you define when you create the table. All other attributes are free and can differ from
      item to item.
    `,
    'Table details': `
      A primary key is a partition key alone, or a partition key with a sort key. DynamoDB spreads
      items over storage by their partition key. Items with the same partition key are kept
      together, ordered by the sort key.

      Choose a partition key with many different values, so that the load spreads evenly.
    `,
    'General information': `
      The key schema, capacity mode, status and ARN of the table. The item count and the table size
      are estimates that AWS updates about every six hours.
    `,
    'Table class': `
      DynamoDB Standard fits most tables. DynamoDB Standard-Infrequent Access stores data for less
      but charges more for reads and writes. It fits tables whose storage is the larger part of the
      cost, such as logs or old orders.
    `,
    'Read/write capacity': `
      On-demand charges for each request and scales by itself. Provisioned reserves a number of
      reads and writes per second, which costs less for a steady and known load.

      Auto scaling can adjust provisioned capacity between limits that you set.
    `,
    'Read/write capacity settings': `
      On-demand charges for each request and scales by itself. Provisioned reserves a number of
      reads and writes per second, which costs less for a steady and known load.

      One read unit is one strongly consistent read per second of an item up to 4 KB. One write unit
      is one write per second of an item up to 1 KB.
    `,
    'Warm throughput': `
      The number of reads and writes per second that the table can serve at once, without time to
      scale. DynamoDB raises it as the table is used. You can raise it in advance before a large
      event. It cannot be lowered.
    `,
    'Secondary indexes': `
      An index lets you query a table by attributes other than its primary key. A global secondary
      index has its own partition key and can be added at any time. A local secondary index shares
      the partition key of the table and exists only from the creation of the table.
    `,
    'Global secondary indexes': `
      A global secondary index has its own partition key and an optional sort key, so you can query
      the table in another way. DynamoDB keeps it up to date with every write.

      Its reads are eventually consistent. Attributes that are not projected into the index cannot
      be read from it.
    `,
    'Local secondary indexes': `
      A local secondary index has the partition key of the table and another sort key. It supports
      strongly consistent reads.

      It can be created only together with the table, and it stays until the table is deleted.
    `,
    'Vector indexes': `
      A vector index finds the items whose vectors are most similar to the vector you search with.
      Applications use it for semantic search and recommendations.

      You name the attribute that holds the vector, the number of dimensions and how the distance is
      measured.
    `,
    'Index details': `
      The keys of the index, the attributes that it copies from the table (the projection) and its
      capacity.

      A small projection keeps the index small and its writes cheap. A query that needs an attribute
      outside the projection has to read the table as well.
    `,
    'Encryption at rest': `
      DynamoDB always encrypts tables. Choose who owns the key: DynamoDB, AWS in your account
      (aws/dynamodb), or you.

      With your own AWS KMS key you decide who may use it. The table cannot be read while that key
      is disabled.
    `,
    Encryption: `
      DynamoDB always encrypts tables. Choose who owns the key: DynamoDB, AWS in your account
      (aws/dynamodb), or you.
    `,
    'Deletion protection': `
      While deletion protection is on, nobody can delete the table by mistake. Turn it off first if
      you want to delete the table.
    `,
    'Resource-based policy': `
      A JSON policy on the table that says which accounts, users and roles may use it, also from
      other accounts. It applies next to the IAM policies of the caller. Indexes need their own
      statements.
    `,
    'Time to Live (TTL)': `
      Name an attribute that holds an expiry time as a Unix timestamp in seconds. DynamoDB deletes
      an item some time after that moment, at no cost.

      Expired items can still show up in results for a while. Filter them out if that matters.
    `,
    Triggers: `
      A trigger is a Lambda function that runs when items of the table change. It reads the changes
      from the DynamoDB stream of the table, so the stream must be on.
    `,
    'DynamoDB stream details': `
      The stream records every change of an item for 24 hours, in the order of the changes to that
      item. The view type decides what a record contains: only the keys, the new item, the old item
      or both.
    `,
    'Amazon Kinesis data stream details': `
      DynamoDB can copy every change of an item to a Kinesis data stream. Compared with a DynamoDB
      stream, records can be kept longer and more consumers can read them.

      Records can arrive twice or out of order. Use their timestamps to sort them.
    `,
    'Point-in-time recovery': `
      Continuous backups let you restore the table to any second of the recovery period, which is up
      to 35 days. A restore always creates a new table.
    `,
    Backups: `
      An on-demand backup is a full copy of the table that you keep as long as you want. Backups do
      not use the capacity of the table and do not slow it down.
    `,
    'Backup settings': `
      Name the backup and choose the table to copy. The backup contains the data, the indexes and
      the capacity settings at this moment. A restore does not bring back tags, TTL, streams or auto
      scaling policies.
    `,
    'Restore table': `
      A restore writes the backup into a new table. You can choose another table name, leave out
      secondary indexes and choose another encryption key.

      Set up auto scaling, IAM policies, alarms, tags, streams and TTL again afterwards.
    `,
    'Exports to S3': `
      An export writes the data of a table to a bucket, as DynamoDB JSON or Amazon Ion. It reads
      from the continuous backup, so it does not use the capacity of the table. Point-in-time
      recovery must be on.
    `,
    'Export settings': `
      Choose a full export, which is the table at one moment, or an incremental export, which holds
      only the changes of a period. Then choose the format and the encryption of the files.
    `,
    'Imports from S3': `
      An import reads files from a bucket into a new table. It does not need write capacity. You
      cannot import into a table that exists already.
    `,
    'Import options': `
      Tell DynamoDB where the files are and what they look like: CSV, DynamoDB JSON or Amazon Ion,
      compressed or not. For CSV you can name the columns yourself or take them from the first line.
    `,
    'Bulk put items': `
      Writes many items at once from JSON that you type or paste. An item that has the same primary
      key as a stored item replaces it.
    `,
    'Scan, query or search items': `
      A query reads the items of one partition key and can narrow them by the sort key. It is fast
      and cheap. A scan reads the whole table or index and filters afterwards, so it costs capacity
      for every item it reads.

      A search finds the items whose vectors are closest to the vector you enter.
    `,
    'PartiQL editor': `
      PartiQL is a query language that looks like SQL. Use it to select, insert, update and delete
      items.

      A SELECT without the partition key in its WHERE clause reads the whole table.
    `,
    Alarms: `
      The CloudWatch alarms that watch metrics of this table, for example throttled requests or
      consumed capacity.
    `,
    'CloudWatch alarms': `
      An alarm watches one metric of the table and changes its state when the metric crosses a
      limit. It can then send a message to an SNS topic.
    `,
    'CloudWatch metrics': `
      DynamoDB sends metrics such as consumed capacity, throttled requests and latency to
      CloudWatch. Use them to see whether the capacity of the table fits its load.
    `,
  },
};
