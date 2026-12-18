import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { BucketNameFields, type BucketNameFieldsProps } from './BucketNameFields';
import { BucketTypeTiles } from './BucketTypeTiles';
import { type CopySettings, CopySettingsField } from './CopySettingsField';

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
        <BucketTypeTiles value="general-purpose" />
        <BucketNameFields {...nameFields} />
        <CopySettingsField onCopy={onCopySettings} />
      </SpaceBetween>
    </Container>
  );
}
