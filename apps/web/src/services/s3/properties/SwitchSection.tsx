import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { formatEnabled } from '../../../utils/format';
import { EditSettingButton } from '../components/EditSettingButton';
import { SettingContainer } from '../components/SettingContainer';
import type { BucketSettingId } from '../s3-paths';
import type { Section } from '../s3-types';

interface SwitchSectionProps {
  bucketName: string;
  settingId: BucketSettingId;
  title: string;
  description: string;
  /** The value's label; the title unless the console words it differently. */
  valueLabel?: string;
  formatValue?: (enabled: boolean) => string;
  section: Section<{ enabled: boolean }>;
}

/** A setting on the Properties tab that is only on or off. */
export function SwitchSection({
  bucketName,
  settingId,
  title,
  description,
  valueLabel = title,
  formatValue = formatEnabled,
  section,
}: SwitchSectionProps) {
  return (
    <SettingContainer
      title={title}
      description={description}
      section={section}
      actions={
        <EditSettingButton bucketName={bucketName} settingId={settingId} settingName={title} />
      }
    >
      {({ enabled }) => (
        <KeyValuePairs items={[{ label: valueLabel, value: formatValue(enabled) }]} />
      )}
    </SettingContainer>
  );
}
