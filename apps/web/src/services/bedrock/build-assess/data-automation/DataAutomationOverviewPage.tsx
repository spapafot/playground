import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { useFollowLink } from '../../../../components/RouterLink';
import { buildAssessPaths } from '../build-assess-paths';

interface OverviewStep {
  title: string;
  description: string;
  linkText: string;
  href: string;
}

/**
 * The console's Overview steps with only what Playground builds. Left out (see
 * docs/screens/bedrock-build-assess.md): "Quick start with demo" and the use cases.
 */
const STEPS: readonly OverviewStep[] = [
  {
    title: 'Custom output setup',
    description:
      'BDA Custom output lets you define exactly what information to extract using customizable templates called "blueprints." Create blueprints to specify your desired output fields and formatting requirements. Choose "Manage blueprints" to browse our curated catalog or build your own.',
    linkText: 'Manage blueprints',
    href: buildAssessPaths.blueprints,
  },
  {
    title: 'Project configuration',
    description:
      'Create a project to configure standard output and/or custom output to extract information based on your specific use case. Once your project is created, you can test it in console or use it for inference via a BDA API call.',
    linkText: 'Set up projects',
    href: buildAssessPaths.projects,
  },
  {
    title: 'Libraries',
    description:
      'Enhance recognition accuracy by adding custom entities to your libraries. Train the system to improve audio transcription with specialized vocabulary. Your libraries work across audio content types - for consistent, cross-modal recognition.',
    linkText: 'Manage libraries',
    href: buildAssessPaths.libraries,
  },
];

export function DataAutomationOverviewPage() {
  const followLink = useFollowLink();
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Data Automation" />}
          description="Bedrock Data Automation (BDA) enables you to automate the generation of valuable insights from unstructured multimodal content such as documents, images, video, and audio to build generative AI (e.g. Retrieval Augmented Generation or RAG) and other data-driven (e.g. Extract-Transform-Load or ETL) applications."
        >
          Data Automation
        </Header>
      }
    >
      <Container header={<Header variant="h2">Overview</Header>}>
        <SpaceBetween size="l">
          {STEPS.map((step) => (
            <SpaceBetween key={step.title} size="xs">
              <Box variant="h4">{step.title}</Box>
              <Box color="text-body-secondary">{step.description}</Box>
              <Button href={step.href} onFollow={followLink}>
                {step.linkText}
              </Button>
            </SpaceBetween>
          ))}
        </SpaceBetween>
      </Container>
    </ContentLayout>
  );
}
