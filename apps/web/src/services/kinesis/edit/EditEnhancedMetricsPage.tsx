import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Multiselect from '@cloudscape-design/components/multiselect';

import { EditStreamPage } from './EditStreamPage';
import { type SettingDefinition, SettingForm } from './SettingForm';

const NOT_WRITTEN = 'The emulator does not write this metric';

const METRIC_OPTIONS = [
  { value: 'IncomingBytes' },
  { value: 'IncomingRecords' },
  { value: 'OutgoingBytes' },
  { value: 'OutgoingRecords' },
  { value: 'IteratorAgeMilliseconds' },
  { value: 'WriteProvisionedThroughputExceeded', description: NOT_WRITTEN },
  { value: 'ReadProvisionedThroughputExceeded', description: NOT_WRITTEN },
].map((option) => ({ ...option, label: option.value }));

const DEFINITION: SettingDefinition<'shard-level-metrics', { metrics: string[] }> = {
  setting: 'shard-level-metrics',
  label: 'enhanced (shard-level) metrics',
  title: (name) => `Edit enhanced (shard-level) metrics for ${name}`,
  read: (stream) => stream.shardLevelMetrics,
  toValues: (metrics) => ({ metrics }),
  toSetting: ({ metrics }) => metrics,
  describe: ({ metrics }) => ({
    'Enhanced (shard-level) metrics': [...metrics].sort().join(', '),
  }),
};

export function EditEnhancedMetricsPage() {
  return (
    <EditStreamPage>
      {(openedWith) => (
        <SettingForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, change }) => (
            <Container
              header={
                <Header variant="h2">
                  Enhanced (shard-level) metrics - <i>optional</i>
                </Header>
              }
            >
              <FormField
                label="Enhanced (shard-level) metrics"
                description="CloudWatch gets each chosen metric for every shard, under the dimension ShardId."
              >
                <Multiselect
                  selectedOptions={METRIC_OPTIONS.filter(({ value }) =>
                    values.metrics.includes(value),
                  )}
                  options={METRIC_OPTIONS}
                  placeholder="Choose one or more metrics"
                  deselectAriaLabel={({ label }) => `Remove ${label ?? ''}`}
                  onChange={({ detail }) =>
                    change({ metrics: detail.selectedOptions.map(({ value }) => value ?? '') })
                  }
                />
              </FormField>
            </Container>
          )}
        </SettingForm>
      )}
    </EditStreamPage>
  );
}
