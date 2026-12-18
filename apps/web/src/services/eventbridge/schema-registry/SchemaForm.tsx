import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';

import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { useReportError } from '../../../shell/notifications';
import { OptionalLabel } from '../components/OptionalLabel';
import { parseJsonObject } from '../rule-wizard/rule-wizard-model';
import { formatJson, SCHEMA_TEMPLATES, SCHEMA_TYPE_LABELS } from './schema-format';
import {
  type ContentSource,
  hasFormErrors,
  SCHEMA_NAME_CONSTRAINT,
  type SchemaFormErrors,
  type SchemaFormValues,
  validateSchemaForm,
} from './schema-form-model';
import { SCHEMA_TYPES, type SchemaType } from './schema-types';
import { useDiscoverSchema, useRegistries } from './schemas-queries';

const NO_ERRORS: SchemaFormErrors = {};
const DESCRIPTION_ROWS = 3;
const SCHEMA_EDITOR_HEIGHT_PX = 360;
const EVENT_EDITOR_HEIGHT_PX = 220;
const SAMPLE_EVENT = formatJson(
  JSON.stringify({
    version: '0',
    id: '6a7e8feb-b491-4cf7-a9f1-bf3703467718',
    'detail-type': 'Order Placed',
    source: 'com.example.orders',
    account: '000000000000',
    time: '2026-01-01T00:00:00Z',
    region: 'us-east-1',
    resources: [],
    detail: { orderId: 'o-1001', total: 42.5 },
  }),
);

interface SchemaFormProps {
  mode: 'create' | 'edit';
  initialValues: SchemaFormValues;
  /** The version a changed definition becomes, for the edit page. */
  nextVersion?: number;
  isSaving: boolean;
  onSubmit: (values: SchemaFormValues) => void;
  onCancel: () => void;
}

/** Built without a capture. Create schema and Edit schema. */
export function SchemaForm({
  mode,
  initialValues,
  nextVersion,
  isSaving,
  onSubmit,
  onCancel,
}: SchemaFormProps) {
  const isCreate = mode === 'create';
  const registries = useRegistries();
  const discovery = useDiscoverSchema();
  const reportError = useReportError();
  const [values, setValues] = useState(initialValues);
  const [contentSource, setContentSource] = useState<ContentSource>('template');
  const [event, setEvent] = useState(SAMPLE_EVENT);
  const [eventError, setEventError] = useState<string | undefined>();
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateSchemaForm(values, isCreate) : NO_ERRORS;
  const registryOptions = (registries.data ?? [])
    .filter(({ isAwsManaged }) => !isAwsManaged)
    .map(({ name }) => ({ value: name, label: name }));

  function change(changes: Partial<SchemaFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeType(type: SchemaType): void {
    // An untouched template follows the type; a definition of the user's own is kept
    const isTemplate = values.content === SCHEMA_TEMPLATES[values.type];
    change(isTemplate ? { type, content: SCHEMA_TEMPLATES[type] } : { type });
  }

  function discover(): void {
    if (!parseJsonObject(event)) {
      setEventError('The event must be a JSON object.');
      return;
    }
    setEventError(undefined);
    discovery.mutate(
      { event, type: values.type },
      {
        onSuccess: (content) => change({ content: formatJson(content) }),
        onError: (error) => reportError(error, 'Failed to discover schema'),
      },
    );
  }

  function submit(formEvent: FormEvent): void {
    formEvent.preventDefault();
    setHasSubmitted(true);
    if (!hasFormErrors(validateSchemaForm(values, isCreate))) onSubmit(values);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1">{isCreate ? 'Create schema' : `Edit schema ${values.name}`}</Header>
        }
        actions={
          <FormActions
            submitLabel={isCreate ? 'Create schema' : 'Save changes'}
            isSubmitting={isSaving}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          {isCreate && (
            <Container header={<Header variant="h2">Schema details</Header>}>
              <SpaceBetween size="l">
                <FormField
                  label="Schema name"
                  constraintText={SCHEMA_NAME_CONSTRAINT}
                  errorText={errors.name}
                >
                  <Input
                    value={values.name}
                    placeholder="Enter schema name"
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
                  label="Schema registry"
                  description="A registry of your own. The registry of AWS events is read only."
                  errorText={errors.registryName}
                >
                  <Select
                    selectedOption={
                      values.registryName
                        ? { value: values.registryName, label: values.registryName }
                        : null
                    }
                    options={registryOptions}
                    statusType={registries.isPending ? 'loading' : 'finished'}
                    loadingText="Loading registries"
                    empty="No registries. Create one on the Schemas page first."
                    placeholder="Choose a registry"
                    onChange={({ detail }) =>
                      change({ registryName: detail.selectedOption.value ?? '' })
                    }
                  />
                </FormField>
              </SpaceBetween>
            </Container>
          )}
          {!isCreate && (
            <Container header={<Header variant="h2">Schema details</Header>}>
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
            </Container>
          )}
          <Container header={<Header variant="h2">Schema definition</Header>}>
            <SpaceBetween size="l">
              {!isCreate && (
                <Alert type="info">
                  A changed definition is saved as version {nextVersion}. A changed description
                  alone keeps the current version.
                </Alert>
              )}
              <FormField label="Schema type">
                <RadioGroup
                  value={values.type}
                  items={SCHEMA_TYPES.map((type) => ({
                    value: type,
                    label: SCHEMA_TYPE_LABELS[type],
                  }))}
                  onChange={({ detail }) => changeType(detail.value as SchemaType)}
                />
              </FormField>
              {isCreate && (
                <FormField label="Start from">
                  <RadioGroup
                    value={contentSource}
                    items={[
                      { value: 'template', label: 'Template', description: 'Edit a template.' },
                      {
                        value: 'discover',
                        label: 'Discover from an event',
                        description: 'EventBridge infers the schema from an example event.',
                      },
                    ]}
                    onChange={({ detail }) => setContentSource(detail.value as ContentSource)}
                  />
                </FormField>
              )}
              {isCreate && contentSource === 'discover' && (
                <FormField
                  label="Example event"
                  description="An event as a bus receives it. The schema below is replaced."
                  errorText={eventError}
                  stretch
                  secondaryControl={
                    <Button formAction="none" loading={discovery.isPending} onClick={discover}>
                      Discover schema
                    </Button>
                  }
                >
                  <JsonEditor
                    ariaLabel="Example event"
                    value={event}
                    height={EVENT_EDITOR_HEIGHT_PX}
                    onChange={setEvent}
                  />
                </FormField>
              )}
              <FormField label="Schema" errorText={errors.content} stretch>
                <JsonEditor
                  ariaLabel="Schema"
                  value={values.content}
                  height={SCHEMA_EDITOR_HEIGHT_PX}
                  onChange={(content) => change({ content })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
