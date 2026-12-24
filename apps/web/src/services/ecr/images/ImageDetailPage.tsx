import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import {
  formatEcrDateTime,
  formatImageSize,
  formatImageTags,
  imageUri,
  shortDigest,
} from '../ecr-format';
import { indentJson } from '../../../utils/json';
import { ecrPaths } from '../ecr-paths';
import { useImage, useRepository } from '../ecr-queries';
import type { ImageDetail, RepositorySummary } from '../ecr-types';
import { ImageReplicationContainer } from '../registry/ImageReplicationContainer';
import { ImageScanContainer } from '../scanning/ImageScanContainer';

function ImageDetails({
  image,
  repository,
}: {
  image: ImageDetail;
  repository: RepositorySummary;
}) {
  const uri = imageUri(repository.uri, image);
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Image tags', value: formatImageTags(image.tags) },
            {
              label: 'Image digest',
              value: <CopyableValue label="Image digest" value={image.digest} />,
            },
            { label: 'Image URI', value: <CopyableValue label="Image URI" value={uri} /> },
            { label: 'Type', value: image.type },
            { label: 'Pushed at', value: formatEcrDateTime(image.pushedAt) },
            { label: 'Image size (MB)', value: formatImageSize(image.sizeInBytes) },
            { label: 'Last pulled at', value: formatEcrDateTime(image.lastPulledAt) },
            { label: 'Manifest media type', value: image.manifestMediaType ?? EMPTY_VALUE },
            { label: 'Artifact media type', value: image.artifactMediaType ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <ImageScanContainer
        repositoryName={repository.name}
        digest={image.digest}
        imageLabel={image.tags[0] ?? shortDigest(image.digest)}
      />
      <ImageReplicationContainer repositoryName={repository.name} digest={image.digest} />
      <Container header={<Header variant="h2">Image manifest</Header>}>
        {image.manifest ? (
          // The manifest is shown re-indented; its digest covers the bytes as pushed
          <JsonBlock text={indentJson(image.manifest)} label="Image manifest" showCopyButton />
        ) : (
          EMPTY_VALUE
        )}
      </Container>
    </SpaceBetween>
  );
}

/** Image details, built without a capture: the Images tab's "Details" button. */
export function ImageDetailPage() {
  const { name = '', digest = '' } = useParams();
  const repository = useRepository(name);
  const image = useImage(name, digest);
  const title = image.data?.tags[0] ?? shortDigest(digest);

  if (isNotFound(image.error) || isNotFound(repository.error)) {
    return (
      <NotFoundState
        title="Image not found"
        message={`The image ${shortDigest(digest)} does not exist in the repository ${name}.`}
        backHref={ecrPaths.repository(name)}
        backText={`Go to ${name}`}
      />
    );
  }

  const error = image.error ?? repository.error;
  return (
    <ContentLayout header={<Header variant="h1">{title}</Header>}>
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="image"
          onRetry={() => {
            void image.refetch();
            void repository.refetch();
          }}
        />
      ) : image.data && repository.data ? (
        <ImageDetails image={image.data} repository={repository.data} />
      ) : (
        <LoadingState text="Loading image" />
      )}
    </ContentLayout>
  );
}
