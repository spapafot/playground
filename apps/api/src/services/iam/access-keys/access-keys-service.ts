import {
  CreateAccessKeyCommand,
  DeleteAccessKeyCommand,
  GetAccessKeyLastUsedCommand,
  type IAMClient,
  paginateListAccessKeys,
  TagUserCommand,
  UntagUserCommand,
  UpdateAccessKeyCommand,
} from '@aws-sdk/client-iam';
import {
  type AccessKeyDetail,
  type AccessKeyStatus,
  type AccessKeySummary,
  type CreatedAccessKey,
  toAccessKeySummary,
  toTagMap,
} from '../iam-mappers.js';
import { getSdkUser } from '../iam-common.js';
import { collect } from '../principal-policies.js';

const PROTECTED_CREDENTIALS_ERROR = 'ProtectedCredentialsException';
const HTTP_CONFLICT = 409;

/**
 * The API reaches the emulator with one IAM access key. Deleting or deactivating it would cut
 * Playground off until the emulator restarts, so those requests are refused.
 */
export function protectedCredentialsError(accessKeyId: string): Error {
  return Object.assign(
    new Error(
      `Playground uses the access key ${accessKeyId} to reach the emulator, so it cannot be ` +
        'deleted or deactivated here.',
    ),
    { name: PROTECTED_CREDENTIALS_ERROR, $metadata: { httpStatusCode: HTTP_CONFLICT } },
  );
}

export function createAccessKeysService(getClient: () => IAMClient) {
  async function callerAccessKeyId(): Promise<string> {
    const credentials = await getClient().config.credentials();
    return credentials.accessKeyId;
  }

  async function listAccessKeySummaries(userName: string): Promise<AccessKeySummary[]> {
    const keys = await collect(
      paginateListAccessKeys({ client: getClient() }, { UserName: userName }),
      (page) => page.AccessKeyMetadata,
    );
    return keys.map(toAccessKeySummary);
  }

  async function listAccessKeys(userName: string): Promise<AccessKeyDetail[]> {
    const [keys, user] = await Promise.all([
      listAccessKeySummaries(userName),
      getSdkUser(getClient(), userName),
    ]);
    const tags = toTagMap(user.Tags);
    return Promise.all(
      keys.map(async (key) => {
        const response = await getClient().send(
          new GetAccessKeyLastUsedCommand({ AccessKeyId: key.accessKeyId }),
        );
        const lastUsed = response.AccessKeyLastUsed;
        return {
          ...key,
          description: tags[key.accessKeyId] || null,
          lastUsedDate: lastUsed?.LastUsedDate?.toISOString() ?? null,
          lastUsedRegion: lastUsed?.Region ?? null,
          lastUsedService: lastUsed?.ServiceName ?? null,
        };
      }),
    );
  }

  async function createAccessKey(
    userName: string,
    description: string | undefined,
  ): Promise<CreatedAccessKey> {
    const response = await getClient().send(new CreateAccessKeyCommand({ UserName: userName }));
    const accessKey = response.AccessKey;
    const accessKeyId = accessKey?.AccessKeyId ?? '';
    if (description) {
      await getClient().send(
        new TagUserCommand({
          UserName: userName,
          Tags: [{ Key: accessKeyId, Value: description }],
        }),
      );
    }
    return {
      accessKeyId,
      status: accessKey?.Status === 'Inactive' ? 'Inactive' : 'Active',
      createDate: accessKey?.CreateDate?.toISOString() ?? null,
      userName,
      secretAccessKey: accessKey?.SecretAccessKey ?? '',
    };
  }

  async function guardAccessKey(accessKeyId: string): Promise<void> {
    if (accessKeyId === (await callerAccessKeyId())) throw protectedCredentialsError(accessKeyId);
  }

  async function updateAccessKeyStatus(
    userName: string,
    accessKeyId: string,
    status: AccessKeyStatus,
  ): Promise<void> {
    if (status === 'Inactive') await guardAccessKey(accessKeyId);
    await getClient().send(
      new UpdateAccessKeyCommand({ UserName: userName, AccessKeyId: accessKeyId, Status: status }),
    );
  }

  async function deleteAccessKey(userName: string, accessKeyId: string): Promise<void> {
    await guardAccessKey(accessKeyId);
    const tags = toTagMap((await getSdkUser(getClient(), userName)).Tags);
    await getClient().send(
      new DeleteAccessKeyCommand({ UserName: userName, AccessKeyId: accessKeyId }),
    );
    if (accessKeyId in tags) {
      await getClient().send(new UntagUserCommand({ UserName: userName, TagKeys: [accessKeyId] }));
    }
  }

  return {
    callerAccessKeyId,
    listAccessKeySummaries,
    listAccessKeys,
    createAccessKey,
    guardAccessKey,
    updateAccessKeyStatus,
    deleteAccessKey,
  };
}

export type AccessKeysService = ReturnType<typeof createAccessKeysService>;
