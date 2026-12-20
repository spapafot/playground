import type { PolicyService } from './policy-actions-api';

export const POLICY_ACTIONS_URL = '/api/iam/policy-actions';

export const TEST_CATALOG: PolicyService[] = [
  {
    prefix: 'logs',
    name: 'CloudWatch Logs',
    actions: [
      { name: 'CreateLogGroup', accessLevel: 'Write' },
      { name: 'DescribeLogGroups', accessLevel: 'List' },
      { name: 'GetLogEvents', accessLevel: 'Read' },
      { name: 'PutResourcePolicy', accessLevel: 'Permissions' },
      { name: 'TagResource', accessLevel: 'Tagging' },
    ],
  },
  {
    prefix: 'sqs',
    name: 'SQS',
    actions: [
      { name: 'AddPermission', accessLevel: 'Permissions' },
      { name: 'ListQueues', accessLevel: 'List' },
      { name: 'ReceiveMessage', accessLevel: 'Read' },
      { name: 'SendMessage', accessLevel: 'Write' },
      { name: 'TagQueue', accessLevel: 'Tagging' },
    ],
  },
];

/** The mockApi route of the catalog. */
export const CATALOG_ROUTE = { [POLICY_ACTIONS_URL]: { body: { services: TEST_CATALOG } } };
