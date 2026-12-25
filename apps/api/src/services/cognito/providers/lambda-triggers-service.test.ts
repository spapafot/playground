import {
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  type LambdaConfigType,
  UpdateUserPoolCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  hasLambdaTrigger,
  removeLambdaTrigger,
  setLambdaTrigger,
  withLambdaTrigger,
  withoutLambdaTrigger,
} from './lambda-triggers-service.js';

const POOL_ID = 'us-east-1_abc123';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-cog-prov-fn';
const OTHER_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-cog-prov-other';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function mockPool(lambdaConfig: LambdaConfigType): void {
  const pool: UserPoolType = {
    Id: POOL_ID,
    Name: 'lc-cog-prov-pool',
    Policies: { PasswordPolicy: { MinimumLength: 12 } },
    LambdaConfig: lambdaConfig,
    MfaConfiguration: 'OFF',
  };
  cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: pool });
  cognitoMock.on(UpdateUserPoolCommand).resolves({});
}

function sentLambdaConfig(): LambdaConfigType | undefined {
  return cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.LambdaConfig;
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('withLambdaTrigger', () => {
  it('should add a trigger next to the others and the KMS key', () => {
    // Act
    const config = withLambdaTrigger({ KMSKeyID: 'key', PreSignUp: OTHER_ARN }, 'CustomMessage', {
      lambdaArn: FUNCTION_ARN,
    });

    // Assert
    expect(config).toEqual({ KMSKeyID: 'key', PreSignUp: OTHER_ARN, CustomMessage: FUNCTION_ARN });
  });

  it('should set both pre token generation members to the same function', () => {
    // Act
    const config = withLambdaTrigger({ PreTokenGeneration: OTHER_ARN }, 'PreTokenGeneration', {
      lambdaArn: FUNCTION_ARN,
      lambdaVersion: 'V2_0',
    });

    // Assert
    expect(config).toEqual({
      PreTokenGeneration: FUNCTION_ARN,
      PreTokenGenerationConfig: { LambdaArn: FUNCTION_ARN, LambdaVersion: 'V2_0' },
    });
  });
});

describe('withoutLambdaTrigger', () => {
  it('should remove both pre token generation members and keep the rest', () => {
    // Act
    const config = withoutLambdaTrigger(
      {
        PreSignUp: OTHER_ARN,
        PreTokenGeneration: FUNCTION_ARN,
        PreTokenGenerationConfig: { LambdaArn: FUNCTION_ARN, LambdaVersion: 'V1_0' },
      },
      'PreTokenGeneration',
    );

    // Assert
    expect(config).toEqual({ PreSignUp: OTHER_ARN });
  });
});

describe('hasLambdaTrigger', () => {
  it('should find a pre token generation trigger stored only as its versioned member', () => {
    // Arrange
    const config: LambdaConfigType = {
      PreTokenGenerationConfig: { LambdaArn: FUNCTION_ARN, LambdaVersion: 'V3_0' },
    };

    // Act and Assert
    expect(hasLambdaTrigger(config, 'PreTokenGeneration')).toBe(true);
    expect(hasLambdaTrigger(config, 'PreSignUp')).toBe(false);
  });
});

describe('setLambdaTrigger', () => {
  it('should save the whole LambdaConfig with the pool settings it read', async () => {
    // Arrange
    mockPool({ PostConfirmation: OTHER_ARN });

    // Act
    await setLambdaTrigger(client, POOL_ID, 'PreSignUp', { lambdaArn: FUNCTION_ARN });

    // Assert
    const input = cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input;
    expect(input?.LambdaConfig).toEqual({ PostConfirmation: OTHER_ARN, PreSignUp: FUNCTION_ARN });
    expect(input?.Policies).toEqual({ PasswordPolicy: { MinimumLength: 12 } });
    expect(input?.PoolName).toBe('lc-cog-prov-pool');
  });

  it('should refuse a pre token generation trigger without an event version', async () => {
    // Arrange
    mockPool({});

    // Act
    const save = setLambdaTrigger(client, POOL_ID, 'PreTokenGeneration', {
      lambdaArn: FUNCTION_ARN,
    });

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'VALIDATION_ERROR' });
    expect(sentLambdaConfig()).toBeUndefined();
  });

  it('should refuse an event version for a trigger that has none', async () => {
    // Arrange
    mockPool({});

    // Act
    const save = setLambdaTrigger(client, POOL_ID, 'PreSignUp', {
      lambdaArn: FUNCTION_ARN,
      lambdaVersion: 'V2_0',
    });

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'VALIDATION_ERROR' });
  });
});

describe('setLambdaTrigger with the state that the form was opened with', () => {
  const V1_ROW = {
    trigger: 'PreTokenGenerationConfig',
    lambdaArn: FUNCTION_ARN,
    lambdaVersion: 'V1_0',
  };
  const save = (loaded: (typeof V1_ROW)[]) =>
    setLambdaTrigger(
      client,
      POOL_ID,
      'PreTokenGeneration',
      { lambdaArn: FUNCTION_ARN, lambdaVersion: 'V2_0' },
      loaded,
    );

  it('should refuse a new version for a function that was replaced elsewhere', async () => {
    mockPool({
      PreTokenGeneration: OTHER_ARN,
      PreTokenGenerationConfig: { LambdaArn: OTHER_ARN, LambdaVersion: 'V1_0' },
    });

    await expect(save([V1_ROW])).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(sentLambdaConfig()).toBeUndefined();
  });

  it('should save over the state that the form was opened with', async () => {
    mockPool({
      PreTokenGeneration: FUNCTION_ARN,
      PreTokenGenerationConfig: { LambdaArn: FUNCTION_ARN, LambdaVersion: 'V1_0' },
    });

    await save([V1_ROW]);

    expect(sentLambdaConfig()?.PreTokenGenerationConfig).toEqual({
      LambdaArn: FUNCTION_ARN,
      LambdaVersion: 'V2_0',
    });
  });

  it('should add a trigger that is still missing, whatever the others are', async () => {
    mockPool({ PreSignUp: OTHER_ARN });

    await save([]);

    expect(sentLambdaConfig()).toMatchObject({
      PreSignUp: OTHER_ARN,
      PreTokenGeneration: FUNCTION_ARN,
    });
  });
});

describe('removeLambdaTrigger', () => {
  it('should save the LambdaConfig without the trigger', async () => {
    // Arrange
    mockPool({ PreSignUp: FUNCTION_ARN, CustomMessage: OTHER_ARN });

    // Act
    await removeLambdaTrigger(client, POOL_ID, 'PreSignUp');

    // Assert
    expect(sentLambdaConfig()).toEqual({ CustomMessage: OTHER_ARN });
  });

  it('should answer not found for a trigger the pool does not have', async () => {
    // Arrange
    mockPool({ CustomMessage: OTHER_ARN });

    // Act
    const remove = removeLambdaTrigger(client, POOL_ID, 'PreSignUp');

    // Assert
    await expect(remove).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      $metadata: { httpStatusCode: 404 },
    });
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)).toHaveLength(0);
  });
});
