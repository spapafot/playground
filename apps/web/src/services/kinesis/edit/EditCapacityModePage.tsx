import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { CapacityModeField, CapacityTotals, OnDemandNote } from '../fields/CapacityFields';
import { CAPACITY_MODE_LABELS } from '../kinesis-format';
import type { CapacityMode } from '../kinesis-types';
import { EditStreamPage } from './EditStreamPage';
import { type SettingDefinition, SettingForm } from './SettingForm';

const DEFINITION: SettingDefinition<'capacity-mode', { mode: CapacityMode }> = {
  setting: 'capacity-mode',
  label: 'capacity mode',
  title: (name) => `Edit capacity mode of ${name}`,
  read: (stream) => stream.capacityMode,
  toValues: (mode) => ({ mode }),
  toSetting: ({ mode }) => mode,
  describe: ({ mode }) => ({ 'Capacity mode': CAPACITY_MODE_LABELS[mode] }),
};

export function EditCapacityModePage() {
  return (
    <EditStreamPage>
      {(openedWith) => (
        <SettingForm openedWith={openedWith} definition={DEFINITION}>
          {({ stream, values, change }) => (
            <Container
              header={
                <Header variant="h2" info={<InfoLink topic="Data stream capacity" />}>
                  Data stream capacity
                </Header>
              }
            >
              <SpaceBetween size="l">
                <CapacityModeField value={values.mode} onChange={(mode) => change({ mode })} />
                {values.mode === 'ON_DEMAND' && <OnDemandNote shards={stream.openShardCount} />}
                {values.mode === 'PROVISIONED' && (
                  <SpaceBetween size="l">
                    <FormField
                      label="Provisioned shards"
                      description="The total capacity of a stream is the sum of the capacities of its shards. You can update provisioned shards after updating capacity mode."
                    >
                      <Box>{stream.openShardCount}</Box>
                    </FormField>
                    <CapacityTotals shards={stream.openShardCount} />
                  </SpaceBetween>
                )}
              </SpaceBetween>
            </Container>
          )}
        </SettingForm>
      )}
    </EditStreamPage>
  );
}
