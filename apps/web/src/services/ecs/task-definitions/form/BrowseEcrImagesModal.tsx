import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useEcrImageTags, useEcrRepositoryOptions } from '../task-definitions-queries';

interface BrowseEcrImagesModalProps {
  onDismiss: () => void;
  /** The chosen image as repository URI and tag. */
  onSelect: (imageUri: string) => void;
}

function statusOf(query: { isPending: boolean; isError: boolean }) {
  if (query.isError) return 'error' as const;
  return query.isPending ? ('loading' as const) : ('finished' as const);
}

/**
 * "Browse ECR images" (built without a capture): a repository and one of its image tags from
 * Playground's Amazon ECR. Private images need a task execution role on Fargate.
 */
export function BrowseEcrImagesModal({ onDismiss, onSelect }: BrowseEcrImagesModalProps) {
  const repositories = useEcrRepositoryOptions(true);
  const [repositoryName, setRepositoryName] = useState('');
  const [tag, setTag] = useState('');
  const tags = useEcrImageTags(repositoryName);
  const repository = repositories.data?.find((entry) => entry.name === repositoryName);

  return (
    <Modal
      visible
      header="Browse ECR images"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!repository || !tag}
              onClick={() => repository && onSelect(`${repository.uri}:${tag}`)}
            >
              Select image
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <FormField label="Repository">
          <Select
            selectedOption={
              repositoryName ? { value: repositoryName, label: repositoryName } : null
            }
            options={(repositories.data ?? []).map((entry) => ({
              value: entry.name,
              label: entry.name,
            }))}
            placeholder="Choose a repository"
            empty="No repositories"
            statusType={statusOf(repositories)}
            loadingText="Loading repositories"
            errorText={repositories.error?.message}
            ariaLabel="Repository"
            onChange={({ detail }) => {
              setRepositoryName(detail.selectedOption.value ?? '');
              setTag('');
            }}
          />
        </FormField>
        <FormField label="Image tag">
          <Select
            disabled={!repositoryName}
            selectedOption={tag ? { value: tag, label: tag } : null}
            options={(tags.data ?? []).map((imageTag) => ({ value: imageTag, label: imageTag }))}
            placeholder="Choose an image tag"
            empty="No tagged images"
            statusType={repositoryName ? statusOf(tags) : 'finished'}
            loadingText="Loading images"
            errorText={tags.error?.message}
            ariaLabel="Image tag"
            onChange={({ detail }) => setTag(detail.selectedOption.value ?? '')}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
