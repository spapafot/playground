import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceCount } from '../../../components/ResourceCount';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { route53Paths } from '../route53-paths';
import { useHealthChecks, useHostedZones } from '../route53-queries';

const TITLE = 'Route 53 Dashboard';
const RESOURCE_LINKS = [
  {
    text: 'Documentation',
    href: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/Welcome.html',
  },
  {
    text: 'API reference',
    href: 'https://docs.aws.amazon.com/Route53/latest/APIReference/Welcome.html',
  },
  { text: 'FAQs', href: 'https://aws.amazon.com/route53/faqs/' },
];

export function Route53DashboardPage() {
  const hostedZones = useHostedZones();
  const healthChecks = useHealthChecks();

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={TITLE} />}>
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {hostedZones.error && (
          <ResourceErrorAlert
            error={hostedZones.error}
            resourceLabel="hosted zones"
            onRetry={() => void hostedZones.refetch()}
          />
        )}
        {healthChecks.error && (
          <ResourceErrorAlert
            error={healthChecks.error}
            resourceLabel="health checks"
            onRetry={() => void healthChecks.refetch()}
          />
        )}
        <Container>
          <ColumnLayout columns={2} variant="text-grid">
            <SpaceBetween size="xs">
              <Box variant="h2">DNS management</Box>
              <ResourceCount
                label="Hosted zones"
                href={route53Paths.hostedZones}
                count={hostedZones.data?.length}
              />
            </SpaceBetween>
            <SpaceBetween size="xs">
              <Box variant="h2">Availability monitoring</Box>
              <ResourceCount
                label="Health checks"
                href={route53Paths.healthChecks}
                count={healthChecks.data?.length}
              />
            </SpaceBetween>
          </ColumnLayout>
        </Container>
        <Container header={<Header variant="h2">More resources</Header>}>
          <SpaceBetween size="s">
            {RESOURCE_LINKS.map(({ text, href }) => (
              <Link key={href} href={href} external>
                {text}
              </Link>
            ))}
          </SpaceBetween>
        </Container>
      </SpaceBetween>
    </ContentLayout>
  );
}
