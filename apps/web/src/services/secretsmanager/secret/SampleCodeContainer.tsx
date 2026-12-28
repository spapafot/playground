import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { useHealth } from '../../../api/queries';
import { JsonBlock } from '../../../components/JsonBlock';
import { CACHING_SAMPLE, type CodeSample, emulatorVariables, SDK_SAMPLES } from './sample-code';

function SampleCode({ secretName, sample }: { secretName: string; sample: CodeSample }) {
  const { data: health } = useHealth();
  return (
    <SpaceBetween size="m">
      <JsonBlock text={sample.code(secretName)} label="Source code" showCopyButton />
      <SpaceBetween size="xs">
        <Box variant="p">
          Install the packages. To read the secret from the emulator, set these variables before you
          run the code. Leave them out on AWS.
        </Box>
        <JsonBlock
          text={[
            sample.installCommand,
            ...(health ? [emulatorVariables(health, sample)] : []),
          ].join('\n')}
          label="Commands"
          showCopyButton
        />
      </SpaceBetween>
    </SpaceBetween>
  );
}

function SdkSamples({ secretName }: { secretName: string }) {
  const [languageId, setLanguageId] = useState(SDK_SAMPLES[0]?.id ?? '');
  const sample = SDK_SAMPLES.find(({ id }) => id === languageId);
  return (
    <SpaceBetween size="m">
      <SegmentedControl
        label="Language"
        selectedId={languageId}
        options={SDK_SAMPLES.map(({ id, label }) => ({ id, text: label }))}
        onChange={({ detail }) => setLanguageId(detail.selectedId)}
      />
      {sample && <SampleCode secretName={secretName} sample={sample} />}
    </SpaceBetween>
  );
}

/** The console's tabs for clients that can read from the emulator, with samples of our own. */
export function SampleCodeContainer({ secretName }: { secretName: string }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Use these code samples to retrieve the secret in your application."
        >
          Sample code
        </Header>
      }
    >
      <Tabs
        ariaLabel="Sample code"
        tabs={[
          {
            id: 'caching',
            label: 'Caching Clients',
            content: <SampleCode secretName={secretName} sample={CACHING_SAMPLE} />,
          },
          { id: 'sdk', label: 'SDK Clients', content: <SdkSamples secretName={secretName} /> },
        ]}
      />
    </Container>
  );
}
