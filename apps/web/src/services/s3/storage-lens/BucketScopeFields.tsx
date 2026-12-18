import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { MAX_SCOPE_BUCKETS, type ScopeWording } from './storage-lens-form';
import type { ScopeMode } from './storage-lens-types';

interface BucketScopeFieldsProps {
  wording: ScopeWording;
  mode: ScopeMode;
  bucketNames: readonly string[];
  /** The buckets to choose from, as their list query returns them. */
  bucketOptions: {
    data: readonly { name: string }[] | undefined;
    error: unknown;
    isPending: boolean;
  };
  errorText?: string;
  onModeChange: (mode: ScopeMode) => void;
  onBucketsChange: (bucketNames: string[]) => void;
}

/** All, included or excluded buckets of a dashboard, for general purpose or table buckets. */
export function BucketScopeFields({
  wording,
  mode,
  bucketNames,
  bucketOptions: { data, error, isPending },
  errorText,
  onModeChange,
  onBucketsChange,
}: BucketScopeFieldsProps) {
  const { plural, title } = wording;

  return (
    <SpaceBetween size="l">
      <FormField label={title}>
        <RadioGroup
          value={mode}
          items={Object.entries(wording.modes).map(([value, label]) => ({ value, label }))}
          onChange={({ detail }) => onModeChange(detail.value as ScopeMode)}
        />
      </FormField>
      {mode !== 'all' && (
        <FormField
          label={mode === 'include' ? `${title} to include` : `${title} to exclude`}
          constraintText={`You can choose up to ${MAX_SCOPE_BUCKETS} ${plural}.`}
          errorText={errorText}
        >
          <Multiselect
            selectedOptions={bucketNames.map((name) => ({ value: name, label: name }))}
            options={(data ?? []).map(({ name }) => ({ value: name, label: name }))}
            onChange={({ detail }) =>
              onBucketsChange(detail.selectedOptions.map(({ value }) => value ?? ''))
            }
            placeholder={`Choose ${plural}`}
            filteringType="auto"
            filteringAriaLabel={`Find ${plural}`}
            statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
            loadingText={`Loading ${plural}`}
            errorText={`The ${plural} could not be loaded.`}
            empty={`No ${plural}`}
            deselectAriaLabel={({ label }) => `Remove ${label}`}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
