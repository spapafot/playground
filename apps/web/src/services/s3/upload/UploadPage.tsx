import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import { BucketGuard } from '../components/BucketGuard';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import { s3Paths } from '../s3-paths';
import { useInvalidateObjects } from '../s3-queries';
import { useBucketLocation } from '../use-bucket-location';
import { DestinationContainer } from './DestinationContainer';
import {
  createUploadItem,
  mergeUploadItems,
  type SelectedFile,
  type UploadEntry,
  type UploadItem,
} from './upload-items';
import {
  arePermissionsValid,
  arePropertiesValid,
  DEFAULT_UPLOAD_SETTINGS,
  DIRECTORY_BUCKET_UPLOAD_SETTINGS,
  toUploadSettings,
  type UploadSettingsDraft,
} from './upload-settings';
import { UploadDropZone } from './UploadDropZone';
import { UploadFilesTable } from './UploadFilesTable';
import { UploadPermissionsSection } from './UploadPermissionsSection';
import { UploadPropertiesSection } from './UploadPropertiesSection';
import { UploadStatusHeader, UploadStatusView } from './UploadStatusView';
import { useFilePickers } from './use-file-pickers';
import { useUploadQueue } from './use-upload-queue';

const UPLOAD_NOTIFICATION_ID = 's3-upload-result';

const RESULT_FLASH_CONTENT = (
  <>
    For more information, see the <strong>Files and folders</strong> table.
  </>
);

function UploadFormHeader() {
  return (
    <Header
      variant="h1"
      info={<InfoLink topic="uploading objects" />}
      description={
        'Add the files and folders you want to upload to S3. To upload a file larger than ' +
        '160GB, use the AWS CLI, AWS SDKs or Amazon S3 REST API.'
      }
    >
      Upload
    </Header>
  );
}

export function UploadPage() {
  const { bucketName, prefix } = useBucketLocation();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const invalidateObjects = useInvalidateObjects(bucketName);
  const queue = useUploadQueue(bucketName, prefix);
  const [items, setItems] = useState<UploadItem[]>([]);
  // Directory buckets have no ACLs, so their uploads have no Permissions section
  const isDirectoryBucket = isDirectoryBucketName(bucketName);
  const [settings, setSettings] = useState(
    isDirectoryBucket ? DIRECTORY_BUCKET_UPLOAD_SETTINGS : DEFAULT_UPLOAD_SETTINGS,
  );
  const [showErrors, setShowErrors] = useState(false);
  const [isPermissionsExpanded, setIsPermissionsExpanded] = useState(false);
  const [isPropertiesExpanded, setIsPropertiesExpanded] = useState(false);

  function addFiles(files: SelectedFile[]): void {
    setItems((current) => mergeUploadItems(current, files.map(createUploadItem)));
  }

  const filePickers = useFilePickers(addFiles);

  function removeItems(itemIds: string[]): void {
    setItems((current) => current.filter((item) => !itemIds.includes(item.id)));
  }

  function returnToFolder(): void {
    navigate(s3Paths.folder(bucketName, prefix));
  }

  function announceResult(entries: UploadEntry[]): void {
    const hasFailure = entries.some((entry) => entry.status === 'failed');
    notify({
      id: UPLOAD_NOTIFICATION_ID,
      type: hasFailure ? 'error' : 'success',
      header: hasFailure ? 'Upload failed' : 'Upload succeeded',
      content: RESULT_FLASH_CONTENT,
    });
  }

  function changeSettings(change: Partial<UploadSettingsDraft>): void {
    setSettings((current) => ({ ...current, ...change }));
  }

  async function upload(): Promise<void> {
    setShowErrors(true);
    const hasPermissionErrors = !arePermissionsValid(settings);
    const hasPropertyErrors = !arePropertiesValid(settings, items);
    // A collapsed section would hide what stops the upload
    if (hasPermissionErrors) setIsPermissionsExpanded(true);
    if (hasPropertyErrors) setIsPropertiesExpanded(true);
    if (hasPermissionErrors || hasPropertyErrors) return;

    const entries = await queue.start(items, toUploadSettings(settings));
    announceResult(entries);
    await invalidateObjects();
  }

  const hasStarted = queue.phase !== 'idle';

  return (
    <ContentLayout
      header={hasStarted ? <UploadStatusHeader onClose={returnToFolder} /> : <UploadFormHeader />}
    >
      <BucketGuard bucketName={bucketName}>
        {() =>
          hasStarted ? (
            <UploadStatusView
              bucketName={bucketName}
              prefix={prefix}
              entries={queue.entries}
              phase={queue.phase}
              settings={toUploadSettings(settings)}
            />
          ) : (
            <Form
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button variant="link" onClick={returnToFolder}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    disabled={items.length === 0}
                    onClick={() => void upload()}
                  >
                    Upload
                  </Button>
                </SpaceBetween>
              }
            >
              <SpaceBetween size="l">
                <UploadDropZone onFilesSelected={addFiles} />
                {filePickers.inputs}
                <UploadFilesTable
                  items={items}
                  onRemove={removeItems}
                  onAddFiles={filePickers.openFilePicker}
                  onAddFolder={filePickers.openFolderPicker}
                />
                <DestinationContainer bucketName={bucketName} prefix={prefix} />
                {!isDirectoryBucket && (
                  <UploadPermissionsSection
                    bucketName={bucketName}
                    draft={settings}
                    onChange={changeSettings}
                    isExpanded={isPermissionsExpanded}
                    onExpandedChange={setIsPermissionsExpanded}
                    showErrors={showErrors}
                  />
                )}
                <UploadPropertiesSection
                  items={items}
                  isDirectoryBucket={isDirectoryBucket}
                  draft={settings}
                  onChange={changeSettings}
                  isExpanded={isPropertiesExpanded}
                  onExpandedChange={setIsPropertiesExpanded}
                  showErrors={showErrors}
                />
              </SpaceBetween>
            </Form>
          )
        }
      </BucketGuard>
    </ContentLayout>
  );
}
