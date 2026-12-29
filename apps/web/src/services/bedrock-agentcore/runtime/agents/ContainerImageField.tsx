import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { FormModal } from '../../../../components/FormModal';
import { formatDateTime } from '../../../../utils/format';
import { ecrPaths } from '../../../ecr/ecr-paths';
import { type ContainerImage, listContainerImages } from '../../agentcore-api';
import { agentCoreKeys } from '../../agentcore-queries';
import { parseRepositoryName } from './agent-source';
import { SourceActions } from '../../components/SourceActions';

interface ImageBrowserProps {
  onDismiss: () => void;
  onChoose: (uri: string) => void;
}

/** Built without a capture: "Browse images" lists the tagged ECR images of the account. */
function ImageBrowser({ onDismiss, onChoose }: ImageBrowserProps) {
  const {
    data: images = [],
    isPending,
    error,
  } = useQuery<ContainerImage[], ApiError>({
    queryKey: agentCoreKeys.containerImages,
    queryFn: listContainerImages,
  });
  const [uri, setUri] = useState<string | null>(null);
  return (
    <FormModal
      header="Browse images"
      saveLabel="Choose"
      saving={false}
      saveDisabled={!uri}
      size="large"
      onSave={() => uri && onChoose(uri)}
      onDismiss={onDismiss}
    >
      {isPending ? (
        <StatusIndicator type="loading">Loading images</StatusIndicator>
      ) : error ? (
        <StatusIndicator type="error">The images could not be loaded.</StatusIndicator>
      ) : images.length === 0 ? (
        <Box color="text-body-secondary">No tagged images in Amazon ECR.</Box>
      ) : (
        <RadioGroup
          ariaLabel="Images"
          value={uri}
          onChange={({ detail }) => setUri(detail.value)}
          items={images.map((image) => ({
            value: image.uri,
            label: image.uri,
            description: image.pushedAt ? `Pushed ${formatDateTime(image.pushedAt)}` : undefined,
          }))}
        />
      )}
    </FormModal>
  );
}

interface ContainerImageFieldProps {
  value: string;
  onChange: (value: string) => void;
  errorText: string | null | undefined;
}

/** "Image URI" with the repository and the images of the account beside it. */
export function ContainerImageField({ value, onChange, errorText }: ContainerImageFieldProps) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  const repositoryName = parseRepositoryName(value);
  return (
    <>
      <FormField
        label="Image URI"
        description="The location of the container image to use for your agent."
        errorText={errorText}
        secondaryControl={
          <SourceActions
            viewLabel="View the repository in Amazon ECR"
            viewHref={repositoryName ? ecrPaths.repository(repositoryName) : undefined}
            browseText="Browse images"
            onBrowse={() => setIsBrowsing(true)}
          />
        }
      >
        <Input
          type="search"
          value={value}
          placeholder="Enter image URI"
          invalid={Boolean(errorText)}
          onChange={({ detail }) => onChange(detail.value)}
        />
      </FormField>
      {isBrowsing && (
        <ImageBrowser
          onDismiss={() => setIsBrowsing(false)}
          onChoose={(uri) => {
            onChange(uri);
            setIsBrowsing(false);
          }}
        />
      )}
    </>
  );
}
