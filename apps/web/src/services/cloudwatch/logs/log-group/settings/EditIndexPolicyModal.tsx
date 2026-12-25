import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../../../shell/notifications';
import { isSameValue } from '../../../../../utils/changed-fields';
import { useSaveIndexPolicy } from './log-settings-queries';
import type { IndexPolicy } from './log-settings-types';

const MAX_FIELDS = 20;
const MAX_FIELD_LENGTH = 100;

function fieldsError(names: string[], typedFields: string[]): string | undefined {
  if (names.length + typedFields.length === 0) return 'Add at least one field.';
  if (names.some((name) => !name)) return 'Enter a name for each field.';
  if (names.some((name) => name.length > MAX_FIELD_LENGTH)) {
    return `Field names can be up to ${MAX_FIELD_LENGTH} characters.`;
  }
  if (new Set(names).size !== names.length) return 'Each field can be indexed once.';
  return undefined;
}

interface EditIndexPolicyModalProps {
  logGroupName: string;
  /** The group's own policy. */
  policy: IndexPolicy | null;
  onDismiss: () => void;
}

/** Built without a capture: the fields of the group's field index policy. */
export function EditIndexPolicyModal({
  logGroupName,
  policy,
  onDismiss,
}: EditIndexPolicyModalProps) {
  const { notify } = useNotifications();
  const save = useSaveIndexPolicy(logGroupName);
  const [opened] = useState(policy);
  const { fields, typedFields } = opened ?? { fields: [], typedFields: [] };
  const [draft, setDraft] = useState<string[]>(opened ? fields : ['']);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();

  function submit(): void {
    const names = draft.map((field) => field.trim());
    const found = fieldsError(names, typedFields);
    setError(found);
    if (found) return;
    setFormError(undefined);
    if (isSameValue(names, fields)) {
      onDismiss();
      return;
    }
    save.mutate(
      { fields: names, loaded: fields },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The field index policy of ${logGroupName} was saved.`,
          });
          onDismiss();
        },
        onError: (saveError) => setFormError(saveError.message),
      },
    );
  }

  return (
    <Modal
      visible
      header={opened ? 'Edit field index policy' : 'Create field index policy'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Form errorText={formError}>
        <FormField
          label="Fields to index"
          description={`Logs Insights queries that filter on an indexed field scan less data. Up to ${MAX_FIELDS} fields.`}
          constraintText={
            typedFields.length > 0
              ? `The policy also indexes ${typedFields.join(', ')}. A save keeps that.`
              : undefined
          }
          errorText={error}
        >
          <AttributeEditor
            items={draft}
            addButtonText="Add field"
            removeButtonText="Remove"
            disableAddButton={draft.length >= MAX_FIELDS}
            empty="No fields."
            onAddButtonClick={() => setDraft([...draft, ''])}
            onRemoveButtonClick={({ detail }) =>
              setDraft(draft.filter((_field, index) => index !== detail.itemIndex))
            }
            definition={[
              {
                label: 'Field',
                control: (field, index) => (
                  <Input
                    value={field}
                    ariaLabel={`Field ${index + 1}`}
                    placeholder="For example, requestId"
                    onChange={({ detail }) =>
                      setDraft(
                        draft.map((item, position) => (position === index ? detail.value : item)),
                      )
                    }
                  />
                ),
              },
            ]}
          />
        </FormField>
      </Form>
    </Modal>
  );
}
