import type { PrefixListSummary } from './prefix-lists-api';

export const LIST_ID = 'pl-0aaa';

export function prefixList(overrides: Partial<PrefixListSummary> = {}): PrefixListSummary {
  return {
    prefixListId: LIST_ID,
    name: 'offices',
    arn: `arn:aws:ec2:us-east-1:000000000000:prefix-list/${LIST_ID}`,
    addressFamily: 'IPv4',
    maxEntries: 10,
    state: 'modify-complete',
    stateMessage: null,
    version: 2,
    ownerId: '000000000000',
    isAwsManaged: false,
    tags: [],
    ...overrides,
  };
}
