import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { useCopyText } from '../../../components/use-copy-text';
import { buildDownloadUrl } from '../s3-api';
import { ObjectActionsMenu } from '../object-actions/ObjectActionsMenu';
import { buildObjectUrl, buildS3Uri, toObjectRef } from '../s3-format';
import { s3Paths } from '../s3-paths';
import type { ObjectRow, ObjectSelectionState } from '../s3-types';

interface ObjectsTableActionsProps {
  bucketName: string;
  prefix: string;
  selectedRows: ReadonlyArray<ObjectRow>;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function ObjectsTableActions({
  bucketName,
  prefix,
  selectedRows,
  isRefreshing,
  onRefresh,
}: ObjectsTableActionsProps) {
  const navigate = useNavigate();
  const copyText = useCopyText();

  // Copy needs exactly one row; download and open also need that row to be a file.
  const singleRow = selectedRows.length === 1 ? selectedRows[0] : undefined;
  const singleFile =
    singleRow?.kind === 'file' && !singleRow.version?.isDeleteMarker ? singleRow : undefined;
  const hasSelection = selectedRows.length > 0;
  const downloadHref =
    singleFile && buildDownloadUrl(bucketName, toObjectRef(singleFile), 'attachment');
  const openHref = singleFile && buildDownloadUrl(bucketName, toObjectRef(singleFile), 'inline');

  function copyS3Uri(): void {
    if (singleRow) {
      void copyText('S3 URI', buildS3Uri(bucketName, singleRow.key));
    }
  }

  function copyUrl(): void {
    const url = singleRow && buildObjectUrl(bucketName, singleRow.key);
    if (url) void copyText('URL', url);
  }

  function openDeletePage(): void {
    const state: ObjectSelectionState = { rows: [...selectedRows] };
    navigate(s3Paths.objectAction(bucketName, 'delete', prefix), { state });
  }

  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        iconName="refresh"
        ariaLabel="Refresh objects"
        loading={isRefreshing}
        onClick={onRefresh}
      />
      <Button iconName="copy" disabled={!singleRow} onClick={copyS3Uri}>
        Copy S3 URI
      </Button>
      <Button iconName="copy" disabled={!singleRow} onClick={copyUrl}>
        Copy URL
      </Button>
      <Button iconName="download" disabled={!singleFile} href={downloadHref} download>
        Download
      </Button>
      <Button
        iconName="external"
        iconAlign="right"
        disabled={!singleFile}
        href={openHref}
        target="_blank"
      >
        Open
      </Button>
      <Button disabled={!hasSelection} onClick={openDeletePage}>
        Delete
      </Button>
      <ObjectActionsMenu
        bucketName={bucketName}
        prefix={prefix}
        rows={selectedRows}
        label="Actions"
      />
      <Button onClick={() => navigate(s3Paths.createFolder(bucketName, prefix))}>
        Create folder
      </Button>
      <Button
        variant="primary"
        iconName="upload"
        onClick={() => navigate(s3Paths.upload(bucketName, prefix))}
      >
        Upload
      </Button>
    </SpaceBetween>
  );
}
