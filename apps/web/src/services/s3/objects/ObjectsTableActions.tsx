import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { useCopyText } from '../../../components/use-copy-text';
import { buildDownloadUrl } from '../s3-api';
import { buildObjectUrl, buildS3Uri } from '../s3-format';
import { s3Paths } from '../s3-paths';
import type { DeleteObjectsLocationState, ObjectRow } from '../s3-types';

const COPY_URI_ID = 'copy-s3-uri';
const COPY_URL_ID = 'copy-url';
const DOWNLOAD_ID = 'download';
const OPEN_ID = 'open';
const DELETE_ID = 'delete';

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
  const singleFile = singleRow?.kind === 'file' ? singleRow : undefined;
  const hasSelection = selectedRows.length > 0;
  const downloadHref = singleFile && buildDownloadUrl(bucketName, singleFile.key, 'attachment');
  const openHref = singleFile && buildDownloadUrl(bucketName, singleFile.key, 'inline');

  function copyS3Uri(): void {
    if (singleRow) {
      void copyText('S3 URI', buildS3Uri(bucketName, singleRow.key));
    }
  }

  function copyUrl(): void {
    if (singleRow) {
      void copyText('URL', buildObjectUrl(bucketName, singleRow.key));
    }
  }

  function openDeletePage(): void {
    const state: DeleteObjectsLocationState = { rows: [...selectedRows] };
    navigate(s3Paths.deleteObjects(bucketName, prefix), { state });
  }

  function runDropdownAction(actionId: string): void {
    // Download and Open are links, so the browser handles them without a handler.
    if (actionId === COPY_URI_ID) {
      copyS3Uri();
    } else if (actionId === COPY_URL_ID) {
      copyUrl();
    } else if (actionId === DELETE_ID) {
      openDeletePage();
    }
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
      <ButtonDropdown
        items={[
          { id: COPY_URI_ID, text: 'Copy S3 URI', disabled: !singleRow },
          { id: COPY_URL_ID, text: 'Copy URL', disabled: !singleRow },
          {
            id: DOWNLOAD_ID,
            text: 'Download',
            disabled: !singleFile,
            href: downloadHref,
            download: true,
          },
          {
            id: OPEN_ID,
            text: 'Open',
            disabled: !singleFile,
            href: openHref,
            external: true,
            externalIconAriaLabel: '(opens in a new tab)',
          },
          { id: DELETE_ID, text: 'Delete', disabled: !hasSelection },
        ]}
        onItemClick={({ detail }) => runDropdownAction(detail.id)}
      >
        Actions
      </ButtonDropdown>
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
