import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type CSSProperties, type FormEvent, useRef, useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { isAwsManagedKey, kmsKeyLabel, withDefaultRdsKey } from '../backups-format';
import { useCreateKmsKey, useKmsKeys } from '../backups-queries';
import type { KmsKey } from '../backups-types';

// KMS aliases: letters, digits, "/", "_" and "-"; "aws/" is reserved for AWS managed keys
const ALIAS_PATTERN = /^(?!aws\/)[\w/-]{1,250}$/;
// The select fills the row next to the button. On a narrow screen the button goes below it.
const ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
};
const SELECT_STYLE: CSSProperties = { flex: '1 1 240px', minWidth: 0 };

function toOption(key: KmsKey): SelectProps.Option {
  return {
    value: key.arn,
    label: kmsKeyLabel(key),
    description: key.description ?? undefined,
    tags: key.id ? [key.id] : undefined,
  };
}

interface CreateKeyModalProps {
  onDismiss: () => void;
  onCreated: (key: KmsKey) => void;
}

/**
 * "Create an AWS KMS key" makes a symmetric customer managed key without leaving the form.
 * Mount it while it is open.
 */
function CreateKeyModal({ onDismiss, onCreated }: CreateKeyModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createKey = useCreateKmsKey();
  // Two Enter presses can come before the next render, so before isPending is true
  const isCreatingRef = useRef(false);
  const [alias, setAlias] = useState('');
  const trimmed = alias.trim().replace(/^alias\//, '');
  const aliasError = trimmed && !ALIAS_PATTERN.test(trimmed) ? 'Enter a valid alias.' : null;

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    // React passes the event on to the form that this dialog was opened from
    event?.stopPropagation();
    if (aliasError || isCreatingRef.current) return;
    isCreatingRef.current = true;
    createKey.mutate(trimmed ? { alias: trimmed } : {}, {
      onSuccess: (key) => {
        notify({
          type: 'success',
          content: `Successfully created AWS KMS key ${kmsKeyLabel(key)}.`,
        });
        onCreated(key);
      },
      onError: (error) => reportError(error, 'Failed to create the AWS KMS key'),
      onSettled: () => {
        isCreatingRef.current = false;
      },
    });
  }

  return (
    <Modal
      visible
      header="Create an AWS KMS key"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={createKey.isPending} onClick={() => submit()}>
                Create key
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="m">
          <Box variant="p">
            Creates a symmetric customer managed key for encryption and decryption in the emulator.
          </Box>
          <FormField
            label={
              <>
                Alias - <i>optional</i>
              </>
            }
            constraintText="Letters, numbers, slashes (/), underscores (_) and hyphens (-). Can't start with aws/."
            errorText={aliasError}
          >
            <Input
              value={alias}
              onChange={({ detail }) => setAlias(detail.value)}
              ariaLabel="Alias"
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}

interface KmsKeySelectProps {
  /** The chosen key's ARN. */
  value: string | null;
  onChange: (keyArn: string) => void;
  /** Exports need a customer managed key; a copy can also use AWS managed keys (aws/rds). */
  keys: 'customer' | 'all';
  invalid?: boolean;
  disabled?: boolean;
  /** Adds "Create an AWS KMS key" next to the select. */
  allowCreate?: boolean;
}

/** The "AWS KMS key" select of the copy and export forms; wrap it in a FormField. */
export function KmsKeySelect({
  value,
  onChange,
  keys,
  invalid,
  disabled,
  allowCreate = false,
}: KmsKeySelectProps) {
  const { data, isPending, error } = useKmsKeys();
  const [isCreating, setIsCreating] = useState(false);
  const stored = data ?? [];
  const usable =
    keys === 'all' ? withDefaultRdsKey(stored) : stored.filter((key) => !isAwsManagedKey(key));
  // AWS managed keys first, as the console lists "(default) aws/rds" at the top
  const sorted = [...usable].sort(
    (first, second) => Number(isAwsManagedKey(second)) - Number(isAwsManagedKey(first)),
  );
  const selected = sorted.find((key) => key.arn === value);

  return (
    <div style={ROW_STYLE}>
      <div style={SELECT_STYLE}>
        <Select
          ariaLabel="AWS KMS key"
          selectedOption={selected ? toOption(selected) : null}
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
          options={sorted.map(toOption)}
          placeholder="Choose an AWS KMS key"
          statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
          loadingText="Loading keys"
          errorText="The keys could not be loaded."
          empty="No keys"
          filteringType="auto"
          invalid={invalid}
          disabled={disabled}
        />
      </div>
      {allowCreate && (
        <Button formAction="none" disabled={disabled} onClick={() => setIsCreating(true)}>
          Create an AWS KMS key
        </Button>
      )}
      {isCreating && (
        <CreateKeyModal
          onDismiss={() => setIsCreating(false)}
          onCreated={(key) => {
            setIsCreating(false);
            onChange(key.arn);
          }}
        />
      )}
    </div>
  );
}
