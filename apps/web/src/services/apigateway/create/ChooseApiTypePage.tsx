import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { apigatewayPaths } from '../apigateway-paths';

interface ApiTypeCard {
  title: string;
  description: string;
  worksWith: string;
  href: string;
  /** WebSocket APIs cannot be imported, as in the console. */
  importHref: string | null;
}

const API_TYPE_CARDS: ApiTypeCard[] = [
  {
    title: 'HTTP API',
    description:
      'Build low-latency and cost-effective REST APIs with built-in features such as OIDC and OAuth2, and native CORS support.',
    worksWith: 'Lambda, HTTP backends',
    href: apigatewayPaths.createHttpApi,
    importHref: apigatewayPaths.importHttpApi,
  },
  {
    title: 'WebSocket API',
    description:
      'Build a WebSocket API using persistent connections for real-time use cases such as chat applications or dashboards.',
    worksWith: 'Lambda, HTTP, AWS Services',
    href: apigatewayPaths.createWebSocketApi,
    importHref: null,
  },
  {
    title: 'REST API',
    description:
      'Develop a REST API where you gain complete control over the request and response along with API management capabilities.',
    worksWith: 'Lambda, HTTP, AWS Services',
    href: apigatewayPaths.createRestApi,
    importHref: `${apigatewayPaths.createRestApi}?type=import`,
  },
];

export function ChooseApiTypePage() {
  const navigate = useNavigate();

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Choose an API type" />}>
          Choose an API type
        </Header>
      }
    >
      <SpaceBetween size="l">
        {API_TYPE_CARDS.map((card) => (
          <Container
            key={card.title}
            header={
              <Header variant="h2" headingTagOverride="h3">
                {card.title}
              </Header>
            }
          >
            {/* The console keeps the button inside the card body, without a footer divider */}
            <SpaceBetween size="m">
              <Box variant="p">{card.description}</Box>
              <div>
                <Box color="text-body-secondary">Works with the following:</Box>
                <Box>{card.worksWith}</Box>
              </div>
              <Box textAlign="right">
                <SpaceBetween direction="horizontal" size="xs">
                  {card.importHref && (
                    <Button
                      ariaLabel={`Import ${card.title}`}
                      onClick={() => card.importHref && navigate(card.importHref)}
                    >
                      Import
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    ariaLabel={`Build ${card.title}`}
                    onClick={() => navigate(card.href)}
                  >
                    Build
                  </Button>
                </SpaceBetween>
              </Box>
            </SpaceBetween>
          </Container>
        ))}
      </SpaceBetween>
    </ContentLayout>
  );
}
