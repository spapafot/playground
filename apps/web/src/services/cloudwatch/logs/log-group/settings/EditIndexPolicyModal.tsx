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
import { useSaveIndexPolicy } from './log-settings-queries';

const MAX_FIELDS = 20;
const MAX_FIELD_LENGTH = 100;

function fieldsError(fields: string[]): string | undefined {
  const names = fields.map((field) => field.trim());
  if (names.length === 0) return 'Add at least one field.';
  if (names.some((name) => !name)) return 'Enter a name for each field.';
  if (names.some((name) => name.length > MAX_FIELD_LENGTH)) {
    return `Field names can be up to ${MAX_FIELD_LENGTH} characters.`;
  }
  if (new Set(names).size !== names.length) return 'Each field can be indexed once.';
  return undefined;
}

interface EditIndexPolicyModalProps {
  logGroupName: string;
  fields: string[];
  onDismiss: () => void;
}

/** Built without a capture: the fields of the group's field index policy. */
export function EditIndexPolicyModal({
  logGroupName,
  fields,
  onDismiss,
}: EditIndexPolicyModalProps) {
  const { notify } = useNotifications();
  const save = useSaveIndexPolicy(logGroupName);
  const [draft, setDraft] = useState<string[]>(fields.length > 0 ? fields : ['']);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();

  function submit(): void {
    const found = fieldsError(draft);
    setError(found);
    if (found) return;
    setFormError(undefined);
    save.mutate(
      draft.map((field) => field.trim()),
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
      header={fields.length > 0 ? 'Edit field index policy' : 'Create field index policy'}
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
