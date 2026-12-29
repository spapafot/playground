import type { StackSettings } from './stacks-service.js';

export const STACK_ID =
  'arn:aws:cloudformation:us-east-1:000000000000:stack/shop/11111111-2222-3333-4444-555555555555';
export const CHANGE_SET_ID =
  'arn:aws:cloudformation:us-east-1:000000000000:changeSet/bigger/99999999-8888-7777-6666-555555555555';
export const CREATED = new Date('2026-12-01T10:00:00.000Z');
export const UPDATED = new Date('2026-12-02T10:00:00.000Z');
export const LATER = new Date('2026-12-03T10:00:00.000Z');

export const SETTINGS: StackSettings = {
  template: { kind: 'previous' },
  parameters: [{ key: 'Size', value: '40' }, { key: 'Password' }],
  tags: { team: 'web' },
  capabilities: ['CAPABILITY_IAM'],
  notificationArns: [],
  rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
  disableRollback: false,
  clientRequestToken: 'token-1',
};

export function awsError(name: string, message: string, httpStatusCode = 400): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}
