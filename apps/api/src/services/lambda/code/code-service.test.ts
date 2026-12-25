import {
  GetFunctionCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  UpdateFunctionCodeCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { deployFunctionCode, getFunctionCode } from './code-service.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activeConfiguration,
  lambdaNotFound,
  TEST_FUNCTION_NAME as FUNCTION_NAME,
  createTestLambdaContext,
} from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);

const CODE_LOCATION =
  'https://127.0.0.1:9297/awslambda-us-east-1-tasks/snapshots/x?X-Amz-Signature=y';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1234';
const downloadArchive = vi.fn<(location: string) => Promise<Uint8Array>>();
const context = createTestLambdaContext({ downloadArchive });

beforeEach(() => {
  lambdaMock.reset();
  downloadArchive.mockReset();
});

describe('code', () => {
  const archive = zipSync({
    'index.mjs': strToU8('export const handler = async () => 1;\n'),
    'native.node': new Uint8Array([0, 1, 2]),
  });

  it('should read the text files of the package served at Code.Location', async () => {
    // Arrange
    lambdaMock.on(GetFunctionCommand).resolves({ Code: { Location: CODE_LOCATION } });
    downloadArchive.mockResolvedValue(archive);

    // Act
    const code = await getFunctionCode(context, FUNCTION_NAME);

    // Assert
    expect(downloadArchive).toHaveBeenCalledWith(CODE_LOCATION, undefined);
    expect(code.editable).toBe(true);
    expect(code.files.map((file) => file.path)).toEqual(['index.mjs']);
    expect(code.omittedFiles).toEqual([{ path: 'native.node', size: 3, reason: 'binary' }]);
  });

  it('should refuse to deploy over a package that replaced the opened one', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    lambdaMock.on(GetFunctionCommand).resolves({
      Code: { Location: CODE_LOCATION },
      Configuration: activeConfiguration({ CodeSha256: 'deployed-elsewhere' }),
    });
    downloadArchive.mockResolvedValue(archive);

    // Act
    const deployment = deployFunctionCode(context, FUNCTION_NAME, {
      files: [{ path: 'index.mjs', content: 'export const handler = async () => 2;\n' }],
      renamedPaths: [],
      deletedPaths: [],
      loaded: { codeSha256: 'opened' },
    });

    // Assert
    await expect(deployment).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      $metadata: { httpStatusCode: 409 },
    });
    expect(lambdaMock.commandCalls(UpdateFunctionCodeCommand)).toHaveLength(0);
  });

  it('should deploy the changed files into the current package and wait for the update', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionCommand)
      .resolves({ Code: { Location: CODE_LOCATION, SourceKMSKeyArn: KEY_ARN } });
    downloadArchive.mockResolvedValue(archive);
    lambdaMock.on(UpdateFunctionCodeCommand).resolves({});
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .resolvesOnce(activeConfiguration())
      .resolvesOnce(activeConfiguration({ LastUpdateStatus: 'InProgress' }))
      .resolves(activeConfiguration());
    lambdaMock.on(GetFunctionUrlConfigCommand).rejects(lambdaNotFound());

    // Act
    await deployFunctionCode(context, FUNCTION_NAME, {
      files: [{ path: 'index.mjs', content: 'export const handler = async () => 2;\n' }],
      renamedPaths: [],
      deletedPaths: [],
    });

    // Assert
    const update = lambdaMock.commandCalls(UpdateFunctionCodeCommand)[0]?.args[0].input;
    const entries = unzipSync(update?.ZipFile ?? new Uint8Array());
    expect(strFromU8(entries['index.mjs'] ?? new Uint8Array())).toContain('=> 2');
    expect(entries['native.node']).toEqual(new Uint8Array([0, 1, 2]));
    // Without the key in the request Lambda would encrypt the package with its own key
    expect(update?.SourceKMSKeyArn).toBe(KEY_ARN);
    expect(lambdaMock.commandCalls(GetFunctionConfigurationCommand).length).toBeGreaterThan(2);
  });
});
