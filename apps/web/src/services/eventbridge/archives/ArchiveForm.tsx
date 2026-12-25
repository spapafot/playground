import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, type ReactNode, useState } from 'react';

import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { CustomKeyField } from '../components/CustomKeyField';
import { OptionalLabel } from '../components/OptionalLabel';
import { useEventBuses } from '../eventbridge-queries';
import {
  ARCHIVE_NAME_CONSTRAINT,
  type ArchiveFormErrors,
  type ArchiveFormValues,
  hasArchiveFormErrors,
  validateArchiveForm,
} from './archive-form-model';

const NO_ERRORS: ArchiveFormErrors = {};
const DESCRIPTION_ROWS = 3;
const EDITOR_HEIGHT_PX = 220;

interface ArchiveFormProps {
  mode: 'create' | 'edit';
  values: ArchiveFormValues;
  onChange: (changes: Partial<ArchiveFormValues>) => void;
  /** The values of the archive to edit as it is stored. */
  opened?: ArchiveFormValues;
  isSaving: boolean;
  /** Shown above the buttons. */
  notice?: ReactNode;
  /** Called once the values passed the validation. */
  onSubmit: () => void;
  onCancel: () => void;
}

/** Built without a capture. Create archive and Edit archive. */
export function ArchiveForm({
  mode,
  values,
  onChange: change,
  opened,
  isSaving,
  notice,
  onSubmit,
  onCancel,
}: ArchiveFormProps) {
  const eventBuses = useEventBuses();
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateArchiveForm(values, mode, opened) : NO_ERRORS;
  const isCreate = mode === 'create';
  const busOptions = (eventBuses.data ?? []).map(({ name }) => ({ value: name, label: name }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasArchiveFormErrors(validateArchiveForm(values, mode, opened))) onSubmit();
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{isCreate ? 'Create archive' : 'Edit archive'}</Header>}
        actions={
          <FormActions
            submitLabel={isCreate ? 'Create archive' : 'Save changes'}
            isSubmitting={isSaving}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Archive detail</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={isCreate ? ARCHIVE_NAME_CONSTRAINT : undefined}
                errorText={errors.name}
              >
                <Input
                  value={values.name}
                  placeholder="Enter archive name"
                  disabled={!isCreate}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={<OptionalLabel>Description</OptionalLabel>}
                errorText={errors.description}
              >
                <Textarea
                  value={values.description}
                  rows={DESCRIPTION_ROWS}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="Source"
                description="The event bus whose events are archived."
                errorText={errors.eventBusName}
              >
                <Select
                  selectedOption={
                    values.eventBusName
                      ? { value: values.eventBusName, label: values.eventBusName }
                      : null
                  }
                  options={busOptions}
                  disabled={!isCreate}
                  statusType={eventBuses.isPending ? 'loading' : 'finished'}
                  loadingText="Loading event buses"
                  placeholder="Choose an event bus"
                  onChange={({ detail }) =>
                    change({ eventBusName: detail.selectedOption.value ?? '' })
                  }
                />
              </FormField>
              <FormField label="Retention period" errorText={errors.retentionDays}>
                <SpaceBetween size="xs">
                  <RadioGroup
                    value={values.keepsForever ? 'forever' : 'days'}
                    items={[
                      { value: 'forever', label: 'Indefinite' },
                      { value: 'days', label: 'Days' },
                    ]}
                    onChange={({ detail }) => change({ keepsForever: detail.value === 'forever' })}
                  />
                  {!values.keepsForever && (
                    <Input
                      type="number"
                      inputMode="numeric"
                      ariaLabel="Retention period in days"
                      value={values.retentionDays}
                      onChange={({ detail }) => change({ retentionDays: detail.value })}
                    />
                  )}
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The policy of your own key must allow events.amazonaws.com to use it."
              >
                Encryption
              </Header>
            }
          >
            <CustomKeyField
              usesCustomKey={values.usesCustomKey}
              value={values.kmsKeyIdentifier}
              errorText={errors.kmsKey}
              onUsesCustomKeyChange={(usesCustomKey) => change({ usesCustomKey })}
              onChange={(kmsKeyIdentifier) => change({ kmsKeyIdentifier })}
            />
          </Container>
          <Container header={<Header variant="h2">Build event pattern</Header>}>
            <SpaceBetween size="l">
              <FormField label="Events to archive">
                <RadioGroup
                  value={values.filtersEvents ? 'pattern' : 'all'}
                  items={[
                    { value: 'all', label: 'All events' },
                    { value: 'pattern', label: 'Events that match an event pattern' },
                  ]}
                  onChange={({ detail }) => change({ filtersEvents: detail.value === 'pattern' })}
                />
              </FormField>
              {values.filtersEvents && (
                <JsonEditor
                  ariaLabel="Event pattern"
                  value={values.eventPattern}
                  height={EDITOR_HEIGHT_PX}
                  errorText={errors.eventPattern}
                  onChange={(eventPattern) => change({ eventPattern })}
                />
              )}
            </SpaceBetween>
          </Container>
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
