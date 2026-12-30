import {
  CloudFrontClient,
  CreateKeyGroupCommand,
  CreatePublicKeyCommand,
  DeleteKeyGroupCommand,
  DeletePublicKeyCommand,
  GetKeyGroupCommand,
  GetPublicKeyCommand,
  GetPublicKeyConfigCommand,
  type KeyGroup,
  ListDistributionsCommand,
  ListKeyGroupsCommand,
  ListPublicKeysCommand,
  type PublicKeyConfig,
  UpdateKeyGroupCommand,
  UpdatePublicKeyCommand,
} from '@aws-sdk/client-cloudfront';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cloudFrontError,
  createTestRoutes,
  DISTRIBUTION_ID,
  fullConfig,
  staleETagError,
} from '../test-distribution.js';

const cloudFront = mockClient(CloudFrontClient);
const send = createTestRoutes();
const PEM = '-----BEGIN PUBLIC KEY-----\nTm8ga2V5\n-----END PUBLIC KEY-----\n';
const KEY: PublicKeyConfig = {
  CallerReference: 'first',
  Name: 'visitors',
  Comment: 'Of the shop',
  EncodedKey: PEM,
};
const MODIFIED = new Date('2026-01-02T03:04:05Z');

const group: KeyGroup = {
  Id: 'keys',
  LastModifiedTime: MODIFIED,
  KeyGroupConfig: { Name: 'shop', Comment: 'All', Items: ['K1', 'K2'] },
};
/** The group of the tests as the pages get it. */
const settings = { name: 'shop', description: 'All', publicKeyIds: ['K1', 'K2'] };

beforeEach(() => {
  cloudFront.reset();
  cloudFront.on(GetPublicKeyCommand).resolves({
    PublicKey: { Id: 'K1', CreatedTime: MODIFIED, PublicKeyConfig: KEY },
  });
  cloudFront.on(GetPublicKeyConfigCommand).resolves({ PublicKeyConfig: KEY, ETag: 'key-tag' });
  cloudFront.on(GetKeyGroupCommand).resolves({ KeyGroup: group, ETag: 'group-tag' });
  cloudFront.on(ListKeyGroupsCommand).resolves({ KeyGroupList: undefined });
});

describe('public keys', () => {
  it('should list those of every page', async () => {
    const item = { Id: 'K1', Name: 'visitors', CreatedTime: MODIFIED, EncodedKey: PEM };
    cloudFront
      .on(ListPublicKeysCommand)
      .resolves({
        PublicKeyList: { MaxItems: 1, Quantity: 1, NextMarker: 'K2', Items: [item] },
      })
      .on(ListPublicKeysCommand, { Marker: 'K2' })
      .resolves({
        PublicKeyList: { MaxItems: 1, Quantity: 1, Items: [{ ...item, Id: 'K2', Comment: 'New' }] },
      });

    const { body } = await send('GET', '/public-keys');

    const shown = {
      name: 'visitors',
      description: '',
      encodedKey: PEM,
      createdAt: '2026-01-02T03:04:05.000Z',
    };
    expect(body.publicKeys).toEqual([
      { id: 'K1', ...shown },
      { id: 'K2', ...shown, description: 'New' },
    ]);
  });

  it('should name the key groups that have a key, from every page', async () => {
    const other = { Id: 'other', LastModifiedTime: MODIFIED };
    cloudFront
      .on(ListKeyGroupsCommand)
      .resolves({
        KeyGroupList: {
          MaxItems: 1,
          Quantity: 1,
          NextMarker: 'keys',
          Items: [{ KeyGroup: { ...other, KeyGroupConfig: { Name: 'other', Items: ['K2'] } } }],
        },
      })
      .on(ListKeyGroupsCommand, { Marker: 'keys' })
      .resolves({ KeyGroupList: { MaxItems: 1, Quantity: 1, Items: [{ KeyGroup: group }] } });

    const { body } = await send('GET', '/public-keys/K1');

    expect(body.publicKey).toMatchObject({
      id: 'K1',
      name: 'visitors',
      description: 'Of the shop',
      encodedKey: PEM,
      keyGroups: [{ id: 'keys', name: 'shop' }],
    });
  });

  it('should create one with a reference of its own', async () => {
    cloudFront.on(CreatePublicKeyCommand).resolves({ PublicKey: { Id: 'K3' } as never });

    const { status, body } = await send('POST', '/public-keys', {
      name: 'visitors',
      description: '',
      encodedKey: PEM,
    });

    expect({ status, body }).toEqual({ status: 201, body: { publicKey: { id: 'K3' } } });
    const [call] = cloudFront.commandCalls(CreatePublicKeyCommand);
    expect(call?.args[0].input.PublicKeyConfig).toEqual({
      CallerReference: expect.stringMatching(/^[0-9a-f-]{36}$/),
      Name: 'visitors',
      Comment: '',
      EncodedKey: PEM,
    });
  });

  it.each([
    ['no name', { name: '' }],
    ['a blank in its name', { name: 'my key' }],
    ['a private key', { encodedKey: PEM.replaceAll('PUBLIC', 'PRIVATE') }],
  ])('should refuse one with %s', async (_case, wrong) => {
    const body = { name: 'visitors', description: '', encodedKey: PEM, ...wrong };

    expect((await send('POST', '/public-keys', body)).status).toBe(400);
  });

  it('should send the stored key back with a new description', async () => {
    cloudFront.on(UpdatePublicKeyCommand).resolves({});

    const { status } = await send('PUT', '/public-keys/K1', {
      description: 'For signed URLs',
      loaded: { description: 'Of the shop' },
    });

    expect(status).toBe(204);
    expect(cloudFront.commandCalls(UpdatePublicKeyCommand)[0]?.args[0].input).toEqual({
      Id: 'K1',
      IfMatch: 'key-tag',
      PublicKeyConfig: { ...KEY, Comment: 'For signed URLs' },
    });
  });

  it('should find the line ends of the stored key, which its answer has lost', async () => {
    const refusal = cloudFrontError('CannotChangeImmutablePublicKeyFields', 400, 'Another key');
    const withCrLf = PEM.replaceAll('\n', '\r\n');
    cloudFront
      .on(UpdatePublicKeyCommand)
      .callsFake(({ PublicKeyConfig: config }: { PublicKeyConfig: PublicKeyConfig }) => {
        if (config.EncodedKey !== withCrLf) throw refusal;
        return {};
      });
    const save = () => send('PUT', '/public-keys/K1', { description: 'New' });

    expect((await save()).status).toBe(204);
    expect(cloudFront.commandCalls(UpdatePublicKeyCommand).at(-1)?.args[0].input).toEqual({
      Id: 'K1',
      IfMatch: 'key-tag',
      PublicKeyConfig: { ...KEY, Comment: 'New', EncodedKey: withCrLf },
    });
    cloudFront.on(UpdatePublicKeyCommand).rejects(refusal);
    expect(await save()).toMatchObject({
      status: 400,
      body: { error: { message: 'Another key' } },
    });
  });

  it('should refuse a new description over one that was changed elsewhere', async () => {
    const { status } = await send('PUT', '/public-keys/K1', {
      description: 'For signed URLs',
      loaded: { description: 'Old' },
    });

    expect(status).toBe(409);
    expect(cloudFront.commandCalls(UpdatePublicKeyCommand)).toHaveLength(0);
  });

  it('should pass on why a key in use stays', async () => {
    const message = 'The public key is associated with a key group.';
    cloudFront.on(DeletePublicKeyCommand).rejects(cloudFrontError('PublicKeyInUse', 409, message));

    const { status, body } = await send('DELETE', '/public-keys/K1');

    expect({ status, body }).toEqual({
      status: 409,
      body: { error: { code: 'PublicKeyInUse', message } },
    });
  });
});

describe('key groups', () => {
  it('should name the behaviors that trust one', async () => {
    const { DefaultCacheBehavior, CacheBehaviors, Comment } = fullConfig();
    const distribution = { Id: DISTRIBUTION_ID, Comment, DefaultCacheBehavior, CacheBehaviors };
    cloudFront.on(ListDistributionsCommand).resolves({
      DistributionList: { Items: [distribution] } as never,
    });

    const { body } = await send('GET', '/key-groups/keys');

    expect(body.keyGroup).toEqual({
      id: 'keys',
      ...settings,
      lastModifiedAt: '2026-01-02T03:04:05.000Z',
      usedBy: [
        {
          distributionId: DISTRIBUTION_ID,
          description: Comment,
          pathPatterns: ['/legacy/*', null],
        },
      ],
    });
  });

  it('should create one', async () => {
    cloudFront.on(CreateKeyGroupCommand).resolves({ KeyGroup: group });

    const { status, body } = await send('POST', '/key-groups', settings);

    expect({ status, body }).toEqual({ status: 201, body: { keyGroup: { id: 'keys' } } });
    const [call] = cloudFront.commandCalls(CreateKeyGroupCommand);
    expect(call?.args[0].input.KeyGroupConfig).toEqual(group.KeyGroupConfig);
  });

  it.each([
    ['no key', []],
    ['six keys', ['K1', 'K2', 'K3', 'K4', 'K5', 'K6']],
  ])('should refuse one with %s', async (_case, publicKeyIds) => {
    expect((await send('POST', '/key-groups', { ...settings, publicKeyIds })).status).toBe(400);
  });

  it('should keep a key that was added elsewhere, also after a save in between', async () => {
    cloudFront.on(UpdateKeyGroupCommand).rejectsOnce(staleETagError()).resolves({});

    const { status } = await send('PUT', '/key-groups/keys', {
      ...settings,
      name: 'visitors',
      publicKeyIds: ['K1', 'K3'],
      // K2 was added after the form was opened
      loaded: { ...settings, publicKeyIds: ['K1'] },
    });

    expect(status).toBe(204);
    const saved = cloudFront.commandCalls(UpdateKeyGroupCommand);
    expect(saved).toHaveLength(2);
    expect(saved[1]?.args[0].input).toEqual({
      Id: 'keys',
      IfMatch: 'group-tag',
      KeyGroupConfig: { Name: 'visitors', Comment: 'All', Items: ['K1', 'K2', 'K3'] },
    });
  });

  it('should delete one with its ETag', async () => {
    cloudFront.on(DeleteKeyGroupCommand).resolves({});

    expect((await send('DELETE', '/key-groups/keys')).status).toBe(204);
    expect(cloudFront.commandCalls(DeleteKeyGroupCommand)[0]?.args[0].input).toEqual({
      Id: 'keys',
      IfMatch: 'group-tag',
    });
  });
});
