import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import { RecordDistributionField } from '../fields/RecordDistributionField';
import { RECORD_DISTRIBUTION_LABELS } from '../kinesis-format';
import type { RecordDistribution } from '../kinesis-types';
import { EditStreamPage } from './EditStreamPage';
import { NotForCapacityMode } from './NotForCapacityMode';
import { type SettingDefinition, SettingForm } from './SettingForm';

const DEFINITION: SettingDefinition<'record-distribution', { strategy: RecordDistribution }> = {
  setting: 'record-distribution',
  label: 'record distribution strategy',
  title: (name) => `Edit record distribution strategy for ${name}`,
  read: (stream) => stream.recordDistribution,
  toValues: (strategy) => ({ strategy: strategy ?? 'USER_PARTITION_KEY' }),
  toSetting: ({ strategy }) => strategy,
  describe: ({ strategy }) => ({ Strategy: RECORD_DISTRIBUTION_LABELS[strategy] }),
};

/** Built without a capture. */
export function EditRecordDistributionPage() {
  return (
    <EditStreamPage>
      {(openedWith) =>
        openedWith.capacityMode === 'PROVISIONED' ? (
          <NotForCapacityMode streamName={openedWith.name}>
            Only a data stream in on-demand mode has a record distribution strategy.
          </NotForCapacityMode>
        ) : (
          <SettingForm openedWith={openedWith} definition={DEFINITION}>
            {({ values, change }) => (
              <Container
                header={
                  <Header variant="h2" info={<InfoLink topic="Record distribution strategy" />}>
                    Record distribution strategy
                  </Header>
                }
              >
                <RecordDistributionField
                  value={values.strategy}
                  onChange={(strategy) => change({ strategy })}
                />
              </Container>
            )}
          </SettingForm>
        )
      }
    </EditStreamPage>
  );
}
