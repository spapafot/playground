import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../../config';
import { formatInferenceParams, parseInferenceSettings } from './inference-settings';

interface InferenceConfigurationModalProps {
  modelName: string;
  /** The JSON text that the job was created with. */
  inferenceParams: string;
  onDismiss: () => void;
}

/** The parameters a job sends to its model. */
export function InferenceConfigurationModal({
  modelName,
  inferenceParams,
  onDismiss,
}: InferenceConfigurationModalProps) {
  const settings = parseInferenceSettings(inferenceParams);
  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="Inference configuration"
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="h3">{modelName}</Box>
        {settings ? (
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'Maximum output tokens', value: settings.maxTokens ?? EMPTY_VALUE },
              {
                label: 'Stop sequences',
                value: settings.stopSequences?.join(', ') || EMPTY_VALUE,
              },
              { label: 'Temperature', value: settings.temperature ?? EMPTY_VALUE },
              { label: 'Top P', value: settings.topP ?? EMPTY_VALUE },
            ]}
          />
        ) : (
          <JsonBlock
            text={formatInferenceParams(inferenceParams)}
            label="Inference configuration"
          />
        )}
      </SpaceBetween>
    </Modal>
  );
}
