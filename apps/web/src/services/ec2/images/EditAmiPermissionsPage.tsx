import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ec2Paths } from '../ec2-paths';
import { resourceTitle } from '../volumes/volume-format';
import { accountIdError } from './ami-rules';
import { useImage, useLaunchPermissions, useSetLaunchPermissions } from './images-queries';
import type { ImageSummary, LaunchPermissions, StoredLaunchPermissions } from './images-types';

type Availability = 'public' | 'private';

interface AccountDraft {
  accountId: string;
}

/** The error under each account row: its format, then duplicates of an earlier row. */
function accountErrors(accounts: readonly AccountDraft[]): Array<string | undefined> {
  return accounts.map((account, index) => {
    const formatError = accountIdError(account.accountId);
    if (formatError) return formatError;
    const accountId = account.accountId.trim();
    const isDuplicate = accounts
      .slice(0, index)
      .some((earlier) => earlier.accountId.trim() === accountId);
    return isDuplicate ? 'This account ID is already in the list.' : undefined;
  });
}

interface EditAmiPermissionsFormProps {
  image: ImageSummary;
  permissions: StoredLaunchPermissions;
}

function EditAmiPermissionsForm({ image, permissions }: EditAmiPermissionsFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const savePermissions = useSetLaunchPermissions(image.imageId);
  const [availability, setAvailability] = useState<Availability>(
    permissions.public ? 'public' : 'private',
  );
  const [loaded] = useState<LaunchPermissions>({
    public: permissions.public,
    accountIds: permissions.accountIds,
  });
  const [accounts, setAccounts] = useState<AccountDraft[]>(() =>
    permissions.accountIds.map((accountId) => ({ accountId })),
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = accountErrors(accounts);

  function updateAccount(index: number, accountId: string): void {
    setAccounts((current) =>
      current.map((account, accountIndex) => (accountIndex === index ? { accountId } : account)),
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (errors.some((error) => error !== undefined)) return;
    savePermissions.mutate(
      {
        loaded,
        public: availability === 'public',
        accountIds: accounts.map((account) => account.accountId.trim()),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the permissions of AMI ${image.imageId}.`,
          });
          navigate(ec2Paths.ami(image.imageId));
        },
        onError: (error) =>
          reportError(error, `Failed to update the permissions of AMI ${image.imageId}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Edit AMI permissions" />}
            description={`Choose who can launch instances from ${resourceTitle(image.imageId, image.name)}.`}
          >
            Edit AMI permissions
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={savePermissions.isPending}
            onCancel={() => navigate(ec2Paths.ami(image.imageId))}
          />
        }
      >
        <SpaceBetween size="l">
          {permissions.organizationArns.length > 0 && (
            <Alert type="info">
              Organizations or organizational units can launch instances from this AMI too, and keep
              their access when you save: {permissions.organizationArns.join(', ')}
            </Alert>
          )}
          <Container header={<Header variant="h2">AMI availability</Header>}>
            <FormField label="AMI availability" info={<InfoLink topic="AMI availability" />}>
              <RadioGroup
                ariaLabel="AMI availability"
                value={availability}
                items={[
                  {
                    value: 'public',
                    label: 'Public',
                    description: 'Every AWS account can launch instances from this AMI.',
                  },
                  {
                    value: 'private',
                    label: 'Private',
                    description:
                      'Only you and the accounts that you share the AMI with can launch instances from it.',
                  },
                ]}
                onChange={({ detail }) => setAvailability(detail.value as Availability)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                counter={`(${accounts.length})`}
                description="The AWS accounts that can launch instances from this AMI."
              >
                Shared accounts
              </Header>
            }
          >
            <AttributeEditor
              items={accounts}
              addButtonText="Add account ID"
              removeButtonText="Remove"
              empty="This AMI is not shared with any account."
              definition={[
                {
                  label: 'AWS account ID',
                  control: (account, index) => (
                    <Input
                      value={account.accountId}
                      placeholder="123456789012"
                      inputMode="numeric"
                      onChange={({ detail }) => updateAccount(index, detail.value)}
                    />
                  ),
                  errorText: (_account, index) => (isSubmitted ? errors[index] : undefined),
                },
              ]}
              onAddButtonClick={() => setAccounts((current) => [...current, { accountId: '' }])}
              onRemoveButtonClick={({ detail }) =>
                setAccounts((current) =>
                  current.filter((_account, index) => index !== detail.itemIndex),
                )
              }
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditAmiPermissionsPage() {
  const { imageId = '' } = useParams();
  const image = useImage(imageId);
  const permissions = useLaunchPermissions(imageId);
  const error = image.error ?? permissions.error;

  if (error) {
    return isNotFound(error) ? (
      <NotFoundState
        title="AMI not found"
        message={`The AMI ${imageId} does not exist.`}
        backHref={ec2Paths.amis}
        backText="Go to AMIs"
      />
    ) : (
      <ResourceErrorAlert
        error={error}
        resourceLabel="AMI permissions"
        onRetry={() => void Promise.all([image.refetch(), permissions.refetch()])}
      />
    );
  }
  if (!image.data || !permissions.data) return <LoadingState text="Loading AMI permissions" />;
  return <EditAmiPermissionsForm image={image.data} permissions={permissions.data} />;
}
