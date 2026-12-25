import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useState, type ReactNode } from 'react';

import { freshData } from '../../../api/fresh-data';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { BucketGuard } from '../components/BucketGuard';
import { ObjectErrorState } from '../components/ObjectErrorState';
import { buildS3Uri } from '../s3-format';
import { useObject } from '../s3-queries';
import type { ObjectDetail, ObjectRef } from '../s3-types';
import { useObjectLocation } from '../use-bucket-location';

interface ObjectSettingPageProps {
  title: string;
  /** The form, mounted once the object is loaded so it can start from its values. */
  children: (
    bucketName: string,
    object: ObjectRef,
    /** The object as the page was opened with it. */
    detail: ObjectDetail,
    /** Reads the object again, for a save that was refused; undefined when that failed. */
    reload: () => Promise<ObjectDetail | undefined>,
  ) => ReactNode;
}

function LoadedObject({ children }: Pick<ObjectSettingPageProps, 'children'>) {
  const { bucketName, object } = useObjectLocation();
  const query = useObject(bucketName, object);
  const { error, refetch } = query;
  const [opened, setOpened] = useState<ObjectDetail>();
  const current = freshData(query);
  // Kept from here on: a later read, or one that fails, must not change or close an open form
  if (!opened && current) setOpened(current);

  async function reload(): Promise<ObjectDetail | undefined> {
    const { data, isError } = await refetch();
    return isError ? undefined : data;
  }

  if (opened) return <>{children(bucketName, object, opened, reload)}</>;
  if (error) {
    return (
      <ObjectErrorState
        bucketName={bucketName}
        object={object}
        error={error}
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading object" />;
}

/** A page that edits one setting of a single object. */
export function ObjectSettingPage({ title, children }: ObjectSettingPageProps) {
  const { bucketName, object } = useObjectLocation();
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={title} />}
          description={buildS3Uri(bucketName, object.key)}
        >
          {title}
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {() => <LoadedObject>{children}</LoadedObject>}
      </BucketGuard>
    </ContentLayout>
  );
}
