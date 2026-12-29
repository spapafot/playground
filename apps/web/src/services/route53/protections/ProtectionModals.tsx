import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import type { RecordProtection } from '../route53-types';
import { useAddProtections, useRemoveProtections } from '../zone-features-queries';

type ProtectionKey = Pick<RecordProtection, 'recordName' | 'recordType'>;

export const MAX_COMMENT_LENGTH = 256;

export function protectionCountText(count: number): string {
  return count === 1 ? 'The record protection was' : `${count} record protections were`;
}

function NameList({ keys }: { keys: readonly ProtectionKey[] }) {
  return (
    <ul>
      {keys.map(({ recordName, recordType }) => (
        <li key={`${recordType} ${recordName}`}>
          {recordName} ({recordType})
        </li>
      ))}
    </ul>
  );
}

interface ProtectionCommentFieldProps {
  comment: string;
  onChange: (comment: string) => void;
}

export function ProtectionCommentField({ comment, onChange }: ProtectionCommentFieldProps) {
  return (
    <FormField
      label={
        <>
          Comment - <i>optional</i>
        </>
      }
      errorText={
        comment.length > MAX_COMMENT_LENGTH &&
        `The comment can have up to ${MAX_COMMENT_LENGTH} characters.`
      }
      stretch
    >
      <Input value={comment} onChange={({ detail }) => onChange(detail.value)} />
    </FormField>
  );
}

interface ProtectionModalProps {
  zoneId: string;
  /** As they were when the dialog opened, each name and type once. */
  keys: readonly ProtectionKey[];
  onDismiss: () => void;
}

/** Protects the names and types of selected records. Built without a capture. */
export function ProtectRecordsModal({ zoneId, keys, onDismiss }: ProtectionModalProps) {
  const { notify } = useNotifications();
  const addProtections = useAddProtections(zoneId);
  const [comment, setComment] = useState('');
  const isTooLong = comment.length > MAX_COMMENT_LENGTH;

  function save(): void {
    if (isTooLong) return;
    addProtections.mutate(
      keys.map((key) => ({ ...key, comment: comment.trim() || null })),
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${protectionCountText(keys.length)} added.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Add record protection"
      saveLabel="Add record protection"
      saving={addProtections.isPending}
      error={dialogFailure(addProtections.error, 'Failed to add record protection')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          A record protection covers every record with the same name and type, whatever its record
          ID. A protected record can&apos;t be changed or deleted.
          <NameList keys={keys} />
        </Box>
        <ProtectionCommentField comment={comment} onChange={setComment} />
      </SpaceBetween>
    </FormModal>
  );
}

/** Built without a capture. */
export function UnprotectRecordsModal({ zoneId, keys, onDismiss }: ProtectionModalProps) {
  const { notify } = useNotifications();
  const removeProtections = useRemoveProtections(zoneId);
  const isSingle = keys.length === 1;

  function remove(): void {
    removeProtections.mutate(
      keys.map(({ recordName, recordType }) => ({ recordName, recordType })),
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${protectionCountText(keys.length)} removed.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={isSingle ? 'Remove record protection' : 'Remove record protections'}
      saveLabel="Remove"
      saving={removeProtections.isPending}
      error={dialogFailure(removeProtections.error, 'Failed to remove record protection')}
      onSave={remove}
      onDismiss={onDismiss}
    >
      <Box>
        Every record with {isSingle ? 'this name and type' : 'one of these names and types'} can be
        changed and deleted again.
        <NameList keys={keys} />
      </Box>
    </FormModal>
  );
}
