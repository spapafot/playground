import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { NotFoundState } from '../../../components/NotFoundState';
import { type BucketTabId, s3Paths } from '../s3-paths';
import type { Section } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { EditSettingPage } from './EditSettingPage';

interface LoadedConfigurationProps<Item> {
  items: Item[];
  itemLabel: string;
  getName: (item: Item) => string;
  tabId: BucketTabId;
  /** The form; item is undefined on the create page. */
  children: (item: Item | undefined, existing: Item[]) => ReactNode;
}

interface EditConfigurationPageProps<Settings, Item> extends Omit<
  LoadedConfigurationProps<Item>,
  'items'
> {
  /** In lower case, for example "event notification". */
  itemLabel: string;
  infoTopic: string;
  description?: ReactNode;
  query: UseQueryResult<Settings, ApiError>;
  resourceLabel: string;
  selectSection: (settings: Settings) => Section<Item[]>;
}

function LoadedConfiguration<Item>({
  items,
  itemLabel,
  getName,
  tabId,
  children,
}: LoadedConfigurationProps<Item>) {
  const { bucketName } = useBucketLocation();
  const { name } = useParams();
  // Kept from the first load: a save refreshes the list before it leaves the page, and the form
  // would then find its own new name taken or its old name gone
  const [loadedItems] = useState(items);
  const item = loadedItems.find((candidate) => getName(candidate) === name);
  if (name !== undefined && !item) {
    return (
      <NotFoundState
        title={`${itemLabel.charAt(0).toUpperCase()}${itemLabel.slice(1)} not found`}
        message={`The bucket has no ${itemLabel} named "${name}".`}
        backText="Back to the bucket"
        backHref={s3Paths.bucketTab(bucketName, tabId)}
      />
    );
  }
  return <>{children(item, loadedItems)}</>;
}

/**
 * The create and the edit page of one kind of named configuration on a bucket. The route's
 * ":name" decides which of the two it is.
 */
export function EditConfigurationPage<Settings, Item>({
  itemLabel,
  getName,
  tabId,
  children,
  ...page
}: EditConfigurationPageProps<Settings, Item>) {
  const { name } = useParams();
  return (
    <EditSettingPage {...page} title={`${name === undefined ? 'Create' : 'Edit'} ${itemLabel}`}>
      {(items) => (
        <LoadedConfiguration items={items} itemLabel={itemLabel} getName={getName} tabId={tabId}>
          {children}
        </LoadedConfiguration>
      )}
    </EditSettingPage>
  );
}
