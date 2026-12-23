import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEncryptionType } from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import { useRepository, useUpdateRepository } from '../ecr-queries';
import type { RepositorySummary } from '../ecr-types';
import { RepositoryNotFound } from '../repository/RepositoryNotFound';
import {
  filtersToSend,
  validateExclusionDraft,
  type TagMutabilityValues,
} from './repository-form-model';
import { ScanOnPushSection } from './ScanOnPushSection';
import { TagMutabilitySection } from './TagMutabilitySection';

function EditRepositoryForm({ repository }: { repository: RepositorySummary }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateRepository = useUpdateRepository(repository.name);
  const [values, setValues] = useState<TagMutabilityValues>(() => ({
    tagMutability: repository.tagMutability,
    exclusionFilters: repository.tagMutabilityExclusions,
    exclusionDraft: '',
  }));
  const [scanOnPush, setScanOnPush] = useState(repository.scanOnPush);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const filterError = hasSubmitted ? validateExclusionDraft(values) : null;
  const repositoryPage = ecrPaths.repository(repository.name, 'summary');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateExclusionDraft(values) !== null) return;
    updateRepository.mutate(
      {
        tagMutability: values.tagMutability,
        exclusionFilters: filtersToSend(values),
        scanOnPush,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated private repository, ${repository.name}.`,
          });
          navigate(repositoryPage);
        },
        onError: (error) => reportError(error, 'Failed to update repository'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit private repository</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateRepository.isPending}
            onCancel={() => navigate(repositoryPage)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">General settings</Header>}>
            <KeyValuePairs
              columns={2}
              items={[
                { label: 'Repository name', value: repository.name },
                { label: 'Repository URI', value: repository.uri },
              ]}
            />
          </Container>
          <TagMutabilitySection
            values={values}
            submitError={filterError}
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          />
          <Container
            header={
              <Header
                variant="h2"
                description="The encryption settings for a repository can't be changed once the repository is created."
              >
                Encryption settings
              </Header>
            }
          >
            <KeyValuePairs
              items={[
                {
                  label: 'Encryption type',
                  value: formatEncryptionType(repository.encryptionType),
                },
              ]}
            />
          </Container>
          <ScanOnPushSection scanOnPush={scanOnPush} onChange={setScanOnPush} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Edit repository, built without a capture: the console's Edit button on the Summary tab. */
export function EditRepositoryPage() {
  const { name = '' } = useParams();
  const { data: repository, error, isPending, refetch } = useRepository(name);

  if (isNotFound(error)) return <RepositoryNotFound name={name} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="repository" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !repository) return <LoadingState text="Loading repository" />;
  return <EditRepositoryForm repository={repository} />;
}
