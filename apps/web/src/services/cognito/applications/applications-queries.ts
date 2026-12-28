import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { cognitoKeys, useCognitoMutation } from '../cognito-queries';
import { applicationsApi } from './applications-api';
import type {
  AppClientChanges,
  AppClientDetail,
  AppClientSummary,
  ClientSecretSummary,
  CreateAppClientInput,
  CreateCustomDomainInput,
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

/** Cognito sets up a new or changed custom domain in the background. */
const CHANGING_DOMAIN_STATUSES = ['CREATING', 'UPDATING', 'DELETING'];
const DOMAIN_STATUS_POLL_INTERVAL_MS = 3000;

export const applicationsKeys = {
  appClients: (poolId: string) => cognitoKeys.poolPart(poolId, 'app-clients'),
  /** Its secrets sit under it, so invalidating a client refreshes them too. */
  appClient: (poolId: string, clientId: string) =>
    cognitoKeys.poolPart(poolId, 'app-clients', clientId),
  clientSecret: (poolId: string, clientId: string) =>
    cognitoKeys.poolPart(poolId, 'app-clients', clientId, 'client-secret'),
  clientSecrets: (poolId: string, clientId: string) =>
    cognitoKeys.poolPart(poolId, 'app-clients', clientId, 'secrets'),
  identityProviderOptions: (poolId: string) =>
    cognitoKeys.poolPart(poolId, 'identity-provider-options'),
  resourceServers: (poolId: string) => cognitoKeys.poolPart(poolId, 'resource-servers'),
  resourceServer: (poolId: string, identifier: string) =>
    cognitoKeys.poolPart(poolId, 'resource-servers', identifier),
  domain: (poolId: string) => cognitoKeys.poolPart(poolId, 'domain'),
  customDomain: (poolId: string) => cognitoKeys.poolPart(poolId, 'custom-domain'),
  styles: (poolId: string) => cognitoKeys.poolPart(poolId, 'managed-login', 'styles'),
  style: (poolId: string, styleId: string) =>
    cognitoKeys.poolPart(poolId, 'managed-login', 'styles', styleId),
  terms: (poolId: string) => cognitoKeys.poolPart(poolId, 'managed-login', 'terms'),
  uiCustomization: (poolId: string) =>
    cognitoKeys.poolPart(poolId, 'managed-login', 'ui-customization'),
};

export function useAppClients(poolId: string): UseQueryResult<AppClientSummary[], ApiError> {
  return useQuery<AppClientSummary[], ApiError>({
    queryKey: applicationsKeys.appClients(poolId),
    queryFn: () => applicationsApi.listAppClients(poolId),
  });
}

export function useAppClient(
  poolId: string,
  clientId: string,
): UseQueryResult<AppClientDetail, ApiError> {
  return useQuery<AppClientDetail, ApiError>({
    queryKey: applicationsKeys.appClient(poolId, clientId),
    queryFn: () => applicationsApi.getAppClient(poolId, clientId),
  });
}

/** Read only while the page shows it, and not kept afterwards. */
export function useClientSecret(
  poolId: string,
  clientId: string,
  isShown: boolean,
): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: applicationsKeys.clientSecret(poolId, clientId),
    queryFn: () => applicationsApi.getClientSecret(poolId, clientId),
    enabled: isShown,
    gcTime: 0,
  });
}

export function useClientSecrets(
  poolId: string,
  clientId: string,
): UseQueryResult<ClientSecretSummary[], ApiError> {
  return useQuery<ClientSecretSummary[], ApiError>({
    queryKey: applicationsKeys.clientSecrets(poolId, clientId),
    queryFn: () => applicationsApi.listClientSecrets(poolId, clientId),
  });
}

export function useIdentityProviderOptions(
  poolId: string,
): UseQueryResult<IdentityProviderOption[], ApiError> {
  return useQuery<IdentityProviderOption[], ApiError>({
    queryKey: applicationsKeys.identityProviderOptions(poolId),
    queryFn: () => applicationsApi.listIdentityProviderOptions(poolId),
  });
}

export function useResourceServers(poolId: string): UseQueryResult<ResourceServer[], ApiError> {
  return useQuery<ResourceServer[], ApiError>({
    queryKey: applicationsKeys.resourceServers(poolId),
    queryFn: () => applicationsApi.listResourceServers(poolId),
  });
}

export function useResourceServer(
  poolId: string,
  identifier: string,
): UseQueryResult<ResourceServer, ApiError> {
  return useQuery<ResourceServer, ApiError>({
    queryKey: applicationsKeys.resourceServer(poolId, identifier),
    queryFn: () => applicationsApi.getResourceServer(poolId, identifier),
  });
}

export function useDomain(poolId: string): UseQueryResult<PoolDomain | null, ApiError> {
  return useQuery<PoolDomain | null, ApiError>({
    queryKey: applicationsKeys.domain(poolId),
    queryFn: () => applicationsApi.getDomain(poolId),
  });
}

export function useCustomDomain(poolId: string): UseQueryResult<CustomDomain | null, ApiError> {
  return useQuery<CustomDomain | null, ApiError>({
    queryKey: applicationsKeys.customDomain(poolId),
    queryFn: () => applicationsApi.getCustomDomain(poolId),
    refetchInterval: ({ state }) =>
      CHANGING_DOMAIN_STATUSES.includes(state.data?.status ?? '')
        ? DOMAIN_STATUS_POLL_INTERVAL_MS
        : false,
  });
}

export function useStyles(poolId: string): UseQueryResult<ManagedLoginStyle[], ApiError> {
  return useQuery<ManagedLoginStyle[], ApiError>({
    queryKey: applicationsKeys.styles(poolId),
    queryFn: () => applicationsApi.listStyles(poolId),
  });
}

export function useStyle(poolId: string, styleId: string): UseQueryResult<StyleDetail, ApiError> {
  return useQuery<StyleDetail, ApiError>({
    queryKey: applicationsKeys.style(poolId, styleId),
    queryFn: () => applicationsApi.getStyle(poolId, styleId),
  });
}

export function useTerms(poolId: string): UseQueryResult<TermsDocument[], ApiError> {
  return useQuery<TermsDocument[], ApiError>({
    queryKey: applicationsKeys.terms(poolId),
    queryFn: () => applicationsApi.listTerms(poolId),
  });
}

export function useUiCustomization(poolId: string): UseQueryResult<UiCustomization, ApiError> {
  return useQuery<UiCustomization, ApiError>({
    queryKey: applicationsKeys.uiCustomization(poolId),
    queryFn: () => applicationsApi.getUiCustomization(poolId),
  });
}

export function useCreateAppClient(poolId: string) {
  return useCognitoMutation(
    (input: CreateAppClientInput) => applicationsApi.createAppClient(poolId, input),
    () => [applicationsKeys.appClients(poolId)],
  );
}

/** Client names show in the styles and terms tables too. */
export function useUpdateAppClient(poolId: string, clientId: string) {
  return useCognitoMutation(
    (changes: AppClientChanges) => applicationsApi.updateAppClient(poolId, clientId, changes),
    () => [
      applicationsKeys.appClients(poolId),
      applicationsKeys.styles(poolId),
      applicationsKeys.terms(poolId),
    ],
  );
}

/** Deleting a client also deletes its style; its terms documents stay. */
export function useDeleteAppClient(poolId: string) {
  return useCognitoMutation(
    (clientId: string) => applicationsApi.deleteAppClient(poolId, clientId),
    () => [
      applicationsKeys.appClients(poolId),
      applicationsKeys.styles(poolId),
      applicationsKeys.terms(poolId),
    ],
    (clientId) => [applicationsKeys.appClient(poolId, clientId)],
  );
}

export function useAddClientSecret(poolId: string, clientId: string) {
  return useCognitoMutation(
    () => applicationsApi.addClientSecret(poolId, clientId),
    () => [applicationsKeys.appClient(poolId, clientId)],
  );
}

export function useDeleteClientSecret(poolId: string, clientId: string) {
  return useCognitoMutation(
    (secretId: string) => applicationsApi.deleteClientSecret(poolId, clientId, secretId),
    () => [applicationsKeys.appClient(poolId, clientId)],
  );
}

export function useCreateResourceServer(poolId: string) {
  return useCognitoMutation(
    (input: ResourceServer) => applicationsApi.createResourceServer(poolId, input),
    () => [applicationsKeys.resourceServers(poolId)],
  );
}

export function useUpdateResourceServer(poolId: string, identifier: string) {
  return useCognitoMutation(
    (changes: ResourceServerChanges) =>
      applicationsApi.updateResourceServer(poolId, identifier, changes),
    () => [applicationsKeys.resourceServers(poolId)],
  );
}

export function useDeleteResourceServer(poolId: string) {
  return useCognitoMutation(
    (identifier: string) => applicationsApi.deleteResourceServer(poolId, identifier),
    () => [applicationsKeys.resourceServers(poolId)],
    (identifier) => [applicationsKeys.resourceServer(poolId, identifier)],
  );
}

/** The pool detail carries the names of both domains, so domain changes refresh the whole pool. */
export function useCreateDomain(poolId: string) {
  return useCognitoMutation(
    (input: { prefix: string; managedLoginVersion: ManagedLoginVersion }) =>
      applicationsApi.createDomain(poolId, input),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useUpdateDomain(poolId: string) {
  return useCognitoMutation(
    (managedLoginVersion: ManagedLoginVersion) =>
      applicationsApi.updateDomain(poolId, managedLoginVersion),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useDeleteDomain(poolId: string) {
  return useCognitoMutation(
    () => applicationsApi.deleteDomain(poolId),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useCreateCustomDomain(poolId: string) {
  return useCognitoMutation(
    (input: CreateCustomDomainInput) => applicationsApi.createCustomDomain(poolId, input),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useUpdateCustomDomain(poolId: string) {
  return useCognitoMutation(
    (changes: CustomDomainChanges) => applicationsApi.updateCustomDomain(poolId, changes),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useDeleteCustomDomain(poolId: string) {
  return useCognitoMutation(
    () => applicationsApi.deleteCustomDomain(poolId),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useUpdateIssuer(poolId: string) {
  return useCognitoMutation(
    (issuerType: IssuerType) => applicationsApi.updateIssuer(poolId, issuerType),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useCreateStyle(poolId: string) {
  return useCognitoMutation(
    (clientId: string) => applicationsApi.createStyle(poolId, clientId),
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useDeleteStyle(poolId: string) {
  return useCognitoMutation(
    (styleId: string) => applicationsApi.deleteStyle(poolId, styleId),
    () => [applicationsKeys.styles(poolId)],
    (styleId) => [applicationsKeys.style(poolId, styleId)],
  );
}

export function useUpdateStyle(poolId: string, styleId: string) {
  return useCognitoMutation(
    (settings: StyleSettings) => applicationsApi.updateStyle(poolId, styleId, settings),
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useRenameStyle(poolId: string, styleId: string) {
  return useCognitoMutation(
    (name: string) => applicationsApi.renameStyle(poolId, styleId, name),
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useAssignAppClients(poolId: string, styleId: string) {
  return useCognitoMutation(
    (clientIds: string[]) => applicationsApi.assignAppClients(poolId, styleId, clientIds),
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useUnassignAppClients(poolId: string, styleId: string) {
  return useCognitoMutation(
    async (clientIds: string[]) => {
      for (const clientId of clientIds) {
        await applicationsApi.unassignAppClient(poolId, styleId, clientId);
      }
    },
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useResetStyle(poolId: string, styleId: string) {
  return useCognitoMutation(
    () => applicationsApi.resetStyle(poolId, styleId),
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useSetStyleImage(poolId: string, styleId: string) {
  return useCognitoMutation(
    (upload: StyleImageUpload) => applicationsApi.setStyleImage(poolId, styleId, upload),
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useDeleteStyleImage(poolId: string, styleId: string) {
  return useCognitoMutation(
    (key: StyleAssetKey) => applicationsApi.deleteStyleImage(poolId, styleId, key),
    () => [applicationsKeys.styles(poolId)],
  );
}

export function useCreateTerms(poolId: string) {
  return useCognitoMutation(
    (input: CreateTermsInput) => applicationsApi.createTerms(poolId, input),
    () => [applicationsKeys.terms(poolId)],
  );
}

export function useDeleteTerms(poolId: string) {
  return useCognitoMutation(
    (termsId: string) => applicationsApi.deleteTerms(poolId, termsId),
    () => [applicationsKeys.terms(poolId)],
  );
}

export function useSetUiCustomization(poolId: string) {
  return useCognitoMutation(
    ({ css, loaded }: { css: string; loaded: string }) =>
      applicationsApi.setUiCustomization(poolId, css, loaded),
    () => [applicationsKeys.uiCustomization(poolId)],
  );
}

export function useSetHostedUiLogo(poolId: string) {
  return useCognitoMutation(
    (file: File) => applicationsApi.setHostedUiLogo(poolId, file),
    () => [applicationsKeys.uiCustomization(poolId)],
  );
}

export function useDeleteHostedUiLogo(poolId: string) {
  return useCognitoMutation(
    () => applicationsApi.deleteHostedUiLogo(poolId),
    () => [applicationsKeys.uiCustomization(poolId)],
  );
}
