import {
  type CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';

/** For the APIs that name a user pool by its ARN, such as tags and AWS WAF. */
export async function getUserPoolArn(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<string> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  if (!UserPool?.Arn) throw new Error(`DescribeUserPool returned no ARN for ${userPoolId}.`);
  return UserPool.Arn;
}
