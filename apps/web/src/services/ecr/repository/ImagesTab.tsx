import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import {
  formatEcrDateTime,
  formatImageSize,
  formatImageTags,
  imageUri,
  shortDigest,
} from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import { useImages } from '../ecr-queries';
import type { ImageSummary, RepositorySummary } from '../ecr-types';
import { PushCommandsModal } from '../PushCommandsModal';
import { useStartScan } from '../scanning/scanning-queries';
import { DeleteImagesModal } from './DeleteImagesModal';
import { matchCountText } from '../../../utils/match-count';

function imageName(image: ImageSummary): string {
  return image.tags[0] ?? shortDigest(image.digest);
}

// Like the console, the columns keep their width and the table scrolls sideways when they do
// not fit; dates stay on one line ("November 20, 2026, 17:44:22 (UTC+02)")
const COLUMN_WIDTHS = {
  tags: 200,
  type: 120,
  date: 330,
  size: 170,
  digest: 240,
} as const;

function compareFirstTags(left: ImageSummary, right: ImageSummary): number {
  return (left.tags[0] ?? '').localeCompare(right.tags[0] ?? '');
}

function buildColumns(repositoryName: string): TableProps.ColumnDefinition<ImageSummary>[] {
  return [
    {
      id: 'tags',
      header: 'Image tags',
      cell: (image) => (
        <RouterLink href={ecrPaths.image(repositoryName, image.digest)}>
          {formatImageTags(image.tags)}
        </RouterLink>
      ),
      sortingComparator: compareFirstTags,
      isRowHeader: true,
      width: COLUMN_WIDTHS.tags,
    },
    { id: 'type', header: 'Type', cell: (image) => image.type, width: COLUMN_WIDTHS.type },
    {
      id: 'pushedAt',
      header: 'Created at',
      cell: (image) => formatEcrDateTime(image.pushedAt),
      sortingField: 'pushedAt',
      width: COLUMN_WIDTHS.date,
    },
    {
      id: 'size',
      header: 'Image size (MB)',
      cell: (image) => formatImageSize(image.sizeInBytes),
      sortingField: 'sizeInBytes',
      width: COLUMN_WIDTHS.size,
    },
    {
      id: 'digest',
      header: 'Image digest',
      // A digest is long: truncated with an ellipsis, the copy button copies all of it
      cell: (image) => (
        <CopyToClipboard
          variant="inline"
          wrapText={false}
          textToCopy={image.digest}
          copyButtonAriaLabel={`Copy Digest for ${imageName(image)}`}
          copySuccessText="Image digest copied"
          copyErrorText="Failed to copy the image digest"
        />
      ),
      width: COLUMN_WIDTHS.digest,
    },
    {
      id: 'lastPulledAt',
      header: 'Last pulled at',
      cell: (image) => formatEcrDateTime(image.lastPulledAt),
      sortingField: 'lastPulledAt',
      width: COLUMN_WIDTHS.date,
    },
  ];
}

function matchesImage(image: ImageSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [...image.tags, image.digest].some((field) => field.toLowerCase().includes(searchText));
}

export function ImagesTab({ repository }: { repository: RepositorySummary }) {
  const { data: images, error, isPending, isFetching, refetch } = useImages(repository.name);
  const navigate = useNavigate();
  const startScan = useStartScan(repository.name);
  const [isShowingPushCommands, setIsShowingPushCommands] = useState(false);
  // Held here, not read from the selection: the refreshed list drops the deleted rows
  const [deletingImages, setDeletingImages] = useState<readonly ImageSummary[]>([]);

  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(
    images ?? [],
    {
      filtering: {
        filteringFunction: matchesImage,
        empty: (
          <EmptyState
            title="No images"
            description="No images to display."
            action={
              <Button onClick={() => setIsShowingPushCommands(true)}>View push commands</Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No images match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'pushedAt' }, isDescending: true },
      },
      selection: { trackBy: 'digest' },
    },
  );

  const selectedImages = collectionProps.selectedItems ?? [];
  const [singleImage] = selectedImages.length === 1 ? selectedImages : [];
  const total = images?.length ?? 0;
  const counter = selectedImages.length > 0 ? `(${selectedImages.length}/${total})` : `(${total})`;

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="images" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={buildColumns(repository.name)}
        resizableColumns
        selectionType="multi"
        trackBy="digest"
        loading={isPending}
        loadingText="Loading images"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Image selection',
          allItemsSelectionLabel: () => 'select all active images',
          itemSelectionLabel: (_selection, image) => `Select ${imageName(image)}`,
          tableLabel: 'Images',
        }}
        header={
          <Header
            counter={counter}
            info={<InfoLink topic="Images" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="refresh images"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selectedImages.length === 0}
                  onClick={() => setDeletingImages(selectedImages)}
                >
                  Delete
                </Button>
                <CopyToClipboard
                  variant="button"
                  disabled={!singleImage}
                  copyButtonText="Copy URI"
                  textToCopy={singleImage ? imageUri(repository.uri, singleImage) : ''}
                  copySuccessText="Image URI copied"
                  copyErrorText="Failed to copy the image URI"
                />
                <Button
                  disabled={!singleImage}
                  onClick={() =>
                    singleImage && navigate(ecrPaths.image(repository.name, singleImage.digest))
                  }
                >
                  Details
                </Button>
                <Button
                  disabled={!singleImage}
                  loading={startScan.isPending}
                  onClick={() =>
                    singleImage &&
                    startScan.mutate({ digest: singleImage.digest, label: imageName(singleImage) })
                  }
                >
                  Scan
                </Button>
                <Button variant="primary" onClick={() => setIsShowingPushCommands(true)}>
                  View push commands
                </Button>
              </SpaceBetween>
            }
          >
            Images
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter active images"
            filteringAriaLabel="Filter active images"
            countText={matchCountText(filteredItemsCount)}
          />
        }
      />
      {isShowingPushCommands && (
        <PushCommandsModal
          repositoryName={repository.name}
          onDismiss={() => setIsShowingPushCommands(false)}
        />
      )}
      {deletingImages.length > 0 && (
        <DeleteImagesModal
          repositoryName={repository.name}
          images={deletingImages}
          onDismiss={() => setDeletingImages([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
