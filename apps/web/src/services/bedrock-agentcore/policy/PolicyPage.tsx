import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { HowItWorks } from '../tools/components/HowItWorks';
import { AssociateGatewayModal } from './AssociateGatewayModal';
import { CreatePolicyEngineModal } from './CreatePolicyEngineModal';
import { PolicyEnginesTable } from './PolicyEnginesTable';
import { PolicyLimitation } from './PolicyLimitation';

/** The console's third step, "Assess policy enforcement decisions", is Observability: left out. */
export function PolicyPage() {
  const [dialog, setDialog] = useState<'create' | 'associate' | null>(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Policy" />}
          description="Policy provides real-time control over agent behavior and tool access through AgentCore Gateway. Define access to enforce attribute-based authorization and guardrail policies to evaluate inputs for risks like prompt injection."
        >
          Policy
        </Header>
      }
    >
      <SpaceBetween size="l">
        <PolicyLimitation />
        <HowItWorks
          steps={[
            {
              title: 'Create Policy engine',
              description:
                'A Policy engine is a collection of tool policies and guardrail policies. When associated with a Gateway, it intercepts all agent requests and determines whether to allow or deny each action based on the defined policies.',
              action: <Button onClick={() => setDialog('create')}>Create policy engine</Button>,
            },
            {
              title: 'Associate and enforce Policy engine to a Gateway',
              description:
                'Associate the Policy engine to a Gateway (one engine per Gateway) and choose an enforcement mode: log only mode to evaluate and trace decisions without enforcement, or enforcement mode to allow or deny AI agent and tool calls based on policy decisions.',
              action: <Button onClick={() => setDialog('associate')}>Associate Gateway</Button>,
            },
          ]}
        />
        <PolicyEnginesTable onCreate={() => setDialog('create')} />
      </SpaceBetween>
      {dialog === 'create' && <CreatePolicyEngineModal onDismiss={() => setDialog(null)} />}
      {dialog === 'associate' && <AssociateGatewayModal onDismiss={() => setDialog(null)} />}
    </ContentLayout>
  );
}
