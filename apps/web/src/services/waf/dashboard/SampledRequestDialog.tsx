import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import type { SampledRequest } from '../waf-types';

interface SampledRequestDialogProps {
  request: SampledRequest;
  onDismiss: () => void;
}

/** Everything that WAF keeps of one request. */
export function SampledRequestDialog({ request, onDismiss }: SampledRequestDialogProps) {
  const { headers, labels } = request;
  return (
    <Modal
      visible
      size="large"
      header="Sampled request"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Metric name', value: request.metricName },
            { label: 'Action', value: request.action },
            { label: 'Time', value: formatDateTime(request.timestamp) },
            { label: 'Source IP', value: request.clientIp },
            { label: 'Country', value: request.country ?? EMPTY_VALUE },
            { label: 'Response code sent', value: request.responseCode ?? EMPTY_VALUE },
            { label: 'Rule inside rule group', value: request.ruleWithinRuleGroup ?? EMPTY_VALUE },
            { label: 'Labels', value: labels.length > 0 ? labels.join(', ') : EMPTY_VALUE },
          ]}
        />
        <div>
          <Box variant="awsui-key-label">Request</Box>
          <JsonBlock
            label="Request"
            text={[
              `${request.method} ${request.uri} ${request.httpVersion}`,
              ...headers.map(({ name, value }) => `${name}: ${value}`),
            ].join('\n')}
          />
        </div>
      </SpaceBetween>
    </Modal>
  );
}
