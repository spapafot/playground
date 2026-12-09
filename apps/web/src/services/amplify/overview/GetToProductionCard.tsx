import { Accordion, Badge, Button, Card, Flex, Heading, Text } from '@aws-amplify/ui-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import { HEADING_FONT_SIZE, Icon } from '../ui';

export interface GetToProductionCardProps {
  appId: string;
  hasDomain: boolean;
  hasFirewall: boolean;
  hasSeveralBranches: boolean;
  onConnectBranch: () => void;
}

const PROD_READY_ITEM = 'get-to-production';

interface ProductionStep {
  title: string;
  text: string;
  isComplete: boolean;
  action: ReactNode;
}

/** "Get to production" on the overview (capture 10): three steps, each done or still to do. */
export function GetToProductionCard({
  appId,
  hasDomain,
  hasFirewall,
  hasSeveralBranches,
  onConnectBranch,
}: GetToProductionCardProps) {
  const steps: ProductionStep[] = [
    {
      title: 'Add a custom domain',
      text: 'Use your own custom domain with free HTTPS to provide a secure, friendly URL for your app.',
      isComplete: hasDomain,
      action: (
        <Link
          className="amplify-button playground-amplify-link-button"
          to={amplifyPaths.domains(appId)}
        >
          Add custom domain
        </Link>
      ),
    },
    {
      title: 'Enable firewall protections',
      text: 'Web traffic restrictions for Amplify Hosting are offered by AWS Web Application Firewall (WAF).',
      isComplete: hasFirewall,
      action: (
        <Link
          className="amplify-button playground-amplify-link-button"
          to={amplifyPaths.firewall(appId)}
        >
          Enable firewall
        </Link>
      ),
    },
    {
      title: 'Connect new branches',
      text: 'Connect another branch from your Git repository to set up multiple environments.',
      isComplete: hasSeveralBranches,
      action: <Button onClick={onConnectBranch}>Connect a new branch</Button>,
    },
  ];
  const completeCount = steps.filter((step) => step.isComplete).length;

  return (
    <Card variation="outlined">
      <Accordion.Container className="pg-amp-expander" defaultValue={[PROD_READY_ITEM]}>
        <Accordion.Item value={PROD_READY_ITEM}>
          <Accordion.Trigger>
            <span className="pg-amp-expander-caret">
              <Icon name="caret-down" size={20} />
            </span>
            <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
              Get to production
            </Heading>
            <Badge size="small" className="pg-amp-prod-ready__badge">
              {completeCount} of {steps.length} steps complete
            </Badge>
          </Accordion.Trigger>
          <Accordion.Content>
            <ol className="pg-amp-prod-ready">
              {steps.map((step, index) => (
                <li key={step.title} className="pg-amp-prod-ready__step">
                  {step.isComplete ? (
                    <span className="amplify-prod-ready__icon pg-amp-prod-ready__done">
                      <Icon name="check" size={18} label="Complete" />
                    </span>
                  ) : (
                    <span className="amplify-prod-ready__icon amplify-prod-ready__stepNumberIcon">
                      {index + 1}
                    </span>
                  )}
                  <Flex direction="column" gap="medium" alignItems="flex-start">
                    <Text className="amplify-prod-ready__heading">{step.title}</Text>
                    <Text className="amplify-card-field__label">{step.text}</Text>
                    {step.action}
                  </Flex>
                </li>
              ))}
            </ol>
          </Accordion.Content>
        </Accordion.Item>
      </Accordion.Container>
    </Card>
  );
}
