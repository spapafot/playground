import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { formatDateTime } from '../../../utils/format';
import { ManagedTags } from '../components/ManagedTags';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { validateScheduleGroupTags } from '../eventbridge-tags';
import { DEFAULT_GROUP_REASON } from './ScheduleGroupsPage';
import {
  useDeleteScheduleGroup,
  useScheduleGroup,
  useSetScheduleGroupTags,
} from './scheduler-queries';
import { SchedulesTable } from './SchedulesTable';

const DETAIL_COLUMNS = 3;

/** Built without a capture. */
export function ScheduleGroupPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const query = useScheduleGroup(name);
  const deletion = useDeleteScheduleGroup();
  const savingTags = useSetScheduleGroupTags(name);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <>
      <ResourcePage
        resourceType="schedule group"
        name={name}
        query={query}
        backHref={eventbridgePaths.scheduleGroups}
        backText="Schedule groups"
        renderActions={(group) => (
          <Button
            disabled={group.isDefault}
            disabledReason={DEFAULT_GROUP_REASON}
            onClick={() => setIsDeleteOpen(true)}
          >
            Delete
          </Button>
        )}
      >
        {(group) => (
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Schedule group detail</Header>}>
              <KeyValuePairs
                columns={DETAIL_COLUMNS}
                items={[
                  {
                    label: 'Schedule group ARN',
                    value: <CopyableValue label="Schedule group ARN" value={group.arn} />,
                  },
                  { label: 'Created', value: formatDateTime(group.createdAt) },
                  { label: 'Last modified', value: formatDateTime(group.modifiedAt) },
                ]}
              />
            </Container>
            <Tabs
              ariaLabel="Schedule group"
              tabs={[
                {
                  id: 'schedules',
                  label: 'Schedules',
                  content: <SchedulesTable groupName={name} />,
                },
                {
                  id: 'tags',
                  label: 'Tags',
                  content: (
                    <ManagedTags
                      resourceLabel={`schedule group ${name}`}
                      tags={group.tags}
                      saving={savingTags}
                      validate={validateScheduleGroupTags}
                    />
                  ),
                },
              ]}
            />
          </SpaceBetween>
        )}
      </ResourcePage>
      {isDeleteOpen && (
        <DeleteResourceModal
          resourceType="schedule group"
          name={name}
          deletion={deletion}
          variables={name}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(eventbridgePaths.scheduleGroups)}
        >
          Every schedule in the group is deleted with it.
        </DeleteResourceModal>
      )}
    </>
  );
}
