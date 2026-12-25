import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications } from '../../../../shell/notifications';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { GuestAccessWarning } from '../create/TrustStep';
import { PolicyDocument } from '../fields/PolicyDocument';
import { RoleChoiceFields } from '../fields/RoleChoiceFields';
import { TagSessionWarning } from '../fields/TagSessionWarning';
import type { GuestAccessInput, IdentityPoolDetail, RoleChoice } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import {
  identityPoolKeys,
  useSetAuthenticatedRole,
  useSetGuestAccess,
} from '../identity-pools-queries';
import {
  isRoleNameTaken,
  isRoleValid,
  NEW_DEFAULT_ROLE,
  roleNameOf,
  type RoleValueErrors,
  type RoleValues,
  takenRoleNameError,
  toRoleChoice,
  validateRole,
} from '../role-form';
import { OpenedIdentityPool } from './IdentityPoolContent';

interface RoleFormProps<Input> {
  pool: IdentityPoolDetail;
  title: string;
  roleLabel: string;
  roleDescription: string;
  currentRoleArn: string | null;
  hasGuestWarning?: boolean;
  /** For a save that does more than change the role. */
  submitLabel?: string;
  successMessage: string;
  save: UseMutationResult<void, ApiError, Input>;
  /** The request for the chosen role, undefined when there is nothing to save. */
  toInput: (role: RoleChoice, isCurrentRole: boolean) => Input | undefined;
  onRefused?: (error: ApiError) => void;
  /** What the user has to know about the chosen role before the save. */
  renderNotice?: (role: RoleValues) => ReactNode;
}

/** The role of signed-in users or of guests: an existing one, or a new default role. */
function RoleForm<Input>({
  pool,
  title,
  roleLabel,
  roleDescription,
  currentRoleArn,
  hasGuestWarning = false,
  submitLabel,
  successMessage,
  save,
  toInput,
  onRefused,
  renderNotice,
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
  const fieldErrors = hasSubmitted ? validateRole(role) : {};
  const errors: RoleValueErrors = {
    ...fieldErrors,
    roleName: fieldErrors.roleName ?? takenRoleNameError(save.error, role.roleName),
  };

  function submit(): void {
    setHasSubmitted(true);
    if (!isRoleValid(role)) return;
    const isCurrentRole = role.mode === 'existing' && role.roleArn === currentRoleArn;
    const input = toInput(toRoleChoice(role), isCurrentRole);
    if (input === undefined) {
      navigate(poolPath);
      return;
    }
    save.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: successMessage });
        navigate(poolPath);
      },
      onError: (error) => onRefused?.(error),
    });
  }

  return (
    <SettingsForm
      title={title}
      cancelPath={poolPath}
      isSubmitting={save.isPending}
      submitLabel={submitLabel}
      failure={
        isRoleNameTaken(save.error) ? undefined : saveFailure(save.error, 'Failed to save the role')
      }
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
        <RoleChoiceFields label={roleLabel} values={role} errors={errors} onChange={setRole} />
      </Container>
      {renderNotice?.(role)}
    </SettingsForm>
  );
}

function AuthenticatedAccessForm({ pool }: { pool: IdentityPoolDetail }) {
  const hasClaimMapping = pool.providers.some(
    ({ claimMapping }) => claimMapping.mode !== 'inactive',
  );
  return (
    <RoleForm<RoleChoice>
      pool={pool}
      title="Edit authenticated access"
      roleLabel="Authenticated role"
      roleDescription="Configure the default IAM role that your users assume through your identity pool."
      currentRoleArn={pool.authenticatedRoleArn}
      successMessage="Authenticated access updated."
      save={useSetAuthenticatedRole(pool.id)}
      toInput={(role, isCurrentRole) => (isCurrentRole ? undefined : role)}
      renderNotice={(role) =>
        hasClaimMapping &&
        role.mode === 'existing' && <TagSessionWarning roleArns={[role.roleArn]} />
      }
    />
  );
}

function GuestAccessForm({ pool }: { pool: IdentityPoolDetail }) {
  const loaded = useLoadedState(identityPoolKeys.pool(pool.id), pool);
  const { unauthenticatedRoleArn: loadedRoleArn, allowUnauthenticatedIdentities: isActive } =
    loaded.state;
  const submitLabel = isActive ? 'Save changes' : 'Activate guest access';

  function toInput(role: RoleChoice, isCurrentRole: boolean): GuestAccessInput | undefined {
    const isUnchanged = isCurrentRole && !loaded.hasChanged;
    // Guest access can be turned off elsewhere by now: a new role alone does not turn it on again
    if (isActive) return isUnchanged ? undefined : { role };
    // The user activates the role that the form shows, so another one asks first
    return { active: true, ...(isUnchanged ? {} : { role }), loadedRoleArn };
  }

  function renderNotice(): ReactNode {
    if (isActive && !loaded.hasChanged) return null;
    return (
      <SpaceBetween size="l">
        {loaded.hasChanged && (
          <ChangedElsewhereAlert setting="The guest role">
            It is {loadedRoleArn ? roleNameOf(loadedRoleArn) : 'not set'} now. Choose &quot;
            {submitLabel}&quot; again to use the role on this page, or cancel to keep that one.
          </ChangedElsewhereAlert>
        )}
        {!isActive && (
          <Alert type="warning" header="Guest access is inactive">
            &quot;{submitLabel}&quot; saves the role and turns guest access on: anyone on the
            internet can then get credentials for this role.
          </Alert>
        )}
      </SpaceBetween>
    );
  }

  return (
    <RoleForm<GuestAccessInput>
      pool={pool}
      title="Edit guest access"
      roleLabel="Guest role"
      roleDescription="Configure the default IAM role that your anonymous guest users will assume through your identity pool."
      currentRoleArn={pool.unauthenticatedRoleArn}
      hasGuestWarning
      submitLabel={submitLabel}
      successMessage={isActive ? 'Guest role updated.' : 'Guest access activated.'}
      save={useSetGuestAccess(pool.id)}
      toInput={toInput}
      onRefused={loaded.reloadAfter}
      renderNotice={renderNotice}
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

/**
 * Built without a capture, with the fields of the wizard. As in the AWS console, this page is also
 * the way to activate guest access.
 */
export function EditGuestAccessPage() {
  const { identityPoolId = '' } = useParams();
  return (
    <OpenedIdentityPool id={identityPoolId}>
      {(pool) => <GuestAccessForm pool={pool} />}
    </OpenedIdentityPool>
  );
}
