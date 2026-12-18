import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { formatMegabytes, formatTimeout } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';

export function GeneralConfigurationSection({
  functionDetail,
  readOnly = false,
}: {
  functionDetail: FunctionDetail;
  readOnly?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="General configuration" />}
          actions={
            !readOnly && (
              <Button
                onClick={() => navigate(lambdaPaths.editBasicSettings(functionDetail.functionName))}
              >
                Edit
              </Button>
            )
          }
        >
          General configuration
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Description', value: functionDetail.description || EMPTY_VALUE },
          { label: 'Memory', value: formatMegabytes(functionDetail.memorySize) },
          {
            label: 'Ephemeral storage',
            value: formatMegabytes(functionDetail.ephemeralStorageSize),
          },
          { label: 'Timeout', value: formatTimeout(functionDetail.timeout) },
          {
            label: 'SnapStart',
            value: functionDetail.snapStart === 'PublishedVersions' ? 'Published versions' : 'None',
          },
        ]}
      />
    </Container>
  );
}
