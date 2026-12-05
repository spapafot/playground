import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { isNotFound, type ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useCopyText } from '../../../components/use-copy-text';
import { DEFAULT_REGION } from '../../../config';
import { BucketGuard } from '../components/BucketGuard';
import { buildDownloadUrl } from '../s3-api';
import { buildS3Uri, getObjectName, getParentPrefix } from '../s3-format';
import { s3Paths } from '../s3-paths';
import { useObject } from '../s3-queries';
import type { DeleteObjectsLocationState, ObjectDetail } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { ObjectMetadataSection } from './ObjectMetadataSection';
import { ObjectOverviewSection } from './ObjectOverviewSection';
import { ObjectEncryptionSection, StorageClassSection } from './ObjectSettingsSections';

const DELETE_ID = 'delete';

interface ObjectActionsProps {
  bucketName: string;
  objectKey: string;
  /** Undefined until the object is loaded; the actions stay disabled meanwhile. */
  object: ObjectDetail | undefined;
}

function ObjectActions({ bucketName, objectKey, object }: ObjectActionsProps) {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const isMissing = object === undefined;
  const downloadHref = buildDownloadUrl(bucketName, objectKey, 'attachment');
  const openHref = buildDownloadUrl(bucketName, objectKey, 'inline');

  function openDeletePage(): void {
    if (!object) {
      return;
    }
    const state: DeleteObjectsLocationState = {
      rows: [
        {
          kind: 'file',
          key: object.key,
          name: getObjectName(object.key),
          size: object.size,
          lastModified: object.lastModified,
          storageClass: object.storageClass,
        },
      ],
    };
    navigate(s3Paths.deleteObjects(bucketName, getParentPrefix(object.key)), { state });
  }

  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        iconName="copy"
        disabled={isMissing}
        onClick={() => void copyText('S3 URI', buildS3Uri(bucketName, objectKey))}
      >
        Copy S3 URI
      </Button>
      <Button
        iconName="download"
        disabled={isMissing}
        href={isMissing ? undefined : downloadHref}
        download
      >
        Download
      </Button>
      <Button
        iconName="external"
        iconAlign="right"
        disabled={isMissing}
        href={isMissing ? undefined : openHref}
        target="_blank"
      >
        Open
      </Button>
      <ButtonDropdown
        disabled={isMissing}
        items={[
          { id: 'download', text: 'Download', href: downloadHref, download: true },
          {
            id: 'open',
            text: 'Open',
            href: openHref,
            external: true,
            externalIconAriaLabel: '(opens in a new tab)',
          },
          { id: DELETE_ID, text: 'Delete' },
        ]}
        onItemClick={({ detail }) => {
          // Download and Open are links, so the browser handles them without a handler.
          if (detail.id === DELETE_ID) {
            openDeletePage();
          }
        }}
      >
        Object actions
      </ButtonDropdown>
    </SpaceBetween>
  );
}

interface ObjectErrorProps {
  bucketName: string;
  objectKey: string;
  error: ApiError;
  onRetry: () => void;
}

function ObjectError({ bucketName, objectKey, error, onRetry }: ObjectErrorProps) {
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Object not found"
        message={`The object "${objectKey}" does not exist in the bucket "${bucketName}".`}
        backHref={s3Paths.folder(bucketName, getParentPrefix(objectKey))}
        backText="View the folder"
      />
    );
  }
  return <ResourceErrorAlert error={error} resourceLabel="object" onRetry={onRetry} />;
}

export function ObjectPage() {
  const { bucketName, prefix: objectKey } = useBucketLocation();
  const { data: object, error, isPending, refetch } = useObject(bucketName, objectKey);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="objects" />}
          actions={<ObjectActions bucketName={bucketName} objectKey={objectKey} object={object} />}
        >
          {getObjectName(objectKey)}
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {(bucket) => (
          <SpaceBetween size="l">
            {isPending && <LoadingState text="Loading object" />}
            {error && (
              <ObjectError
                bucketName={bucket.name}
                objectKey={objectKey}
                error={error}
                onRetry={() => void refetch()}
              />
            )}
            {object && !error && (
              <>
                <ObjectOverviewSection
                  bucketName={bucket.name}
                  region={bucket.region || DEFAULT_REGION}
                  object={object}
                />
                <StorageClassSection object={object} />
                <ObjectEncryptionSection object={object} />
                <ObjectMetadataSection object={object} />
              </>
            )}
          </SpaceBetween>
        )}
      </BucketGuard>
    </ContentLayout>
  );
}
