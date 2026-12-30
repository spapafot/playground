import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Icon from '@cloudscape-design/components/icon';
import List from '@cloudscape-design/components/list';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { usePanelNavigation } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import type { RuleHolderRef } from '../panels/rule-holder';
import { useManagedRuleGroups } from '../waf-queries';
import type { ManagedRuleGroup } from '../waf-types';
import { isPaidGroup, managedGroupTitle, sortManagedGroups } from './managed-group-texts';

interface GroupListProps {
  title: string;
  description?: string;
  groups: readonly ManagedRuleGroup[];
}

function GroupList({ title, description, groups }: GroupListProps) {
  const { hrefOf } = usePanelNavigation();
  return (
    <div>
      <Header variant="h2" description={description}>
        {title}
      </Header>
      <List
        ariaLabel={`${title} rule groups`}
        items={groups}
        renderItem={({ vendorName, name, capacity }) => ({
          id: name,
          content: (
            <RouterLink href={hrefOf('managed-group', `${vendorName}/${name}`)}>
              {managedGroupTitle(name)}
            </RouterLink>
          ),
          secondaryContent: (
            <Box color="text-body-secondary" fontSize="body-s">{`Capacity: ${capacity}`}</Box>
          ),
          actions: <Icon name="angle-right" />,
        })}
      />
    </div>
  );
}

/** The managed groups that the emulator offers. A click opens the form for one of them. */
export function ManagedGroupsPanel({ holder }: { holder: RuleHolderRef }) {
  const { open } = usePanelNavigation();
  const { data, error, isPending, refetch } = useManagedRuleGroups(holder.key.scope);
  const groups = sortManagedGroups(data ?? []);
  return (
    <PanelBody
      back={{ text: `Add new rule for ${holder.key.name}`, panel: 'add-rule' }}
      footer={
        <Button variant="link" onClick={() => open('rules')}>
          Cancel
        </Button>
      }
    >
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="AWS-managed rule groups"
          onRetry={() => void refetch()}
        />
      )}
      {isPending && (
        <StatusIndicator type="loading">Loading AWS-managed rule groups</StatusIndicator>
      )}
      {data && (
        <SpaceBetween size="l">
          <GroupList title="Free" groups={groups.filter(({ name }) => !isPaidGroup(name))} />
          <GroupList
            title="Paid"
            description="AWS charges extra for these. The emulator doesn't."
            groups={groups.filter(({ name }) => isPaidGroup(name))}
          />
        </SpaceBetween>
      )}
    </PanelBody>
  );
}
