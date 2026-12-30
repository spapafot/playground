import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import '../records/fields/record-fields.css';
import { toFullName } from '../records/record-names';
import { RECORD_TYPE_DESCRIPTIONS, recordTypeLabel } from '../records/record-types';
import type { HostedZone, RecordType } from '../route53-types';
import { useAddProtections } from '../zone-features-queries';
import {
  MAX_COMMENT_LENGTH,
  protectionCountText,
  ProtectionCommentField,
} from './ProtectionModals';

const TYPE_OPTIONS = RECORD_TYPE_DESCRIPTIONS.map(([type]) => ({
  value: type,
  label: recordTypeLabel(type),
}));

interface AddProtectionModalProps {
  zone: Pick<HostedZone, 'id' | 'name'>;
  onDismiss: () => void;
}

/** Protects a typed name and type, with or without a record. Built without a capture. */
export function AddProtectionModal({ zone, onDismiss }: AddProtectionModalProps) {
  const { notify } = useNotifications();
  const addProtections = useAddProtections(zone.id);
  const [subdomain, setSubdomain] = useState('');
  const [type, setType] = useState<RecordType>('A');
  const [comment, setComment] = useState('');

  function save(): void {
    if (comment.length > MAX_COMMENT_LENGTH) return;
    addProtections.mutate(
      [
        {
          recordName: toFullName(subdomain, zone),
          recordType: type,
          comment: comment.trim() || null,
        },
      ],
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${protectionCountText(1)} added.` });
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
          Every record with this name and type is protected, whatever its record ID. Without a
          matching record the name is reserved: no record with it can be created.
        </Box>
        <FormField
          label="Record name"
          constraintText="Keep blank to protect a record of the root domain."
          stretch
        >
          <div className="pg-r53-field-row pg-r53-field-row-halves">
            <Input
              value={subdomain}
              placeholder="subdomain"
              spellcheck={false}
              onChange={({ detail }) => setSubdomain(detail.value)}
            />
            <Box padding={{ top: 'xxs' }}>.{zone.name}</Box>
          </div>
        </FormField>
        <FormField label="Record type" stretch>
          <Select
            filteringType="auto"
            options={TYPE_OPTIONS}
            selectedOption={{ value: type, label: recordTypeLabel(type) }}
            onChange={({ detail }) => setType(detail.selectedOption.value as RecordType)}
          />
        </FormField>
        <ProtectionCommentField comment={comment} onChange={setComment} />
      </SpaceBetween>
    </FormModal>
  );
}
