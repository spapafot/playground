import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { isAwsManagedPolicyArn, policyNameFromArn } from '../iam-names';
import { iamPaths } from '../iam-paths';
import type { BoundedPrincipalKind } from './permissions-boundary-api';
import { useRemovePermissionsBoundary } from './permissions-boundary-queries';

const KIND_LABELS: Record<BoundedPrincipalKind, string> = { role: 'role', user: 'user' };

interface PermissionsBoundarySectionProps {
  kind: BoundedPrincipalKind;
  name: string;
  boundaryArn: string | null;
  /** Why the boundary can't be changed (protected-entities.ts), if it can't. */
  lockedReason?: string;
}

/**
 * The "Permissions boundary" section under the Permissions policies table of a role or user,
 * collapsed as in the console.
 */
export function PermissionsBoundarySection({
  kind,
  name,
  boundaryArn,
  lockedReason,
}: PermissionsBoundarySectionProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const removeBoundary = useRemovePermissionsBoundary(kind, name);
  // Kept apart from the prop, which is empty before the dialog is done
  const [removingArn, setRemovingArn] = useState<string | null>(null);
  const setBoundaryPath = iamPaths.setPermissionsBoundary(kind, name);

  function remove(): void {
    removeBoundary.mutate(undefined, {
      onSuccess: () =>
        notify({ type: 'success', content: `Permissions boundary removed from ${name}.` }),
      onError: (error) => reportError(error, 'Failed to remove the permissions boundary'),
      onSettled: () => setRemovingArn(null),
    });
  }

  return (
    <>
      <ExpandableSection
        variant="container"
        headerText="Permissions boundary"
        headerCounter={boundaryArn ? '(set)' : '(not set)'}
        headerActions={
          boundaryArn && (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={lockedReason !== undefined}
                disabledReason={lockedReason}
                onClick={() => setRemovingArn(boundaryArn)}
              >
                Remove boundary
              </Button>
              <Button
                disabled={lockedReason !== undefined}
                disabledReason={lockedReason}
                onClick={() => navigate(setBoundaryPath)}
              >
                Change boundary
              </Button>
            </SpaceBetween>
          )
        }
      >
        {boundaryArn ? (
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Policy name',
                value: (
                  <RouterLink href={iamPaths.policy(boundaryArn)}>
                    {policyNameFromArn(boundaryArn)}
                  </RouterLink>
                ),
              },
              {
                label: 'Type',
                value: isAwsManagedPolicyArn(boundaryArn) ? 'AWS managed' : 'Customer managed',
              },
            ]}
          />
        ) : (
          <SpaceBetween size="s">
            <Box>
              Set a permissions boundary to control the maximum permissions this {KIND_LABELS[kind]}{' '}
              can have. This is not a common setting but can be used to delegate permission
              management to others.
            </Box>
            <Button
              disabled={lockedReason !== undefined}
              disabledReason={lockedReason}
              onClick={() => navigate(setBoundaryPath)}
            >
              Set permissions boundary
            </Button>
          </SpaceBetween>
        )}
      </ExpandableSection>
      {removingArn && (
        <ConfirmModal
          title="Remove permissions boundary?"
          confirmLabel="Remove boundary"
          loading={removeBoundary.isPending}
          onConfirm={remove}
          onDismiss={() => setRemovingArn(null)}
        >
          Remove <b>{policyNameFromArn(removingArn)}</b> as the permissions boundary of {name}? Its
          permissions policies then apply in full.
        </ConfirmModal>
      )}
    </>
  );
}
