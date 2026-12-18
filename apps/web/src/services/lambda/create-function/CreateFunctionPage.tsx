import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DEFAULT_RUNTIME, RUNTIME_OPTIONS, runtimeLabel } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useCreateFunction } from '../lambda-queries';
import { BlueprintFields } from './BlueprintFields';
import {
  isFunctionValid,
  isSettingOn,
  NAME_CONSTRAINT,
  NEW_FUNCTION,
  NO_ERRORS,
  toCreateFunctionInput,
  validateFunction,
  type FunctionDraft,
  type FunctionErrors,
  type Intent,
  type SettingId,
} from './create-function-form';
import { CustomSettings } from './CustomSettings';
import { SettingContainers } from './SettingContainers';

const INTENT_TILES = [
  {
    value: 'authorFromScratch',
    label: 'Author from scratch',
    description: 'Start with a simple Hello World example.',
  },
  {
    value: 'blueprint',
    label: 'Use a blueprint',
    description:
      'Build a Lambda application from sample code and configuration presets for common use cases.',
  },
  {
    value: 'authorFromImage',
    label: 'Container image',
    description: 'Select a container image to deploy for your function.',
    // The emulator rejects container image functions
    disabled: true,
  },
];

interface BasicInformationProps {
  draft: FunctionDraft;
  errors: FunctionErrors;
  onChange: (changes: Partial<FunctionDraft>) => void;
}

function BasicInformation({ draft, errors, onChange }: BasicInformationProps) {
  return (
    <Container header={<Header variant="h2">Basic information</Header>}>
      <SpaceBetween size="l">
        {draft.intent === 'blueprint' && (
          <BlueprintFields
            blueprintId={draft.blueprintId}
            runtime={draft.runtime}
            errorText={errors.blueprintId}
            onChange={(blueprintId) => onChange({ blueprintId })}
          />
        )}
        <FormField
          label="Function name"
          description="Enter a name that describes the purpose of your function."
          constraintText={errors.functionName ? undefined : NAME_CONSTRAINT}
          errorText={errors.functionName}
        >
          <Input
            value={draft.functionName}
            placeholder="myFunctionName"
            ariaRequired
            invalid={errors.functionName !== undefined}
            onChange={({ detail }) => onChange({ functionName: detail.value })}
          />
        </FormField>
        <FormField
          label="Runtime"
          info={<InfoLink topic="Runtime" />}
          description="Choose the language to use to write your function. Note that the console code editor supports only Node.js, Python, and Ruby."
        >
          <Select
            selectedOption={{ value: draft.runtime, label: runtimeLabel(draft.runtime) }}
            options={RUNTIME_OPTIONS}
            ariaLabel="Runtime"
            onChange={({ detail }) =>
              onChange({ runtime: detail.selectedOption.value ?? DEFAULT_RUNTIME })
            }
          />
        </FormField>
        <SpaceBetween size="xxs">
          <Box variant="h4">Permissions</Box>
          <Box variant="p" color="text-body-secondary">
            By default, Lambda will create an execution role with permissions to upload logs to
            Amazon CloudWatch Logs. To use a different role, choose <b>Custom execution role</b>{' '}
            under <b>Additional settings</b>.
          </Box>
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}

export function CreateFunctionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createFunction = useCreateFunction();
  const [draft, setDraft] = useState(NEW_FUNCTION);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateFunction(draft);
  const shownErrors = isSubmitted ? errors : NO_ERRORS;
  const { functionName } = draft;
  const change = (changes: Partial<FunctionDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function toggle(setting: SettingId, isOn: boolean): void {
    const others = draft.enabledSettings.filter((id) => id !== setting);
    change({ enabledSettings: isOn ? [...others, setting] : others });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!isFunctionValid(errors)) return;
    createFunction.mutate(toCreateFunctionInput(draft), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully created the function ${functionName}. You can now change its code and configuration. To invoke your function with a test event, choose "Test".`,
        });
        navigate(lambdaPaths.function(functionName));
      },
      onError: (error) => reportError(error, `Failed to create the function ${functionName}`),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create Event Function" />}
            description="Choose one of the following options to create your function."
          >
            Create Event Function
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create Event Function"
            isSubmitting={createFunction.isPending}
            isSubmitDisabled={isSettingOn(draft, 'customRole') && !draft.roleArn}
            onCancel={() => navigate(lambdaPaths.functions)}
          />
        }
      >
        <SpaceBetween size="l">
          <Tiles
            value={draft.intent}
            items={INTENT_TILES}
            columns={3}
            ariaLabel="Choose one of the following options to create your function."
            onChange={({ detail }) => change({ intent: detail.value as Intent })}
          />
          <BasicInformation draft={draft} errors={shownErrors} onChange={change} />
          <CustomSettings draft={draft} onToggle={toggle} />
          <SettingContainers draft={draft} errors={shownErrors} onChange={change} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
