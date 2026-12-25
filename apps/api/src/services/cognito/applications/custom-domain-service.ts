import {
  type CognitoIdentityProviderClient,
  CreateUserPoolDomainCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
  DescribeUserPoolDomainCommand,
  ResourceNotFoundException,
  UpdateUserPoolDomainCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { ManagedLoginVersion } from './branding-service.js';

export interface CustomDomain {
  /** The full name, such as auth.example.com. */
  domain: string;
  certificateArn: string | null;
  managedLoginVersion: ManagedLoginVersion;
  status: string | null;
  /** The CloudFront name that the DNS alias record of the domain points to. */
  aliasTarget: string | null;
}

export interface CreateCustomDomainInput {
  domain: string;
  certificateArn: string;
  managedLoginVersion: ManagedLoginVersion;
}

export type CustomDomainChanges = Partial<Omit<CreateCustomDomainInput, 'domain'>>;

const DEFAULT_MANAGED_LOGIN_VERSION: ManagedLoginVersion = 1;
/** What a missing resource answers in Cognito, so the API maps it to 404. */
const NOT_FOUND_STATUS = 400;

function noCustomDomain(userPoolId: string): ResourceNotFoundException {
  return new ResourceNotFoundException({
    message: `User pool ${userPoolId} has no custom domain.`,
    $metadata: { httpStatusCode: NOT_FOUND_STATUS },
  });
}

/** The pool's custom domain, or null without one. It stands beside the prefix domain. */
export async function getCustomDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<CustomDomain | null> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  if (!UserPool?.CustomDomain) return null;
  const { DomainDescription } = await client.send(
    new DescribeUserPoolDomainCommand({ Domain: UserPool.CustomDomain }),
  );
  // A domain deleted between the two calls answers an empty description
  if (!DomainDescription?.Domain) return null;
  return {
    domain: DomainDescription.Domain,
    certificateArn: DomainDescription.CustomDomainConfig?.CertificateArn ?? null,
    managedLoginVersion: (DomainDescription.ManagedLoginVersion ??
      DEFAULT_MANAGED_LOGIN_VERSION) as ManagedLoginVersion,
    status: DomainDescription.Status ?? null,
    aliasTarget: DomainDescription.CloudFrontDistribution ?? null,
  };
}

async function requireCustomDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<CustomDomain> {
  const domain = await getCustomDomain(client, userPoolId);
  if (!domain) throw noCustomDomain(userPoolId);
  return domain;
}

export async function createCustomDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  input: CreateCustomDomainInput,
): Promise<CustomDomain> {
  await client.send(
    new CreateUserPoolDomainCommand({
      UserPoolId: userPoolId,
      Domain: input.domain,
      ManagedLoginVersion: input.managedLoginVersion,
      CustomDomainConfig: { CertificateArn: input.certificateArn },
    }),
  );
  return requireCustomDomain(client, userPoolId);
}

/**
 * UpdateUserPoolDomain takes the certificate in every request, so the values that the request
 * leaves out come from the domain as it is now.
 */
export async function updateCustomDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: CustomDomainChanges,
): Promise<CustomDomain> {
  const current = await requireCustomDomain(client, userPoolId);
  await client.send(
    new UpdateUserPoolDomainCommand({
      UserPoolId: userPoolId,
      Domain: current.domain,
      ManagedLoginVersion: changes.managedLoginVersion ?? current.managedLoginVersion,
      CustomDomainConfig: {
        CertificateArn: changes.certificateArn ?? current.certificateArn ?? undefined,
      },
    }),
  );
  return requireCustomDomain(client, userPoolId);
}

export async function deleteCustomDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<void> {
  const { domain } = await requireCustomDomain(client, userPoolId);
  await client.send(new DeleteUserPoolDomainCommand({ UserPoolId: userPoolId, Domain: domain }));
}
