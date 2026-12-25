import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { OPERATOR_LABELS } from './group-filter-form';
import { storageLensGroupPaths } from './storage-lens-groups-paths';
import {
  useDeleteStorageLensGroup,
  useSetStorageLensGroupTags,
  useStorageLensGroup,
} from './storage-lens-groups-queries';
import type { FilterRange, GroupFilter, StorageLensGroup } from './storage-lens-groups-types';

/** The emulator's ranges are exclusive at both ends, like AWS's. */
export function formatRange({ min, max }: FilterRange, unit: string): string {
  if (min !== undefined && max !== undefined) {
    return `More than ${min} and less than ${max} ${unit}`;
  }
  return min !== undefined ? `More than ${min} ${unit}` : `Less than ${max} ${unit}`;
}

function filterItems(filter: GroupFilter): KeyValuePairsProps.Pair[] {
  const { prefixes, suffixes, tags, objectAge, objectSize } = filter;
  const items: KeyValuePairsProps.Pair[] = [];
  if (prefixes.length > 0) items.push({ label: 'Prefixes', value: prefixes.join(', ') });
  if (suffixes.length > 0) items.push({ label: 'Suffixes', value: suffixes.join(', ') });
  if (tags.length > 0) {
    items.push({
      label: 'Object tags',
      value: tags.map(({ key, value }) => `${key}=${value}`).join(', '),
    });
  }
  if (objectAge) items.push({ label: 'Object age', value: formatRange(objectAge, 'days') });
  if (objectSize) items.push({ label: 'Object size', value: formatRange(objectSize, 'bytes') });
  if (items.length > 1) {
    items.unshift({ label: 'Logical operator', value: OPERATOR_LABELS[filter.operator] });
  }
  return items;
}

function GroupSections({ group }: { group: StorageLensGroup }) {
  const setTags = useSetStorageLensGroupTags(group.name);
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        The emulator stores Storage Lens groups but records no storage metrics, so a group
        aggregates no data in the dashboards that it is attached to.
      </Alert>
      <Container header={<Header variant="h2">General</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Home Region', value: formatRegion(DEFAULT_REGION) },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Storage Lens group ARN" value={group.arn} />,
            },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Scope</Header>}>
        <KeyValuePairs columns={3} items={filterItems(group.filter)} />
      </Container>
      <ResourceTagsSection resourceType="Storage Lens group" tags={group.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

export function StorageLensGroupPage() {
  const { group: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useStorageLensGroup(name);
  const deleteGroup = useDeleteStorageLensGroup();
  const [isDeleting, setIsDeleting] = useState(false);

  function openDelete(): void {
    // Otherwise the dialog opens with the error of the last try
    deleteGroup.reset();
    setIsDeleting(true);
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            query.data && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={openDelete}>Delete</Button>
                <Button onClick={() => navigate(storageLensGroupPaths.edit(name))}>Edit</Button>
              </SpaceBetween>
            )
          }
        >
          {name}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="Storage Lens group"
        resourceName={name}
        query={query}
        listPath={storageLensGroupPaths.list}
        listText="View Storage Lens groups"
      >
        {(group) => <GroupSections group={group} />}
      </ResourceGuard>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="Storage Lens group"
          resourceName={name}
          mutation={deleteGroup}
          input={name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(storageLensGroupPaths.list)}
        >
          Dashboards that include or exclude this group keep its ARN but find no group.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
