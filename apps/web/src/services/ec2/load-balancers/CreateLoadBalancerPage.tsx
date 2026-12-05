import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ec2Paths } from '../ec2-paths';

interface LoadBalancerTypeCard {
  title: string;
  description: string;
  href: string;
}

const CARDS: readonly LoadBalancerTypeCard[] = [
  {
    title: 'Application Load Balancer',
    description:
      'Choose an Application Load Balancer when you need a flexible feature set for your applications with HTTP and HTTPS traffic. Operating at the request level, Application Load Balancers provide advanced routing and visibility features targeted at application architectures, including microservices and containers.',
    href: ec2Paths.createApplicationLoadBalancer,
  },
  {
    title: 'Network Load Balancer',
    description:
      'Choose a Network Load Balancer when you need ultra-high performance, TLS offloading at scale, centralized certificate deployment, support for UDP, and static IP addresses for your applications. Operating at the connection level, Network Load Balancers are capable of handling millions of requests per second securely while maintaining ultra-low latencies.',
    href: ec2Paths.createNetworkLoadBalancer,
  },
  {
    title: 'Gateway Load Balancer',
    description:
      'Choose a Gateway Load Balancer when you need to deploy and manage a fleet of third-party virtual appliances that support GENEVE. These appliances enable you to improve security, compliance, and policy controls.',
    href: ec2Paths.createGatewayLoadBalancer,
  },
];

const CLASSIC_CARD: LoadBalancerTypeCard = {
  title: 'Classic Load Balancer',
  description:
    'Classic Load Balancers are the previous generation of load balancers from ELB. We recommend that you migrate to a current generation load balancer.',
  href: ec2Paths.createClassicLoadBalancer,
};

function TypeCard({ card }: { card: LoadBalancerTypeCard }) {
  const navigate = useNavigate();
  return (
    <SpaceBetween size="s">
      <Header variant="h3" info={<InfoLink topic={card.title} />}>
        {card.title}
      </Header>
      <Box variant="p">{card.description}</Box>
      <Button ariaLabel={`Create ${card.title}`} onClick={() => navigate(card.href)}>
        Create
      </Button>
    </SpaceBetween>
  );
}

/** "Compare and select load balancer type": the three current types and the Classic one. */
export function CreateLoadBalancerPage() {
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A complete feature-by-feature comparison along with detailed highlights is also available."
        >
          Compare and select load balancer type
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Load balancer types</Header>}>
          <ColumnLayout columns={CARDS.length} variant="text-grid">
            {CARDS.map((card) => (
              <TypeCard key={card.title} card={card} />
            ))}
          </ColumnLayout>
        </Container>
        <ExpandableSection
          variant="container"
          headerText="Classic Load Balancer - previous generation"
        >
          <TypeCard card={CLASSIC_CARD} />
        </ExpandableSection>
      </SpaceBetween>
    </ContentLayout>
  );
}
