import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TARGET_KIND_LABELS } from '../eventbridge-format';
import type { TargetKind } from '../eventbridge-types';
import { TargetResourceField } from '../targets/TargetResourceField';
import { InputTemplateField } from './InputTemplateField';
import {
  EMPTY_PIPE_ENRICHMENT,
  PIPE_ENRICHMENT_KINDS,
  type PipeEnrichmentDraft,
  type PipeEnrichmentErrors,
} from './pipe-target-model';

const NO_ENRICHMENT = { value: '', label: 'None' };

interface PipeEnrichmentStepProps {
  enrichment: PipeEnrichmentDraft;
  errors: PipeEnrichmentErrors;
  onChange: (enrichment: PipeEnrichmentDraft) => void;
}

export function PipeEnrichmentStep({ enrichment, errors, onChange }: PipeEnrichmentStepProps) {
  const { kind } = enrichment;
  const kinds: TargetKind[] = [...PIPE_ENRICHMENT_KINDS, ...(kind === 'other' ? [kind] : [])];
  const options = [
    NO_ENRICHMENT,
    ...kinds.map((value) => ({ value, label: TARGET_KIND_LABELS[value] })),
  ];
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Calls a function or an express workflow with the records. What it returns goes to the target instead of the records."
        >
          Enrichment
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Enrichment service">
          <Select
            selectedOption={options.find(({ value }) => value === (kind ?? '')) ?? NO_ENRICHMENT}
            options={options}
            onChange={({ detail }) =>
              onChange({
                ...EMPTY_PIPE_ENRICHMENT,
                kind: (detail.selectedOption.value || null) as TargetKind | null,
              })
            }
          />
        </FormField>
        {kind && (
          <TargetResourceField
            kind={kind}
            value={enrichment.arn}
            errorText={errors.arn}
            onChange={(arn) => onChange({ ...enrichment, arn })}
          />
        )}
        {kind && (
          <InputTemplateField
            ariaLabel="Enrichment input template"
            value={enrichment.inputTemplate}
            onChange={(inputTemplate) => onChange({ ...enrichment, inputTemplate })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
