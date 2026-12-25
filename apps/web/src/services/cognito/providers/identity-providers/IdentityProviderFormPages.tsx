import Alert from '@cloudscape-design/components/alert';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { dialogFailure } from '../../../../components/dialog-failure';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { useNotifications } from '../../../../shell/notifications';
import { EditFormLoader } from '../../EditFormLoader';
import { providersPaths } from '../providers-paths';
import {
  providersKeys,
  useCreateIdentityProvider,
  useIdentityProvider,
  useIdentityProviders,
  useUpdateIdentityProvider,
} from '../providers-queries';
import {
  PROVIDER_TYPES,
  type IdentityProviderDetail,
  type IdentityProviderInput,
  type ProviderType,
} from '../providers-types';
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

function toNameError(
  error: ApiError | null,
  input: IdentityProviderInput | undefined,
): string | undefined {
  return error?.status === HTTP_CONFLICT && input && isNamedProviderType(input.providerType)
    ? `An identity provider named ${input.providerName} already exists.`
    : undefined;
}

/** The emulator looks up the endpoints of an OIDC provider without them, and names the host. */
function toIssuerError(error: ApiError | null, issuerUrl: string | undefined): string | undefined {
  const issuerHost = issuerUrl === undefined ? null : hostnameOf(issuerUrl);
  if (error?.code !== INVALID_PARAMETER_CODE || issuerHost === null) return undefined;
  return error.message === issuerHost
    ? `The emulator could not reach ${issuerHost} to look up the provider's endpoints. ` +
        'Choose Manual input and enter them.'
    : undefined;
}

/** Built without a capture: the provider type tiles, its settings and the attribute mapping. */
export function AddIdentityProviderPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const providers = useIdentityProviders(poolId);
  const createProvider = useCreateIdentityProvider(poolId);
  const nameError = toNameError(createProvider.error, createProvider.variables);
  const listPath = providersPaths.providers(poolId);

  if (providers.isPending) return <LoadingState text="Loading identity providers" />;

  const takenTypes = (providers.data ?? []).map((provider) => provider.providerType);

  function create(state: ProviderFormState): void {
    createProvider.mutate(toProviderInput(state), {
      onSuccess: (provider) => {
        notify({
          type: 'success',
          content: `Identity provider ${provider.providerName} added.`,
        });
        navigate(listPath);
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
      failure={
        nameError
          ? undefined
          : dialogFailure(createProvider.error, 'Failed to add identity provider')
      }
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
  const updateProvider = useUpdateIdentityProvider(poolId, provider.providerName);
  const loaded = useLoadedState(
    providersKeys.identityProvider(poolId, provider.providerName),
    provider,
  );
  const openedState = fromIdentityProvider(provider, providerType);
  const issuerError =
    providerType === 'OIDC'
      ? toIssuerError(
          updateProvider.error,
          updateProvider.variables?.providerDetails?.oidc_issuer ?? openedState.issuerUrl,
        )
      : undefined;
  const detailPath = providersPaths.provider(poolId, provider.providerName);

  function save(state: ProviderFormState): void {
    const changes = toProviderChanges(openedState, state, loaded.state);
    if (!changes) {
      navigate(detailPath);
      return;
    }
    updateProvider.mutate(changes, {
      onError: (error) => loaded.reloadAfter(error),
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Identity provider ${provider.providerName} updated.`,
        });
        navigate(detailPath);
      },
    });
  }

  return (
    <IdentityProviderForm
      poolId={poolId}
      mode="edit"
      initialState={openedState}
      isSubmitting={updateProvider.isPending}
      issuerError={issuerError}
      failure={
        issuerError
          ? undefined
          : saveFailure(updateProvider.error, 'Failed to update identity provider')
      }
      storedState={fromIdentityProvider(loaded.state, providerType)}
      notice={
        loaded.hasChanged && (
          <ChangedElsewhereAlert setting={`The identity provider ${provider.providerName}`}>
            Save again to replace its settings and its attribute mapping with the ones on this page,
            or cancel to see them. A secret that you do not enter here stays as it is.
          </ChangedElsewhereAlert>
        )
      }
      onSubmit={save}
      onCancel={() => navigate(detailPath)}
    />
  );
}

/** Built without a capture. The type and name are read-only: Cognito cannot change them. */
export function EditIdentityProviderPage() {
  const { poolId = '', providerName = '' } = useParams();
  return (
    <EditFormLoader
      query={useIdentityProvider(poolId, providerName)}
      resourceLabel="identity provider"
      notFound={
        <NotFoundState
          title="Identity provider not found"
          message={`The identity provider ${providerName} does not exist in this user pool.`}
          backHref={providersPaths.providers(poolId)}
          backText="Go to Social and external providers"
        />
      }
    >
      {(provider) =>
        isProviderType(provider.providerType) ? (
          <EditIdentityProviderForm
            poolId={poolId}
            provider={provider}
            providerType={provider.providerType}
          />
        ) : (
          <Alert type="info" header="Not supported">
            Playground cannot edit {providerTypeLabel(provider.providerType)} identity providers.
          </Alert>
        )
      }
    </EditFormLoader>
  );
}
