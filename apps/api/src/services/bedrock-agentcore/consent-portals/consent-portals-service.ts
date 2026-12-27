import {
  type ConsentPortalIdpConfig,
  type ConsentPortalSource,
  type ConsentPortalSummary,
  CreateConsentPortalCommand,
  DeleteConsentPortalCommand,
  GetConsentPortalCommand,
  type GetConsentPortalResponse,
  GetGatewayCommand,
  ListConsentPortalsCommand,
  UpdateConsentPortalCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

export interface ConsentPortalSummaryDto {
  id: string;
  arn: string;
  name: string;
  status: string | null;
  gatewayId: string | null;
  url: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** Where the users of a portal sign in. The service replaces it as a whole. */
export interface PortalIdentityProvider {
  credentialProviderArn: string;
  scopes: string[];
  audience: string | null;
}

export interface ConsentPortalDto extends ConsentPortalSummaryDto {
  description: string | null;
  statusReason: string | null;
  identityProvider: PortalIdentityProvider;
  roleArn: string | null;
}

export interface CreateConsentPortalInput {
  name: string;
  description?: string;
  gatewayId: string;
  identityProvider: PortalIdentityProvider;
  roleArn: string;
}

/** A missing setting stays as it is. The service changes neither the name nor the gateway. */
export interface UpdateConsentPortalInput {
  /** Empty for no description. */
  description?: string;
  identityProvider?: PortalIdentityProvider;
  roleArn?: string;
  /** The same settings, as the page was opened with them. */
  loaded?: Partial<Pick<ConsentPortalDto, 'description' | 'identityProvider' | 'roleArn'>>;
}

/** A source names its gateway by the ID or by the ARN. */
function toGatewayId(sources: ConsentPortalSource[] | undefined): string | null {
  return sources?.[0]?.identifier?.split('/').at(-1) ?? null;
}

function toSummaryDto(
  portal: ConsentPortalSummary | GetConsentPortalResponse,
): ConsentPortalSummaryDto {
  return {
    id: portal.consentPortalId ?? '',
    arn: portal.consentPortalArn ?? '',
    name: portal.name ?? '',
    status: portal.status ?? null,
    gatewayId: toGatewayId(portal.sources),
    url: portal.portalUrl ?? null,
    createdAt: toIsoString(portal.createdAt),
    updatedAt: toIsoString(portal.updatedAt),
  };
}

function toDto(portal: GetConsentPortalResponse): ConsentPortalDto {
  const { idpConfig } = portal;
  return {
    ...toSummaryDto(portal),
    // The emulator answers a text that was removed as an empty one
    description: portal.description || null,
    statusReason: portal.statusReason ?? null,
    identityProvider: {
      credentialProviderArn: idpConfig?.credentialProviderArn ?? '',
      scopes: listOf(idpConfig?.scopes),
      audience: idpConfig?.audience || null,
    },
    roleArn: portal.executionRoleArn ?? null,
  };
}

function toIdpConfig({
  credentialProviderArn,
  scopes,
  audience,
}: PortalIdentityProvider): ConsentPortalIdpConfig {
  return { credentialProviderArn, scopes, audience: audience ?? undefined };
}

export async function listConsentPortals(
  context: AgentCoreContext,
): Promise<ConsentPortalSummaryDto[]> {
  const portals: ConsentPortalSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListConsentPortalsCommand({ nextToken }));
    portals.push(...listOf(response.consentPortals).map(toSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return portals;
}

export async function getConsentPortal(
  context: AgentCoreContext,
  id: string,
): Promise<ConsentPortalDto> {
  return toDto(
    await context.control().send(new GetConsentPortalCommand({ consentPortalIdentifier: id })),
  );
}

/** The gateway is read first: the emulator would take one that does not exist. */
export async function createConsentPortal(
  context: AgentCoreContext,
  { name, description, gatewayId, identityProvider, roleArn }: CreateConsentPortalInput,
): Promise<ConsentPortalDto> {
  await context.control().send(new GetGatewayCommand({ gatewayIdentifier: gatewayId }));
  return toDto(
    await context.control().send(
      new CreateConsentPortalCommand({
        name,
        description,
        sources: [{ identifier: gatewayId, type: 'agentcore-gateway' }],
        idpConfig: toIdpConfig(identityProvider),
        executionRoleArn: roleArn,
      }),
    ),
  );
}

export async function updateConsentPortal(
  context: AgentCoreContext,
  id: string,
  { description, identityProvider, roleArn, loaded = {} }: UpdateConsentPortalInput,
): Promise<ConsentPortalDto> {
  const current = await getConsentPortal(context, id);
  const subject = `of consent portal ${current.name}`;
  assertLoadedState(`The description ${subject}`, loaded.description, current.description);
  assertLoadedState(
    `The identity provider ${subject}`,
    loaded.identityProvider,
    current.identityProvider,
  );
  assertLoadedState(`The service role ${subject}`, loaded.roleArn, current.roleArn);
  return toDto(
    await context.control().send(
      new UpdateConsentPortalCommand({
        consentPortalIdentifier: id,
        description,
        idpConfig: identityProvider && toIdpConfig(identityProvider),
        executionRoleArn: roleArn,
      }),
    ),
  );
}

/** The portal stays in the list as DELETING for a moment. */
export async function deleteConsentPortal(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeleteConsentPortalCommand({ consentPortalIdentifier: id }));
}
