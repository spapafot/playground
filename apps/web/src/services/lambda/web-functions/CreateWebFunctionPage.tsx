import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { validateLambdaTags } from '../lambda-tags';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { lambdaPaths } from '../lambda-paths';
import { CodeFields, ServiceFields } from './RevisionFields';
import { AUTH_TYPE_OPTIONS } from './web-format';
import {
  hasErrors,
  NEW_WEB_FUNCTION,
  toCreateWebFunctionInput,
  validateWebFunction,
  type WebFunctionDraft,
  type WebFunctionErrors,
} from './web-function-form';
import { useCreateWebFunction, type WebAuthType } from './web-functions-api';

const ROLE_OPTIONS = [
  {
    value: 'create',
    label: 'Create a new role',
    description: 'The new role may write the function logs.',
  },
  { value: 'existing', label: 'Use an existing role' },
];

interface FieldsProps {
  draft: WebFunctionDraft;
  errors: WebFunctionErrors;
  onChange: (changes: Partial<WebFunctionDraft>) => void;
}

function PermissionsContainer({ draft, errors, onChange }: FieldsProps) {
  return (
    <Container header={<Header variant="h2">Permissions</Header>}>
      <SpaceBetween size="l">
        <FormField label="Execution role">
          <RadioGroup
            ariaLabel="Execution role"
            value={draft.usesExistingRole ? 'existing' : 'create'}
            items={ROLE_OPTIONS}
            onChange={({ detail }) => onChange({ usesExistingRole: detail.value === 'existing' })}
          />
        </FormField>
        {draft.usesExistingRole && (
          <ExecutionRolePicker
            roleArn={draft.roleArn}
            onChange={(roleArn) => onChange({ roleArn })}
            errorText={errors.roleArn}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function EndpointContainer({ draft, errors, onChange }: FieldsProps) {
  return (
    <Container header={<Header variant="h2">Endpoint</Header>}>
      <SpaceBetween size="l">
        <Checkbox
          checked={draft.createsEndpoint}
          description="An HTTPS endpoint that serves the function. You can add endpoints later."
          onChange={({ detail }) => onChange({ createsEndpoint: detail.checked })}
        >
          Create an endpoint
        </Checkbox>
        {draft.createsEndpoint && (
          <>
            <FormField label="Endpoint name" errorText={errors.endpointName}>
              <Input
                value={draft.endpointName}
                ariaLabel="Endpoint name"
                onChange={({ detail }) => onChange({ endpointName: detail.value })}
              />
            </FormField>
            <FormField label="Auth type">
              <RadioGroup
                ariaLabel="Auth type"
                value={draft.authType}
                items={AUTH_TYPE_OPTIONS}
                onChange={({ detail }) => onChange({ authType: detail.value as WebAuthType })}
              />
            </FormField>
            <Checkbox
              checked={draft.autoDeploymentMode === 'LatestRevision'}
              description="The endpoint moves all traffic to each new revision once it is active."
              onChange={({ detail }) =>
                onChange({ autoDeploymentMode: detail.checked ? 'LatestRevision' : 'Disabled' })
              }
            >
              Deploy new revisions automatically
            </Checkbox>
          </>
        )}
      </SpaceBetween>
    </Container>
  );
}

export function CreateWebFunctionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createFunction = useCreateWebFunction();
  const [draft, setDraft] = useState(NEW_WEB_FUNCTION);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateWebFunction(draft);
  const tagErrors = validateLambdaTags(tags);
  const shownErrors = isSubmitted ? errors : {};
  const change = (changes: Partial<WebFunctionDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors) || tagErrors.some((error) => error !== null)) return;
    createFunction.mutate(toCreateWebFunctionInput(draft, toTagMap(tags)), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The Web Function ${draft.functionName} was created.`,
        });
        navigate(lambdaPaths.webFunction(draft.functionName));
      },
      onError: (error) => reportError(error, 'Failed to create the Web Function'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="Run a web server from a .zip file in Amazon S3 and serve it on an HTTPS endpoint."
          >
            Create Web Function
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create Web Function"
            isSubmitting={createFunction.isPending}
            onCancel={() => navigate(lambdaPaths.webFunctions)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Basic information</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Function name"
                constraintText="Up to 64 letters, numbers, hyphens and underscores."
                errorText={shownErrors.functionName}
              >
                <Input
                  value={draft.functionName}
                  ariaLabel="Function name"
                  onChange={({ detail }) => change({ functionName: detail.value })}
                />
              </FormField>
              <CodeFields value={draft} errors={shownErrors} onChange={change} />
            </SpaceBetween>
          </Container>
          <PermissionsContainer draft={draft} errors={shownErrors} onChange={change} />
          <Container header={<Header variant="h2">Configuration</Header>}>
            <ServiceFields value={draft} errors={shownErrors} onChange={change} />
          </Container>
          <EndpointContainer draft={draft} errors={shownErrors} onChange={change} />
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={tags}
              onChange={setTags}
              keyErrors={isSubmitted ? tagErrors : undefined}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
