import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  S3Client,
  CreateBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  ListBucketsCommand,
  DeleteObjectCommand,
  DeleteBucketCommand,
} from '@aws-sdk/client-s3';
import {
  SQSClient,
  CreateQueueCommand,
  GetQueueAttributesCommand,
  SetQueueAttributesCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  DeleteQueueCommand,
} from '@aws-sdk/client-sqs';
import {
  EventBridgeClient,
  CreateEventBusCommand,
  PutRuleCommand,
  PutTargetsCommand,
  PutEventsCommand,
  RemoveTargetsCommand,
  DeleteRuleCommand,
  DeleteEventBusCommand,
} from '@aws-sdk/client-eventbridge';

const sessionDirectory =
  process.env.PLAYGROUND_SESSION_DIR ??
  path.join(os.homedir(), '.aws', 'emulator', process.env.EMULATOR_PORT ?? '9297');
const text = fs.readFileSync(
  process.env.PLAYGROUND_CREDENTIALS_FILE ?? path.join(sessionDirectory, 'emulator_credentials'),
  'utf8',
);
const readKey = (name) => text.match(new RegExp(`^${name}\\s*=\\s*(.+)$`, 'm'))?.[1].trim();
const credentials = {
  accessKeyId: readKey('aws_access_key_id'),
  secretAccessKey: readKey('aws_secret_access_key'),
};
assert.ok(credentials.accessKeyId && credentials.secretAccessKey, 'Emulator credentials exist');
const config = {
  endpoint: process.env.AWS_ENDPOINT_URL ?? 'http://127.0.0.1:4566',
  credentials,
  region: 'us-east-1',
  maxAttempts: 1,
};
const s3 = new S3Client({ ...config, forcePathStyle: true });
const sqs = new SQSClient({ ...config, useQueueUrlAsEndpoint: false });
const events = new EventBridgeClient(config);
const suffix = `${Date.now()}-${process.pid}`;
const bucket = `playground-docker-${suffix}`;
const bus = `playground-docker-${suffix}`;
const rule = 'orders';
const key = 'folder/a space + unicode-λ.bin';
const payload = Buffer.from([0, 1, 2, 127, 128, 254, 255]);

try {
  const initial = await s3.send(new ListBucketsCommand({}));
  if (process.env.EXPECT_EMPTY === '1') {
    assert.equal(initial.Buckets?.length ?? 0, 0, 'Restart clears resources');
  }
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: payload,
      Metadata: { test: 'docker' },
      ContentType: 'application/octet-stream',
    }),
  );
  const listing = await s3.send(new ListObjectsV2Command({ Bucket: bucket }));
  assert.equal(listing.Contents?.[0].Key, key);
  const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  assert.deepEqual(Buffer.from(await object.Body.transformToByteArray()), payload);
  assert.equal(object.Metadata.test, 'docker');
  assert.equal(object.ContentType, 'application/octet-stream');
  await assert.rejects(
    s3.send(new GetObjectCommand({ Bucket: bucket, Key: 'missing' })),
    (error) => error.$metadata?.httpStatusCode === 404,
  );

  const wrongClient = new S3Client({
    ...config,
    forcePathStyle: true,
    credentials: { accessKeyId: 'invalid', secretAccessKey: 'invalid' },
  });
  try {
    await assert.rejects(
      wrongClient.send(new ListBucketsCommand({})),
      (error) => error.$metadata?.httpStatusCode === 403,
    );
  } finally {
    wrongClient.destroy();
  }
  console.log(
    'PASS S3: signed requests, default SDK checksums, binary data, metadata, lists and errors.',
  );

  const queue = await sqs.send(new CreateQueueCommand({ QueueName: `pg-${suffix}` }));
  const { Attributes: attributes } = await sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: queue.QueueUrl,
      AttributeNames: ['QueueArn'],
    }),
  );
  try {
    await events.send(new CreateEventBusCommand({ Name: bus }));
    const ruleResult = await events.send(
      new PutRuleCommand({
        EventBusName: bus,
        Name: rule,
        EventPattern: JSON.stringify({ source: ['playground.test'] }),
      }),
    );
    await sqs.send(
      new SetQueueAttributesCommand({
        QueueUrl: queue.QueueUrl,
        Attributes: {
          Policy: JSON.stringify({
            Version: '2012-10-17',
            Statement: [
              {
                Effect: 'Allow',
                Principal: { Service: 'events.amazonaws.com' },
                Action: 'sqs:SendMessage',
                Resource: attributes.QueueArn,
                Condition: { ArnEquals: { 'aws:SourceArn': ruleResult.RuleArn } },
              },
            ],
          }),
        },
      }),
    );
    const targets = await events.send(
      new PutTargetsCommand({
        EventBusName: bus,
        Rule: rule,
        Targets: [{ Id: 'queue', Arn: attributes.QueueArn }],
      }),
    );
    assert.equal(targets.FailedEntryCount, 0);
    const published = await events.send(
      new PutEventsCommand({
        Entries: [
          {
            EventBusName: bus,
            Source: 'playground.test',
            DetailType: 'OrderCreated',
            Detail: JSON.stringify({ orderId: 'docker-test' }),
          },
        ],
      }),
    );
    assert.equal(published.FailedEntryCount, 0);
    const received = await sqs.send(
      new ReceiveMessageCommand({
        QueueUrl: queue.QueueUrl,
        WaitTimeSeconds: 5,
        MaxNumberOfMessages: 1,
      }),
    );
    assert.equal(received.Messages?.length, 1);
    assert.equal(JSON.parse(received.Messages[0].Body).detail.orderId, 'docker-test');
    await sqs.send(
      new DeleteMessageCommand({
        QueueUrl: queue.QueueUrl,
        ReceiptHandle: received.Messages[0].ReceiptHandle,
      }),
    );
    console.log('PASS EventBridge → SQS: rule matching, delivery, receive and acknowledge.');
  } finally {
    await events.send(new RemoveTargetsCommand({ EventBusName: bus, Rule: rule, Ids: ['queue'] }));
    await events.send(new DeleteRuleCommand({ EventBusName: bus, Name: rule }));
    await events.send(new DeleteEventBusCommand({ Name: bus }));
    await sqs.send(new DeleteQueueCommand({ QueueUrl: queue.QueueUrl }));
  }
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  await s3.send(new DeleteBucketCommand({ Bucket: bucket }));
  // Deliberately leave a resource so the restart test can prove that state is ephemeral.
  await s3.send(new CreateBucketCommand({ Bucket: 'playground-restart-marker' }));
} finally {
  s3.destroy();
  sqs.destroy();
  events.destroy();
}
