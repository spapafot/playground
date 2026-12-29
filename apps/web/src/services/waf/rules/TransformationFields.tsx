import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import { ValueSelect } from '../components/ValueSelect';
import { nextPriority, type TransformationDraft, TRANSFORMATIONS } from './text-transformations';

const MAX_TRANSFORMATIONS = 10;

interface TransformationFieldsProps {
  transformations: readonly TransformationDraft[];
  onChange: (transformations: TransformationDraft[]) => void;
}

export function TransformationFields({ transformations, onChange }: TransformationFieldsProps) {
  return (
    <FieldGroup
      label="Text transformations"
      description="AWS WAF applies all transformations to the request before evaluating it. If multiple text transformations are added, then text transformations are applied in the order presented below with the top of the list being applied first."
    >
      <SpaceBetween size="s">
        {transformations.map((transformation, index) => (
          <ValueSelect
            key={transformation.priority}
            label="Text transformation"
            value={transformation.type}
            options={TRANSFORMATIONS.map(({ type, label, description }) => ({
              value: type,
              label,
              description,
            }))}
            secondaryControl={
              transformations.length > 1 && (
                <Button
                  formAction="none"
                  ariaLabel={`Remove text transformation ${index + 1}`}
                  onClick={() =>
                    onChange(transformations.filter((_transformation, other) => other !== index))
                  }
                >
                  Remove
                </Button>
              )
            }
            onChange={(type) =>
              onChange(
                transformations.map((current, other) =>
                  other === index ? { ...current, type } : current,
                ),
              )
            }
          />
        ))}
        <Button
          formAction="none"
          disabled={transformations.length >= MAX_TRANSFORMATIONS}
          onClick={() =>
            onChange([
              ...transformations,
              { type: 'NONE', priority: nextPriority(transformations) },
            ])
          }
        >
          Add text transformation
        </Button>
      </SpaceBetween>
    </FieldGroup>
  );
}
