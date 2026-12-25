import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EditFunctionForm, type UnchangedInput } from '../components/EditFunctionForm';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import {
  useRuntimeManagement,
  useSetRuntimeManagement,
  type RuntimeManagement,
  type RuntimeManagementInput,
  type UpdateRuntimeOn,
} from './package-api';

const RUNTIME_VERSION_PATTERN = /^arn:[^:]+:lambda:[^:]+::runtime:.+$/;

interface RuntimeManagementFormProps {
  functionDetail: FunctionDetail;
  current: RuntimeManagement;
}

function RuntimeManagementForm({ functionDetail, current }: RuntimeManagementFormProps) {
  const { functionName } = functionDetail;
  const mutation = useSetRuntimeManagement(functionName);
  const [updateRuntimeOn, setUpdateRuntimeOn] = useState(current.updateRuntimeOn);
  const [runtimeVersionArn, setRuntimeVersionArn] = useState(
    current.runtimeVersionArn ?? functionDetail.runtimeVersionArn ?? '',
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isManual = updateRuntimeOn === 'Manual';
  const isArnValid = !isManual || RUNTIME_VERSION_PATTERN.test(runtimeVersionArn);

  function getInput(): RuntimeManagementInput | UnchangedInput | undefined {
    setIsSubmitted(true);
    if (!isArnValid) return undefined;
    const isUnchanged =
      updateRuntimeOn === current.updateRuntimeOn &&
      (!isManual || runtimeVersionArn === current.runtimeVersionArn);
    if (isUnchanged) return {};
    return isManual ? { updateRuntimeOn, runtimeVersionArn } : { updateRuntimeOn };
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit runtime management configuration"
      backPath={lambdaPaths.function(functionName, 'code')}
      mutation={mutation}
      getInput={getInput}
    >
      <Container header={<Header variant="h2">Runtime management configuration</Header>}>
        <SpaceBetween size="l">
          <FormField label="Update runtime version">
            <RadioGroup
              ariaLabel="Update runtime version"
              value={updateRuntimeOn}
              onChange={({ detail }) => setUpdateRuntimeOn(detail.value as UpdateRuntimeOn)}
              items={[
                {
                  value: 'Auto',
                  label: 'Auto',
                  description:
                    'Automatically update to the most recent and secure runtime version.',
                },
                {
                  value: 'FunctionUpdate',
                  label: 'Function update',
                  description:
                    'Update to the most recent and secure runtime version when you update your function.',
                },
                {
                  value: 'Manual',
                  label: 'Manual',
                  description: 'Keep the function on one runtime version.',
                },
              ]}
            />
          </FormField>
          {isManual && (
            <FormField
              label="Runtime version ARN"
              errorText={
                isSubmitted && !isArnValid ? 'Enter the ARN of a runtime version.' : undefined
              }
              stretch
            >
              <Input
                value={runtimeVersionArn}
                ariaLabel="Runtime version ARN"
                onChange={({ detail }) => setRuntimeVersionArn(detail.value.trim())}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

function LoadedForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const query = useRuntimeManagement(functionDetail.functionName);
  return (
    <FormQueryState query={query} resourceLabel="runtime management configuration">
      {(current) => <RuntimeManagementForm functionDetail={functionDetail} current={current} />}
    </FormQueryState>
  );
}

export function EditRuntimeManagementPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <LoadedForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
