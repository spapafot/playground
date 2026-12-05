import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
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
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { ToggleCard } from '../components/ToggleCard';
import {
  DEFAULT_RUNTIME,
  FUNCTION_NAME_PATTERN,
  MAX_FUNCTION_NAME_LENGTH,
  RUNTIME_OPTIONS,
  runtimeLabel,
} from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useCreateFunction } from '../lambda-queries';
import type { CreateFunctionInput } from '../lambda-types';

const AUTHOR_FROM_SCRATCH = 'authorFromScratch';
const NAME_CONSTRAINT =
  'Function name must be 1 to 64 characters, must be unique to the Region, and can’t include spaces. Valid characters are a-z, A-Z, 0-9, hyphens (-), and underscores (_).';

const INTENT_TILES = [
  {
    value: AUTHOR_FROM_SCRATCH,
    label: 'Author from scratch',
    description: 'Start with a simple Hello World example.',
  },
  {
    value: 'blueprint',
    label: 'Use a blueprint',
    description:
      'Build a Lambda application from sample code and configuration presets for common use cases.',
    // The emulator has no blueprints
    disabled: true,
  },
  {
    value: 'authorFromImage',
    label: 'Container image',
    description: 'Select a container image to deploy for your function.',
    // The emulator rejects container image functions
    disabled: true,
  },
];

function validateFunctionName(name: string): string | undefined {
  if (!name) return 'Enter a function name.';
  if (name.length > MAX_FUNCTION_NAME_LENGTH || !FUNCTION_NAME_PATTERN.test(name)) {
    return NAME_CONSTRAINT;
  }
  return undefined;
}

export function CreateFunctionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createFunction = useCreateFunction();
  const [functionName, setFunctionName] = useState('');
  const [runtime, setRuntime] = useState(DEFAULT_RUNTIME);
  const [isArm64, setIsArm64] = useState(false);
  const [usesCustomRole, setUsesCustomRole] = useState(false);
  const [roleArn, setRoleArn] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const nameError = isSubmitted ? validateFunctionName(functionName) : undefined;
  const runtimeOption = { value: runtime, label: runtimeLabel(runtime) };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (validateFunctionName(functionName) || (usesCustomRole && !roleArn)) return;

    const input: CreateFunctionInput = {
      functionName,
      runtime,
      architecture: isArm64 ? 'arm64' : 'x86_64',
      executionRole: usesCustomRole ? { type: 'existing', roleArn } : { type: 'create' },
    };
    createFunction.mutate(input, {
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
            isSubmitDisabled={usesCustomRole && !roleArn}
            onCancel={() => navigate(lambdaPaths.functions)}
          />
        }
      >
        <SpaceBetween size="l">
          <Tiles
            value={AUTHOR_FROM_SCRATCH}
            items={INTENT_TILES}
            columns={3}
            ariaLabel="Choose one of the following options to create your function."
            onChange={() => undefined}
          />
          <Container header={<Header variant="h2">Basic information</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Function name"
                description="Enter a name that describes the purpose of your function."
                constraintText={nameError ? undefined : NAME_CONSTRAINT}
                errorText={nameError}
              >
                <Input
                  value={functionName}
                  placeholder="myFunctionName"
                  ariaRequired
                  invalid={nameError !== undefined}
                  onChange={({ detail }) => setFunctionName(detail.value)}
                />
              </FormField>
              <FormField
                label="Runtime"
                info={<InfoLink topic="Runtime" />}
                description="Choose the language to use to write your function. Note that the console code editor supports only Node.js, Python, and Ruby."
              >
                <Select
                  selectedOption={runtimeOption}
                  options={RUNTIME_OPTIONS}
                  ariaLabel="Runtime"
                  onChange={({ detail }) =>
                    setRuntime(detail.selectedOption.value ?? DEFAULT_RUNTIME)
                  }
                />
              </FormField>
              <SpaceBetween size="xxs">
                <Box variant="h4">Permissions</Box>
                <Box variant="p" color="text-body-secondary">
                  By default, Lambda will create an execution role with permissions to upload logs
                  to Amazon CloudWatch Logs. To use a different role, choose{' '}
                  <b>Custom execution role</b> under <b>Additional settings</b>.
                </Box>
              </SpaceBetween>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Custom settings" />}>
                Custom settings
              </Header>
            }
          >
            <ExpandableSection
              headerText="Additional settings"
              headerDescription="Customize your function architecture, execution role, HTTP(S) endpoints, tenant isolation mode, VPC, code signing, KMS key, and tags."
            >
              <SpaceBetween size="s">
                <Header variant="h3" info={<InfoLink topic="General" />}>
                  General
                </Header>
                <ColumnLayout columns={2}>
                  <ToggleCard
                    label="ARM64 architecture"
                    description="Use ARM64 instead of x86_64 (default)."
                    checked={isArm64}
                    onChange={setIsArm64}
                  />
                  <ToggleCard
                    label="Custom execution role"
                    description="Use custom execution role instead of new role with basic Lambda permissions (default)."
                    checked={usesCustomRole}
                    onChange={setUsesCustomRole}
                  />
                </ColumnLayout>
              </SpaceBetween>
            </ExpandableSection>
          </Container>
          {usesCustomRole && (
            <Container
              header={
                <Header
                  variant="h2"
                  description="Choose an existing execution role or create a new one."
                >
                  Configure custom execution role
                </Header>
              }
            >
              <ExecutionRolePicker
                roleArn={roleArn}
                onChange={setRoleArn}
                errorText={isSubmitted && !roleArn ? 'Choose a role.' : undefined}
              />
            </Container>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
