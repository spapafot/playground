import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { suggestRoleName } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  S3_TABLE_INTEGRATION_PRINCIPAL,
  S3_TABLE_INTEGRATION_ROLE_PREFIX,
  type S3TableIntegrationFormValues,
  toCreateS3TableIntegrationInput,
  validateS3TableIntegration,
} from './s3-table-integration-form';
import { INGESTION_TABS, telemetryPaths } from './telemetry-paths';
import { useCreateS3TableIntegration, useS3TableIntegrations } from './telemetry-queries';
import type { S3TableEncryptionAlgorithm } from './telemetry-types';

const HTTP_CONFLICT = 409;
/** The API's name for a taken new role name; its message says what to do. */
const ROLE_NAME_TAKEN_CODE = 'RoleNameTakenException';
const S3_TABLE_INTEGRATIONS_TAB_PATH = telemetryPaths.ingestionTab(
  INGESTION_TABS.s3TableIntegrations,
);
const ONE_INTEGRATION_MESSAGE =
  'This account already has an S3 table integration in this Region. Delete it to create another.';

const ENCRYPTION_OPTIONS: { value: S3TableEncryptionAlgorithm; label: string }[] = [
  { value: 'AES256', label: 'Server-side encryption with Amazon S3 managed keys (SSE-S3)' },
  {
    value: 'aws:kms',
    label: 'Server-side encryption with AWS Key Management Service keys (SSE-KMS)',
  },
];

/** Create S3 table integration (built without a capture): its encryption and service role. */
export function CreateS3TableIntegrationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const integrations = useS3TableIntegrations();
  const createIntegration = useCreateS3TableIntegration();
  const [defaultRoleName] = useState(() => suggestRoleName(S3_TABLE_INTEGRATION_ROLE_PREFIX));
  const [values, setValues] = useState<S3TableIntegrationFormValues>({
    algorithm: 'AES256',
    kmsKeyArn: '',
    role: { mode: 'new', roleName: defaultRoleName },
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // Errors the API reported for the current choice; changing the field clears them
  const [refusedRole, setRefusedRole] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const errors = hasSubmitted ? validateS3TableIntegration(values) : {};
  const hasIntegration = (integrations.data ?? []).length > 0;

  function change(update: Partial<S3TableIntegrationFormValues>): void {
    setValues((current) => ({ ...current, ...update }));
    if (update.role !== undefined) setRefusedRole(null);
    setFormError(null);
  }

  function failed(error: ApiError): void {
    if (error.code === ROLE_NAME_TAKEN_CODE) {
      setRefusedRole(error.message);
      return;
    }
    if (error.status === HTTP_CONFLICT) {
      setFormError(ONE_INTEGRATION_MESSAGE);
      return;
    }
    reportError(error, 'Failed to create the S3 table integration');
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateS3TableIntegration(values)).length > 0) return;
    createIntegration.mutate(toCreateS3TableIntegrationInput(values), {
      onSuccess: () => {
        notify({ type: 'success', content: 'The S3 table integration was created.' });
        navigate(S3_TABLE_INTEGRATIONS_TAB_PATH);
      },
      onError: failed,
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Make your CloudWatch Logs data available as Apache Iceberg tables in a table bucket that CloudWatch manages."
          >
            Create S3 table integration
          </Header>
        }
        errorText={formError}
        actions={
          <FormActions
            submitLabel="Create S3 table integration"
            isSubmitting={createIntegration.isPending}
            isSubmitDisabled={hasIntegration}
            onCancel={() => navigate(S3_TABLE_INTEGRATIONS_TAB_PATH)}
          />
        }
      >
        <SpaceBetween size="l">
          {hasIntegration && <Alert type="warning">{ONE_INTEGRATION_MESSAGE}</Alert>}
          <Container
            header={
              <Header variant="h2" description="How the integration's tables are encrypted.">
                Encryption
              </Header>
            }
          >
            <SpaceBetween size="m">
              <RadioGroup
                ariaLabel="Encryption type"
                value={values.algorithm}
                onChange={({ detail }) =>
                  change({ algorithm: detail.value as S3TableEncryptionAlgorithm })
                }
                items={ENCRYPTION_OPTIONS}
              />
              {values.algorithm === 'aws:kms' && (
                <KmsKeyField
                  value={values.kmsKeyArn}
                  onChange={(kmsKeyArn) => change({ kmsKeyArn })}
                  description="Choose a customer managed key or enter its ARN. The key policy must let CloudWatch and S3 Tables use the key."
                  errorText={errors.kmsKeyArn}
                />
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="CloudWatch Logs assumes this role to write log events to the tables."
              >
                Service role
              </Header>
            }
          >
            <ServiceRoleField
              value={values.role}
              onChange={(role) => change({ role })}
              defaultRoleName={defaultRoleName}
              errorText={refusedRole ?? errors.role}
              serviceId="cloudwatch"
              servicePrincipal={S3_TABLE_INTEGRATION_PRINCIPAL}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
