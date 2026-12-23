import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable, type ResourceTableProps } from '../../../components/ResourceTable';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { ResourcePaths } from '../vpc-paths';
import { type ResourceAction, ResourceActions } from './ResourceActions';

interface VpcResourceListProps<Item extends { tags: readonly Ec2Tag[] }> extends Pick<
  ResourceTableProps<Item>,
  'query' | 'columnDefinitions' | 'description' | 'filters' | 'variant' | 'inlineEdit'
> {
  /** The plural name, for example "Peering connections". */
  title: string;
  /** In running text, for example "peering connection". */
  resourceType: string;
  paths: ResourcePaths;
  getId: (item: Item) => string;
  /** What the search looks through besides the ID and the tags; missing values are skipped. */
  getTexts: (item: Item) => ReadonlyArray<string | null>;
  actions: ReadonlyArray<ResourceAction<Item>>;
  /** Left out for a resource the console creates elsewhere. */
  canCreate?: boolean;
}

/** The list page of an area: one row at a time, its Actions menu and "Create <resource>". */
export function VpcResourceList<Item extends { tags: readonly Ec2Tag[] }>({
  title,
  resourceType,
  paths,
  getId,
  getTexts,
  actions,
  canCreate = true,
  ...tableProps
}: VpcResourceListProps<Item>) {
  const navigate = useNavigate();
  const openCreate = () => navigate(paths.create());
  const createLabel = `Create ${resourceType}`;
  return (
    <ResourceTable
      {...tableProps}
      title={title}
      info={<InfoLink topic={title} />}
      getKey={getId}
      getName={getId}
      getSearchTexts={(item) =>
        [getId(item), ...getTexts(item), ...item.tags.map(({ key, value }) => `${key}: ${value}`)]
          // A missing value has no text to search
          .filter((text) => text !== null)
      }
      emptyTitle={`No ${resourceType}s`}
      emptyDescription={`You don't have any ${resourceType}s in this Region.`}
      emptyAction={canCreate && <Button onClick={openCreate}>{createLabel}</Button>}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <ResourceActions resource={selected} actions={actions} />
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
              {createLabel}
            </Button>
          )}
        </SpaceBetween>
      )}
    />
  );
}
