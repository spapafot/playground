import type { RoleGrant } from '../role-permissions.js';
import {
  isPythonRuntime,
  NODE_HANDLER,
  PYTHON_HANDLER,
  type StarterCode,
  type SupportedRuntime,
} from './default-code.js';

/** A sample function with the trigger it is written for. */
export interface Blueprint {
  id: string;
  name: string;
  description: string;
  /** The source to pick in Add trigger; null for a sample that any event can start. */
  triggerSource: string | null;
  /** What the sample calls beside CloudWatch Logs; added to a new execution role. */
  grants: RoleGrant[];
  node: string;
  python: string;
}

const HELLO_WORLD: Blueprint = {
  id: 'hello-world',
  name: 'Hello world function',
  description: 'A starter AWS Lambda function.',
  triggerSource: null,
  grants: [],
  node: `export const handler = async (event) => {
  console.log('Received event:', JSON.stringify(event, null, 2));
  return event.key1 ?? 'Hello from Lambda!';
};
`,
  python: `import json

def lambda_handler(event, context):
    print('Received event:', json.dumps(event, indent=2))
    return event.get('key1', 'Hello from Lambda!')
`,
};

const GET_S3_OBJECT: Blueprint = {
  id: 'get-s3-object',
  name: 'Get S3 object',
  description: 'An Amazon S3 trigger that retrieves metadata for the object that has been updated.',
  triggerSource: 's3',
  grants: [
    { purpose: 'BlueprintS3Read', actions: ['s3:GetObject'], resources: ['arn:aws:s3:::*'] },
  ],
  node: `import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';

const s3 = new S3Client();

export const handler = async (event) => {
  const { bucket, object } = event.Records[0].s3;
  // S3 sends the key URL encoded, with "+" for a space
  const key = decodeURIComponent(object.key.replace(/\\+/g, ' '));
  const { ContentType } = await s3.send(new HeadObjectCommand({ Bucket: bucket.name, Key: key }));
  console.log('CONTENT TYPE:', ContentType);
  return ContentType;
};
`,
  python: `from urllib.parse import unquote_plus

import boto3

s3 = boto3.client('s3')

def lambda_handler(event, context):
    record = event['Records'][0]['s3']
    # S3 sends the key URL encoded, with "+" for a space
    key = unquote_plus(record['object']['key'])
    response = s3.head_object(Bucket=record['bucket']['name'], Key=key)
    print('CONTENT TYPE:', response['ContentType'])
    return response['ContentType']
`,
};

const PROCESS_SQS_MESSAGES: Blueprint = {
  id: 'process-sqs-messages',
  name: 'Process messages in an SQS queue',
  description: 'An Amazon SQS trigger that logs the messages of a queue.',
  triggerSource: 'sqs',
  grants: [
    {
      purpose: 'BlueprintSqsPoller',
      actions: ['sqs:ReceiveMessage', 'sqs:DeleteMessage', 'sqs:GetQueueAttributes'],
      resources: ['arn:aws:sqs:*'],
    },
  ],
  node: `export const handler = async (event) => {
  for (const { messageId, body } of event.Records) {
    console.log('Message', messageId, body);
  }
  return \`Processed \${event.Records.length} messages.\`;
};
`,
  python: `def lambda_handler(event, context):
    for record in event['Records']:
        print('Message', record['messageId'], record['body'])
    return f"Processed {len(event['Records'])} messages."
`,
};

const PROCESS_SNS_MESSAGE: Blueprint = {
  id: 'process-sns-message',
  name: 'Process messages of an SNS topic',
  description: 'An Amazon SNS trigger that logs the message pushed to the SNS topic.',
  triggerSource: 'sns',
  grants: [],
  node: `export const handler = async (event) => {
  const message = event.Records[0].Sns.Message;
  console.log('From SNS:', message);
  return message;
};
`,
  python: `def lambda_handler(event, context):
    message = event['Records'][0]['Sns']['Message']
    print('From SNS:', message)
    return message
`,
};

const PROCESS_TABLE_UPDATES: Blueprint = {
  id: 'process-dynamodb-updates',
  name: 'Process updates made to a DynamoDB table',
  description: 'An Amazon DynamoDB trigger that logs the updates made to a table.',
  triggerSource: 'dynamodb',
  grants: [
    {
      purpose: 'BlueprintStreamReader',
      actions: [
        'dynamodb:DescribeStream',
        'dynamodb:GetRecords',
        'dynamodb:GetShardIterator',
        'dynamodb:ListStreams',
      ],
      resources: ['*'],
    },
  ],
  node: `export const handler = async (event) => {
  for (const { eventName, dynamodb } of event.Records) {
    console.log(eventName, JSON.stringify(dynamodb));
  }
  return \`Processed \${event.Records.length} records.\`;
};
`,
  python: `import json

def lambda_handler(event, context):
    for record in event['Records']:
        print(record['eventName'], json.dumps(record['dynamodb']))
    return f"Processed {len(event['Records'])} records."
`,
};

const PROCESS_STREAM_RECORDS: Blueprint = {
  id: 'process-kinesis-records',
  name: 'Process records sent to a Kinesis stream',
  description: 'An Amazon Kinesis trigger that logs the data sent to a stream.',
  triggerSource: 'kinesis',
  grants: [
    {
      purpose: 'BlueprintStreamReader',
      actions: [
        'kinesis:DescribeStream',
        'kinesis:DescribeStreamSummary',
        'kinesis:GetRecords',
        'kinesis:GetShardIterator',
        'kinesis:ListShards',
      ],
      resources: ['*'],
    },
  ],
  node: `export const handler = async (event) => {
  for (const { kinesis } of event.Records) {
    const data = Buffer.from(kinesis.data, 'base64').toString('utf-8');
    console.log('Decoded data:', data);
  }
  return \`Processed \${event.Records.length} records.\`;
};
`,
  python: `import base64

def lambda_handler(event, context):
    for record in event['Records']:
        data = base64.b64decode(record['kinesis']['data']).decode('utf-8')
        print('Decoded data:', data)
    return f"Processed {len(event['Records'])} records."
`,
};

const HTTP_MICROSERVICE: Blueprint = {
  id: 'http-microservice',
  name: 'Create a microservice that interacts with a DDB table',
  description:
    'A simple backend (read and write to DynamoDB) with an HTTP endpoint using Amazon API Gateway. GET reads the table of the "TableName" query parameter, POST adds the JSON item in the body.',
  triggerSource: 'apigateway',
  grants: [
    {
      purpose: 'BlueprintTableAccess',
      actions: ['dynamodb:PutItem', 'dynamodb:Scan'],
      resources: ['*'],
    },
  ],
  node: `import { DynamoDBClient, PutItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';

const dynamodb = new DynamoDBClient();

const respond = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? event.httpMethod;
  const TableName = event.queryStringParameters?.TableName;
  if (!TableName) return respond(400, { message: 'Add the query parameter "TableName".' });
  if (method === 'GET') {
    const { Items = [] } = await dynamodb.send(new ScanCommand({ TableName }));
    return respond(200, Items.map((item) => unmarshall(item)));
  }
  if (method === 'POST') {
    const item = JSON.parse(event.body);
    await dynamodb.send(new PutItemCommand({ TableName, Item: marshall(item) }));
    return respond(201, item);
  }
  return respond(405, { message: \`Unsupported method "\${method}"\` });
};
`,
  python: `import json

import boto3

dynamodb = boto3.resource('dynamodb')

def respond(status_code, body):
    return {
        'statusCode': status_code,
        'headers': {'Content-Type': 'application/json'},
        'body': json.dumps(body, default=str),
    }

def lambda_handler(event, context):
    http = event.get('requestContext', {}).get('http', {})
    method = http.get('method') or event.get('httpMethod')
    table_name = (event.get('queryStringParameters') or {}).get('TableName')
    if not table_name:
        return respond(400, {'message': 'Add the query parameter "TableName".'})
    table = dynamodb.Table(table_name)
    if method == 'GET':
        return respond(200, table.scan()['Items'])
    if method == 'POST':
        item = json.loads(event['body'])
        table.put_item(Item=item)
        return respond(201, item)
    return respond(405, {'message': f'Unsupported method "{method}"'})
`,
};

export const BLUEPRINTS: readonly Blueprint[] = [
  HELLO_WORLD,
  GET_S3_OBJECT,
  PROCESS_SQS_MESSAGES,
  PROCESS_SNS_MESSAGE,
  PROCESS_TABLE_UPDATES,
  PROCESS_STREAM_RECORDS,
  HTTP_MICROSERVICE,
];

export function findBlueprint(id: string): Blueprint | undefined {
  return BLUEPRINTS.find((blueprint) => blueprint.id === id);
}

/** What the form shows; the permissions are added on create. */
export function toBlueprintSummary(blueprint: Blueprint): Omit<Blueprint, 'grants'> {
  const { id, name, description, triggerSource, node, python } = blueprint;
  return { id, name, description, triggerSource, node, python };
}

export function blueprintCode(blueprint: Blueprint, runtime: SupportedRuntime): StarterCode {
  return isPythonRuntime(runtime)
    ? {
        handler: PYTHON_HANDLER,
        files: [{ path: 'lambda_function.py', content: blueprint.python }],
      }
    : { handler: NODE_HANDLER, files: [{ path: 'index.mjs', content: blueprint.node }] };
}
