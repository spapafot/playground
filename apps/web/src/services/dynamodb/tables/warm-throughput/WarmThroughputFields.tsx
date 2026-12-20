import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { WarmThroughputDraft, WarmThroughputErrors } from './warm-throughput-form';

interface WarmThroughputFieldsProps {
  draft: WarmThroughputDraft;
  errors: WarmThroughputErrors;
  onChange: (draft: WarmThroughputDraft) => void;
  /** Set for a global index; its name tells the fields apart when the page repeats them. */
  indexName?: string;
}

export function WarmThroughputFields({
  draft,
  errors,
  onChange,
  indexName,
}: WarmThroughputFieldsProps) {
  const subject = indexName ? 'index' : 'table';
  const labelSuffix = indexName ? ` of ${indexName}` : '';
  return (
    <SpaceBetween size="l">
      <FormField
        label="Read units per second"
        description={`The reads per second the ${subject} can serve right away.`}
        errorText={errors.readUnitsPerSecond}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={draft.readUnitsPerSecond}
          ariaLabel={`Read units per second${labelSuffix}`}
          onChange={({ detail }) => onChange({ ...draft, readUnitsPerSecond: detail.value })}
        />
      </FormField>
      <FormField
        label="Write units per second"
        description={`The writes per second the ${subject} can serve right away.`}
        errorText={errors.writeUnitsPerSecond}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={draft.writeUnitsPerSecond}
          ariaLabel={`Write units per second${labelSuffix}`}
          onChange={({ detail }) => onChange({ ...draft, writeUnitsPerSecond: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
