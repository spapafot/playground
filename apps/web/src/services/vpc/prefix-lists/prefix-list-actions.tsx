import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ActionDialog } from '../components/ActionDialog';
import { UNCHANGED } from '../components/changed-values';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { prefixListPaths } from '../vpc-paths';
import { validateMaxEntries } from './prefix-list-form';
import { MODIFY_SEGMENT, MODIFY_TITLE, RESTORE_SEGMENT, RESTORE_TITLE } from './prefix-list-pages';
import type { PrefixListSummary } from './prefix-lists-api';
import {
  useDeletePrefixList,
  usePrefixListEntries,
  useResizePrefixList,
} from './prefix-lists-queries';

const AWS_MANAGED_REASON = 'AWS manages this prefix list.';
const FIRST_VERSION_REASON = 'The prefix list has no earlier version.';

interface PrefixListModalProps {
  prefixList: PrefixListSummary;
  onDismiss: () => void;
}

function ResizeModal({ prefixList, onDismiss }: PrefixListModalProps) {
  const { prefixListId } = prefixList;
  const entries = usePrefixListEntries(prefixListId);
  const [openedMaximum] = useState(prefixList.maxEntries);
  const [maxEntries, setMaxEntries] = useState(String(openedMaximum ?? ''));
  const error = validateMaxEntries(maxEntries, entries.data?.length ?? 0);

  function toInput() {
    if (error) return null;
    return Number(maxEntries) === openedMaximum ? UNCHANGED : Number(maxEntries);
  }

  return (
    <ActionDialog
      title="Resize prefix list"
      confirmLabel="Resize"
      action={useResizePrefixList(prefixListId)}
      toInput={toInput}
      successText={`Prefix list ${prefixListId} takes up to ${maxEntries} entries now.`}
      failureHeader="Failed to resize prefix list"
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <FormField
          label="Max entries"
          description="The number of entries the list can have. Every route table and security group that uses the list counts all of them against its quota."
          errorText={showErrors ? error : undefined}
        >
          <Input
            value={maxEntries}
            inputMode="numeric"
            onChange={({ detail }) => setMaxEntries(detail.value)}
          />
        </FormField>
      )}
    </ActionDialog>
  );
}

function DeletePrefixListModal({
  prefixList: { prefixListId },
  onDismiss,
  onDeleted,
}: PrefixListModalProps & { onDeleted?: () => void }) {
  return (
    <DeleteResourceModal
      resourceType="prefix list"
      name={prefixListId}
      deletion={useDeletePrefixList()}
      variables={prefixListId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      A list that a route table or a security group uses cannot be deleted.
    </DeleteResourceModal>
  );
}

/** Adds the reason of an AWS-managed list, which takes no change at all. */
function forOwnLists(action: ResourceAction<PrefixListSummary>): ResourceAction<PrefixListSummary> {
  return {
    ...action,
    getDisabledReason: (list) =>
      list.isAwsManaged ? AWS_MANAGED_REASON : action.getDisabledReason?.(list),
  };
}

/** The Actions menu of the prefix lists list and details. */
export function usePrefixListActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<PrefixListSummary>> {
  const navigate = useNavigate();
  const actions: ResourceAction<PrefixListSummary>[] = [
    {
      id: 'modify',
      text: MODIFY_TITLE,
      onSelect: ({ prefixListId }) =>
        navigate(prefixListPaths.subpage(prefixListId, MODIFY_SEGMENT)),
    },
    {
      id: 'resize',
      text: 'Resize prefix list',
      renderDialog: (list, close) => <ResizeModal prefixList={list} onDismiss={close} />,
    },
    {
      id: 'restore',
      text: RESTORE_TITLE,
      getDisabledReason: ({ version }) =>
        version !== null && version > 1 ? undefined : FIRST_VERSION_REASON,
      onSelect: ({ prefixListId }) =>
        navigate(prefixListPaths.subpage(prefixListId, RESTORE_SEGMENT)),
    },
    manageTagsAction((list) => list.prefixListId, ['prefix-lists']),
    {
      id: 'delete',
      text: 'Delete prefix list',
      renderDialog: (list, close) => (
        <DeletePrefixListModal prefixList={list} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
  return actions.map(forOwnLists);
}
