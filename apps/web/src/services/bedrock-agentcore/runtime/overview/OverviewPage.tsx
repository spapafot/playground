import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../../components/RouterLink';
import { agentCorePaths } from '../../agentcore-paths';
import { runtimePaths } from '../runtime-paths';

interface OverviewCard {
  title: string;
  description: string;
  link: { text: string; href: string };
}

/**
 * The console's cards that lead to a Playground page. Left out (see
 * docs/screens/agentcore-runtime.md): "Observe your agents" (Observability is not built) and
 * "Explore all capabilities" (an external documentation link).
 */
const CARDS: OverviewCard[] = [
  {
    title: 'Build an agent',
    // The console's text without the harness, which Playground leaves out
    description: 'Deploy your own code to the runtime.',
    link: { text: 'Create agent', href: runtimePaths.deployAgent },
  },
  {
    title: 'Evaluate your agents',
    // The console's text without custom evaluators: only the built-in ones work
    description:
      'Measure quality with built-in evaluators, from correctness to tool-calling accuracy.',
    link: { text: 'Set up evaluator', href: agentCorePaths.evaluations },
  },
];

// The console lays out its four cards two to a row
const CARD_COLUMNS = { colspan: { default: 12, xs: 6 } };

/** The service home; the console shows no page title above the welcome header. */
export function OverviewPage() {
  return (
    <ContentLayout>
      <SpaceBetween size="l">
        <div>
          <Header variant="h2">Welcome to AgentCore</Header>
          <Box variant="p" color="text-body-secondary">
            Amazon Bedrock AgentCore is a modular set of capabilities to build, deploy and operate
            production-grade agents securely and scalably using any framework and model.
          </Box>
        </div>
        <Grid gridDefinition={CARDS.map(() => CARD_COLUMNS)}>
          {CARDS.map((card) => (
            <Container key={card.title} fitHeight>
              <SpaceBetween size="s">
                <Header variant="h3">{card.title}</Header>
                <Box color="text-body-secondary">{card.description}</Box>
                <RouterLink href={card.link.href}>{card.link.text}</RouterLink>
              </SpaceBetween>
            </Container>
          ))}
        </Grid>
      </SpaceBetween>
    </ContentLayout>
  );
}
