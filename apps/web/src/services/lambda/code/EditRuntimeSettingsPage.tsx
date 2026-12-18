import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FunctionPageState } from '../components/FunctionPageState';
import { formatArchitecture, RUNTIME_OPTIONS, runtimeLabel } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useFunction } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';
import { useUpdateRuntimeSettings } from './package-api';

const MAX_HANDLER_LENGTH = 128;

function RuntimeSettingsForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateSettings = useUpdateRuntimeSettings(functionName);
  const currentArchitecture = formatArchitecture(functionDetail.architectures);
  const [architecture, setArchitecture] = useState(currentArchitecture);
  const [runtime, setRuntime] = useState(functionDetail.runtime ?? '');
  const [handler, setHandler] = useState(functionDetail.handler ?? '');
  const handlerError =
    handler.trim() === '' || handler.length > MAX_HANDLER_LENGTH
      ? 'Enter a handler of 1 to 128 characters, for example index.handler.'
      : undefined;
  const backPath = lambdaPaths.function(functionName, 'code');

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (handlerError) return;
    updateSettings.mutate(
      {
        runtime: runtime === functionDetail.runtime ? undefined : runtime,
        handler: handler === functionDetail.handler ? undefined : handler.trim(),
        architecture: architecture === currentArchitecture ? undefined : architecture,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the function ${functionName}.`,
          });
          navigate(backPath);
        },
        onError: (error) => reportError(error, `Failed to update the function ${functionName}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit runtime settings</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateSettings.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Runtime settings" />}>
              Runtime settings
            </Header>
          }
        >
          <SpaceBetween size="l">
            <FormField
              label="Runtime"
              description="Choose the language to use to write your function. Note that the console code editor supports only Node.js, Python, and Ruby."
            >
              <Select
                selectedOption={{ value: runtime, label: runtimeLabel(runtime) }}
                options={RUNTIME_OPTIONS}
                ariaLabel="Runtime"
                onChange={({ detail }) => setRuntime(detail.selectedOption.value ?? runtime)}
              />
            </FormField>
            <FormField
              label="Handler"
              info={<InfoLink topic="Handler" />}
              description="The name of the method within your code that Lambda calls to run your function. Handler is in the format of filename.method."
              errorText={handlerError}
            >
              <Input
                value={handler}
                ariaLabel="Handler"
                onChange={({ detail }) => setHandler(detail.value)}
              />
            </FormField>
            <FormField
              label="Architecture"
              info={<InfoLink topic="Architecture" />}
              description="Choose the instruction set architecture you want for your function code."
            >
              <RadioGroup
                ariaLabel="Architecture"
                value={architecture}
                onChange={({ detail }) => setArchitecture(detail.value)}
                items={[
                  { value: 'arm64', label: 'arm64' },
                  { value: 'x86_64', label: 'x86_64' },
                ]}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture, from the Runtime settings container and its "Edit" button. */
export function EditRuntimeSettingsPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => <RuntimeSettingsForm functionDetail={functionDetail} />}
    </FunctionPageState>
  );
}
