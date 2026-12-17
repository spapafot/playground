import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import { usePlatformApplications } from '../mobile-push/mobile-push-queries';
import { snsPaths } from '../sns-paths';
import { useSubscriptions, useTopics } from '../sns-queries';

const RESOURCE_COLUMNS = 3;
const OVERVIEW_COLUMNS = 2;

interface ResourceCountProps {
  label: string;
  href: string;
  /** Undefined while the list is loading or when it failed to load. */
  count: number | undefined;
}

function ResourceCount({ label, href, count }: ResourceCountProps) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <RouterLink href={href} fontSize="display-l" ariaLabel={`${label}: ${count ?? 'loading'}`}>
        {count ?? EMPTY_VALUE}
      </RouterLink>
    </div>
  );
}

/** Built without a capture. */
export function SnsDashboardPage() {
  const topics = useTopics();
  const applications = usePlatformApplications();
  const subscriptions = useSubscriptions();

  return (
    <ContentLayout header={<Header variant="h1">Dashboard</Header>}>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Resources for {DEFAULT_REGION}</Header>}>
          <ColumnLayout columns={RESOURCE_COLUMNS} variant="text-grid">
            <ResourceCount label="Topics" href={snsPaths.topics} count={topics.data?.length} />
            <ResourceCount
              label="Platform applications"
              href={snsPaths.platformApplications}
              count={applications.data?.length}
            />
            <ResourceCount
              label="Subscriptions"
              href={snsPaths.subscriptions}
              count={subscriptions.data?.length}
            />
          </ColumnLayout>
        </Container>
        <Container header={<Header variant="h2">Overview of Amazon SNS</Header>}>
          <ColumnLayout columns={OVERVIEW_COLUMNS} variant="text-grid">
            <div>
              <Box variant="h3">Application-to-application (A2A)</Box>
              <Box variant="p">
                A topic passes each message to every subscriber, such as an Amazon SQS queue, an AWS
                Lambda function or an HTTPS endpoint, so publishers and subscribers do not depend on
                each other.
              </Box>
            </div>
            <div>
              <Box variant="h3">Application-to-person (A2P)</Box>
              <Box variant="p">
                Amazon SNS also sends push notifications to mobile apps, text messages and emails.
                AWS Emulator stores these settings, but no message leaves it.
              </Box>
            </div>
          </ColumnLayout>
        </Container>
      </SpaceBetween>
    </ContentLayout>
  );
}
