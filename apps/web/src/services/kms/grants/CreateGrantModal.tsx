import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { useCreateGrant, useKeyPrincipals } from '../kms-queries';
import type { KeySummary } from '../kms-types';
import {
  buildCreateGrantInput,
  type ConstraintType,
  emptyGrantDraft,
  type GrantDraft,
  grantOperationsFor,
  hasGrantErrors,
  takesEncryptionContext,
  validateGrant,
} from './grant-model';

const ACCOUNT_ROOT_ARN = 'arn:aws:iam::000000000000:root';
const MAX_CONTEXT_PAIRS = 50;

function optional(label: string) {
  return (
    <span>
      {label} - <i>optional</i>
    </span>
  );
}

interface PrincipalFieldProps {
  label: React.ReactNode;
  description: string;
  value: string;
  errorText: string | null;
  onChange: (value: string) => void;
}

/** An ARN typed or picked from Playground's IAM users and roles. */
function PrincipalField({ label, description, value, errorText, onChange }: PrincipalFieldProps) {
  const { data: principals, isPending, error } = useKeyPrincipals();
  const options = [
    { value: ACCOUNT_ROOT_ARN, description: 'This AWS account' },
    ...(principals ?? []).map((principal) => ({
      value: principal.arn,
      description: `${principal.type} ${principal.name}`,
    })),
  ];
  return (
    <FormField
      label={label}
      description={description}
      errorText={errorText ?? undefined}
      constraintText="The ARN of an IAM user, an IAM role or an AWS account."
      stretch
    >
      <Autosuggest
        value={value}
        options={options}
        onChange={({ detail }) => onChange(detail.value)}
        placeholder="arn:aws:iam::000000000000:role/<name>"
        enteredTextLabel={(text) => `Use: "${text}"`}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading IAM users and roles"
        errorText="Failed to load IAM users and roles. Type the ARN instead."
        empty="No IAM users or roles"
        ariaLabel={typeof label === 'string' ? label : undefined}
      />
    </FormField>
  );
}

interface CreateGrantModalProps {
  keySummary: KeySummary;
  onDismiss: () => void;
}

/** Built without a capture: the console has no grant pages; the fields follow CreateGrant. */
export function CreateGrantModal({ keySummary, onDismiss }: CreateGrantModalProps) {
  const { notify } = useNotifications();
  const createGrant = useCreateGrant(keySummary.keyId);
  const [draft, setDraft] = useState<GrantDraft>(emptyGrantDraft);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateGrant(draft) : null;
  const operations = grantOperationsFor(keySummary);

  function change(changes: Partial<GrantDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
    createGrant.reset();
  }

  function changeContext(index: number, changes: Partial<TagDraft>): void {
    change({
      encryptionContext: draft.encryptionContext.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    });
  }

  function save(): void {
    setHasSubmitted(true);
    if (hasGrantErrors(validateGrant(draft))) return;
    createGrant.mutate(buildCreateGrantInput(draft), {
      onSuccess: ({ grantId }) => {
        notify({ type: 'success', content: `Created the grant ${grantId}.` });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Create grant"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={createGrant.isPending} onClick={save}>
              Create grant
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          A grant lets a principal use this key in the operations you choose, without a change to
          the key policy.
        </Box>
        <PrincipalField
          label="Grantee principal"
          description="The principal that gets the permissions of the grant."
          value={draft.granteePrincipal}
          errorText={errors?.granteePrincipal ?? null}
          onChange={(granteePrincipal) => change({ granteePrincipal })}
        />
        <FormField
          label="Operations"
          description="The operations the grantee can perform with this key."
          errorText={errors?.operations ?? undefined}
          stretch
        >
          <Multiselect
            selectedOptions={draft.operations.map((operation) => ({
              value: operation,
              label: operation,
            }))}
            options={operations.map((operation) => ({ value: operation, label: operation }))}
            onChange={({ detail }) =>
              change({
                operations: detail.selectedOptions.flatMap((option) =>
                  option.value ? [option.value] : [],
                ),
              })
            }
            placeholder="Choose operations"
            ariaLabel="Operations"
          />
        </FormField>
        <PrincipalField
          label={optional('Retiring principal')}
          description="The principal that can retire the grant."
          value={draft.retiringPrincipal}
          errorText={errors?.retiringPrincipal ?? null}
          onChange={(retiringPrincipal) => change({ retiringPrincipal })}
        />
        <FormField
          label={optional('Grant name')}
          description="A name for the grant. Creating a grant with the same name again does not create a second grant."
          errorText={errors?.name ?? undefined}
          constraintText="Up to 256 letters, numbers, colons (:), slashes (/), _ and -."
          stretch
        >
          <Input
            value={draft.name}
            ariaLabel="Grant name"
            onChange={({ detail }) => change({ name: detail.value })}
          />
        </FormField>
        {takesEncryptionContext(keySummary) && (
          <FormField
            label={optional('Encryption context constraints')}
            description="Allow the operations only when the request's encryption context matches."
            stretch
          >
            <SpaceBetween size="s">
              <RadioGroup
                value={draft.constraintType}
                ariaLabel="Encryption context constraints"
                onChange={({ detail }) =>
                  change({
                    constraintType: detail.value as ConstraintType,
                    encryptionContext:
                      detail.value === 'none' || draft.encryptionContext.length > 0
                        ? draft.encryptionContext
                        : [{ key: '', value: '' }],
                  })
                }
                items={[
                  { value: 'none', label: 'No constraints' },
                  {
                    value: 'equals',
                    label: 'Encryption context equals',
                    description: 'The encryption context must be exactly these pairs.',
                  },
                  {
                    value: 'subset',
                    label: 'Encryption context subset',
                    description: 'The encryption context must include these pairs.',
                  },
                ]}
              />
              {draft.constraintType !== 'none' && (
                <AttributeEditor
                  items={draft.encryptionContext}
                  addButtonText="Add encryption context"
                  removeButtonText="Remove"
                  disableAddButton={draft.encryptionContext.length >= MAX_CONTEXT_PAIRS}
                  onAddButtonClick={() =>
                    change({
                      encryptionContext: [...draft.encryptionContext, { key: '', value: '' }],
                    })
                  }
                  onRemoveButtonClick={({ detail }) =>
                    change({
                      encryptionContext: draft.encryptionContext.filter(
                        (_row, index) => index !== detail.itemIndex,
                      ),
                    })
                  }
                  empty="No encryption context pairs."
                  definition={[
                    {
                      label: 'Key',
                      control: (row, index) => (
                        <Input
                          value={row.key}
                          ariaLabel={`Encryption context key ${index + 1}`}
                          onChange={({ detail }) => changeContext(index, { key: detail.value })}
                        />
                      ),
                      errorText: (_row, index) => errors?.encryptionContext[index] ?? undefined,
                    },
                    {
                      label: 'Value',
                      control: (row, index) => (
                        <Input
                          value={row.value}
                          ariaLabel={`Encryption context value ${index + 1}`}
                          onChange={({ detail }) => changeContext(index, { value: detail.value })}
                        />
                      ),
                    },
                  ]}
                />
              )}
            </SpaceBetween>
          </FormField>
        )}
        {createGrant.error && (
          <Alert type="error" header="Failed to create grant">
            {createGrant.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}
