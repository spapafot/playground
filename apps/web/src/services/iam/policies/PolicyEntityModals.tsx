import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { PolicyPickerTable } from '../components/PolicyPickerTable';
import { policyNameFromArn } from '../iam-names';
import {
  type BatchResult,
  runEach,
  useIamMutation,
  useAttachPolicyToEntities,
  useDetachPolicyFromEntities,
  useGroups,
  usePolicyEntities,
  useRoles,
  useUsers,
} from '../iam-queries';
import type { PolicySummary } from '../iam-types';
import {
  type BoundedEntityRef,
  useBoundedEntities,
  useRemoveBoundaryOfEntities,
  useSetBoundaryOfEntities,
} from '../permissions-boundary/permissions-boundary-queries';
import { permissionsBoundaryApi } from '../permissions-boundary/permissions-boundary-api';
import { EntityPickerModal } from './EntityPickerModal';
import { entityKey, toEntityRef, toEntityRow, type EntityRow } from './policy-entity-rows';

type PolicyRef = Pick<PolicySummary, 'policyName' | 'arn'>;

interface NamedRef {
  name: string;
}

function joinNames(items: readonly NamedRef[]): string {
  return items.map((item) => item.name).join(', ');
}

/** Reports what a batch changed in one flash and each failure in its own. */
function useBatchFeedback() {
  const { notify } = useNotifications();
  const reportError = useReportError();
  return <Item extends NamedRef>(
    result: BatchResult<Item>,
    successText: (names: string) => string,
  ) => {
    if (result.succeeded.length > 0) {
      notify({ type: 'success', content: successText(joinNames(result.succeeded)) });
    }
    for (const { item, error } of result.failures) {
      reportError(error, `Failed to update ${item.name}`);
    }
  };
}

function toBoundedRef(entity: EntityRow): BoundedEntityRef {
  return { kind: entity.type === 'Role' ? 'role' : 'user', name: entity.name };
}

/** Roles, users and groups, or only roles and users when groups cannot take the action. */
function usePrincipalRows(includeGroups: boolean): { rows: EntityRow[]; isLoading: boolean } {
  const roles = useRoles();
  const users = useUsers();
  const groups = useGroups();
  const rows: EntityRow[] = [
    ...(users.data ?? []).map((user): EntityRow => ({ name: user.userName, type: 'User' })),
    ...(includeGroups ? (groups.data ?? []) : []).map((group): EntityRow => ({
      name: group.groupName,
      type: 'Group',
    })),
    ...(roles.data ?? []).map((role): EntityRow => ({ name: role.roleName, type: 'Role' })),
  ];
  const isLoading = roles.isPending || users.isPending || (includeGroups && groups.isPending);
  return { rows, isLoading };
}

interface PolicyModalProps {
  policy: PolicyRef;
  onDismiss: () => void;
}

/** "Attach": the policy goes to the chosen roles, users and groups. */
export function AttachEntitiesModal({ policy, onDismiss }: PolicyModalProps) {
  const principals = usePrincipalRows(true);
  const attached = usePolicyEntities(policy.arn);
  const attach = useAttachPolicyToEntities(policy.arn);
  const reportResult = useBatchFeedback();
  const reportError = useReportError();
  const attachedKeys = new Set(
    (attached.data ?? []).map((entity) => entityKey(toEntityRow(entity))),
  );

  return (
    <EntityPickerModal
      header={`Attach ${policy.policyName}`}
      candidates={principals.rows.filter((row) => !attachedKeys.has(entityKey(row)))}
      isLoading={principals.isLoading || attached.isPending}
      emptyDescription="No entities to attach to."
      submitLabel="Attach policy"
      isSubmitting={attach.isPending}
      onDismiss={onDismiss}
      onSubmit={(entities) =>
        attach.mutate(entities.map(toEntityRef), {
          onSuccess: (result) =>
            reportResult(result, (names) => `Attached ${policy.policyName} to ${names}.`),
          onError: (error) => reportError(error, 'Failed to attach policy'),
          onSettled: onDismiss,
        })
      }
    />
  );
}

/** "Detach" from the Policies list: picks among the entities the policy is attached to. */
export function DetachEntitiesPickerModal({ policy, onDismiss }: PolicyModalProps) {
  const attached = usePolicyEntities(policy.arn);
  const detach = useDetachPolicyFromEntities(policy.arn);
  const reportResult = useBatchFeedback();
  const reportError = useReportError();

  return (
    <EntityPickerModal
      header={`Detach ${policy.policyName}`}
      description="The chosen entities lose the permissions this policy grants."
      candidates={(attached.data ?? []).map(toEntityRow)}
      isLoading={attached.isPending}
      emptyDescription="This policy is not attached to any entity."
      submitLabel="Detach policy"
      isSubmitting={detach.isPending}
      onDismiss={onDismiss}
      onSubmit={(entities) =>
        detach.mutate(entities.map(toEntityRef), {
          onSuccess: (result) =>
            reportResult(result, (names) => `Detached ${policy.policyName} from ${names}.`),
          onError: (error) => reportError(error, 'Failed to detach policy'),
          onSettled: onDismiss,
        })
      }
    />
  );
}

/** "Set boundary" / "Set as permissions boundary": only roles and users can have one. */
export function SetBoundaryEntitiesModal({ policy, onDismiss }: PolicyModalProps) {
  const principals = usePrincipalRows(false);
  const bounded = useBoundedEntities(policy.arn);
  const setBoundary = useSetBoundaryOfEntities(policy.arn);
  const reportResult = useBatchFeedback();
  const reportError = useReportError();
  const boundedKeys = new Set((bounded.data ?? []).map((entity) => entityKey(toEntityRow(entity))));

  return (
    <EntityPickerModal
      header={`Set ${policy.policyName} as a permissions boundary`}
      description="The policy replaces any permissions boundary the chosen roles and users have."
      candidates={principals.rows.filter((row) => !boundedKeys.has(entityKey(row)))}
      isLoading={principals.isLoading || bounded.isPending}
      emptyDescription="No roles or users to set the boundary for."
      submitLabel="Set boundary"
      isSubmitting={setBoundary.isPending}
      onDismiss={onDismiss}
      onSubmit={(entities) =>
        setBoundary.mutate(entities.map(toBoundedRef), {
          onSuccess: (result) =>
            reportResult(
              result,
              (names) => `Set ${policy.policyName} as the permissions boundary of ${names}.`,
            ),
          onError: (error) => reportError(error, 'Failed to set the permissions boundary'),
          onSettled: onDismiss,
        })
      }
    />
  );
}

interface RemoveBoundaryProps {
  entities: EntityRow[];
  onRemoved: () => void;
}

/** Removes the boundary of the chosen roles and users after a confirmation. */
export function useRemoveBoundaries({ entities, onRemoved }: RemoveBoundaryProps) {
  const removeBoundary = useRemoveBoundaryOfEntities();
  const reportResult = useBatchFeedback();
  const reportError = useReportError();
  return {
    isPending: removeBoundary.isPending,
    remove: (onSettled: () => void) =>
      removeBoundary.mutate(entities.map(toBoundedRef), {
        onSuccess: (result) => {
          reportResult(result, (names) => `Removed the permissions boundary of ${names}.`);
          onRemoved();
        },
        onError: (error) => reportError(error, 'Failed to remove the permissions boundary'),
        onSettled,
      }),
  };
}

interface ChangeBoundaryModalProps {
  policy: PolicyRef;
  entities: EntityRow[];
  onDismiss: () => void;
  onChanged: () => void;
}

/** "Change" on the boundary table: another policy becomes the chosen entities' boundary. */
export function ChangeBoundaryModal({
  policy,
  entities,
  onDismiss,
  onChanged,
}: ChangeBoundaryModalProps) {
  const [selectedArns, setSelectedArns] = useState<string[]>([]);
  const [newPolicyArn] = selectedArns;
  const changeBoundary = useIamMutation<BatchResult<BoundedEntityRef>, string>((policyArn) =>
    runEach(entities.map(toBoundedRef), (entity) =>
      permissionsBoundaryApi.set(entity.kind, entity.name, policyArn),
    ),
  );
  const reportResult = useBatchFeedback();
  const reportError = useReportError();

  function submit(): void {
    if (!newPolicyArn) return;
    changeBoundary.mutate(newPolicyArn, {
      onSuccess: (result) => {
        reportResult(
          result,
          (names) =>
            `Changed the permissions boundary of ${names} to ${policyNameFromArn(newPolicyArn)}.`,
        );
        onChanged();
      },
      onError: (error) => reportError(error, 'Failed to change the permissions boundary'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Change permissions boundary"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!newPolicyArn}
              loading={changeBoundary.isPending}
              onClick={submit}
            >
              Change boundary
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box>
          Choose the policy that replaces <b>{policy.policyName}</b> as the permissions boundary of{' '}
          {joinNames(entities)}.
        </Box>
        <PolicyPickerTable
          title="Permissions policies"
          selectionType="single"
          columns={['type', 'usedAs']}
          excludedArns={[policy.arn]}
          selectedArns={selectedArns}
          onSelectionChange={setSelectedArns}
        />
      </SpaceBetween>
    </Modal>
  );
}
