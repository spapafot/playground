import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { RouterLink } from '../../../../components/RouterLink';
import { bedrockPaths } from '../../bedrock-paths';

interface PageLink {
  text: string;
  href: string;
}

interface Feature {
  title: string;
  description: string;
  link: PageLink;
}

/** A sub-heading of a section ("Custom models", "Other capabilities"), or none. */
interface FeatureGroup {
  title?: string;
  description?: string;
  link?: PageLink;
  features: Feature[];
}

interface OverviewSection {
  title: string;
  groups: FeatureGroup[];
}

/** The console's rows of features have at most three columns. */
const MAX_COLUMNS = 3;

// The console's text without "or Bedrock Marketplace model": Playground has no Marketplace
const MODEL_CATALOG_DESCRIPTION =
  'Amazon Bedrock supports over 100 foundation models from industry-leading providers and emerging leaders. Select a serverless model that is best suited for achieving your unique goals.';

/**
 * The console's sections with only the features Playground builds. Left out (see
 * docs/screens/bedrock-catalog.md): Quickstart, the Model spotlight carousel, API keys, Labs,
 * Imported models, Marketplace model deployments and AgentCore.
 */
const SECTIONS: OverviewSection[] = [
  {
    title: 'Test',
    groups: [
      {
        features: [
          {
            title: 'Playground',
            description:
              'Experiment with multiple AI models in one place. Fine-tune parameters, compare performance, and find the perfect model for your use case. Test different configurations side-by-side to optimize results before deployment.',
            link: { text: 'Open playground', href: bedrockPaths.playground },
          },
          {
            title: 'Tokenizer',
            description:
              'When you run inference with a foundation model, you’re charged for the number of tokens in your input and output. With the tokenizer, you can estimate the number of tokens in your input and refine it as necessary to account for cost, as well as token quotas.',
            link: { text: 'View Tokenizer', href: bedrockPaths.tokenizer },
          },
        ],
      },
    ],
  },
  {
    title: 'Infer',
    groups: [
      {
        features: [
          {
            title: 'Cross-region inference',
            description:
              'Cross-region inference enables you to seamlessly manage unplanned traffic bursts by utilizing compute across different AWS Regions. With cross-region inference, you can distribute traffic across multiple AWS Regions, enabling higher throughput and enhanced resilience during periods of peak demands.',
            link: { text: 'View cross-region inference', href: bedrockPaths.inferenceProfiles },
          },
          {
            title: 'Batch inference',
            description:
              'Run model inference on multiple prompts asynchronously to accelerate the processing of large datasets.',
            link: { text: 'View batch inference', href: bedrockPaths.batchInference },
          },
          {
            title: 'Provisioned Throughput',
            description:
              'Use Provisioned Throughput to manage RPM, tokens, and other deployment-based requirements by maintaining predictable performance and a stable environment. By default, you pay as you go for model usage.',
            link: {
              text: 'View Provisioned Throughput',
              href: bedrockPaths.provisionedThroughput,
            },
          },
        ],
      },
    ],
  },
  {
    title: 'Tune',
    groups: [
      {
        title: 'Custom models',
        description: 'Customize a model with Distillation or Supervised fine-tuning.',
        // The console fills this row after load and it was empty in the capture (convention)
        link: { text: 'View Custom models', href: bedrockPaths.customModels },
        features: [],
      },
      {
        title: 'Other capabilities',
        features: [
          {
            title: 'Prompt router models',
            description:
              'Enables you to use a combination of foundation models for your generative AI applications to achieve better performance at lower cost and latency than any single model.',
            link: { text: 'View Prompt routers models', href: bedrockPaths.promptRouters },
          },
        ],
      },
    ],
  },
  {
    title: 'Build',
    groups: [
      {
        features: [
          {
            title: 'Knowledge Bases (KB)',
            description:
              'KBs let you connect your enterprise data to foundation models for retrieval-augmented generation (RAG), with built-in connectors, fully managed ingestion, and agentic retrieval, all without any infrastructure to manage.',
            link: { text: 'View Knowledge Bases', href: bedrockPaths.knowledgeBases },
          },
          {
            title: 'Flows',
            description:
              'Connect Prompts, Agents, Knowledge Bases, Guardrails and other AWS services using a node-based visual builder to create, test and deploy user-defined GenAI applications.',
            link: { text: 'View Flows', href: bedrockPaths.flows },
          },
          {
            title: 'Automated Reasoning',
            description:
              'Create and manage policies that encapsulate the rules of a knowledge domain into a structured format. These policies can be used with Automated Reasoning checks in Amazon Bedrock Guardrails to ensure foundational models content is factually accurate.',
            link: { text: 'View Automated Reasoning', href: bedrockPaths.automatedReasoning },
          },
          {
            title: 'Guardrails',
            description:
              'To prevent inappropriate, offensive, or harmful content, apply filters to ensure that the generated content adheres to the standards or guidelines that you have established.',
            link: { text: 'View Guardrails', href: bedrockPaths.guardrails },
          },
          {
            title: 'Prompt Management',
            description:
              'Create, test, and manage prompts and configure models and inference parameters used to run them.',
            link: { text: 'View Prompt Management', href: bedrockPaths.promptManagement },
          },
          {
            title: 'Data automation',
            description:
              'Bedrock Data automation is a new Generative AI (GenAI)-powered multi-modal service that enables developers to transform unstructured content from their enterprise documents, images, video, and audio into structured data needed to power their GenAI and ETL (Extract, Transform, Load) applications.',
            link: { text: 'View Data automation', href: bedrockPaths.dataAutomation },
          },
        ],
      },
    ],
  },
  {
    title: 'Assess',
    groups: [
      {
        title: 'Evaluations',
        description:
          'Evaluate the performance or effectiveness of your models and Knowledge Bases.',
        features: [
          {
            title: 'Model Evaluation',
            description:
              "Model evaluations jobs allow you to evaluate and compare a model's outputs using either automated metrics to human to evaluate the model's output.",
            link: { text: 'View model evaluations', href: bedrockPaths.evaluations },
          },
          {
            title: 'Knowledge Base evaluations',
            description:
              'Evaluate the performance or effectiveness of your knowledge bases. Choose to create an evaluation job that uses Large Language Models (LLMs) to compute metrics (automated) to help you assess performance.',
            link: { text: 'View Knowledge Base evaluations', href: bedrockPaths.evaluations },
          },
        ],
      },
    ],
  },
];

function FeatureItem({ feature }: { feature: Feature }) {
  return (
    <SpaceBetween size="xs">
      <Box variant="awsui-key-label">{feature.title}</Box>
      <Box variant="p">{feature.description}</Box>
      <RouterLink href={feature.link.href}>{feature.link.text}</RouterLink>
    </SpaceBetween>
  );
}

function GroupContent({ group }: { group: FeatureGroup }) {
  const columns = Math.min(Math.max(group.features.length, 1), MAX_COLUMNS);
  return (
    <SpaceBetween size="s">
      {group.title && (
        <div>
          <Box variant={group.description ? 'h4' : 'h3'}>{group.title}</Box>
          {group.description && (
            <Box variant="p" color="text-body-secondary">
              {group.description}
            </Box>
          )}
        </div>
      )}
      {group.link && <RouterLink href={group.link.href}>{group.link.text}</RouterLink>}
      {group.features.length > 0 && (
        <ColumnLayout columns={columns} variant="text-grid">
          {group.features.map((feature) => (
            <FeatureItem key={feature.title} feature={feature} />
          ))}
        </ColumnLayout>
      )}
    </SpaceBetween>
  );
}

/** The service home: what Bedrock offers, each feature linked to its Playground page. */
export function OverviewPage() {
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Overview" />}>
          Overview
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Model catalog</Header>}>
          <SpaceBetween size="s">
            <Box variant="p">{MODEL_CATALOG_DESCRIPTION}</Box>
            <RouterLink href={bedrockPaths.modelCatalog}>View Model catalog</RouterLink>
          </SpaceBetween>
        </Container>
        {SECTIONS.map((section) => (
          <Container key={section.title} header={<Header variant="h2">{section.title}</Header>}>
            <SpaceBetween size="l">
              {section.groups.map((group, index) => (
                <GroupContent key={group.title ?? index} group={group} />
              ))}
            </SpaceBetween>
          </Container>
        ))}
      </SpaceBetween>
    </ContentLayout>
  );
}
