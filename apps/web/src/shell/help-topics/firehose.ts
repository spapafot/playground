import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/firehose/latest/dev/what-is-this-service.html',
  topics: {
    'Firehose streams': `
      A Firehose stream takes records and delivers them to one destination, here Amazon S3 or an HTTP
      endpoint. It collects them for some time first, and can change them with a Lambda function on
      the way. It keeps no records: to read them more than once, use a Kinesis data stream.
    `,
    'Create Firehose stream': `
      Choose where the records come from and where they go, then the bucket or the endpoint. The other
      settings have values that work. A short buffer interval helps to see a result soon: with 0
      seconds the records arrive after about a second. The source, the destination and dynamic
      partitioning can't be changed later.
    `,
    Source: `
      With Direct PUT, applications send records to the Firehose stream with PutRecord or
      PutRecordBatch, and so do other services such as Amazon SNS or CloudWatch Logs. With Amazon
      Kinesis Data Streams, Firehose reads the records of a data stream, and applications write to
      that one.
    `,
    Destination: `
      Amazon S3 gets objects with many records each. An HTTP endpoint gets a POST request with the
      records as base64 in JSON, and has to answer with the request ID and a timestamp. A bucket is
      needed for an endpoint too: it gets the records that could not be delivered.
    `,
    'Transform source records with AWS Lambda': `
      Firehose sends a batch of records to the function. The function returns each one with its
      recordId, a result and the data as base64. The result is Ok, Dropped or ProcessingFailed.
      Records that failed go to the bucket, below the error output prefix and processing-failed/.
      Make sure that the function exists: in the emulator the records are lost otherwise, without a
      message. AWS also needs the permission of the role to invoke it, which the emulator does not
      check.
    `,
    'Decompress source records from Amazon CloudWatch Logs': `
      CloudWatch Logs sends the events of a subscription filter compressed. With the decompression the
      destination gets readable JSON, and with the message extraction only the text of the log events.
      Such a stream refuses records from anywhere else, also the demo data. Create the subscription
      filter with the AWS CLI or an SDK, or in the CloudWatch console.
    `,
    'Destination settings': `
      What is delivered where. Records that wait in the buffer go out with the settings of the moment
      when they are delivered, so a change also counts for records that came before it. For a stream
      with an existing role, make sure that the role may write to a new bucket: in the emulator the
      records are lost otherwise, without a message.
    `,
    'Dynamic partitioning': `
      Puts records with different values into different folders of the bucket, for example one folder
      for each customer. The value comes from the JSON of the record with a JQ expression, or from the
      partition keys that a Lambda function returns. Use the keys in the bucket prefix, as in
      customer=!{partitionKeyFromQuery:customer}/. Records without a value for a key go to the error
      output prefix.
    `,
    'S3 prefix time zone': `
      Counts for the date in the names of the objects and for !{timestamp:...} in a prefix. Without
      another choice it is UTC.
    `,
    'Encryption for data records': `
      Amazon S3 encrypts the objects with the default encryption of the bucket. Choose a key here to
      use another one for this stream. On AWS the role of the stream needs kms:GenerateDataKey and
      kms:Decrypt for the key. The emulator delivers without them too.
    `,
    'HTTP endpoint': `
      Firehose sends the records in a POST request and waits for an answer with the status 200 and a
      JSON body with the same requestId and a timestamp. The emulator only reaches its own addresses.
      A function URL of a Lambda function is an easy endpoint for a test. The access key comes in the
      header X-Amz-Firehose-Access-Key, and the parameters in X-Amz-Firehose-Common-Attributes.
    `,
    'Backup settings': `
      Keeps the records as they came, before a transformation, in a bucket of your choice. For a
      delivery to Amazon S3 the backup can't be turned off again. An HTTP endpoint always has one: for
      the records that it did not take, or for all of them. A backup is written after 60 seconds at
      the earliest.
    `,
    'Server-side encryption': `
      Encrypts the records while Firehose keeps them for the delivery. It is only for Direct PUT, as a
      Kinesis data stream has an encryption of its own. Choose the key that AWS owns or one of the
      account. It takes some seconds to turn on or off.
    `,
    'Amazon CloudWatch error logging': `
      AWS writes the errors of a delivery to a log group. The emulator keeps the setting, but makes no
      log group and writes nothing. Look for failed records in the bucket instead, below the error
      output prefix.
    `,
    'Service access': `
      The role that Firehose uses to write to the bucket, to invoke the function and to read the
      Kinesis data stream. A new role from here gets the permissions for this stream, and Playground
      adjusts them when you change the settings. A role that you made elsewhere stays as it is, so
      check its policies yourself.
    `,
    'Firehose stream': `
      The state and the settings of one stream. It takes records and changes as soon as it is active,
      about three seconds after it was created. Open "Test with demo data" to send records from here.
    `,
    'Test with demo data': `
      Sends ten made-up records a second to the stream until you stop it or leave the page. They
      arrive at the destination together with your own records, once the buffer interval is over or the
      buffer is full.
    `,
    'Firehose stream metrics': `
      What came in and what was delivered. The numbers come from CloudWatch, one value a minute, and
      can be a minute late. The emulator counts the records that are put into the stream, but not those
      from a Kinesis data stream, and only deliveries to Amazon S3. The graphs for the rest are missing
      here.
    `,
  },
};
