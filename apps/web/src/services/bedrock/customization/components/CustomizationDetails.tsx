import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../../config';
import { formatHyperparameterName, sortHyperparameters } from '../customization-format';
import type { JobVpc, MetadataFilter, TrainingLogs } from '../customization-types';

function S3Value({ uri, label }: { uri: string | null; label: string }) {
  return uri ? <CopyableValue label={label} value={uri} /> : <>{EMPTY_VALUE}</>;
}

function formatFilter({ key, condition, value }: MetadataFilter): string {
  return `${key} ${condition === 'equals' ? 'equals' : 'does not equal'} ${value}`;
}

/** What a distillation job reads from invocation logs, in the place of the training data. */
function logItems(logs: TrainingLogs): KeyValuePairsProps.Item[] {
  const connector = logs.matchesAnyFilter ? ' or ' : ' and ';
  return [
    {
      label: 'Invocation logs',
      value: <S3Value uri={logs.s3Uri} label="Invocation logs" />,
    },
    {
      label: 'Data read from the logs',
      value: logs.usesResponses ? 'Prompt-response pairs' : 'Prompts',
    },
    {
      label: 'Request metadata filters',
      value: logs.metadataFilters.map(formatFilter).join(connector) || EMPTY_VALUE,
    },
  ];
}

interface DataContainerProps {
  trainingDataS3Uri: string | null;
  invocationLogs: TrainingLogs | null;
  validationDataS3Uris: readonly string[];
  outputDataS3Uri: string | null;
}

/** Built without a capture: where the job read its data and wrote its output. */
export function DataContainer({
  trainingDataS3Uri,
  invocationLogs,
  validationDataS3Uris,
  outputDataS3Uri,
}: DataContainerProps) {
  return (
    <Container header={<Header variant="h2">Data</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          ...(invocationLogs
            ? logItems(invocationLogs)
            : [
                {
                  label: 'Training data',
                  value: <S3Value uri={trainingDataS3Uri} label="Training data" />,
                },
              ]),
          {
            label: 'Validation data',
            value:
              validationDataS3Uris.length === 0 ? (
                EMPTY_VALUE
              ) : (
                <SpaceBetween size="xxs">
                  {validationDataS3Uris.map((uri) => (
                    <S3Value key={uri} uri={uri} label="Validation data" />
                  ))}
                </SpaceBetween>
              ),
          },
          { label: 'Output data', value: <S3Value uri={outputDataS3Uri} label="Output data" /> },
        ]}
      />
    </Container>
  );
}

/** Built without a capture: one value per hyperparameter the job was given. */
export function HyperparametersContainer({
  hyperParameters,
}: {
  hyperParameters: Readonly<Record<string, string>>;
}) {
  const entries = sortHyperparameters(hyperParameters);
  return (
    <Container header={<Header variant="h2">Hyperparameters</Header>}>
      {entries.length === 0 ? (
        <Box color="text-body-secondary">No hyperparameters.</Box>
      ) : (
        <KeyValuePairs
          columns={3}
          items={entries.map(([name, value]) => ({
            label: formatHyperparameterName(name),
            value,
          }))}
        />
      )}
    </Container>
  );
}

/** Built without a capture: the network of a job that reaches S3 from a VPC. */
export function VpcContainer({ vpc }: { vpc: JobVpc }) {
  return (
    <Container header={<Header variant="h2">VPC settings</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Subnets', value: vpc.subnetIds.join(', ') || EMPTY_VALUE },
          { label: 'Security groups', value: vpc.securityGroupIds.join(', ') || EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}
