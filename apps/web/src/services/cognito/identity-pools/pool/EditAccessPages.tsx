import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { dialogFailure } from '../../../../components/dialog-failure';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications } from '../../../../shell/notifications';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { GuestAccessWarning } from '../create/TrustStep';
import { PolicyDocument } from '../fields/PolicyDocument';
import { RoleChoiceFields } from '../fields/RoleChoiceFields';
import type { GuestAccessInput, IdentityPoolDetail, RoleChoice } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { useSetAuthenticatedRole, useSetGuestAccess } from '../identity-pools-queries';
import { isRoleValid, NEW_DEFAULT_ROLE, toRoleChoice, validateRole } from '../role-form';
import { OpenedIdentityPool } from './IdentityPoolContent';

interface RoleFormProps<Input> {
  pool: IdentityPoolDetail;
  title: string;
  roleLabel: string;
  roleDescription: string;
  currentRoleArn: string | null;
  hasGuestWarning?: boolean;
  successMessage: string;
  save: UseMutationResult<void, ApiError, Input>;
  /** The request for the chosen role, undefined for the role that the pool has. */
  toInput: (changedRole: RoleChoice | undefined) => Input | undefined;
}

/** The role of signed-in users or of guests: an existing one, or a new default role. */
function RoleForm<Input>({
  pool,
  title,
  roleLabel,
  roleDescription,
  currentRoleArn,
  hasGuestWarning = false,
  successMessage,
  save,
  toInput,
}: RoleFormProps<Input>) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const [role, setRole] = useState(
    currentRoleArn
      ? { ...NEW_DEFAULT_ROLE, mode: 'existing' as const, roleArn: currentRoleArn }
      : NEW_DEFAULT_ROLE,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const poolPath = identityPoolsPaths.pool(pool.id);

  function submit(): void {
    setHasSubmitted(true);
    if (!isRoleValid(role)) return;
    const isCurrentRole = role.mode === 'existing' && role.roleArn === currentRoleArn;
    const input = toInput(isCurrentRole ? undefined : toRoleChoice(role));
    if (input === undefined) {
      navigate(poolPath);
      return;
    }
    save.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: successMessage });
        navigate(poolPath);
      },
    });
  }

  return (
    <SettingsForm
      title={title}
      cancelPath={poolPath}
      isSubmitting={save.isPending}
      failure={dialogFailure(save.error, 'Failed to save the role')}
      onSubmit={submit}
    >
      {hasGuestWarning && <GuestAccessWarning />}
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic={roleLabel} />} description={roleDescription}>
            {roleLabel}
          </Header>
        }
        footer={role.mode === 'new' ? <PolicyDocument roleLabel={roleLabel} /> : undefined}
      >
        <RoleChoiceFields
          label={roleLabel}
          values={role}
          errors={hasSubmitted ? validateRole(role) : {}}
          onChange={setRole}
        />
      </Container>
    </SettingsForm>
  );
}

function AuthenticatedAccessForm({ pool }: { pool: IdentityPoolDetail }) {
  return (
    <RoleForm<RoleChoice>
      pool={pool}
      title="Edit authenticated access"
      roleLabel="Authenticated role"
      roleDescription="Configure the default IAM role that your users assume through your identity pool."
      currentRoleArn={pool.authenticatedRoleArn}
      successMessage="Authenticated access updated."
      save={useSetAuthenticatedRole(pool.id)}
      toInput={(changedRole) => changedRole}
    />
  );
}

function GuestAccessForm({ pool }: { pool: IdentityPoolDetail }) {
  return (
    <RoleForm<GuestAccessInput>
      pool={pool}
      title="Edit guest access"
      roleLabel="Guest role"
      roleDescription="Configure the default IAM role that your anonymous guest users will assume through your identity pool."
      currentRoleArn={pool.unauthenticatedRoleArn}
      hasGuestWarning
      successMessage={
        pool.allowUnauthenticatedIdentities ? 'Guest access updated.' : 'Guest access activated.'
      }
      save={useSetGuestAccess(pool.id)}
      toInput={(changedRole) => {
        if (!changedRole) return pool.allowUnauthenticatedIdentities ? undefined : { active: true };
        return { active: true, role: changedRole };
      }}
    />
  );
}

/** Built without a capture, with the fields of the wizard. */
export function EditAuthenticatedAccessPage() {
  const { identityPoolId = '' } = useParams();
  return (
    <OpenedIdentityPool id={identityPoolId}>
      {(pool) => <AuthenticatedAccessForm pool={pool} />}
    </OpenedIdentityPool>
  );
}

/** Built without a capture, with the fields of the wizard. Saving it activates guest access. */
export function EditGuestAccessPage() {
  const { identityPoolId = '' } = useParams();
  return (
    <OpenedIdentityPool id={identityPoolId}>
      {(pool) => <GuestAccessForm pool={pool} />}
    </OpenedIdentityPool>
  );
}
