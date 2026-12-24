import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useIamMutation } from '../iam-queries';
import type { TagsChange } from '../iam-types';
import {
  identityProvidersApi,
  type CreateOidcProviderInput,
  type CreateSamlProviderInput,
  type IdentityProviderDetail,
  type IdentityProviderSummary,
  type SamlEncryptionUpdate,
  type ThumbprintsChange,
} from './identity-providers-api';

export const identityProviderQueryKeys = {
  all: ['iam', 'identity-providers'] as const,
  provider: (arn: string) => ['iam', 'identity-providers', arn] as const,
};

export function useIdentityProviders(): UseQueryResult<IdentityProviderSummary[], ApiError> {
  return useQuery<IdentityProviderSummary[], ApiError>({
    queryKey: identityProviderQueryKeys.all,
    queryFn: identityProvidersApi.list,
  });
}

export function useIdentityProvider(arn: string): UseQueryResult<IdentityProviderDetail, ApiError> {
  return useQuery<IdentityProviderDetail, ApiError>({
    queryKey: identityProviderQueryKeys.provider(arn),
    queryFn: () => identityProvidersApi.get(arn),
  });
}

export function useCreateSamlProvider() {
  return useIamMutation<string, CreateSamlProviderInput>(identityProvidersApi.createSaml);
}

export function useCreateOidcProvider() {
  return useIamMutation<string, CreateOidcProviderInput>(identityProvidersApi.createOidc);
}

export function useDeleteIdentityProvider() {
  return useIamMutation<void, string>(identityProvidersApi.delete, (arn) => [
    identityProviderQueryKeys.provider(arn),
  ]);
}

export function useSetIdentityProviderTags(arn: string) {
  return useIamMutation<void, TagsChange>((change) => identityProvidersApi.setTags(arn, change));
}

export function useReplaceSamlMetadata(arn: string) {
  return useIamMutation<void, string>((document) =>
    identityProvidersApi.replaceMetadata(arn, document),
  );
}

export function useUpdateSamlEncryption(arn: string) {
  return useIamMutation<void, SamlEncryptionUpdate>((update) =>
    identityProvidersApi.updateEncryption(arn, update),
  );
}

export function useAddAudience(arn: string) {
  return useIamMutation<void, string>((audience) =>
    identityProvidersApi.addAudience(arn, audience),
  );
}

export function useRemoveAudience(arn: string) {
  return useIamMutation<void, string>((audience) =>
    identityProvidersApi.removeAudience(arn, audience),
  );
}

export function useSetThumbprints(arn: string) {
  return useIamMutation<void, ThumbprintsChange>((change) =>
    identityProvidersApi.setThumbprints(arn, change),
  );
}
