import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { HowItWorks, type HowItWorksStep } from '../../components/HowItWorks';
import { readTab } from '../../bedrock-paths';
import { inferencePaths, PROFILE_TAB_IDS, type ProfileTabId } from '../inference-paths';
import { ApplicationProfilesTable, SystemProfilesTable } from './ProfilesTable';

const DESCRIPTION =
  'An inference profile defines a model and the Regions to which it can route inference requests. You can use inference profiles to track costs and metrics for inference requests made to the Regions in it. Inference profiles also increase throughput and improve resiliency by routing your requests across multiple AWS Regions during peak utilization bursts.';

// Verbatim, including the console's "a application"
const SYSTEM_STEPS: HowItWorksStep[] = [
  {
    title: 'Select a system-defined inference profile',
    description:
      'Select a system-defined inference profile from the table to view information about the model and Regions to which it can route inference requests.',
  },
  {
    title: 'Use a system-defined inference profile',
    description:
      'You can do cross-region inference by specifying a system-defined inference profile ID or its ARN when running model inference or using an Amazon Bedrock resource. You can also create a application inference profile from the system-defined one to track costs and usage.',
  },
];

const APPLICATION_STEPS: HowItWorksStep[] = [
  {
    title: 'Create application inference profile',
    description:
      'Create a application inference profile by selecting the foundation model or system-defined inference profile that defines the model and Regions in which you want to track costs and usage.',
  },
  {
    title: 'Use during invocation',
    description:
      'Select a application inference profile when running model inference or using an Amazon Bedrock resource. Requests will be dynamically routed to Regions in the inference profile depending on on-demand capacity.',
  },
  {
    title: 'Review costs and usage for an inference profile',
    description:
      'Application inference profiles support cost allocation tags, so that on-demand foundation model costs can be tracked and allocated. You can review metrics to monitor into cost and usage.',
  },
];

/** The console's two tabs; the tab is kept in ?tab= so it can be linked. */
export function InferenceProfilesPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = readTab(searchParams, PROFILE_TAB_IDS);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Inference profiles" />}
          description={DESCRIPTION}
        >
          Inference profiles
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowItWorks steps={activeTab === 'system' ? SYSTEM_STEPS : APPLICATION_STEPS} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(inferencePaths.profiles(detail.activeTabId as ProfileTabId), {
              replace: true,
            })
          }
          tabs={[
            { id: 'system', label: 'System-defined', content: <SystemProfilesTable /> },
            { id: 'application', label: 'Application', content: <ApplicationProfilesTable /> },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
