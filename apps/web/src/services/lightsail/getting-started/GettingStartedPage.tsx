import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useFollowLink } from '../../../components/RouterLink';
import { lightsailPaths } from '../lightsail-paths';

/**
 * Getting started, as captured: the welcome header (its first sentence; the two external links
 * are left out) and the "Begin your Lightsail journey" section. The free credits, domain
 * registration and web address sections are left out.
 */
export function GettingStartedPage() {
  const followLink = useFollowLink();
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Lightsail makes it easy to create and manage cloud resources like virtual private servers, containers, databases, and more, with simple, predictable monthly pricing."
        >
          Welcome to Amazon Lightsail
        </Header>
      }
    >
      <Container>
        <SpaceBetween size="m">
          <Header
            variant="h3"
            actions={
              <Button variant="primary" href={lightsailPaths.createInstance} onFollow={followLink}>
                Create an instance
              </Button>
            }
          >
            Begin your Lightsail journey
          </Header>
          <Box variant="p">
            Get started by creating your first Lightsail instance. A Lightsail instance is a virtual
            private server (VPS) with pre-installed software, compute, storage, and networking
            bundled into one plan. Use it to host websites (e.g. WordPress), run web applications
            (e.g. Node.js), or set up development environments.
          </Box>
        </SpaceBetween>
      </Container>
    </ContentLayout>
  );
}
