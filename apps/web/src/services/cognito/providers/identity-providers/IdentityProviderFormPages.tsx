import Alert from '@cloudscape-design/components/alert';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { providersPaths } from '../providers-paths';
import {
  useCreateIdentityProvider,
  useIdentityProvider,
  useIdentityProviders,
  useUpdateIdentityProvider,
} from '../providers-queries';
import { PROVIDER_TYPES, type IdentityProviderDetail, type ProviderType } from '../providers-types';
import {
  fromIdentityProvider,
  initialFormState,
  type ProviderFormState,
  toProviderChanges,
  toProviderInput,
} from './identity-provider-form';
import { IdentityProviderForm } from './IdentityProviderForm';
import { isNamedProviderType, isProviderType, providerTypeLabel } from './provider-options';

const HTTP_CONFLICT = 409;
/** The emulator answers a failed OIDC discovery with InvalidParameterException "<issuer host>". */
const INVALID_PARAMETER_CODE = 'InvalidParameterException';

function firstFreeType(takenTypes: readonly string[]): ProviderType {
  // SAML and OIDC are never taken: a pool can have several of each
  const free = PROVIDER_TYPES.find(
    (type) => isNamedProviderType(type) || !takenTypes.includes(type),
  );
  return free ?? 'SAML';
}

function hostnameOf(url: string): string | null {
  try {
    // The emulator names the host without the port ("127.0.0.1" for https://127.0.0.1:9297)
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/** Built without a capture: the provider type tiles, its settings and the attribute mapping. */
export function AddIdentityProviderPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const providers = useIdentityProviders(poolId);
  const createProvider = useCreateIdentityProvider(poolId);
  const [nameError, setNameError] = useState<string | undefined>();
  const listPath = providersPaths.providers(poolId);

  if (providers.isPending) return <LoadingState text="Loading identity providers" />;

  const takenTypes = (providers.data ?? []).map((provider) => provider.providerType);

  function create(state: ProviderFormState): void {
    const input = toProviderInput(state);
    setNameError(undefined);
    createProvider.mutate(input, {
      onSuccess: (provider) => {
        notify({
          type: 'success',
          content: `Identity provider ${provider.providerName} added.`,
        });
        navigate(listPath);
      },
      onError: (error: ApiError) => {
        if (error.status === HTTP_CONFLICT && isNamedProviderType(input.providerType)) {
          setNameError(`An identity provider named ${input.providerName} already exists.`);
          return;
        }
        reportError(error, 'Failed to add identity provider');
      },
    });
  }

  return (
    <IdentityProviderForm
      poolId={poolId}
      mode="create"
      initialState={initialFormState(firstFreeType(takenTypes))}
      takenTypes={takenTypes}
      isSubmitting={createProvider.isPending}
      nameError={nameError}
      onSubmit={create}
      onCancel={() => navigate(listPath)}
    />
  );
}

function EditIdentityProviderForm({
  poolId,
  provider,
  providerType,
}: {
  poolId: string;
  provider: IdentityProviderDetail;
  providerType: ProviderType;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateProvider = useUpdateIdentityProvider(poolId, provider.providerName);
  const [issuerError, setIssuerError] = useState<string | undefined>();
  const detailPath = providersPaths.provider(poolId, provider.providerName);

  function save(state: ProviderFormState): void {
    setIssuerError(undefined);
    updateProvider.mutate(toProviderChanges(state), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Identity provider ${provider.providerName} updated.`,
        });
        navigate(detailPath);
      },
      onError: (error: ApiError) => {
        const issuerHost = hostnameOf(state.issuerUrl.trim());
        const isDiscoveryFailure =
          state.providerType === 'OIDC' &&
          state.setupMethod === 'issuer' &&
          error.code === INVALID_PARAMETER_CODE &&
          issuerHost !== null &&
          error.message === issuerHost;
        if (isDiscoveryFailure) {
          setIssuerError(
            `The emulator could not reach ${issuerHost} to look up the provider's endpoints. ` +
              'Choose Manual input and enter them.',
          );
          return;
        }
        reportError(error, 'Failed to update identity provider');
      },
    });
  }

  return (
    <IdentityProviderForm
      poolId={poolId}
      mode="edit"
      initialState={fromIdentityProvider(provider, providerType)}
      isSubmitting={updateProvider.isPending}
      issuerError={issuerError}
      onSubmit={save}
      onCancel={() => navigate(detailPath)}
    />
  );
}

/** Built without a capture. The type and name are read-only: Cognito cannot change them. */
export function EditIdentityProviderPage() {
  const { poolId = '', providerName = '' } = useParams();
  const provider = useIdentityProvider(poolId, providerName);

  if (isNotFound(provider.error)) {
    return (
      <NotFoundState
        title="Identity provider not found"
        message={`The identity provider ${providerName} does not exist in this user pool.`}
        backHref={providersPaths.providers(poolId)}
        backText="Go to Social and external providers"
      />
    );
  }
  if (provider.error) {
    return (
      <ResourceErrorAlert
        error={provider.error}
        resourceLabel="identity provider"
        onRetry={() => void provider.refetch()}
      />
    );
  }
  if (!provider.data) return <LoadingState text="Loading identity provider" />;
  const providerType = provider.data.providerType;
  if (!isProviderType(providerType)) {
    return (
      <Alert type="info" header="Not supported">
        Playground cannot edit {providerTypeLabel(providerType)} identity providers.
      </Alert>
    );
  }
  return (
    <EditIdentityProviderForm
      poolId={poolId}
      provider={provider.data}
      providerType={providerType}
    />
  );
}
