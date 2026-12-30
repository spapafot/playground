import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DialogError } from '../../../components/DialogError';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import type { FailureMessage } from '../../../shell/notifications';
import { TYPES_OF_SCOPE } from '../waf-labels';
import { useResourceCandidates } from '../waf-queries';
import type { ResourceCandidate, Scope } from '../waf-types';
import { ResourceChoiceTable } from './ResourceChoiceTable';

/** What happens to resources that another web ACL protects now. Null without such a resource. */
function movedResourcesText(resources: readonly ResourceCandidate[]): string | null {
  const moved = resources.flatMap(({ name, webAcl }) =>
    webAcl ? [`${name} is protected by ${webAcl.name}.`] : [],
  );
  return moved.length > 0 ? moved.join(' ') : null;
}

interface ResourcePickerDialogProps {
  scope: Scope;
  /** Those that are in the list already. */
  excludedArns: readonly string[];
  loading?: boolean;
  error?: FailureMessage;
  onAdd: (resources: ResourceCandidate[]) => void;
  onDismiss: () => void;
}

export function ResourcePickerDialog({
  scope,
  excludedArns,
  loading = false,
  error,
  onAdd,
  onDismiss,
}: ResourcePickerDialogProps) {
  const candidates = useResourceCandidates(scope);
  const [selectedArns, setSelectedArns] = useState<readonly string[]>([]);
  const items = (candidates.data ?? []).filter(({ arn }) => !excludedArns.includes(arn));
  // As the list has them now: their web ACL can change while the dialog is open
  const selected = selectedArns.flatMap((arn) => items.find((item) => item.arn === arn) ?? []);
  const movedText = movedResourcesText(selected);

  return (
    <Modal
      visible
      size="large"
      header="Select resources to protect"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button
              variant="primary"
              disabled={selected.length === 0}
              loading={loading}
              onClick={() => onAdd(selected)}
            >
              Add
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        {candidates.error && (
          <ResourceErrorAlert
            error={candidates.error}
            resourceLabel="resources"
            onRetry={() => void candidates.refetch()}
          />
        )}
        <ResourceChoiceTable
          title="Resources"
          variant="embedded"
          items={items}
          selected={selected}
          onSelect={(resources) => setSelectedArns(resources.map(({ arn }) => arn))}
          loading={candidates.isPending}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh resources"
              loading={candidates.isFetching && !candidates.isPending}
              onClick={() => void candidates.refetch()}
            />
          }
          empty={
            <EmptyState
              title="No resources"
              description={`This list shows ${TYPES_OF_SCOPE[scope]}.`}
            />
          }
        />
        {movedText && (
          <Alert type="warning" header="Resources that are protected already">
            {movedText} A resource has one protection pack (web ACL), so this one takes the place of
            the other.
          </Alert>
        )}
        {error && <DialogError error={error} />}
      </SpaceBetween>
    </Modal>
  );
}
