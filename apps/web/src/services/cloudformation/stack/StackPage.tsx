import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { type ReactNode, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import './stack-page.css';
import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNarrowScreen } from '../../../shell/use-narrow-screen';
import {
  cloudformationPaths,
  readStackTab,
  STACK_TAB_TITLES,
  type StackTabId,
  TAB_SEARCH_PARAM,
} from '../cloudformation-paths';
import { useStack } from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import { StackActions } from '../components/StackActions';
import { useStackListFilters } from '../stacks/stack-list';
import { ChangeSetsTab } from './ChangeSetsTab';
import { EventsTab } from './EventsTab';
import { OutputsTab } from './OutputsTab';
import { ParametersTab } from './ParametersTab';
import { ResourcesTab } from './ResourcesTab';
import { StackInfoTab } from './StackInfoTab';
import { StackListPanel } from './StackListPanel';
import { StackStateAlert } from './StackStateAlert';
import { TemplateTab } from './TemplateTab';

function renderTab(tab: StackTabId, stack: StackDetail): ReactNode {
  switch (tab) {
    case 'events':
      return <EventsTab stack={stack} />;
    case 'resources':
      return <ResourcesTab stack={stack} />;
    case 'outputs':
      return <OutputsTab stack={stack} />;
    case 'parameters':
      return <ParametersTab stack={stack} />;
    case 'template':
      return <TemplateTab stack={stack} />;
    case 'change-sets':
      return <ChangeSetsTab stack={stack} />;
    default:
      return <StackInfoTab stack={stack} />;
  }
}

interface StackDetailsProps {
  stackId: string;
  tab: StackTabId;
  /** The address of a stack with this tab and the filters of the list. */
  pathOf: (stackId: string) => string;
  onTabChange: (tab: StackTabId) => void;
  /** Opens the list of stacks again once the user has closed it. */
  listButton: ReactNode;
}

function StackDetails({ stackId, tab, pathOf, onTabChange, listButton }: StackDetailsProps) {
  const { data: stack, error, refetch } = useStack(stackId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Stack not found"
        message="No stack with this name or ID exists. A deleted stack is found only by its ID."
        backHref={cloudformationPaths.stacks}
        backText="View all stacks"
      />
    );
  }
  const errorAlert = error && (
    <ResourceErrorAlert error={error} resourceLabel="the stack" onRetry={() => void refetch()} />
  );
  if (!stack) return errorAlert ?? <LoadingState text="Loading stack" />;
  // A link with the name of a stack is lost once the stack is deleted
  if (stack.id !== stackId) return <Navigate to={pathOf(stack.id)} replace />;

  return (
    <SpaceBetween size="m">
      {errorAlert}
      <Header
        variant="h2"
        headingTagOverride="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            {listButton}
            <StackActions stack={stack} onStarted={() => onTabChange('events')} />
          </SpaceBetween>
        }
      >
        {stack.name}
      </Header>
      <StackStateAlert stack={stack} />
      <Tabs
        ariaLabel={`Stack ${stack.name}`}
        activeTabId={tab}
        onChange={({ detail }) => onTabChange(detail.activeTabId as StackTabId)}
        tabs={(Object.keys(STACK_TAB_TITLES) as StackTabId[]).map((id) => ({
          id,
          label: STACK_TAB_TITLES[id],
          content: id === tab ? renderTab(id, stack) : null,
        }))}
      />
    </SpaceBetween>
  );
}

export function StackPage() {
  const { stackId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const filters = useStackListFilters();
  const isNarrowScreen = useNarrowScreen();
  const [isListOpen, setIsListOpen] = useState(!isNarrowScreen);
  const tab = readStackTab(searchParams);
  const pathOf = (id: string) => filters.keepIn(cloudformationPaths.stack(id, tab));

  function changeTab(nextTab: StackTabId): void {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set(TAB_SEARCH_PARAM, nextTab);
      return next;
    });
  }

  return (
    <div
      className={`cloudformation-stack-layout${
        isListOpen ? '' : ' cloudformation-stack-layout--without-list'
      }`}
    >
      {isListOpen && (
        <StackListPanel
          filters={filters}
          activeStackId={stackId}
          onSelect={({ id }) => {
            if (id !== stackId) navigate(pathOf(id));
          }}
          onClose={() => setIsListOpen(false)}
        />
      )}
      <StackDetails
        key={stackId}
        stackId={stackId}
        tab={tab}
        pathOf={pathOf}
        onTabChange={changeTab}
        listButton={
          isListOpen ? null : (
            <Button iconName="menu" onClick={() => setIsListOpen(true)}>
              Show stacks
            </Button>
          )
        }
      />
    </div>
  );
}
