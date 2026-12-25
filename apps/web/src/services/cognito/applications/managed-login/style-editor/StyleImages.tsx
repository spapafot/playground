import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { DeleteConfirmationModal } from '../../../components/DeleteConfirmationModal';
import { useDeleteStyleImage } from '../../applications-queries';
import type { StyleAsset } from '../../applications-types';
import {
  ASSET_CATEGORIES,
  ASSET_COLOR_MODES,
  assetKey,
  assetLabel,
  assetUrl,
  isShownIn,
} from './style-assets';
import type { StyleMode } from './style-settings';
import { UploadImageModal } from './UploadImageModal';

const THUMBNAIL_STYLE = { display: 'block', maxHeight: 24, maxWidth: 64 } as const;

function ImageSource({ asset }: { asset: StyleAsset }) {
  const url = assetUrl(asset);
  if (!url) return <>Cognito</>;
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <img src={url} alt={assetLabel(asset)} style={THUMBNAIL_STYLE} />
      <span>Uploaded ({asset.extension})</span>
    </SpaceBetween>
  );
}

const COLUMNS: TableProps.ColumnDefinition<StyleAsset>[] = [
  { id: 'image', header: 'Image', cell: assetLabel, isRowHeader: true },
  { id: 'source', header: 'Source', cell: (asset) => <ImageSource asset={asset} /> },
];

function categoryOrder(asset: StyleAsset): number {
  return ASSET_CATEGORIES.findIndex(({ category }) => category === asset.category);
}

function sortedAssets(assets: readonly StyleAsset[]): StyleAsset[] {
  return [...assets].sort(
    (one, other) =>
      categoryOrder(one) - categoryOrder(other) || assetKey(one).localeCompare(assetKey(other)),
  );
}

function RemoveImageModal({
  poolId,
  styleId,
  asset,
  onDismiss,
}: {
  poolId: string;
  styleId: string;
  asset: StyleAsset;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteImage = useDeleteStyleImage(poolId, styleId);

  function remove(): void {
    deleteImage.mutate(asset, {
      onSuccess: () => notify({ type: 'success', content: `${assetLabel(asset)} removed.` }),
      onError: (error) => reportError(error, 'Failed to remove the image'),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title="Remove image?"
      confirmLabel="Remove"
      loading={deleteImage.isPending}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      Remove the uploaded image <b>{assetLabel(asset)}</b>? The style then uses the image that
      Cognito provides.
    </DeleteConfirmationModal>
  );
}

/** An image is saved at once, apart from the settings of the form around it. */
export function StyleImages({
  poolId,
  styleId,
  mode,
  assets,
}: {
  poolId: string;
  styleId: string;
  mode: StyleMode;
  assets: readonly StyleAsset[];
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [removingAsset, setRemovingAsset] = useState<StyleAsset | null>(null);
  const items = sortedAssets(assets.filter((asset) => isShownIn(asset, mode)));
  const selected = items.find((asset) => assetKey(asset) === selectedKey);

  return (
    <>
      <Table
        variant="embedded"
        wrapLines
        items={items}
        columnDefinitions={COLUMNS}
        trackBy={assetKey}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => {
          const [asset] = detail.selectedItems;
          setSelectedKey(asset ? assetKey(asset) : null);
        }}
        ariaLabels={{
          tableLabel: 'Images',
          selectionGroupLabel: 'Image selection',
          itemSelectionLabel: (_selection, asset) => `Select ${assetLabel(asset)}`,
        }}
        header={
          <Header
            variant="h3"
            description="The images for the mode that you choose in the preview. An upload is saved at once. A logo or background shows only while its setting is switched on."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  ariaLabel="Remove image"
                  disabled={!selected?.image}
                  formAction="none"
                  onClick={() => setRemovingAsset(selected ?? null)}
                >
                  Remove
                </Button>
                <Button formAction="none" onClick={() => setIsUploading(true)}>
                  Upload image
                </Button>
              </SpaceBetween>
            }
          >
            Images
          </Header>
        }
      />
      {isUploading && (
        <UploadImageModal
          poolId={poolId}
          styleId={styleId}
          images={items}
          initial={
            selected ?? {
              category: 'FORM_LOGO',
              colorMode: ASSET_COLOR_MODES[mode],
              resourceId: null,
            }
          }
          onDismiss={() => setIsUploading(false)}
        />
      )}
      {removingAsset && (
        <RemoveImageModal
          poolId={poolId}
          styleId={styleId}
          asset={removingAsset}
          onDismiss={() => setRemovingAsset(null)}
        />
      )}
    </>
  );
}
