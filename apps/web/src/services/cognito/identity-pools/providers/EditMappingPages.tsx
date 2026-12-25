import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isChangedSinceOpened } from '../../../../api/client';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications } from '../../../../shell/notifications';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { changesSince } from '../../changes-since';
import { ClaimMappingFields } from '../fields/ClaimMappingFields';
import { ATTRIBUTES_DESCRIPTION, ROLE_SETTINGS_DESCRIPTION } from '../fields/ProviderFields';
import { RoleSettingsFields } from '../fields/RoleSettingsFields';
import { TagSessionWarning } from '../fields/TagSessionWarning';
import type { ConnectedProvider, IdentityPoolDetail } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { identityPoolKeys, useSetClaimMapping, useSetRoleMapping } from '../identity-pools-queries';
import { OpenedIdentityPool, ProviderContent } from '../pool/IdentityPoolContent';
import {
  rolesOfUsers,
  toClaimMapping,
  toClaimMappingValues,
  toRoleMapping,
  toRoleSettingsValues,
  validateClaimMapping,
  validateRoleSettings,
} from '../provider-form';

interface MappingFormProps {
  pool: IdentityPoolDetail;
  provider: ConnectedProvider;
}

function hasFieldErrors(errors: readonly object[]): boolean {
  return errors.some((fields) => Object.keys(fields).length > 0);
}

/** The provider as the pool has it now: after a refused save its new mapping is in the cache. */
function useLoadedProvider({ pool, provider }: MappingFormProps) {
  const loaded = useLoadedState(identityPoolKeys.pool(pool.id), pool);
  const current =
    loaded.state.providers.find((candidate) => candidate.key === provider.key) ?? provider;
  return { ...loaded, provider: current };
}

function MappingForm({
  title,
  sectionTitle,
  description,
  returnPath,
  isSaving,
  error,
  failureHeader,
  onSubmit,
  children,
}: {
  title: string;
  sectionTitle: string;
  description: string;
  returnPath: string;
  isSaving: boolean;
  error: ApiError | null;
  failureHeader: string;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <SettingsForm
      title={title}
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={saveFailure(error, failureHeader)}
      onSubmit={onSubmit}
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic={sectionTitle} />} description={description}>
            {sectionTitle}
          </Header>
        }
      >
        {children}
      </Container>
      {isChangedSinceOpened(error) && (
        <ChangedElsewhereAlert setting={sectionTitle}>
          Save again to replace the new settings with yours, or cancel to see them.
        </ChangedElsewhereAlert>
      )}
    </SettingsForm>
  );
}

function RoleSettingsForm(props: MappingFormProps) {
  const { pool, provider } = props;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const loaded = useLoadedProvider(props);
  const save = useSetRoleMapping(pool.id, provider.key);
  const [values, setValues] = useState(() => toRoleSettingsValues(provider.roleMapping));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateRoleSettings(values);
  const returnPath = identityPoolsPaths.provider(pool.id, provider.key);

  function submit(): void {
    setHasSubmitted(true);
    const roleMapping = toRoleMapping(values);
    const loadedMapping = loaded.provider.roleMapping;
    if (!changesSince({ roleMapping: loadedMapping }, { roleMapping })) {
      navigate(returnPath);
      return;
    }
    if (hasFieldErrors(errors)) return;
    save.mutate(
      { roleMapping, loaded: loadedMapping },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Role settings updated.' });
          navigate(returnPath);
        },
        onError: (error) => loaded.reloadAfter(error),
      },
    );
  }

  return (
    <MappingForm
      title="Edit role settings"
      sectionTitle="Role settings"
      description={ROLE_SETTINGS_DESCRIPTION}
      returnPath={returnPath}
      isSaving={save.isPending}
      error={save.error}
      failureHeader="Failed to update role settings"
      onSubmit={submit}
    >
      <RoleSettingsFields
        kind={provider.kind}
        values={values}
        errors={hasSubmitted ? errors : []}
        onChange={setValues}
      />
      {values.selection === 'Rules' && provider.claimMapping.mode !== 'inactive' && (
        <TagSessionWarning roleArns={rolesOfUsers(null, values)} />
      )}
    </MappingForm>
  );
}

function AttributesForm(props: MappingFormProps) {
  const { pool, provider } = props;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const loaded = useLoadedProvider(props);
  const save = useSetClaimMapping(pool.id, provider.key);
  const [values, setValues] = useState(() => toClaimMappingValues(provider.claimMapping));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateClaimMapping(values);
  const returnPath = identityPoolsPaths.provider(pool.id, provider.key);

  function submit(): void {
    setHasSubmitted(true);
    const claimMapping = toClaimMapping(values);
    const loadedMapping = loaded.provider.claimMapping;
    // The API answers the default mapping with its tags, which the form does not send
    const comparableMapping = toClaimMapping(toClaimMappingValues(loadedMapping));
    if (!changesSince({ claimMapping: comparableMapping }, { claimMapping })) {
      navigate(returnPath);
      return;
    }
    if (hasFieldErrors(errors)) return;
    save.mutate(
      { claimMapping, loaded: loadedMapping },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Attributes for access control updated.' });
          navigate(returnPath);
        },
        onError: (error) => loaded.reloadAfter(error),
      },
    );
  }

  return (
    <MappingForm
      title="Edit attributes for access control"
      sectionTitle="Attributes for access control"
      description={ATTRIBUTES_DESCRIPTION}
      returnPath={returnPath}
      isSaving={save.isPending}
      error={save.error}
      failureHeader="Failed to update attributes for access control"
      onSubmit={submit}
    >
      <ClaimMappingFields
        kind={provider.kind}
        values={values}
        errors={hasSubmitted ? errors : []}
        roleArns={rolesOfUsers(
          pool.authenticatedRoleArn,
          toRoleSettingsValues(provider.roleMapping),
        )}
        onChange={setValues}
      />
    </MappingForm>
  );
}

function OpenedProvider({ children }: { children: (props: MappingFormProps) => ReactNode }) {
  const { identityPoolId = '', providerKey = '' } = useParams();
  return (
    <OpenedIdentityPool id={identityPoolId}>
      {(pool) => (
        <ProviderContent pool={pool} providerKey={providerKey}>
          {(provider) => children({ pool, provider })}
        </ProviderContent>
      )}
    </OpenedIdentityPool>
  );
}

/** Built without a capture, with the fields of the wizard. */
export function EditRoleSettingsPage() {
  return <OpenedProvider>{(props) => <RoleSettingsForm {...props} />}</OpenedProvider>;
}

/** Built without a capture, with the fields of the wizard. */
export function EditAttributesPage() {
  return <OpenedProvider>{(props) => <AttributesForm {...props} />}</OpenedProvider>;
}
