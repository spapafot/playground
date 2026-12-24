import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DateTimeField } from '../../../components/DateTimeField';
import {
  fromIso,
  isDateTimeComplete,
  utcToIso,
  type DateTimeValue,
} from '../../../components/date-time-value';
import { useNotifications } from '../../../shell/notifications';
import { formatValue } from '../ec2-format';
import { ActionModal } from '../network-interfaces/ActionModal';
import { useSetDeprecationTime } from './images-queries';
import type { ImageSummary } from './images-types';

const MAX_YEARS_AHEAD = 10;

function deprecationTimeError(value: DateTimeValue): string | undefined {
  if (!isDateTimeComplete(value)) return 'Enter a date and a time.';
  const time = Date.parse(utcToIso(value));
  if (Number.isNaN(time)) return 'Enter a valid date and time.';
  if (time <= Date.now()) return 'Enter a date and time in the future.';
  const latest = new Date();
  latest.setUTCFullYear(latest.getUTCFullYear() + MAX_YEARS_AHEAD);
  return time > latest.getTime()
    ? `The deprecation time can be up to ${MAX_YEARS_AHEAD} years from now.`
    : undefined;
}

interface ManageDeprecationModalProps {
  image: ImageSummary;
  onDismiss: () => void;
}

/** "Manage AMI deprecation"; mount it only while it is open. */
export function ManageDeprecationModal({ image, onDismiss }: ManageDeprecationModalProps) {
  const { notify } = useNotifications();
  const setDeprecationTime = useSetDeprecationTime(image.imageId);
  const [isEnabled, setIsEnabled] = useState(image.deprecationTime !== null);
  const [deprecateAt, setDeprecateAt] = useState<DateTimeValue>(() =>
    fromIso(image.deprecationTime),
  );
  const [loadedTime] = useState(() => (isEnabled ? utcToIso(deprecateAt) : null));
  const [isChecked, setIsChecked] = useState(false);
  const timeError = isEnabled ? deprecationTimeError(deprecateAt) : undefined;

  function save(): void {
    setIsChecked(true);
    if (timeError) return;
    const deprecationTime = isEnabled ? utcToIso(deprecateAt) : null;
    if (deprecationTime === loadedTime) {
      onDismiss();
      return;
    }
    setDeprecationTime.mutate(deprecationTime, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: isEnabled
            ? `Successfully set the deprecation time of AMI ${image.imageId}.`
            : `Successfully disabled the deprecation of AMI ${image.imageId}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <ActionModal
      header="Manage AMI deprecation"
      confirmLabel="Save"
      loading={setDeprecationTime.isPending}
      error={setDeprecationTime.error}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'AMI ID', value: image.imageId },
            { label: 'AMI name', value: formatValue(image.name) },
          ]}
        />
        <FormField
          label="AMI deprecation"
          description="A deprecated AMI is marked as out of date. You can still launch instances from it."
        >
          <Checkbox checked={isEnabled} onChange={({ detail }) => setIsEnabled(detail.checked)}>
            Enable
          </Checkbox>
        </FormField>
        {isEnabled && (
          <DateTimeField
            label="Deprecation date and time"
            constraintText="The time zone is UTC. EC2 rounds the time to the minute."
            value={deprecateAt}
            errorText={isChecked ? timeError : undefined}
            onChange={setDeprecateAt}
          />
        )}
      </SpaceBetween>
    </ActionModal>
  );
}
