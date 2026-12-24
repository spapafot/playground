import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FileUpload, { type FileUploadProps } from '@cloudscape-design/components/file-upload';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { ApiError } from '../../../../api/client';
import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { RoleSelect } from '../components/RoleSelect';
import { usersGroupsApi } from '../users-groups-api';
import { usersGroupsPaths } from '../users-groups-paths';
import { useCreateImportJob, useCreateImportRole } from '../users-groups-queries';
import { downloadTextFile } from '../../../../utils/download-text-file';
import type { PasswordHashingAlgorithm } from '../users-groups-types';
import {
  DEFAULT_HASHING_ALGORITHM,
  defaultRoleName,
  HASHING_ALGORITHMS,
  hasImportJobErrors,
  type ImportJobErrors,
  type ImportJobForm,
  type RoleChoice,
  validateImportJobForm,
} from './import-job-form';

const HTTP_CONFLICT = 409;
const CSV_MIME_TYPE = 'text/csv';
/** A failure in the browser itself has no HTTP status. */
const NO_HTTP_STATUS = 0;

const FILE_UPLOAD_STRINGS: FileUploadProps.I18nStrings = {
  uploadButtonText: () => 'Choose file',
  dropzoneText: () => 'Drop a file to upload',
  removeFileAriaLabel: (_fileIndex, fileName) => `Remove file ${fileName}`,
  limitShowFewer: 'Show fewer files',
  limitShowMore: 'Show more files',
  errorIconAriaLabel: 'Error',
  warningIconAriaLabel: 'Warning',
};

const ROLE_ITEMS: { value: RoleChoice; label: string; description: string }[] = [
  {
    value: 'create',
    label: 'Create a new IAM role',
    description: 'Playground creates a role that Cognito can assume to write the job logs.',
  },
  {
    value: 'existing',
    label: 'Use an existing IAM role',
    description: 'The role must trust cognito-idp.amazonaws.com.',
  },
];

function initialForm(): ImportJobForm {
  return {
    jobName: '',
    roleChoice: 'create',
    newRoleName: defaultRoleName(),
    existingRoleArn: '',
    hasPasswordHashes: false,
    hashingAlgorithm: DEFAULT_HASHING_ALGORITHM,
    file: null,
    csv: null,
  };
}

/** Built without a capture: creates the job and uploads its CSV; Start is on the list. */
export function CreateImportJobPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRole = useCreateImportRole(poolId);
  const createJob = useCreateImportJob(poolId);
  const [form, setForm] = useState<ImportJobForm>(initialForm);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [roleNameConflict, setRoleNameConflict] = useState<{ name: string; message: string }>();
  const [isDownloading, setIsDownloading] = useState(false);
  const usersPath = usersGroupsPaths.users(poolId);
  const errors: ImportJobErrors = hasSubmitted ? validateImportJobForm(form) : {};
  const roleError = createRole.error?.status === HTTP_CONFLICT ? null : createRole.error;
  const failure =
    dialogFailure(roleError, 'Failed to create the IAM role') ??
    dialogFailure(createJob.error, 'Failed to create import job');
  const roleNameError =
    roleNameConflict?.name === form.newRoleName.trim()
      ? roleNameConflict.message
      : errors.newRoleName;

  function update<Key extends keyof ImportJobForm>(key: Key, value: ImportJobForm[Key]): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function chooseFile(files: File[]): Promise<void> {
    const [file] = files;
    setForm((current) => ({ ...current, file: file ?? null, csv: null }));
    if (!file) return;
    try {
      const csv = await file.text();
      setForm((current) => (current.file === file ? { ...current, csv } : current));
    } catch {
      // validateImportJobForm reports a file without text as unreadable
    }
  }

  async function downloadHeader(): Promise<void> {
    setIsDownloading(true);
    try {
      const header = await usersGroupsApi.getCsvHeader(poolId);
      downloadTextFile(`${poolId}-csv-header.csv`, `${header.join(',')}\n`, CSV_MIME_TYPE);
    } catch (error) {
      const apiError =
        error instanceof ApiError
          ? error
          : new ApiError(NO_HTTP_STATUS, 'DOWNLOAD_FAILED', 'The browser could not save the file.');
      reportError(apiError, 'Failed to download the CSV header');
    } finally {
      setIsDownloading(false);
    }
  }

  function createImportJob(roleArn: string, csv: string): void {
    const jobName = form.jobName.trim();
    createJob.mutate(
      {
        jobName,
        cloudWatchLogsRoleArn: roleArn,
        csv,
        ...(form.hasPasswordHashes ? { passwordHashingAlgorithm: form.hashingAlgorithm } : {}),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Import job ${jobName} created. Select it and choose Start to import the users.`,
          });
          navigate(usersPath);
        },
      },
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasImportJobErrors(validateImportJobForm(form)) || form.csv === null) return;
    const csv = form.csv;
    if (form.roleChoice === 'existing') {
      createImportJob(form.existingRoleArn, csv);
      return;
    }
    const roleName = form.newRoleName.trim();
    createRole.mutate(roleName, {
      onSuccess: (role) => {
        // A retry after a failed job uses this role instead of creating it again
        setForm((current) => ({ ...current, roleChoice: 'existing', existingRoleArn: role.arn }));
        createImportJob(role.arn, csv);
      },
      onError: (error) => {
        if (error.status === HTTP_CONFLICT) {
          setRoleNameConflict({ name: roleName, message: error.message });
        }
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create import job</Header>}
        actions={
          <FormActions
            submitLabel="Create job"
            isSubmitting={createRole.isPending || createJob.isPending}
            onCancel={() => navigate(usersPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Import job</Header>}>
            <FormField
              label="Job name"
              constraintText="Up to 128 characters: letters, numbers, spaces and + = , . @ - _"
              errorText={errors.jobName}
            >
              <Input
                value={form.jobName}
                ariaLabel="Job name"
                onChange={({ detail }) => update('jobName', detail.value)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Amazon Cognito assumes this role to write the job's logs to Amazon CloudWatch Logs."
              >
                IAM role
              </Header>
            }
          >
            <SpaceBetween size="l">
              <RadioGroup
                ariaLabel="IAM role"
                value={form.roleChoice}
                items={ROLE_ITEMS}
                onChange={({ detail }) => update('roleChoice', detail.value as RoleChoice)}
              />
              {form.roleChoice === 'create' ? (
                <FormField
                  label="IAM role name"
                  constraintText="Up to 64 characters: letters, numbers and + = , . @ - _"
                  errorText={roleNameError}
                >
                  <Input
                    value={form.newRoleName}
                    ariaLabel="IAM role name"
                    onChange={({ detail }) => update('newRoleName', detail.value)}
                  />
                </FormField>
              ) : (
                <FormField label="IAM role" errorText={errors.existingRoleArn}>
                  <RoleSelect
                    value={form.existingRoleArn}
                    ariaLabel="Existing IAM role"
                    invalid={errors.existingRoleArn !== undefined}
                    onChange={(roleArn) => update('existingRoleArn', roleArn)}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Upload a CSV file of the users to import. Its first row must be the user pool's CSV header."
                actions={
                  <Button
                    formAction="none"
                    iconName="download"
                    loading={isDownloading}
                    onClick={() => void downloadHeader()}
                  >
                    Download CSV header
                  </Button>
                }
              >
                Upload CSV
              </Header>
            }
          >
            <FormField
              label="CSV file"
              constraintText="A .csv file of up to 5 MB."
              errorText={errors.file}
            >
              <FileUpload
                value={form.file ? [form.file] : []}
                accept=".csv,text/csv"
                showFileSize
                i18nStrings={FILE_UPLOAD_STRINGS}
                onChange={({ detail }) => void chooseFile(detail.value)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Import the passwords of your users as hashes, so that they can keep them."
              >
                Password hashes - optional
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Checkbox
                checked={form.hasPasswordHashes}
                description="The CSV file has the hash of each user's password in the password_hash column."
                onChange={({ detail }) => update('hasPasswordHashes', detail.checked)}
              >
                Import users with password hashes
              </Checkbox>
              {form.hasPasswordHashes && (
                <FormField
                  label="Password hashing algorithm"
                  description="The algorithm that made the hashes in the CSV file."
                >
                  <Select
                    selectedOption={
                      HASHING_ALGORITHMS.find(({ value }) => value === form.hashingAlgorithm) ??
                      null
                    }
                    options={HASHING_ALGORITHMS}
                    onChange={({ detail }) =>
                      update(
                        'hashingAlgorithm',
                        detail.selectedOption.value as PasswordHashingAlgorithm,
                      )
                    }
                  />
                </FormField>
              )}
              {form.hasPasswordHashes && (
                <Alert type="info">
                  AWS Emulator does not keep the hashes. The imported users have to reset their
                  password before they can sign in.
                </Alert>
              )}
            </SpaceBetween>
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
