import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../../config';
import { formatHyperparameterName, sortHyperparameters } from '../customization-format';
import type { JobVpc } from '../customization-types';

function S3Value({ uri, label }: { uri: string | null; label: string }) {
  return uri ? <CopyableValue label={label} value={uri} /> : <>{EMPTY_VALUE}</>;
}

interface DataContainerProps {
  trainingDataS3Uri: string | null;
  validationDataS3Uris: readonly string[];
  outputDataS3Uri: string | null;
}

/** Built without a capture: where the job read its data and wrote its output. */
export function DataContainer({
  trainingDataS3Uri,
  validationDataS3Uris,
  outputDataS3Uri,
}: DataContainerProps) {
  return (
    <Container header={<Header variant="h2">Data</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Training data',
            value: <S3Value uri={trainingDataS3Uri} label="Training data" />,
          },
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
