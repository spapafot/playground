import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { Bucket } from '../../../api/types';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { useCopyText } from '../../../components/use-copy-text';
import { BucketGuard } from '../components/BucketGuard';
import { ObjectErrorState } from '../components/ObjectErrorState';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import { unreadableObjectReason } from '../object-actions/object-action-items';
import { ObjectActionsMenu } from '../object-actions/ObjectActionsMenu';
import { buildDownloadUrl } from '../s3-api';
import { buildS3Uri, getObjectName, getParentPrefix, toFileRow } from '../s3-format';
import {
  DEFAULT_OBJECT_TAB,
  OBJECT_TAB_IDS,
  type ObjectTabId,
  s3Paths,
  TAB_PARAM,
} from '../s3-paths';
import { useObject } from '../s3-queries';
import type { ObjectDetail, ObjectRef } from '../s3-types';
import { useObjectLocation } from '../use-bucket-location';
import { ObjectPermissionsTab } from './ObjectPermissionsTab';
import { ObjectPropertiesTab } from './ObjectPropertiesTab';
import { ObjectVersionsTab } from './ObjectVersionsTab';

function isObjectTabId(value: string | null): value is ObjectTabId {
  return OBJECT_TAB_IDS.some((tabId) => tabId === value);
}

interface ObjectActionsProps {
  bucketName: string;
  objectRef: ObjectRef;
  /** Undefined until the object is loaded; the actions stay disabled meanwhile. */
  object: ObjectDetail | undefined;
}

function ObjectActions({ bucketName, objectRef, object }: ObjectActionsProps) {
  const copyText = useCopyText();
  const isMissing = object === undefined;
  const row = object && toFileRow(object, objectRef.versionId);
  const unreadableReason = unreadableObjectReason(row);
  const isUnreadable = isMissing || unreadableReason !== undefined;
  const downloadHref = buildDownloadUrl(bucketName, objectRef, 'attachment');
  const openHref = buildDownloadUrl(bucketName, objectRef, 'inline');

  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        iconName="copy"
        disabled={isMissing}
        onClick={() => void copyText('S3 URI', buildS3Uri(bucketName, objectRef.key))}
      >
        Copy S3 URI
      </Button>
      <Button
        iconName="download"
        disabled={isUnreadable}
        disabledReason={unreadableReason}
        href={isUnreadable ? undefined : downloadHref}
        download
      >
        Download
      </Button>
      <Button
        iconName="external"
        iconAlign="right"
        disabled={isUnreadable}
        disabledReason={unreadableReason}
        href={isUnreadable ? undefined : openHref}
        target="_blank"
      >
        Open
      </Button>
      <ObjectActionsMenu
        bucketName={bucketName}
        prefix={getParentPrefix(objectRef.key)}
        rows={row ? [row] : []}
        label="Object actions"
        returnPath={s3Paths.object(bucketName, objectRef)}
        disabled={isMissing}
      />
    </SpaceBetween>
  );
}

interface ObjectTabsProps {
  bucket: Bucket;
  objectRef: ObjectRef;
  object: ObjectDetail;
}

function ObjectTabs({ bucket, objectRef, object }: ObjectTabsProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_PARAM);
  // Directory buckets keep no versions and have no ACLs: S3 refuses to list or read them
  const tabIds: readonly ObjectTabId[] = isDirectoryBucketName(bucket.name)
    ? [DEFAULT_OBJECT_TAB]
    : OBJECT_TAB_IDS;
  const activeTabId =
    isObjectTabId(requestedTab) && tabIds.includes(requestedTab)
      ? requestedTab
      : DEFAULT_OBJECT_TAB;
  const tabs: (TabsProps.Tab & { id: ObjectTabId })[] = [
    {
      id: 'properties',
      label: 'Properties',
      content: <ObjectPropertiesTab bucket={bucket} objectRef={objectRef} object={object} />,
    },
    {
      id: 'permissions',
      label: 'Permissions',
      content: <ObjectPermissionsTab bucketName={bucket.name} objectRef={objectRef} />,
    },
    {
      id: 'versions',
      label: 'Versions',
      content: <ObjectVersionsTab bucketName={bucket.name} objectKey={objectRef.key} />,
    },
  ];
  return (
    <Tabs
      ariaLabel="Object sections"
      activeTabId={activeTabId}
      onChange={({ detail }) =>
        navigate(s3Paths.object(bucket.name, objectRef, detail.activeTabId as ObjectTabId))
      }
      tabs={tabs.filter((tab) => tabIds.includes(tab.id))}
    />
  );
}

export function ObjectPage() {
  const { bucketName, object: objectRef } = useObjectLocation();
  const { data: object, error, isPending, refetch } = useObject(bucketName, objectRef);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="objects" />}
          description={objectRef.versionId && `Version ID: ${objectRef.versionId}`}
          actions={<ObjectActions bucketName={bucketName} objectRef={objectRef} object={object} />}
        >
          {getObjectName(objectRef.key)}
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {(bucket) => (
          <>
            {isPending && <LoadingState text="Loading object" />}
            {error && (
              <ObjectErrorState
                bucketName={bucket.name}
                object={objectRef}
                error={error}
                onRetry={() => void refetch()}
              />
            )}
            {object && !error && (
              <ObjectTabs bucket={bucket} objectRef={objectRef} object={object} />
            )}
          </>
        )}
      </BucketGuard>
    </ContentLayout>
  );
}
