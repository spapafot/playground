import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lambdaPaths } from '../lambda-paths';
import { POLLER_CAPABILITIES, type PollerSource } from './poller-form';
import { PollerSourceForm } from './sources/PollerSourceForm';
import { TRIGGER_FORM_ID } from './sources/source-form';
import { TRIGGER_SOURCE_GROUPS } from './trigger-source-options';
import { type AddTriggerRequest, useAddTrigger } from './triggers-api';

/** The sources of Add trigger that Lambda polls. */
const SOURCE_OPTIONS = TRIGGER_SOURCE_GROUPS.flatMap(({ options }) => options).filter(
  ({ value = '' }) => value in POLLER_CAPABILITIES,
);

export function CreateEventSourceMappingPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const addTrigger = useAddTrigger();
  const [functionName, setFunctionName] = useState('');
  const [source, setSource] = useState<SelectProps.Option | null>(null);
  const [isFunctionMissing, setIsFunctionMissing] = useState(false);

  function submit(trigger: AddTriggerRequest, name: string): void {
    setIsFunctionMissing(!functionName);
    if (!functionName) return;
    addTrigger.mutate(
      { functionName, trigger },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The event source mapping from ${name} to ${functionName} was created.`,
          });
          navigate(lambdaPaths.eventSourceMappings);
        },
        onError: (error) => reportError(error, 'Failed to create the event source mapping'),
      },
    );
  }

  return (
    <Form
      header={<Header variant="h1">Create event source mapping</Header>}
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            variant="link"
            formAction="none"
            onClick={() => navigate(lambdaPaths.eventSourceMappings)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            form={TRIGGER_FORM_ID}
            disabled={source === null}
            loading={addTrigger.isPending}
          >
            Create
          </Button>
        </SpaceBetween>
      }
    >
      <Container header={<Header variant="h2">Event source mapping configuration</Header>}>
        <SpaceBetween size="l">
          <LambdaFunctionField
            valueAs="name"
            value={functionName}
            errorText={isFunctionMissing && !functionName ? 'Choose a function.' : undefined}
            onChange={setFunctionName}
          />
          <FormField label="Event source" description="The service that Lambda reads records from.">
            <Select
              selectedOption={source}
              options={SOURCE_OPTIONS}
              placeholder="Select a source"
              triggerVariant="option"
              ariaLabel="Event source"
              onChange={({ detail }) => setSource(detail.selectedOption)}
            />
          </FormField>
          {source && (
            <PollerSourceForm
              key={source.value}
              source={source.value as PollerSource}
              onSubmit={submit}
            />
          )}
        </SpaceBetween>
      </Container>
    </Form>
  );
}
