import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { readTab } from '../../bedrock-paths';
import {
  CUSTOM_MODELS_TAB_IDS,
  type CustomModelsTabId,
  customizationPaths,
} from '../customization-paths';
import { CustomizationJobsTable } from './CustomizationJobsTable';
import { CustomModelsTable } from './CustomModelsTable';

const DESCRIPTION =
  "Customize models using available customization processes. Access and manage custom models based on your region's capabilities.";
const CONTINUED_PRE_TRAINING_NOTICE =
  'Starting October 7th, 2025, you will no longer be able to access Continued pre-training in Bedrock. You can continue to use continued pre-training for Amazon Nova models on Amazon SageMaker.';

// Verbatim, including the console's curly apostrophe
const HOW_IT_WORKS_STEPS = [
  {
    title: 'Create a model',
    description:
      'Create a model customization job. You need to purchase provisioned throughput before you can test or use your model in an application.',
  },
  {
    title: 'Test a custom model',
    description:
      'Test your custom model in a playground or get the metrics from the model’s details page.',
  },
  {
    title: 'Use a custom model',
    description:
      'Use your model for inference in your application or experiment in the playground.',
  },
] as const;

/** The console's "How it works" container, without its artwork. */
function HowItWorks() {
  return (
    <Container header={<Header variant="h2">How it works</Header>}>
      <ColumnLayout columns={HOW_IT_WORKS_STEPS.length} variant="text-grid">
        {HOW_IT_WORKS_STEPS.map((step) => (
          <SpaceBetween key={step.title} size="xs">
            <Box variant="h4">{step.title}</Box>
            <Box variant="p" color="text-body-secondary">
              {step.description}
            </Box>
          </SpaceBetween>
        ))}
      </ColumnLayout>
    </Container>
  );
}

/**
 * Custom models, from 18-custom-models.html and the administrator's 02-custom-models-jobs.html.
 * The tab is kept in ?tab= so it can be linked. The Jobs capture's red "Unknown Operation" flash
 * is a console error and is not reproduced.
 */
export function CustomModelsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = readTab(searchParams, CUSTOM_MODELS_TAB_IDS);
  const [showsNotice, setShowsNotice] = useState(true);

  // The console shows the notice as a flash above the page header
  return (
    <SpaceBetween size="m">
      {showsNotice && (
        <Alert
          type="info"
          dismissible
          i18nStrings={{ dismissAriaLabel: 'Dismiss message' }}
          onDismiss={() => setShowsNotice(false)}
        >
          {CONTINUED_PRE_TRAINING_NOTICE}
        </Alert>
      )}
      <ContentLayout
        header={
          <Header variant="h1" info={<InfoLink topic="Custom models" />} description={DESCRIPTION}>
            Custom models
          </Header>
        }
      >
        <SpaceBetween size="l">
          <HowItWorks />
          <Tabs
            activeTabId={activeTab}
            onChange={({ detail }) =>
              navigate(customizationPaths.customModels(detail.activeTabId as CustomModelsTabId), {
                replace: true,
              })
            }
            tabs={[
              { id: 'models', label: 'Models', content: <CustomModelsTable /> },
              { id: 'jobs', label: 'Jobs', content: <CustomizationJobsTable /> },
            ]}
          />
        </SpaceBetween>
      </ContentLayout>
    </SpaceBetween>
  );
}
