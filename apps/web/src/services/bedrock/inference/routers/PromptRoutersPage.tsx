import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { HowItWorks } from '../../components/HowItWorks';
import { readTab } from '../../bedrock-paths';
import { inferencePaths, ROUTER_TAB_IDS, type RouterTabId } from '../inference-paths';
import { ConfiguredRoutersTable, DefaultRoutersCards } from './RouterLists';

/** The console's two tabs; the tab is kept in ?tab= so it can be linked. */
export function PromptRoutersPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = readTab(searchParams, ROUTER_TAB_IDS);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Prompt Routers" />}
          description="Route requests between foundational models from the same family, optimizing for response quality and cost."
        >
          Prompt Routers
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowItWorks
          steps={[
            {
              title: 'Experiment with default routers',
              description:
                'Choose from prompt routers that route requests between Claude Sonnet 3.5 and Claude Haiku, or between Llama 3.1 7B and Llama 3.1 80B.',
            },
            {
              title: 'Configure prompt router',
              description:
                'Set up the router to route requests between specific models, ensuring full control over models used in your applications.',
              action: (
                <Button onClick={() => navigate(inferencePaths.createRouter)}>
                  Configure router
                </Button>
              ),
            },
            {
              title: 'Use for production',
              description:
                'Save time on testing and complex orchestration workflows. Use Invoke and Converse API operations to incorporate routers into generative AI applications.',
            },
          ]}
        />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(inferencePaths.routers(detail.activeTabId as RouterTabId), { replace: true })
          }
          tabs={[
            { id: 'configured', label: 'Configured', content: <ConfiguredRoutersTable /> },
            { id: 'default', label: 'Default', content: <DefaultRoutersCards /> },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
