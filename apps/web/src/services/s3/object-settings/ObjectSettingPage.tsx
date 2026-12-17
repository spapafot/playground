import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import type { ReactNode } from 'react';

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
  children: (bucketName: string, object: ObjectRef, detail: ObjectDetail) => ReactNode;
}

function LoadedObject({ children }: Pick<ObjectSettingPageProps, 'children'>) {
  const { bucketName, object } = useObjectLocation();
  const { data, error, isPending, refetch } = useObject(bucketName, object);
  if (isPending) return <LoadingState text="Loading object" />;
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
  return <>{children(bucketName, object, data)}</>;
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
