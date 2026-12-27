import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { CustomModelsTable } from './CustomModelsTable';

const DESCRIPTION =
  "Customize models using available customization processes. Access and manage custom models based on your region's capabilities.";
const CONTINUED_PRE_TRAINING_NOTICE =
  'Starting October 7th, 2025, you will no longer be able to access Continued pre-training in Bedrock. You can continue to use continued pre-training for Amazon Nova models on Amazon SageMaker.';

const TECHNIQUES = [
  {
    title: 'Supervised fine-tuning',
    description:
      'Adapts pre-trained models to specific tasks using labeled data to improve performance in specific domains.',
    steps: ['Step 1 - Choose model', 'Step 2 - Add input data'],
  },
  {
    title: 'Distillation',
    description:
      'Creates smaller, faster models by using a large teacher model to train a specialized student model with your invocation logs or generated training data.',
    steps: ['Step 1 - Choose teacher/student model', 'Step 2 - Add input data'],
  },
] as const;

/** Without reinforcement fine-tuning, which the emulator refuses for every model. */
function CustomizationTechniques() {
  return (
    <ExpandableSection variant="container" headerText="Customization techniques" defaultExpanded>
      <ColumnLayout columns={TECHNIQUES.length} variant="text-grid">
        {TECHNIQUES.map(({ title, description, steps }) => (
          <SpaceBetween key={title} size="m">
            <div>
              <Box variant="h3">{title}</Box>
              <Box>{description}</Box>
            </div>
            <div>
              <Box variant="h4">How it works</Box>
              {steps.map((step) => (
                <Box key={step}>{step}</Box>
              ))}
            </div>
          </SpaceBetween>
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}

/** The console shows the notice as a flash above the page header. */
export function CustomModelsPage() {
  const [showsNotice, setShowsNotice] = useState(true);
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
          <CustomizationTechniques />
          <CustomModelsTable />
        </SpaceBetween>
      </ContentLayout>
    </SpaceBetween>
  );
}
