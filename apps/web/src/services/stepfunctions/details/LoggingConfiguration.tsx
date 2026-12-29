import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import type { LoggingSettings } from '../stepfunctions-types';

const COLUMNS = 2;
const TITLE = 'Logging configuration';

/** The log group is built without a capture, like the rest of a configuration that is on. */
export function LoggingConfiguration({ logging }: { logging: LoggingSettings }) {
  const { level, includesExecutionData, logGroupName } = logging;
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Logging configuration" />}>
          {TITLE}
        </Header>
      }
    >
      <ColumnLayout columns={COLUMNS} borders="vertical">
        <KeyValuePairs
          items={[
            { label: 'Log level', value: level },
            { label: 'Include execution data', value: includesExecutionData ? 'Yes' : 'No' },
          ]}
        />
        {logGroupName !== null && (
          <KeyValuePairs
            items={[
              {
                label: 'CloudWatch log group',
                value: (
                  <RouterLink href={cloudwatchPaths.logGroup(logGroupName)}>
                    {logGroupName}
                  </RouterLink>
                ),
              },
            ]}
          />
        )}
      </ColumnLayout>
    </Container>
  );
}
