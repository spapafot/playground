import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { BucketNameFields, type BucketNameFieldsProps } from './BucketNameFields';
import { type CopySettings, CopySettingsField } from './CopySettingsField';

const GENERAL_PURPOSE_TYPE = 'general-purpose';
const TILE_COLUMNS = 2;

interface GeneralConfigurationSectionProps extends BucketNameFieldsProps {
  onCopySettings: CopySettings;
}

export function GeneralConfigurationSection({
  onCopySettings,
  ...nameFields
}: GeneralConfigurationSectionProps) {
  return (
    <Container header={<Header variant="h2">General configuration</Header>}>
      <SpaceBetween size="l">
        <FormField label="AWS Region">{formatRegion(DEFAULT_REGION)}</FormField>
        <FormField label="Bucket type" info={<InfoLink topic="Bucket type" />} stretch>
          <Tiles
            value={GENERAL_PURPOSE_TYPE}
            columns={TILE_COLUMNS}
            ariaLabel="Bucket type"
            items={[
              {
                value: GENERAL_PURPOSE_TYPE,
                label: 'General purpose',
                description:
                  'Recommended for most use cases and access patterns. General purpose ' +
                  'buckets are the original S3 bucket type. They allow a mix of storage ' +
                  'classes that redundantly store objects across multiple Availability Zones.',
              },
              {
                value: 'directory',
                label: 'Directory',
                description:
                  'Recommended for specialized low-latency use cases supported by AWS ' +
                  'Availability Zones or data residency use cases supported by AWS Local Zones.',
                disabled: true,
              },
            ]}
          />
        </FormField>
        <BucketNameFields {...nameFields} />
        <CopySettingsField onCopy={onCopySettings} />
      </SpaceBetween>
    </Container>
  );
}
