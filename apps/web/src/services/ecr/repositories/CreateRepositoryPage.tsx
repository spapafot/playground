import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ecrPaths } from '../ecr-paths';
import { useCreateRepository, useRegistry } from '../ecr-queries';
import { EncryptionSection } from './EncryptionSection';
import {
  createDefaultValues,
  filtersToSend,
  kmsKeyToSend,
  nameConstraintText,
  validateExclusionDraft,
  validateKmsKey,
  validateRepositoryName,
  type RepositoryFormValues,
} from './repository-form-model';
import { ScanOnPushSection } from './ScanOnPushSection';
import { TagMutabilitySection } from './TagMutabilitySection';

import '../ecr-inline-row.css';

const NAME_TAKEN_CODE = 'RepositoryAlreadyExistsException';
const KEY_REFUSED_CODE = 'KmsException';

export function CreateRepositoryPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const registry = useRegistry();
  const createRepository = useCreateRepository();
  const [values, setValues] = useState<RepositoryFormValues>(createDefaultValues);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const refused = createRepository.error && createRepository.variables;
  const isNameTaken =
    createRepository.error?.code === NAME_TAKEN_CODE && refused?.name === values.name;
  const nameError = isNameTaken
    ? 'A repository with this name already exists.'
    : hasSubmitted
      ? validateRepositoryName(values.name)
      : null;
  const filterError = hasSubmitted ? validateExclusionDraft(values) : null;
  const refusedKeyError =
    createRepository.error?.code === KEY_REFUSED_CODE && refused?.kmsKey === kmsKeyToSend(values)
      ? createRepository.error.message
      : null;
  const keyError = hasSubmitted ? (validateKmsKey(values) ?? refusedKeyError) : null;

  function change(changes: Partial<RepositoryFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    const errors = [
      validateRepositoryName(values.name),
      validateExclusionDraft(values),
      validateKmsKey(values),
    ];
    if (errors.some((error) => error !== null)) return;
    const input = {
      name: values.name,
      tagMutability: values.tagMutability,
      exclusionFilters: filtersToSend(values),
      encryptionType: values.encryptionType,
      kmsKey: kmsKeyToSend(values),
      scanOnPush: values.scanOnPush,
    };
    createRepository.mutate(input, {
      onSuccess: (repository) => {
        notify({
          type: 'success',
          content: `Successfully created private repository, ${repository.name}.`,
        });
        navigate(ecrPaths.repository(repository.name));
      },
      onError: (error) => {
        if (error.code === NAME_TAKEN_CODE || error.code === KEY_REFUSED_CODE) {
          focusInvalidField(form);
        } else reportError(error, 'Failed to create repository');
      },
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
          <EncryptionSection values={values} keyError={keyError} onChange={change} />
          <ScanOnPushSection
            scanOnPush={values.scanOnPush}
            onChange={(scanOnPush) => change({ scanOnPush })}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
