import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { lambdaPaths } from '../lambda-paths';
import { useQualifierParam } from '../qualifier-param';
import type { FunctionDetail } from '../lambda-types';
import { SourceForm } from './SourceForm';
import { TRIGGER_FORM_ID } from './sources/source-form';
import { TRIGGER_SOURCE_GROUPS, type TriggerSource } from './trigger-source-options';
import { type AddTriggerRequest, useAddTrigger } from './triggers-api';

/** A mapping that starts switched off says so in the success message, as in the console. */
function disabledNote(trigger: AddTriggerRequest): string {
  return trigger.kind === 'mapping' && !trigger.input.enabled
    ? ' The trigger is in a disabled state.'
    : '';
}

function AddTriggerForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const qualifier = useQualifierParam();
  const addTrigger = useAddTrigger();
  const [source, setSource] = useState<SelectProps.Option | null>(null);
  const backPath = lambdaPaths.configuration(functionName, 'triggers', qualifier);
  const target = qualifier ? `${functionName}:${qualifier}` : functionName;

  function submit(trigger: AddTriggerRequest, name: string): void {
    addTrigger.mutate(
      { functionName, qualifier, trigger },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The trigger ${name} was successfully added to function ${target}.${disabledNote(trigger)}`,
          });
          navigate(backPath);
        },
        onError: (error) => reportError(error, `Failed to add the trigger ${name}`),
      },
    );
  }

  return (
    <Form
      header={<Header variant="h1">Add trigger</Header>}
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" formAction="none" onClick={() => navigate(backPath)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            form={TRIGGER_FORM_ID}
            disabled={source === null}
            loading={addTrigger.isPending}
          >
            Add
          </Button>
        </SpaceBetween>
      }
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Trigger configuration" />}>
            Trigger configuration
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Select
            selectedOption={source}
            options={TRIGGER_SOURCE_GROUPS}
            placeholder="Select a source"
            filteringType="auto"
            filteringPlaceholder="Search trigger sources"
            triggerVariant="option"
            ariaLabel="Trigger source"
            onChange={({ detail }) => setSource(detail.selectedOption)}
          />
          {source && (
            <SourceForm
              source={source.value as TriggerSource}
              functionDetail={functionDetail}
              onSubmit={submit}
            />
          )}
        </SpaceBetween>
      </Container>
    </Form>
  );
}

export function AddTriggerPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <AddTriggerForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
