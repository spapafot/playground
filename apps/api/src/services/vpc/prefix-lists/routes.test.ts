import {
  CreateManagedPrefixListCommand,
  DescribeManagedPrefixListsCommand,
  EC2Client,
  GetManagedPrefixListEntriesCommand,
  type ManagedPrefixList,
  ModifyManagedPrefixListCommand,
  type PrefixListState,
  RestoreManagedPrefixListVersionCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { planEntryChanges } from './prefix-lists-service.js';
import { createPrefixListsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const LIST_ID = 'pl-0abc';

function prefixList(state: PrefixListState, overrides: ManagedPrefixList = {}): ManagedPrefixList {
  return {
    PrefixListId: LIST_ID,
    PrefixListName: 'offices',
    AddressFamily: 'IPv4',
    MaxEntries: 10,
    State: state,
    Version: 3,
    OwnerId: '000000000000',
    ...overrides,
  };
}

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createPrefixListsRoutes(createTestContext()), path, method, body);
}

function mockStates(...states: PrefixListState[]): void {
  const describeCall = ec2Mock.on(DescribeManagedPrefixListsCommand);
  for (const state of states) describeCall.resolvesOnce({ PrefixLists: [prefixList(state)] });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/managed-prefix-lists', () => {
  it('should mark the lists of AWS, which have no version or size', async () => {
    // Arrange
    ec2Mock.on(DescribeManagedPrefixListsCommand).resolves({
      PrefixLists: [
        prefixList('create-complete'),
        { PrefixListId: 'pl-0aws', OwnerId: 'AWS', PrefixListName: 'com.amazonaws.s3' },
      ],
    });

    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toMatchObject({
      prefixLists: [
        { prefixListId: LIST_ID, name: 'offices', version: 3, isAwsManaged: false },
        { prefixListId: 'pl-0aws', version: null, maxEntries: null, isAwsManaged: true },
      ],
    });
  });

  it('should read the entries of an earlier version', async () => {
    // Arrange
    ec2Mock
      .on(GetManagedPrefixListEntriesCommand, { PrefixListId: LIST_ID, TargetVersion: 2 })
      .resolves({ Entries: [{ Cidr: '10.0.0.0/16', Description: '' }] });

    // Act
    const response = await call(`/${LIST_ID}/entries?version=2`);

    // Assert
    expect(response.body).toEqual({
      version: 2,
      entries: [{ cidr: '10.0.0.0/16', description: null }],
    });
  });

  it('should read the current entries by the version it answers with', async () => {
    // Arrange: entries that came in after the version was read
    mockStates('modify-complete');
    ec2Mock
      .on(GetManagedPrefixListEntriesCommand)
      .resolves({ Entries: [{ Cidr: '10.0.0.0/16' }, { Cidr: '10.8.0.0/16' }] })
      .on(GetManagedPrefixListEntriesCommand, { PrefixListId: LIST_ID, TargetVersion: 3 })
      .resolves({ Entries: [{ Cidr: '10.0.0.0/16' }] });

    // Act
    const response = await call(`/${LIST_ID}/entries`);

    // Assert
    expect(response.body).toEqual({
      version: 3,
      entries: [{ cidr: '10.0.0.0/16', description: null }],
    });
  });

  it('should read the entries of a list of AWS, which has no version', async () => {
    // Arrange
    ec2Mock.on(DescribeManagedPrefixListsCommand).resolves({
      PrefixLists: [{ PrefixListId: LIST_ID, OwnerId: 'AWS' }],
    });
    ec2Mock
      .on(GetManagedPrefixListEntriesCommand)
      .resolves({ Entries: [{ Cidr: '52.216.0.0/15' }] });

    // Act
    const response = await call(`/${LIST_ID}/entries`);

    // Assert
    expect(response.body).toEqual({
      version: null,
      entries: [{ cidr: '52.216.0.0/15', description: null }],
    });
  });
});

describe('POST /api/vpc/managed-prefix-lists', () => {
  const INPUT = {
    name: 'offices',
    addressFamily: 'IPv4',
    maxEntries: 2,
    entries: [{ cidr: '10.0.0.0/16', description: 'Athens' }],
  };

  it('should answer once the list is ready', async () => {
    // Arrange
    ec2Mock
      .on(CreateManagedPrefixListCommand)
      .resolves({ PrefixList: prefixList('create-in-progress') });
    mockStates('create-in-progress', 'create-complete');

    // Act
    const response = await call('/', 'POST', INPUT);

    // Assert
    expect(response).toMatchObject({
      status: 201,
      body: { prefixList: { state: 'create-complete' } },
    });
    expect(ec2Mock.commandCalls(CreateManagedPrefixListCommand)[0]?.args[0].input).toMatchObject({
      PrefixListName: 'offices',
      Entries: [{ Cidr: '10.0.0.0/16', Description: 'Athens' }],
    });
  });

  it.each([
    ['a reserved name', { name: 'com.amazonaws.x' }],
    ['the same block twice', { entries: [INPUT.entries[0], INPUT.entries[0]] }],
    ['more entries than the maximum', { maxEntries: 0 }],
    ['a block that is none', { entries: [{ cidr: '10.0.0.0', description: null }] }],
  ])('should refuse %s', async (_case, overrides) => {
    // Act
    const response = await call('/', 'POST', { ...INPUT, ...overrides });

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('planEntryChanges', () => {
  it('should remove and add an entry again for a new description', () => {
    expect(
      planEntryChanges(
        [
          { cidr: '10.0.0.0/16', description: null },
          { cidr: '10.1.0.0/16', description: 'old' },
          { cidr: '10.2.0.0/16', description: null },
        ],
        [
          { cidr: '10.0.0.0/16', description: null },
          { cidr: '10.1.0.0/16', description: 'new' },
        ],
      ),
    ).toEqual({
      added: [{ cidr: '10.1.0.0/16', description: 'new' }],
      removed: ['10.1.0.0/16', '10.2.0.0/16'],
    });
  });
});

describe('changes of a prefix list', () => {
  it('should send the version only with changed entries', async () => {
    // Arrange
    mockStates('create-complete', 'modify-in-progress', 'modify-complete');
    ec2Mock.on(GetManagedPrefixListEntriesCommand).resolves({ Entries: [] });
    ec2Mock.on(ModifyManagedPrefixListCommand).resolves({});

    // Act
    const response = await call(`/${LIST_ID}`, 'PATCH', {
      name: 'offices',
      contents: { version: 3, entries: [{ cidr: '10.0.0.0/16', description: null }] },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyManagedPrefixListCommand)[0]?.args[0].input).toEqual({
      PrefixListId: LIST_ID,
      CurrentVersion: 3,
      AddEntries: [{ Cidr: '10.0.0.0/16' }],
    });
  });

  it('should rename a list that got new entries after the page opened', async () => {
    // Arrange
    mockStates('modify-complete', 'modify-complete');
    ec2Mock.on(ModifyManagedPrefixListCommand).resolves({});

    // Act
    const response = await call(`/${LIST_ID}`, 'PATCH', { name: 'branches' });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyManagedPrefixListCommand)[0]?.args[0].input).toEqual({
      PrefixListId: LIST_ID,
      PrefixListName: 'branches',
    });
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    mockStates('create-complete');
    ec2Mock.on(GetManagedPrefixListEntriesCommand).resolves({ Entries: [] });

    // Act
    await call(`/${LIST_ID}`, 'PATCH', {
      name: 'offices',
      contents: { version: 3, entries: [] },
    });

    // Assert
    expect(ec2Mock.commandCalls(ModifyManagedPrefixListCommand)).toHaveLength(0);
  });

  it('should take another spelling of a saved IPv6 block for the saved entry', async () => {
    // Arrange
    mockStates('create-complete');
    ec2Mock
      .on(GetManagedPrefixListEntriesCommand)
      .resolves({ Entries: [{ Cidr: '2001:db8::/32' }] });

    // Act
    const response = await call(`/${LIST_ID}`, 'PATCH', {
      contents: { version: 3, entries: [{ cidr: '2001:0DB8:0::/32', description: null }] },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyManagedPrefixListCommand)).toHaveLength(0);
  });

  it('should answer 409 when the list has a newer version than the page showed', async () => {
    // Arrange
    mockStates('modify-complete');

    // Act
    const response = await call(`/${LIST_ID}`, 'PATCH', {
      contents: { version: 2, entries: [{ cidr: '10.0.0.0/16', description: null }] },
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(ModifyManagedPrefixListCommand)).toHaveLength(0);
  });

  it('should restore from the current version', async () => {
    // Arrange
    mockStates('modify-complete', 'restore-complete');
    ec2Mock.on(RestoreManagedPrefixListVersionCommand).resolves({});

    // Act
    const response = await call(`/${LIST_ID}/restore`, 'POST', {
      version: 1,
      currentVersion: 3,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(RestoreManagedPrefixListVersionCommand)[0]?.args[0].input).toEqual({
      PrefixListId: LIST_ID,
      PreviousVersion: 1,
      CurrentVersion: 3,
    });
  });

  it('should not restore over a version that the page did not show', async () => {
    // Arrange
    mockStates('modify-complete');

    // Act
    const response = await call(`/${LIST_ID}/restore`, 'POST', { version: 1, currentVersion: 2 });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(RestoreManagedPrefixListVersionCommand)).toHaveLength(0);
  });
});
