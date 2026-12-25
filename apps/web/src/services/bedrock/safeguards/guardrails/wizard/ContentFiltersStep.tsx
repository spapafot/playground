import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import {
  contentFilterLabel,
  FILTER_STRENGTHS,
  HARMFUL_CATEGORIES,
  strengthLabel,
} from '../../safeguards-format';
import type { FilterStrength, HarmfulCategory } from '../../safeguards-types';
import type { CategoryStrengths, GuardrailFormValues } from '../guardrail-form';
import { limitText } from '../limited-checks';
import { LimitNote } from '../LimitNote';
import { TierField } from './TierField';

const STRENGTH_OPTIONS: SelectProps.Option[] = FILTER_STRENGTHS.map((strength) => ({
  value: strength,
  label: strengthLabel(strength),
}));

function strengthOption(strength: FilterStrength): SelectProps.Option {
  return { value: strength, label: strengthLabel(strength) };
}

interface ContentFiltersStepProps {
  values: GuardrailFormValues;
  tierError?: string;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

/** Step 2, built without a capture from the CreateGuardrail content policy. */
export function ContentFiltersStep({ values, tierError, onChange }: ContentFiltersStepProps) {
  function setStrength(
    category: HarmfulCategory,
    direction: keyof CategoryStrengths,
    strength: FilterStrength,
  ): void {
    onChange({
      harmfulCategories: {
        ...values.harmfulCategories,
        [category]: { ...values.harmfulCategories[category], [direction]: strength },
      },
    });
  }

  function strengthSelect(category: HarmfulCategory, direction: keyof CategoryStrengths) {
    const label = `${contentFilterLabel(category)} ${direction === 'input' ? 'prompts' : 'responses'}`;
    return (
      <Select
        ariaLabel={label}
        selectedOption={strengthOption(values.harmfulCategories[category][direction])}
        options={STRENGTH_OPTIONS}
        onChange={({ detail }) =>
          setStrength(category, direction, detail.selectedOption.value as FilterStrength)
        }
      />
    );
  }

  const columns: TableProps.ColumnDefinition<HarmfulCategory>[] = [
    {
      id: 'category',
      header: 'Category',
      cell: (category) => (
        <>
          {contentFilterLabel(category)}
          <LimitNote limitedChecks={values.limitedChecks} list="contentFilters" entry={category} />
        </>
      ),
      isRowHeader: true,
    },
    { id: 'input', header: 'Prompts', cell: (category) => strengthSelect(category, 'input') },
    { id: 'output', header: 'Responses', cell: (category) => strengthSelect(category, 'output') },
  ];

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Enable to detect and block harmful user inputs and model responses."
          >
            Harmful categories
          </Header>
        }
      >
        <SpaceBetween size="m">
          <Checkbox
            checked={values.harmfulCategoriesEnabled}
            onChange={({ detail }) => onChange({ harmfulCategoriesEnabled: detail.checked })}
          >
            Configure harmful categories filters
          </Checkbox>
          {values.harmfulCategoriesEnabled && (
            <Table
              variant="embedded"
              items={[...HARMFUL_CATEGORIES]}
              columnDefinitions={columns}
              ariaLabels={{ tableLabel: 'Harmful categories filters' }}
            />
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Enable to detect and block user inputs attempting to override system instructions."
          >
            Prompt attacks
          </Header>
        }
      >
        <SpaceBetween size="m">
          <Checkbox
            checked={values.promptAttackEnabled}
            onChange={({ detail }) => onChange({ promptAttackEnabled: detail.checked })}
          >
            Configure prompt attacks filter
          </Checkbox>
          {values.promptAttackEnabled && (
            <FormField
              label="Prompts"
              description="Prompt attacks are checked in user prompts only."
              constraintText={limitText(values.limitedChecks, 'contentFilters', 'PROMPT_ATTACK')}
            >
              <Select
                selectedOption={strengthOption(values.promptAttackStrength)}
                options={STRENGTH_OPTIONS}
                onChange={({ detail }) =>
                  onChange({ promptAttackStrength: detail.selectedOption.value as FilterStrength })
                }
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      <TierField
        policy="contentFilters"
        value={values.tiers.contentFilters}
        errorText={tierError}
        onChange={(contentFilters) => onChange({ tiers: { ...values.tiers, contentFilters } })}
      />
    </SpaceBetween>
  );
}
