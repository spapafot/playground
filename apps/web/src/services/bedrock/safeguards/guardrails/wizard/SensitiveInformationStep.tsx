import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { PII_TYPES, SENSITIVE_ACTIONS, sensitiveActionLabel } from '../../safeguards-format';
import type { SensitiveAction } from '../../safeguards-types';
import {
  MAX_REGEXES,
  type GuardrailFormValues,
  type PiiRow,
  type RegexRow,
  type SensitiveInformationErrors,
} from '../guardrail-form';
import { limitText } from '../limited-checks';

const PII_TYPE_OPTIONS: SelectProps.Option[] = PII_TYPES.map((type) => ({
  value: type.value,
  label: type.label,
}));

/** Block and Mask, plus the row's own action when it is another one (a guardrail made elsewhere). */
function actionOptions(current: SensitiveAction): SelectProps.Option[] {
  const actions = SENSITIVE_ACTIONS.includes(current)
    ? SENSITIVE_ACTIONS
    : [...SENSITIVE_ACTIONS, current];
  return actions.map((action) => ({ value: action, label: sensitiveActionLabel(action) }));
}

function actionOption(action: SensitiveAction): SelectProps.Option {
  return { value: action, label: sensitiveActionLabel(action) };
}

interface SensitiveInformationStepProps {
  values: GuardrailFormValues;
  errors: SensitiveInformationErrors;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

/** Step 5, built without a capture from the CreateGuardrail sensitive information policy. */
export function SensitiveInformationStep({
  values,
  errors,
  onChange,
}: SensitiveInformationStepProps) {
  function updatePii(index: number, change: Partial<PiiRow>): void {
    onChange({
      piiEntities: values.piiEntities.map((row, position) =>
        position === index ? { ...row, ...change } : row,
      ),
    });
  }

  function updateRegex(index: number, change: Partial<RegexRow>): void {
    onChange({
      regexes: values.regexes.map((row, position) =>
        position === index ? { ...row, ...change } : row,
      ),
    });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Specify the types of PII to be filtered and the desired guardrail behavior."
          >
            PII types
          </Header>
        }
      >
        <AttributeEditor
          items={values.piiEntities}
          definition={[
            {
              label: 'PII type',
              control: (row, index) => (
                <Select
                  ariaLabel={`PII type ${index + 1}`}
                  selectedOption={
                    PII_TYPE_OPTIONS.find((option) => option.value === row.type) ?? null
                  }
                  options={PII_TYPE_OPTIONS}
                  placeholder="Choose a PII type"
                  filteringType="auto"
                  onChange={({ detail }) =>
                    updatePii(index, { type: detail.selectedOption.value ?? '' })
                  }
                />
              ),
              errorText: (_row, index) => errors.piiEntities[index],
            },
            {
              label: 'Guardrail behavior',
              control: (row, index) => (
                <Select
                  ariaLabel={`Guardrail behavior for PII type ${index + 1}`}
                  selectedOption={actionOption(row.action)}
                  options={actionOptions(row.action)}
                  onChange={({ detail }) =>
                    updatePii(index, { action: detail.selectedOption.value as SensitiveAction })
                  }
                />
              ),
              constraintText: ({ type }) => limitText(values.limitedChecks, 'piiEntities', type),
            },
          ]}
          addButtonText="Add new PII"
          removeButtonText="Remove"
          empty="No PII types added."
          onAddButtonClick={() =>
            onChange({ piiEntities: [...values.piiEntities, { type: '', action: 'BLOCK' }] })
          }
          onRemoveButtonClick={({ detail }) =>
            onChange({
              piiEntities: values.piiEntities.filter((_row, index) => index !== detail.itemIndex),
            })
          }
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Add up to 10 regex patterns to filter custom types of sensitive information and specify the desired guardrail behavior."
          >
            Regex patterns
          </Header>
        }
      >
        <AttributeEditor
          items={values.regexes}
          definition={[
            {
              label: 'Name',
              control: (row, index) => (
                <Input
                  value={row.name}
                  ariaLabel={`Regex name ${index + 1}`}
                  onChange={({ detail }) => updateRegex(index, { name: detail.value })}
                />
              ),
              errorText: (_row, index) => errors.regexes[index]?.name,
            },
            {
              label: 'Regex pattern',
              control: (row, index) => (
                <Input
                  value={row.pattern}
                  ariaLabel={`Regex pattern ${index + 1}`}
                  placeholder="ORD-[0-9]{6}"
                  onChange={({ detail }) => updateRegex(index, { pattern: detail.value })}
                />
              ),
              errorText: (_row, index) => errors.regexes[index]?.pattern,
            },
            {
              label: 'Guardrail behavior',
              control: (row, index) => (
                <Select
                  ariaLabel={`Guardrail behavior for regex ${index + 1}`}
                  selectedOption={actionOption(row.action)}
                  options={actionOptions(row.action)}
                  onChange={({ detail }) =>
                    updateRegex(index, { action: detail.selectedOption.value as SensitiveAction })
                  }
                />
              ),
              constraintText: ({ name, storedName }) =>
                limitText(values.limitedChecks, 'regexes', storedName ?? name),
            },
            {
              label: 'Description - optional',
              control: (row, index) => (
                <Input
                  value={row.description}
                  ariaLabel={`Regex description ${index + 1}`}
                  onChange={({ detail }) => updateRegex(index, { description: detail.value })}
                />
              ),
              errorText: (_row, index) => errors.regexes[index]?.description,
            },
          ]}
          addButtonText="Add regex pattern"
          removeButtonText="Remove"
          empty="No regex patterns added."
          disableAddButton={values.regexes.length >= MAX_REGEXES}
          onAddButtonClick={() =>
            onChange({
              regexes: [
                ...values.regexes,
                { name: '', pattern: '', action: 'BLOCK', description: '' },
              ],
            })
          }
          onRemoveButtonClick={({ detail }) =>
            onChange({
              regexes: values.regexes.filter((_row, index) => index !== detail.itemIndex),
            })
          }
        />
      </Container>
    </SpaceBetween>
  );
}
