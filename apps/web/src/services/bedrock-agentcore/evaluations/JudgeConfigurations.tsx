import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { ModelField } from '../components/ModelField';
import { SubSection } from '../components/SubSection';
import type { EvaluatorFormErrors, EvaluatorFormValues } from './evaluator-form';

type Parameter = 'temperature' | 'topP' | 'maxTokens';

interface ParameterTexts {
  id: Parameter;
  toggle: string;
  label: string;
  constraint: string;
  /** What the field starts with once it is switched on. */
  initial: string;
}

/** The fields behind the switches are built without a capture. */
const GROUPS: { header: string; parameters: ParameterTexts[] }[] = [
  {
    header: 'Randomness and diversity',
    parameters: [
      {
        id: 'temperature',
        toggle: 'Set temperature',
        label: 'Temperature',
        constraint: 'From 0 to 1.',
        initial: '0',
      },
      {
        id: 'topP',
        toggle: 'Set top P',
        label: 'Top P',
        constraint: 'From 0 to 1.',
        initial: '1',
      },
    ],
  },
  {
    header: 'Length',
    parameters: [
      {
        id: 'maxTokens',
        toggle: 'Set max. output tokens',
        label: 'Max. output tokens',
        constraint: 'A whole number from 1.',
        initial: '1024',
      },
    ],
  },
];

interface JudgeConfigurationsProps {
  values: EvaluatorFormValues;
  errors: EvaluatorFormErrors | null;
  onChange: (changes: Partial<EvaluatorFormValues>) => void;
}

/** "Configurations" beside the instruction: the model of the judge and its parameters. */
export function JudgeConfigurations({ values, errors, onChange }: JudgeConfigurationsProps) {
  // A field that the user emptied stays until its switch is turned off
  const [switchedOn, setSwitchedOn] = useState<readonly Parameter[]>([]);
  const isOn = (id: Parameter) => values[id] !== '' || switchedOn.includes(id);

  function toggle({ id, initial }: ParameterTexts, turnedOn: boolean): void {
    setSwitchedOn((current) => {
      const others = current.filter((other) => other !== id);
      return turnedOn ? [...others, id] : others;
    });
    onChange({ [id]: turnedOn ? initial : '' });
  }

  function reset(): void {
    setSwitchedOn([]);
    onChange({ temperature: '', topP: '', maxTokens: '' });
  }

  const parameters = GROUPS.flatMap((group) => group.parameters);
  return (
    <SpaceBetween size="m">
      <Header variant="h3">Configurations</Header>
      <ModelField
        value={values.modelId}
        onChange={(modelId) => onChange({ modelId })}
        errorText={errors?.modelId}
      />
      <Header
        variant="h3"
        actions={
          <Button
            formAction="none"
            variant="link"
            disabled={!parameters.some(({ id }) => isOn(id))}
            onClick={reset}
          >
            Reset
          </Button>
        }
      >
        Inference parameters
      </Header>
      {GROUPS.map((group) => (
        <SubSection
          key={group.header}
          header={group.header}
          hasError={group.parameters.some(({ id }) => Boolean(errors?.[id]))}
        >
          <SpaceBetween size="s">
            {group.parameters.map((parameter) => (
              <SpaceBetween key={parameter.id} size="xs">
                <Toggle
                  checked={isOn(parameter.id)}
                  onChange={({ detail }) => toggle(parameter, detail.checked)}
                >
                  {parameter.toggle}
                </Toggle>
                {isOn(parameter.id) && (
                  <FormField
                    constraintText={parameter.constraint}
                    errorText={errors?.[parameter.id]}
                    stretch
                  >
                    <Input
                      value={values[parameter.id]}
                      ariaLabel={parameter.label}
                      inputMode="decimal"
                      onChange={({ detail }) => onChange({ [parameter.id]: detail.value })}
                    />
                  </FormField>
                )}
              </SpaceBetween>
            ))}
          </SpaceBetween>
        </SubSection>
      ))}
    </SpaceBetween>
  );
}
