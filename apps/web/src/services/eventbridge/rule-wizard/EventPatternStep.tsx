import { EventPatternFields } from '../event-pattern/EventPatternFields';
import type { PatternErrors, RuleWizardValues } from './rule-wizard-model';
import { useSampleEventContext } from './sample-event-context';

interface EventPatternStepProps {
  values: RuleWizardValues;
  errors: PatternErrors;
  onChange: (changes: Partial<RuleWizardValues>) => void;
}

export function EventPatternStep({ values, errors, onChange }: EventPatternStepProps) {
  const envelope = useSampleEventContext();
  return (
    <EventPatternFields draft={values} errors={errors} envelope={envelope} onChange={onChange} />
  );
}
