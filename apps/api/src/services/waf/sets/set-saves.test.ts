import {
  CreateIPSetCommand,
  DeleteIPSetCommand,
  GetIPSetCommand,
  GetRegexPatternSetCommand,
  ListIPSetsCommand,
  ListRegexPatternSetsCommand,
  UpdateIPSetCommand,
  UpdateRegexPatternSetCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, wafError } from '../test-routes.js';

const wafMock = mockClient(WAFV2Client);
const send = createTestRoutes();

beforeEach(() => {
  wafMock.reset();
});

describe('saves of an IP set', () => {
  const PATH = '/ip-sets/regional/office/1';
  const ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/ipset/office/1';
  const loaded = { description: 'Office', addresses: ['192.0.2.0/24', '198.51.100.7/32'] };

  function storeIpSet(changes: object = {}, lockToken = 'token-1'): void {
    const ipSet = {
      Name: 'office',
      Id: '1',
      ARN,
      IPAddressVersion: 'IPV4' as const,
      Description: loaded.description,
      Addresses: loaded.addresses,
      FutureSetting: { On: true },
      ...changes,
    };
    wafMock.on(GetIPSetCommand).resolves({ IPSet: ipSet, LockToken: lockToken });
  }

  const sent = () => wafMock.commandCalls(UpdateIPSetCommand).map((call) => call.args[0].input);
  const save = (edit: Partial<typeof loaded>) =>
    send('PATCH', PATH, { ...loaded, ...edit, loaded });

  beforeEach(() => {
    storeIpSet();
    wafMock.on(UpdateIPSetCommand).resolves({});
  });

  it('should send the new addresses and everything else as it was', async () => {
    const { status } = await save({ addresses: ['192.0.2.0/24', '203.0.113.9/32'] });

    expect(status).toBe(204);
    expect(sent()).toEqual([
      {
        Name: 'office',
        Scope: 'REGIONAL',
        Id: '1',
        Description: 'Office',
        Addresses: ['192.0.2.0/24', '203.0.113.9/32'],
        FutureSetting: { On: true },
        LockToken: 'token-1',
      },
    ]);
  });

  it('should keep the addresses and the description that somebody else changed', async () => {
    storeIpSet({ Addresses: [...loaded.addresses, '203.0.113.1/32'], Description: 'New office' });

    await save({ addresses: [...loaded.addresses, '203.0.113.9/32'] });

    expect(sent()[0]).toMatchObject({
      Description: 'New office',
      Addresses: [...loaded.addresses, '203.0.113.1/32', '203.0.113.9/32'],
    });
  });

  it('should apply the change again after a stale lock token', async () => {
    // Arrange
    wafMock.on(UpdateIPSetCommand).callsFakeOnce(() => {
      storeIpSet({ Addresses: ['203.0.113.1/32'] }, 'token-2');
      throw wafError('WAFOptimisticLockException');
    });

    // Act
    const { status } = await save({ addresses: [...loaded.addresses, '203.0.113.9/32'] });

    // Assert
    expect(status).toBe(204);
    expect(sent()[1]).toMatchObject({
      LockToken: 'token-2',
      Addresses: ['203.0.113.1/32', '203.0.113.9/32'],
    });
  });

  it('should refuse a description that somebody else changed too', async () => {
    storeIpSet({ Description: 'New office' });

    const { status, body } = await save({ description: 'My office' });

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(sent()).toEqual([]);
  });

  it.each(['192.0.2.1', '192.0.2.0/33', '2001:db8::/129', 'office/24', '192.0.2.0/24/1'])(
    'should refuse the address %s',
    async (address) => {
      const { status, body } = await save({ addresses: [address] });

      expect(status).toBe(400);
      expect(body.error.message).toContain('Use CIDR notation');
    },
  );

  it('should list the sets of both scopes', async () => {
    wafMock
      .on(ListIPSetsCommand, { Scope: 'REGIONAL' })
      .resolves({ IPSets: [{ Id: '1', Name: 'office' }], NextMarker: 'office' })
      .on(ListIPSetsCommand, { Scope: 'CLOUDFRONT' })
      .resolves({ IPSets: [{ Id: '2', Name: 'office', Description: 'All' }] });

    const { body } = await send('GET', '/ip-sets');

    expect(body.ipSets).toEqual([
      { id: '1', name: 'office', arn: '', scope: 'REGIONAL', description: null },
      { id: '2', name: 'office', arn: '', scope: 'CLOUDFRONT', description: 'All' },
    ]);
  });

  it('should read on with the marker after a full page', async () => {
    const fullPage = Array.from({ length: 100 }, (_, index) => ({ Id: `${index}` }));
    wafMock
      .on(ListIPSetsCommand, { Scope: 'REGIONAL', NextMarker: undefined })
      .resolves({ IPSets: fullPage, NextMarker: 'page 1' })
      .on(ListIPSetsCommand, { Scope: 'REGIONAL', NextMarker: 'page 1' })
      .resolves({ IPSets: [{ Id: '100' }], NextMarker: 'page 2' })
      .on(ListIPSetsCommand, { Scope: 'CLOUDFRONT' })
      .resolves({});

    const { body } = await send('GET', '/ip-sets');

    expect(body.ipSets).toHaveLength(101);
    expect(body.ipSets[100].id).toBe('100');
  });

  it('should create a set without a description', async () => {
    wafMock.on(CreateIPSetCommand).resolves({ Summary: { Id: '2', Name: 'new' } });

    const { status } = await send('POST', '/ip-sets', {
      name: 'new',
      scope: 'CLOUDFRONT',
      description: null,
      addressVersion: 'IPV6',
      addresses: ['2001:db8::/32'],
    });

    expect(status).toBe(201);
    expect(wafMock.commandCalls(CreateIPSetCommand)[0]?.args[0].input).toEqual({
      Name: 'new',
      Scope: 'CLOUDFRONT',
      Description: undefined,
      IPAddressVersion: 'IPV6',
      Addresses: ['2001:db8::/32'],
    });
  });

  it('should delete a set with the lock token of a fresh read', async () => {
    wafMock.on(DeleteIPSetCommand).resolves({});

    const { status } = await send('DELETE', PATH);

    expect(status).toBe(204);
    expect(wafMock.commandCalls(DeleteIPSetCommand)[0]?.args[0].input).toEqual({
      Name: 'office',
      Scope: 'REGIONAL',
      Id: '1',
      LockToken: 'token-1',
    });
  });
});

describe('saves of a regex pattern set', () => {
  const PATH = '/regex-pattern-sets/global/bots/1';
  const loaded = { description: null, patterns: ['^a', '^b'] };

  function storeSet(patterns: string[], description = ''): void {
    wafMock.on(GetRegexPatternSetCommand).resolves({
      RegexPatternSet: {
        Name: 'bots',
        Id: '1',
        ARN: 'arn:aws:wafv2:us-east-1:000000000000:global/regexpatternset/bots/1',
        Description: description,
        RegularExpressionList: patterns.map((pattern) => ({
          RegexString: pattern,
          FutureOption: pattern.length,
        })),
      },
      LockToken: 'token-1',
    });
  }

  const sent = () =>
    wafMock.commandCalls(UpdateRegexPatternSetCommand).map((call) => call.args[0].input);

  beforeEach(() => {
    storeSet(loaded.patterns);
    wafMock.on(UpdateRegexPatternSetCommand).resolves({});
  });

  it('should add and remove patterns and keep the rest as it was', async () => {
    const edit = { description: null, patterns: ['^b', '^new'], loaded };

    const { status } = await send('PATCH', PATH, edit);

    expect(status).toBe(204);
    expect(sent()).toEqual([
      {
        Name: 'bots',
        Scope: 'CLOUDFRONT',
        Id: '1',
        Description: undefined,
        RegularExpressionList: [{ RegexString: '^b', FutureOption: 2 }, { RegexString: '^new' }],
        LockToken: 'token-1',
      },
    ]);
  });

  it('should keep what somebody else changed', async () => {
    storeSet(['^a', '^b', '^other'], 'By somebody else');

    await send('PATCH', PATH, { description: null, patterns: ['^a', '^b', '^mine'], loaded });

    expect(sent()[0]?.Description).toBe('By somebody else');
    expect(sent()[0]?.RegularExpressionList?.map((regex) => regex.RegexString)).toEqual([
      '^a',
      '^b',
      '^other',
      '^mine',
    ]);
  });

  it('should apply the change again after a stale lock token', async () => {
    wafMock
      .on(UpdateRegexPatternSetCommand)
      .rejectsOnce(wafError('WAFOptimisticLockException'))
      .resolves({});
    let reads = 0;
    wafMock.on(GetRegexPatternSetCommand).callsFake(() => {
      reads += 1;
      const patterns = reads === 1 ? loaded.patterns : [...loaded.patterns, '^other'];
      return {
        RegexPatternSet: {
          Name: 'bots',
          Id: '1',
          RegularExpressionList: patterns.map((pattern) => ({ RegexString: pattern })),
        },
        LockToken: `token-${reads}`,
      };
    });

    const { status } = await send('PATCH', PATH, {
      description: null,
      patterns: ['^a', '^b', '^mine'],
      loaded,
    });

    expect(status).toBe(204);
    expect(sent().map((input) => input.LockToken)).toEqual(['token-1', 'token-2']);
    expect(sent()[1]?.RegularExpressionList?.map((regex) => regex.RegexString)).toEqual([
      '^a',
      '^b',
      '^other',
      '^mine',
    ]);
  });

  it('should read the second page of the list', async () => {
    const fullPage = Array.from({ length: 100 }, (_, index) => ({ Id: `${index}` }));
    wafMock
      .on(ListRegexPatternSetsCommand, { Scope: 'REGIONAL', NextMarker: undefined })
      .resolves({ RegexPatternSets: fullPage, NextMarker: 'page 1' })
      .on(ListRegexPatternSetsCommand, { Scope: 'REGIONAL', NextMarker: 'page 1' })
      .resolves({ RegexPatternSets: [{ Id: '100' }], NextMarker: 'page 2' })
      .on(ListRegexPatternSetsCommand, { Scope: 'CLOUDFRONT' })
      .resolves({});

    const { body } = await send('GET', '/regex-pattern-sets');

    expect(body.regexPatternSets).toHaveLength(101);
  });

  it('should refuse more patterns than a set holds after a change elsewhere', async () => {
    storeSet(['^a', '^b', ...Array.from({ length: 8 }, (_, index) => `^${index}`)]);

    const { status } = await send('PATCH', PATH, {
      description: null,
      patterns: ['^a', '^b', '^mine'],
      loaded,
    });

    expect(status).toBe(409);
    expect(sent()).toEqual([]);
  });
});
