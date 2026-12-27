import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { ConfigurationBundlesTable } from '../bundles/ConfigurationBundlesTable';
import { readTab } from '../../components/tab-param';
import { HowItWorks } from '../components/HowItWorks';
import { GATEWAY_TAB_IDS, type GatewayTabId, toolsPaths } from '../tools-paths';
import { GatewaysTable } from './GatewaysTable';

/**
 * The console's "toolsAndGateways" page: no page header, "How it works", then the Gateways and
 * Configuration bundles tabs (kept in ?tab=). The observability step and alert are left out.
 */
export function GatewaysPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = readTab(searchParams, GATEWAY_TAB_IDS);

  return (
    <ContentLayout>
      <SpaceBetween size="l">
        <HowItWorks
          steps={[
            {
              title: 'Create a gateway',
              description:
                'To use tools within your agents, create a gateway to manage MCP, Inference, Agent or Custom targets that point to your tools. You can configure inbound Auth for the gateway and outbound Auth for each target to securely manage access to downstream resources.',
              action: (
                <Button onClick={() => navigate(toolsPaths.createGateway)}>Create Gateway</Button>
              ),
            },
            {
              title: 'Create configuration bundles for your agentic application',
              description:
                'Use configuration bundles to customize configurations definitions. Associate configuration bundles to gateway to dynamically route to them as part of your agentic application.',
              action: (
                <Button onClick={() => navigate(toolsPaths.createBundle)}>
                  Create configuration bundle
                </Button>
              ),
            },
          ]}
        />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(toolsPaths.gateways(detail.activeTabId as GatewayTabId), { replace: true })
          }
          tabs={[
            { id: 'gateways', label: 'Gateways', content: <GatewaysTable /> },
            {
              id: 'configuration-bundles',
              label: 'Configuration bundles',
              content: <ConfigurationBundlesTable />,
            },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
