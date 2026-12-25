import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../../components/dialog-failure';
import { useNotifications } from '../../../../shell/notifications';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { ProviderFields } from '../fields/ProviderFields';
import type { IdentityPoolDetail, ProviderKind } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { useAddProvider } from '../identity-pools-queries';
import { OpenedIdentityPool } from '../pool/IdentityPoolContent';
import {
  emptyProviderValues,
  hasErrors,
  type ProviderErrors,
  toProviderInput,
  validateProvider,
} from '../provider-form';
import { isSocialProvider, PROVIDER_SOURCES, sourceOf } from '../provider-sources';

const SOURCE_COLUMNS = 3;
const NO_ERRORS: ProviderErrors = { ids: {}, rules: [], claims: [] };

/** A pool has one app ID per social provider and one developer provider name. */
function isTaken(pool: IdentityPoolDetail, kind: ProviderKind): boolean {
  return (
    (isSocialProvider(kind) || kind === 'developer') &&
    pool.providers.some((provider) => provider.kind === kind)
  );
}

function AddProviderForm({ pool }: { pool: IdentityPoolDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const addProvider = useAddProvider(pool.id);
  const [kind, setKind] = useState<ProviderKind>('cognito');
  const [values, setValues] = useState(emptyProviderValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateProvider(kind, values);
  const poolPath = identityPoolsPaths.pool(pool.id);
  const { label, setupDescription } = sourceOf(kind);

  function changeKind(newKind: ProviderKind): void {
    addProvider.reset();
    setKind(newKind);
    setValues(emptyProviderValues());
    setHasSubmitted(false);
  }

  function submit(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    addProvider.mutate(toProviderInput(kind, values), {
      onSuccess: () => {
        notify({ type: 'success', content: `Identity provider ${label} added.` });
        navigate(poolPath);
      },
    });
  }

  return (
    <SettingsForm
      title="Add identity provider"
      cancelPath={poolPath}
      submitLabel="Add identity provider"
      isSubmitting={addProvider.isPending}
      failure={dialogFailure(addProvider.error, 'Failed to add identity provider')}
      onSubmit={submit}
    >
      <Container
        header={
          <Header
            variant="h2"
            description="Configure identity providers to be the source of your authenticated identities. Amazon Cognito issues temporary credentials in exchange for tokens or assertions from your providers."
          >
            Identity provider
          </Header>
        }
      >
        <Tiles
          ariaLabel="Identity provider"
          columns={SOURCE_COLUMNS}
          value={kind}
          items={PROVIDER_SOURCES.map((source) => ({
            value: source.kind,
            label: source.label,
            description: isTaken(pool, source.kind)
              ? 'This identity pool already has this identity provider.'
              : source.trustDescription,
            disabled: isTaken(pool, source.kind),
          }))}
          onChange={({ detail }) => changeKind(detail.value as ProviderKind)}
        />
      </Container>
      {/* A new kind starts with untouched fields */}
      <Container
        key={kind}
        header={
          <Header variant="h2" description={setupDescription}>
            {label}
          </Header>
        }
      >
        <ProviderFields
          kind={kind}
          values={values}
          errors={hasSubmitted ? errors : NO_ERRORS}
          authenticatedRoleArn={pool.authenticatedRoleArn}
          onChange={setValues}
        />
      </Container>
    </SettingsForm>
  );
}

/** Built without a capture, with the fields of the wizard. */
export function AddProviderPage() {
  const { identityPoolId = '' } = useParams();
  return (
    <OpenedIdentityPool id={identityPoolId}>
      {(pool) => <AddProviderForm pool={pool} />}
    </OpenedIdentityPool>
  );
}
