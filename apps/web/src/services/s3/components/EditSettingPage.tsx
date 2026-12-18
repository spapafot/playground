import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import type { Section } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { BucketGuard } from './BucketGuard';
import { QueryGate } from './QueryGate';
import { SettingsSection } from './SettingsSection';

interface EditSettingPageProps<Settings, Value> {
  title: string;
  infoTopic: string;
  description?: ReactNode;
  query: UseQueryResult<Settings, ApiError>;
  resourceLabel: string;
  selectSection: (settings: Settings) => Section<Value>;
  /** The form, mounted once the current value is known so it can start from it. */
  children: (value: Value, settings: Settings) => ReactNode;
}

/** An edit page of one bucket setting: the header, then the form for the loaded value. */
export function EditSettingPage<Settings, Value>({
  title,
  infoTopic,
  description,
  query,
  resourceLabel,
  selectSection,
  children,
}: EditSettingPageProps<Settings, Value>) {
  const { bucketName } = useBucketLocation();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={infoTopic} />} description={description}>
          {title}
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {() => (
          <QueryGate query={query} resourceLabel={resourceLabel}>
            {(settings) => (
              <SettingsSection section={selectSection(settings)}>
                {(value) => children(value, settings)}
              </SettingsSection>
            )}
          </QueryGate>
        )}
      </BucketGuard>
    </ContentLayout>
  );
}
