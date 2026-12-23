import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatEcrDateTime, formatImageTags } from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import { formatLifecycleAction } from './lifecycle-model';
import { useLifecyclePreview, type LifecyclePreviewImage } from './lifecycle-queries';

const PREVIEW_COMPLETE = 'COMPLETE';
const PREVIEW_IN_PROGRESS = 'IN_PROGRESS';

/** The images that the stored policy would expire. */
export function LifecyclePreviewTable({ repositoryName }: { repositoryName: string }) {
  const { data: preview, error, isPending, refetch } = useLifecyclePreview(repositoryName);
  const images = preview?.images ?? [];
  const isRunning = isPending || preview?.status === PREVIEW_IN_PROGRESS;

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="preview" onRetry={() => void refetch()} />
    );
  }
  return (
    <Table<LifecyclePreviewImage>
      items={images}
      trackBy="digest"
      resizableColumns
      wrapLines
      loading={isRunning}
      loadingText="Running the preview"
      ariaLabels={{ tableLabel: 'Images matching lifecycle rules' }}
      header={
        <Header
          counter={isRunning ? undefined : `(${images.length})`}
          description="What the saved policy selects now. A preview changes no image."
        >
          Images matching lifecycle rules
        </Header>
      }
      empty={
        preview?.status === PREVIEW_COMPLETE ? (
          <EmptyState
            title="No matching images"
            description="The policy would not expire any image of this repository."
          />
        ) : (
          <EmptyState title="No result" description="The preview did not finish. Run it again." />
        )
      }
      columnDefinitions={[
        {
          id: 'tags',
          header: 'Image tags',
          cell: (image) => (
            <RouterLink href={ecrPaths.image(repositoryName, image.digest)}>
              {formatImageTags(image.tags)}
            </RouterLink>
          ),
          isRowHeader: true,
        },
        {
          id: 'digest',
          header: 'Image digest',
          cell: (image) => <Box variant="code">{image.digest}</Box>,
        },
        {
          id: 'pushedAt',
          header: 'Created at',
          cell: (image) => formatEcrDateTime(image.pushedAt),
        },
        { id: 'action', header: 'Action', cell: (image) => formatLifecycleAction(image.action) },
        {
          id: 'rulePriority',
          header: 'Rule priority',
          cell: (image) => image.rulePriority ?? EMPTY_VALUE,
        },
      ]}
    />
  );
}
