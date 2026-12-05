import { DEFAULT_TEST_EVENT } from '../lambda-format';

export interface EventTemplate {
  id: string;
  label: string;
  event: string;
}

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

/** A few of the console's templates, for the event sources Playground can wire up. */
export const EVENT_TEMPLATES: EventTemplate[] = [
  { id: 'hello-world', label: 'Hello World', event: DEFAULT_TEST_EVENT },
  {
    id: 'sqs',
    label: 'SQS',
    event: pretty({
      Records: [
        {
          messageId: '19dd0b57-b21e-4ac1-bd88-01bbb068cb78',
          receiptHandle: 'MessageReceiptHandle',
          body: 'Hello from SQS!',
          attributes: {
            ApproximateReceiveCount: '1',
            SentTimestamp: '1523232000000',
            SenderId: '123456789012',
            ApproximateFirstReceiveTimestamp: '1523232000001',
          },
          messageAttributes: {},
          md5OfBody: '7b270e59b47ff90a553787216d55d91d',
          eventSource: 'aws:sqs',
          eventSourceARN: 'arn:aws:sqs:us-east-1:123456789012:MyQueue',
          awsRegion: 'us-east-1',
        },
      ],
    }),
  },
  {
    id: 'apigateway-http-api',
    label: 'API Gateway HTTP API',
    event: pretty({
      version: '2.0',
      routeKey: '$default',
      rawPath: '/my/path',
      rawQueryString: 'parameter1=value1',
      headers: { 'content-type': 'application/json' },
      requestContext: {
        http: { method: 'POST', path: '/my/path', protocol: 'HTTP/1.1', sourceIp: '192.0.2.1' },
        stage: '$default',
      },
      body: '{"hello":"world"}',
      isBase64Encoded: false,
    }),
  },
  {
    id: 'eventbridge',
    label: 'EventBridge (CloudWatch Events)',
    event: pretty({
      version: '0',
      id: '53dc4d37-cffa-4f76-80c9-8b7d4a4d2eaa',
      'detail-type': 'Scheduled Event',
      source: 'aws.events',
      account: '123456789012',
      time: '2015-10-08T16:53:06Z',
      region: 'us-east-1',
      resources: ['arn:aws:events:us-east-1:123456789012:rule/my-scheduled-rule'],
      detail: {},
    }),
  },
];
