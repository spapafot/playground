import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { InfoLink } from '../../../components/InfoLink';
import type { Section } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { BucketGuard } from './BucketGuard';
import { QueryGate } from './QueryGate';
import { SettingsSection } from './SettingsSection';

export interface OpenedSetting<Settings, Value> {
  /** The other settings of the same request. */
  settings: Settings;
  /** Reads the setting again, for a save that was refused; undefined when that failed. */
  reload: () => Promise<Value | undefined>;
}

interface EditSettingPageProps<Settings, Value> {
  title: string;
  infoTopic: string;
  description?: ReactNode;
  query: UseQueryResult<Settings, ApiError>;
  resourceLabel: string;
  selectSection: (settings: Settings) => Section<Value>;
  /**
   * The form, mounted once the current value is known so it can start from it. The value stays
   * the one that the page was opened with.
   */
  children: (value: Value, opened: OpenedSetting<Settings, Value>) => ReactNode;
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
  const [opened, setOpened] = useState<{ settings: Settings; value: Value }>();
  const settings = freshData(query);
  // Kept from here on: a later read, or one that fails, must not change or close an open form
  if (!opened && settings !== undefined) {
    const section = selectSection(settings);
    if (section.status === 'ok') setOpened({ settings, value: section.value });
  }

  async function reload(): Promise<Value | undefined> {
    const { data, isError } = await query.refetch();
    if (isError || data === undefined) return undefined;
    const section = selectSection(data);
    return section.status === 'ok' ? section.value : undefined;
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={infoTopic} />} description={description}>
          {title}
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {() =>
          opened ? (
            children(opened.value, { settings: opened.settings, reload })
          ) : (
            <QueryGate query={query} resourceLabel={resourceLabel} isFresh>
              {(current) => (
                <SettingsSection section={selectSection(current)}>{() => null}</SettingsSection>
              )}
            </QueryGate>
          )
        }
      </BucketGuard>
    </ContentLayout>
  );
}
