import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { snsPaths } from '../sns-paths';
import { CredentialFields } from './CredentialFields';
import {
  buildCredentials,
  emptyCredentials,
  PUSH_SERVICE_LABELS,
  PUSH_SERVICES,
  type PushService,
  validateCredentials,
} from './credentials-model';
import { useCreatePlatformApplication } from './mobile-push-queries';

const MAX_NAME_LENGTH = 256;
const NAME_PATTERN = /^[\w.-]+$/;
const NAME_CONSTRAINT = 'Up to 256 letters, numbers, periods (.), hyphens (-) and underscores (_).';
const DEFAULT_SERVICE: PushService = 'GCM';
const SERVICE_OPTIONS = PUSH_SERVICES.map((service) => ({
  value: service,
  label: PUSH_SERVICE_LABELS[service],
}));

function formatNameError(name: string): string | undefined {
  if (!name) return `Enter a name. ${NAME_CONSTRAINT}`;
  if (name.length > MAX_NAME_LENGTH) return `Use up to ${MAX_NAME_LENGTH} characters.`;
  return NAME_PATTERN.test(name)
    ? undefined
    : 'Use only letters, numbers, periods (.), hyphens (-) and underscores (_).';
}

/** Built without a capture. */
export function CreatePlatformApplicationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createApplication = useCreatePlatformApplication();
  const [name, setName] = useState('');
  const [service, setService] = useState<PushService>(DEFAULT_SERVICE);
  const [usesSandbox, setUsesSandbox] = useState(false);
  const [credentials, setCredentials] = useState(emptyCredentials(DEFAULT_SERVICE));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const trimmedName = name.trim();
  const nameError = formatNameError(trimmedName) ?? null;
  const credentialErrors = validateCredentials(service, credentials);

  function chooseService(nextService: PushService): void {
    setService(nextService);
    setCredentials(emptyCredentials(nextService));
    setUsesSandbox(false);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError || Object.keys(credentialErrors).length > 0) return;
    createApplication.mutate(
      {
        name: trimmedName,
        platform: usesSandbox ? 'APNS_SANDBOX' : service,
        ...buildCredentials(service, credentials),
      },
      {
        onSuccess: ({ arn }) => {
          notify({
            type: 'success',
            content: `Platform application ${trimmedName} created successfully.`,
          });
          navigate(snsPaths.platformApplication(arn));
        },
        onError: (error) => reportError(error, 'Failed to create platform application'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create platform application</Header>}
        actions={
          <FormActions
            submitLabel="Create platform application"
            isSubmitting={createApplication.isPending}
            onCancel={() => navigate(snsPaths.platformApplications)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Application name"
                constraintText={NAME_CONSTRAINT}
                errorText={hasSubmitted ? nameError : null}
              >
                <Input value={name} onChange={({ detail }) => setName(detail.value)} />
              </FormField>
              <FormField
                label="Push notification platform"
                description="The push notification service of your application's devices."
              >
                <Select
                  selectedOption={SERVICE_OPTIONS.find(({ value }) => value === service) ?? null}
                  options={SERVICE_OPTIONS}
                  onChange={({ detail }) =>
                    chooseService(detail.selectedOption.value as PushService)
                  }
                />
              </FormField>
              {service === 'APNS' && (
                <Checkbox
                  checked={usesSandbox}
                  onChange={({ detail }) => setUsesSandbox(detail.checked)}
                >
                  Use for development in sandbox
                </Checkbox>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Credentials</Header>}>
            <CredentialFields
              service={service}
              values={credentials}
              errors={hasSubmitted ? credentialErrors : {}}
              onChange={setCredentials}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
