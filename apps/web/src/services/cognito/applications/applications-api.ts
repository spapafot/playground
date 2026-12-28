import { API_BASE_PATH, request } from '../../../api/client';
import { userPoolApiPath } from '../cognito-queries';
import { readAsBase64 } from '../image-file';
import type {
  AppClientChanges,
  AppClientDetail,
  AppClientSummary,
  ClientSecretSummary,
  CreateAppClientInput,
  CreateCustomDomainInput,
  CreatedClientSecret,
  CreateTermsInput,
  CustomDomain,
  CustomDomainChanges,
  IdentityProviderOption,
  IssuerType,
  ManagedLoginStyle,
  ManagedLoginVersion,
  PoolDomain,
  ResourceServer,
  ResourceServerChanges,
  StyleAssetKey,
  StyleDetail,
  StyleImageUpload,
  StyleSettings,
  TermsDocument,
  UiCustomization,
} from './applications-types';

function appClientsPath(poolId: string): string {
  return `${userPoolApiPath(poolId)}/app-clients`;
}

function appClientPath(poolId: string, clientId: string): string {
  return `${appClientsPath(poolId)}/${encodeURIComponent(clientId)}`;
}

function resourceServersPath(poolId: string): string {
  return `${userPoolApiPath(poolId)}/resource-servers`;
}

/** Identifiers are often URLs, so they are encoded as one path segment. */
function resourceServerPath(poolId: string, identifier: string): string {
  return `${resourceServersPath(poolId)}/${encodeURIComponent(identifier)}`;
}

function customDomainPath(poolId: string): string {
  return `${userPoolApiPath(poolId)}/custom-domain`;
}

function managedLoginPath(poolId: string, part: string): string {
  return `${userPoolApiPath(poolId)}/managed-login/${part}`;
}

function stylePath(poolId: string, styleId: string): string {
  return `${managedLoginPath(poolId, 'styles')}/${encodeURIComponent(styleId)}`;
}

function styleAssetPath(
  poolId: string,
  styleId: string,
  { category, colorMode, resourceId }: StyleAssetKey,
): string {
  const path = `${stylePath(poolId, styleId)}/assets/${category}/${colorMode}`;
  return resourceId ? `${path}?resourceId=${encodeURIComponent(resourceId)}` : path;
}

function hostedUiLogoPath(poolId: string): string {
  return managedLoginPath(poolId, 'ui-customization/logo');
}

/** For an <img>. The version makes the browser load the image again after it was replaced. */
export function hostedUiLogoUrl(poolId: string, version: string | null): string {
  return `${API_BASE_PATH}${hostedUiLogoPath(poolId)}?version=${encodeURIComponent(version ?? '')}`;
}

export const applicationsApi = {
  listAppClients: async (poolId: string): Promise<AppClientSummary[]> =>
    (await request<{ appClients: AppClientSummary[] }>(appClientsPath(poolId))).appClients,

  getAppClient: async (poolId: string, clientId: string): Promise<AppClientDetail> =>
    (await request<{ appClient: AppClientDetail }>(appClientPath(poolId, clientId))).appClient,

  createAppClient: async (poolId: string, input: CreateAppClientInput): Promise<AppClientDetail> =>
    (
      await request<{ appClient: AppClientDetail }>(appClientsPath(poolId), {
        method: 'POST',
        body: input,
      })
    ).appClient,

  updateAppClient: async (
    poolId: string,
    clientId: string,
    changes: AppClientChanges,
  ): Promise<AppClientDetail> =>
    (
      await request<{ appClient: AppClientDetail }>(appClientPath(poolId, clientId), {
        method: 'PATCH',
        body: changes,
      })
    ).appClient,

  deleteAppClient: (poolId: string, clientId: string): Promise<void> =>
    request<void>(appClientPath(poolId, clientId), { method: 'DELETE' }),

  getClientSecret: async (poolId: string, clientId: string): Promise<string | null> =>
    (
      await request<{ clientSecret: string | null }>(
        `${appClientPath(poolId, clientId)}/client-secret`,
      )
    ).clientSecret,

  listClientSecrets: async (poolId: string, clientId: string): Promise<ClientSecretSummary[]> =>
    (
      await request<{ clientSecrets: ClientSecretSummary[] }>(
        `${appClientPath(poolId, clientId)}/secrets`,
      )
    ).clientSecrets,

  addClientSecret: async (poolId: string, clientId: string): Promise<CreatedClientSecret> =>
    (
      await request<{ clientSecret: CreatedClientSecret }>(
        `${appClientPath(poolId, clientId)}/secrets`,
        { method: 'POST' },
      )
    ).clientSecret,

  deleteClientSecret: (poolId: string, clientId: string, secretId: string): Promise<void> =>
    request<void>(`${appClientPath(poolId, clientId)}/secrets/${encodeURIComponent(secretId)}`, {
      method: 'DELETE',
    }),

  listIdentityProviderOptions: async (poolId: string): Promise<IdentityProviderOption[]> =>
    (
      await request<{ identityProviders: IdentityProviderOption[] }>(
        `${userPoolApiPath(poolId)}/identity-provider-options`,
      )
    ).identityProviders,

  listResourceServers: async (poolId: string): Promise<ResourceServer[]> =>
    (await request<{ resourceServers: ResourceServer[] }>(resourceServersPath(poolId)))
      .resourceServers,

  getResourceServer: async (poolId: string, identifier: string): Promise<ResourceServer> =>
    (await request<{ resourceServer: ResourceServer }>(resourceServerPath(poolId, identifier)))
      .resourceServer,

  createResourceServer: async (poolId: string, input: ResourceServer): Promise<ResourceServer> =>
    (
      await request<{ resourceServer: ResourceServer }>(resourceServersPath(poolId), {
        method: 'POST',
        body: input,
      })
    ).resourceServer,

  updateResourceServer: async (
    poolId: string,
    identifier: string,
    changes: ResourceServerChanges,
  ): Promise<ResourceServer> =>
    (
      await request<{ resourceServer: ResourceServer }>(resourceServerPath(poolId, identifier), {
        method: 'PUT',
        body: changes,
      })
    ).resourceServer,

  deleteResourceServer: (poolId: string, identifier: string): Promise<void> =>
    request<void>(resourceServerPath(poolId, identifier), { method: 'DELETE' }),

  getDomain: async (poolId: string): Promise<PoolDomain | null> =>
    (await request<{ domain: PoolDomain | null }>(`${userPoolApiPath(poolId)}/domain`)).domain,

  createDomain: async (
    poolId: string,
    input: { prefix: string; managedLoginVersion: ManagedLoginVersion },
  ): Promise<PoolDomain> =>
    (
      await request<{ domain: PoolDomain }>(`${userPoolApiPath(poolId)}/domain`, {
        method: 'POST',
        body: input,
      })
    ).domain,

  updateDomain: async (
    poolId: string,
    managedLoginVersion: ManagedLoginVersion,
  ): Promise<PoolDomain> =>
    (
      await request<{ domain: PoolDomain }>(`${userPoolApiPath(poolId)}/domain`, {
        method: 'PATCH',
        body: { managedLoginVersion },
      })
    ).domain,

  deleteDomain: (poolId: string): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/domain`, { method: 'DELETE' }),

  getCustomDomain: async (poolId: string): Promise<CustomDomain | null> =>
    (await request<{ customDomain: CustomDomain | null }>(customDomainPath(poolId))).customDomain,

  createCustomDomain: async (
    poolId: string,
    input: CreateCustomDomainInput,
  ): Promise<CustomDomain> =>
    (
      await request<{ customDomain: CustomDomain }>(customDomainPath(poolId), {
        method: 'POST',
        body: input,
      })
    ).customDomain,

  updateCustomDomain: async (poolId: string, changes: CustomDomainChanges): Promise<CustomDomain> =>
    (
      await request<{ customDomain: CustomDomain }>(customDomainPath(poolId), {
        method: 'PATCH',
        body: changes,
      })
    ).customDomain,

  deleteCustomDomain: (poolId: string): Promise<void> =>
    request<void>(customDomainPath(poolId), { method: 'DELETE' }),

  updateIssuer: (poolId: string, issuerType: IssuerType): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/issuer`, {
      method: 'PUT',
      body: { issuerType },
    }),

  listStyles: async (poolId: string): Promise<ManagedLoginStyle[]> =>
    (await request<{ styles: ManagedLoginStyle[] }>(managedLoginPath(poolId, 'styles'))).styles,

  createStyle: async (
    poolId: string,
    clientId: string,
  ): Promise<Pick<ManagedLoginStyle, 'managedLoginBrandingId'>> =>
    (
      await request<{ style: ManagedLoginStyle }>(managedLoginPath(poolId, 'styles'), {
        method: 'POST',
        body: { clientId },
      })
    ).style,

  deleteStyle: (poolId: string, styleId: string): Promise<void> =>
    request<void>(stylePath(poolId, styleId), { method: 'DELETE' }),

  getStyle: async (poolId: string, styleId: string): Promise<StyleDetail> =>
    (await request<{ style: StyleDetail }>(stylePath(poolId, styleId))).style,

  /** `settings` holds only what changes. */
  updateStyle: (poolId: string, styleId: string, settings: StyleSettings): Promise<void> =>
    request<void>(stylePath(poolId, styleId), { method: 'PATCH', body: { settings } }),

  renameStyle: (poolId: string, styleId: string, name: string): Promise<void> =>
    request<void>(`${stylePath(poolId, styleId)}/name`, { method: 'PUT', body: { name } }),

  assignAppClients: (poolId: string, styleId: string, clientIds: string[]): Promise<void> =>
    request<void>(`${stylePath(poolId, styleId)}/app-clients`, {
      method: 'POST',
      body: { clientIds },
    }),

  unassignAppClients: (poolId: string, styleId: string, clientIds: string[]): Promise<void> =>
    request<void>(`${stylePath(poolId, styleId)}/app-clients/remove`, {
      method: 'POST',
      body: { clientIds },
    }),

  resetStyle: (poolId: string, styleId: string): Promise<void> =>
    request<void>(`${stylePath(poolId, styleId)}/reset`, { method: 'POST' }),

  setStyleImage: async (
    poolId: string,
    styleId: string,
    { extension, file, ...key }: StyleImageUpload,
  ): Promise<void> =>
    request<void>(styleAssetPath(poolId, styleId, key), {
      method: 'PUT',
      body: { extension, image: await readAsBase64(file) },
    }),

  deleteStyleImage: (poolId: string, styleId: string, key: StyleAssetKey): Promise<void> =>
    request<void>(styleAssetPath(poolId, styleId, key), { method: 'DELETE' }),

  listTerms: async (poolId: string): Promise<TermsDocument[]> =>
    (await request<{ termsDocuments: TermsDocument[] }>(managedLoginPath(poolId, 'terms')))
      .termsDocuments,

  createTerms: async (poolId: string, input: CreateTermsInput): Promise<TermsDocument> =>
    (
      await request<{ termsDocument: TermsDocument }>(managedLoginPath(poolId, 'terms'), {
        method: 'POST',
        body: input,
      })
    ).termsDocument,

  deleteTerms: (poolId: string, termsId: string): Promise<void> =>
    request<void>(`${managedLoginPath(poolId, 'terms')}/${encodeURIComponent(termsId)}`, {
      method: 'DELETE',
    }),

  getUiCustomization: async (poolId: string): Promise<UiCustomization> =>
    (
      await request<{ uiCustomization: UiCustomization }>(
        managedLoginPath(poolId, 'ui-customization'),
      )
    ).uiCustomization,

  setHostedUiLogo: async (poolId: string, file: File): Promise<void> =>
    request<void>(hostedUiLogoPath(poolId), {
      method: 'PUT',
      body: { image: await readAsBase64(file) },
    }),

  deleteHostedUiLogo: (poolId: string): Promise<void> =>
    request<void>(hostedUiLogoPath(poolId), { method: 'DELETE' }),

  /** `loaded` is the CSS that the form was opened with. */
  setUiCustomization: async (
    poolId: string,
    css: string,
    loaded: string,
  ): Promise<UiCustomization> =>
    (
      await request<{ uiCustomization: UiCustomization }>(
        managedLoginPath(poolId, 'ui-customization'),
        { method: 'PUT', body: { css, loaded } },
      )
    ).uiCustomization,
};
