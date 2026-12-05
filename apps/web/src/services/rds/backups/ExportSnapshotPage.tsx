import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { S3LocationField } from '../../../components/S3LocationField';
import {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type DatabaseKind, rdsPaths } from '../rds-paths';
import { EXPORT_PICKERS_SERVICE_ID } from './backups-api';
import {
  EXPORT_ID_CONSTRAINT,
  parseExportIdentifiers,
  parseS3Uri,
  validateExportId,
} from './backups-format';
import { useCreateExportRole, useSnapshot, useStartExportTask } from './backups-queries';
import type { Snapshot } from './backups-types';
import { KmsKeySelect } from './components/KmsKeySelect';

const EXPORT_SERVICE_PRINCIPAL = 'export.rds.amazonaws.com';
const ROLE_NAME_PREFIX = 'rds-s3-export-role';

type DataScope = 'all' | 'partial';

interface ExportErrors {
  exportId: string | null;
  identifiers: string | null;
  s3: string | null;
  role: string | null;
  kmsKey: string | null;
}

function ExportForm({ snapshot }: { snapshot: Snapshot }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRole = useCreateExportRole();
  const startExport = useStartExportTask();
  const [exportId, setExportId] = useState('');
  const [scope, setScope] = useState<DataScope>('all');
  const [identifiers, setIdentifiers] = useState('');
  const [s3Uri, setS3Uri] = useState('');
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [role, setRole] = useState<ServiceRoleChoice>({ mode: 'new', roleName: defaultRoleName });
  const [kmsKeyArn, setKmsKeyArn] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isSubmitting = createRole.isPending || startExport.isPending;
  const detailsPath = rdsPaths.snapshot(snapshot.kind, snapshot.id);

  const location = parseS3Uri(s3Uri);
  const errors: ExportErrors = {
    exportId: validateExportId(exportId),
    identifiers:
      scope === 'partial' && parseExportIdentifiers(identifiers).length === 0
        ? 'Enter at least one identifier.'
        : null,
    s3: location ? null : 'Enter an S3 location such as s3://bucket/prefix/.',
    role: serviceRoleError(role),
    kmsKey: kmsKeyArn ? null : 'Choose an AWS KMS key.',
  };
  const shown = (message: string | null) => (hasSubmitted ? message : null);

  async function resolveRoleArn(bucketName: string): Promise<string> {
    if (role.mode === 'existing') return role.roleArn ?? '';
    const created = await createRole.mutateAsync({ roleName: role.roleName, bucketName });
    // A retry after a failed export reuses the role instead of creating it again
    setRole({ mode: 'existing', roleArn: created.arn });
    return created.arn;
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((message) => message !== null) || !location || !kmsKeyArn) {
      return;
    }
    const taskId = exportId.trim();
    try {
      const iamRoleArn = await resolveRoleArn(location.bucket);
      await startExport.mutateAsync({
        exportTaskId: taskId,
        sourceArn: snapshot.arn,
        s3Bucket: location.bucket,
        s3Prefix: location.prefix ?? undefined,
        iamRoleArn,
        kmsKeyId: kmsKeyArn,
        exportOnly: scope === 'partial' ? parseExportIdentifiers(identifiers) : undefined,
      });
      notify({ type: 'success', content: `Successfully started export task ${taskId}.` });
      navigate(rdsPaths.exports);
    } catch (error) {
      reportError(error as ApiError, `Failed to export ${snapshot.id} to Amazon S3`);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={`${snapshot.kind === 'instance' ? 'DB snapshot' : 'DB cluster snapshot'}: ${snapshot.id}`}
          >
            Export to Amazon S3
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Export to Amazon S3"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Export identifier</Header>}>
            <FormField
              label="Export identifier"
              description="Enter a name to identify the export task. It also names the folder the export writes to in the S3 bucket."
              constraintText={EXPORT_ID_CONSTRAINT}
              errorText={shown(errors.exportId)}
            >
              <Input
                value={exportId}
                onChange={({ detail }) => setExportId(detail.value)}
                ariaLabel="Export identifier"
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">Exported data</Header>}>
            <SpaceBetween size="l">
              <FormField label="Data to be exported">
                <RadioGroup
                  ariaLabel="Data to be exported"
                  value={scope}
                  onChange={({ detail }) => setScope(detail.value as DataScope)}
                  items={[
                    { value: 'all', label: 'All', description: 'Export all data in the snapshot.' },
                    {
                      value: 'partial',
                      label: 'Partial',
                      description: 'Export specific databases, schemas or tables.',
                    },
                  ]}
                />
              </FormField>
              {scope === 'partial' && (
                <FormField
                  label="Identifiers"
                  description="Enter one or more databases, schemas or tables, separated by spaces, as database[.schema][.table]."
                  errorText={shown(errors.identifiers)}
                >
                  <Textarea
                    value={identifiers}
                    onChange={({ detail }) => setIdentifiers(detail.value)}
                    ariaLabel="Identifiers"
                    placeholder="mydatabase mydatabase2.myschema1 mydatabase2.myschema2.mytable1"
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">S3 destination</Header>}>
            <FormField
              label="S3 bucket"
              description="Choose the bucket to export to. Add an optional S3 prefix to export into a folder path."
              errorText={shown(errors.s3)}
            >
              <S3LocationField
                serviceId={EXPORT_PICKERS_SERVICE_ID}
                value={s3Uri}
                onChange={setS3Uri}
                ariaLabel="S3 bucket"
                invalid={shown(errors.s3) !== null}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The role needs write access to the S3 bucket. A new role trusts export.rds.amazonaws.com and gets a policy for the chosen bucket."
              >
                IAM role
              </Header>
            }
          >
            <ServiceRoleField
              serviceId={EXPORT_PICKERS_SERVICE_ID}
              servicePrincipal={EXPORT_SERVICE_PRINCIPAL}
              defaultRoleName={defaultRoleName}
              value={role}
              onChange={setRole}
              errorText={shown(errors.role)}
            />
          </Container>
          <Container header={<Header variant="h2">Encryption</Header>}>
            <FormField
              label="AWS KMS key"
              description="The customer managed symmetric key that encrypts the exported data."
              errorText={shown(errors.kmsKey)}
            >
              <KmsKeySelect
                keys="customer"
                allowCreate
                value={kmsKeyArn}
                onChange={setKmsKeyArn}
                invalid={shown(errors.kmsKey) !== null}
              />
            </FormField>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Export to Amazon S3, built without a capture from the AWS documentation's steps. */
export function ExportSnapshotPage({ kind }: { kind: DatabaseKind }) {
  const { id = '' } = useParams();
  const { data: snapshot, error, isPending, refetch } = useSnapshot(kind, id);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Snapshot not found"
        message={`The snapshot ${id} does not exist.`}
        backHref={rdsPaths.snapshots}
        backText="View snapshots"
      />
    );
  }
  if (error || isPending) {
    return (
      <ContentLayout header={<Header variant="h1">Export to Amazon S3</Header>}>
        {error ? (
          <ResourceErrorAlert
            error={error}
            resourceLabel="snapshot"
            onRetry={() => void refetch()}
          />
        ) : (
          <LoadingState text="Loading snapshot" />
        )}
      </ContentLayout>
    );
  }
  return <ExportForm snapshot={snapshot} />;
}
