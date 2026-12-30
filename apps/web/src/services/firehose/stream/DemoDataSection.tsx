import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { useNotifications } from '../../../shell/notifications';
import { DESTINATION_LABELS } from '../firehose-format';
import { isActive } from '../firehose-queries';
import type { FirehoseStreamDetails } from '../firehose-types';
import { SAMPLE_RECORD } from './demo-data';
import { useDemoData } from './use-demo-data';

const DECOMPRESSION_REASON =
  'This stream decompresses its records, so it takes only those of a subscription filter of CloudWatch Logs.';

function Step({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Box variant="h3">{title}</Box>
      <Box color="text-body-secondary" padding={{ bottom: 's' }}>
        {description}
      </Box>
      {children}
    </div>
  );
}

function findOffReason(stream: FirehoseStreamDetails): string | undefined {
  if (stream.transformation.decompressesLogs) return DECOMPRESSION_REASON;
  return isActive(stream) ? undefined : 'Wait until the Firehose stream is active.';
}

/** Not for a stream that reads from Kinesis: it takes no other records. */
export function DemoDataSection({ stream }: { stream: FirehoseStreamDetails }) {
  const { notify } = useNotifications();
  const { isSending, sentCount, failure, start, stop } = useDemoData(stream.name);
  const offReason = findOffReason(stream);
  const { destination } = stream;
  const target =
    destination.type === 'Other' ? destination.label : DESTINATION_LABELS[destination.type];

  function stopSending(): void {
    stop();
    notify({
      type: 'info',
      content: `You have stopped sending demo data to your Firehose stream ${stream.name}.`,
    });
  }

  return (
    <ExpandableSection
      variant="container"
      headerText="Test with demo data"
      headerInfo={<InfoLink topic="Test with demo data" />}
      headerDescription="Ingest simulated data to test the configuration of your Firehose stream."
    >
      <SpaceBetween size="m">
        <Box>
          This test runs a script in your browser to put demo data in your Amazon Data Firehose
          stream, which sends to your {target} destination.
        </Box>
        <JsonBlock text={SAMPLE_RECORD} label="Sample record" />
        <Step
          title="Step 1"
          description="Start sending demo data to your Firehose stream. If you already have data streaming to this destination, demo data is sent along with your source records."
        >
          <Button
            disabled={isSending || offReason !== undefined}
            disabledReason={isSending ? undefined : offReason}
            onClick={start}
          >
            Start sending demo data
          </Button>
        </Step>
        <Step
          title="Step 2"
          description="Stop sending demo data to your Firehose stream after you've concluded your test. Leaving this page stops it too."
        >
          <SpaceBetween direction="horizontal" size="m" alignItems="center">
            <Button disabled={!isSending} onClick={stopSending}>
              Stop sending demo data
            </Button>
            {isSending && (
              <StatusIndicator type="in-progress">
                Sending demo data. Records sent: {sentCount.toLocaleString('en-US')}
              </StatusIndicator>
            )}
          </SpaceBetween>
        </Step>
        {failure && (
          <Alert type="error" header="The demo data was stopped">
            {failure}
          </Alert>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
