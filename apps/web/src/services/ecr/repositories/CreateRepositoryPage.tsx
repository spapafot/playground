import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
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
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ecrPaths } from '../ecr-paths';
import { useCreateRepository, useRegistry } from '../ecr-queries';
import type { EncryptionType } from '../ecr-types';
import {
  createDefaultValues,
  filtersToSend,
  nameConstraintText,
  validateExclusionDraft,
  validateRepositoryName,
  type RepositoryFormValues,
} from './repository-form-model';
import { TagMutabilitySection } from './TagMutabilitySection';

import '../ecr-inline-row.css';

export function CreateRepositoryPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const registry = useRegistry();
  const createRepository = useCreateRepository();
  const [values, setValues] = useState<RepositoryFormValues>(createDefaultValues);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = hasSubmitted ? validateRepositoryName(values.name) : null;
  const filterError = hasSubmitted ? validateExclusionDraft(values) : null;

  function change(changes: Partial<RepositoryFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateRepositoryName(values.name) !== null || validateExclusionDraft(values) !== null) {
      return;
    }
    const input = {
      name: values.name,
      tagMutability: values.tagMutability,
      exclusionFilters: filtersToSend(values),
      encryptionType: values.encryptionType,
    };
    createRepository.mutate(input, {
      onSuccess: (repository) => {
        notify({
          type: 'success',
          content: `Successfully created private repository, ${repository.name}.`,
        });
        navigate(ecrPaths.repository(repository.name));
      },
      onError: (error) => reportError(error, 'Failed to create repository'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create private repository</Header>}
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createRepository.isPending}
            onCancel={() => navigate(ecrPaths.repositories)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">General settings</Header>}>
            <FormField
              label="Repository name"
              description="Enter a concise name. Repositories support namespaces, which you can use to group similar repositories."
              constraintText={nameConstraintText(values.name)}
              errorText={nameError ?? undefined}
              stretch
            >
              <div className="playground-ecr-inline-row">
                {registry.data && <Box variant="span">{registry.data.host}/</Box>}
                <div className="playground-ecr-inline-grow">
                  <Input
                    value={values.name}
                    ariaLabel="Repository name"
                    placeholder="namespace/repo-name"
                    invalid={nameError !== null}
                    onChange={({ detail }) => change({ name: detail.value })}
                  />
                </div>
              </div>
            </FormField>
          </Container>
          <TagMutabilitySection values={values} submitError={filterError} onChange={change} />
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Encryption" />}>
                Encryption settings
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Alert type="warning">
                The encryption settings for a repository can&apos;t be changed once the repository
                is created.
              </Alert>
              <FormField
                label="Encryption configuration"
                description="By default, repositories use the industry standard Advanced Encryption Standard (AES) encryption. You can optionally choose to use a key stored in the AWS Key Management Service (KMS) to encrypt the images in your repository."
              >
                <RadioGroup
                  value={values.encryptionType}
                  onChange={({ detail }) =>
                    change({ encryptionType: detail.value as EncryptionType })
                  }
                  items={[
                    {
                      value: 'AES256',
                      label: 'AES-256',
                      description:
                        'Industry standard Advanced Encryption Standard (AES) encryption',
                    },
                    {
                      value: 'KMS',
                      label: 'AWS KMS',
                      description: 'AWS Key Management Service (KMS)',
                    },
                  ]}
                />
              </FormField>
              {values.encryptionType === 'KMS' && (
                <Box variant="small" color="text-body-secondary">
                  Playground encrypts with the AWS managed key. Choosing a customer managed key is
                  not available.
                </Box>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
