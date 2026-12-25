import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { changedFields } from '../../../utils/changed-fields';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { formatArchitecture, RUNTIME_OPTIONS, runtimeLabel } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { useUpdateRuntimeSettings, type RuntimeSettingsInput } from './package-api';

const MAX_HANDLER_LENGTH = 128;

function RuntimeSettingsForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const mutation = useUpdateRuntimeSettings(functionName);
  const loaded = {
    runtime: functionDetail.runtime ?? '',
    handler: functionDetail.handler ?? '',
    architecture: formatArchitecture(functionDetail.architectures),
  };
  const [architecture, setArchitecture] = useState(loaded.architecture);
  const [runtime, setRuntime] = useState(loaded.runtime);
  const [handler, setHandler] = useState(loaded.handler);
  const handlerError =
    handler.trim() === '' || handler.length > MAX_HANDLER_LENGTH
      ? 'Enter a handler of 1 to 128 characters, for example index.handler.'
      : undefined;

  function getInput(): RuntimeSettingsInput | undefined {
    if (handlerError) return undefined;
    return changedFields(loaded, { runtime, handler: handler.trim(), architecture });
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit runtime settings"
      backPath={lambdaPaths.function(functionName, 'code')}
      mutation={mutation}
      getInput={getInput}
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
    </EditFunctionForm>
  );
}

/** Built without a capture, from the Runtime settings container and its "Edit" button. */
export function EditRuntimeSettingsPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <RuntimeSettingsForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
