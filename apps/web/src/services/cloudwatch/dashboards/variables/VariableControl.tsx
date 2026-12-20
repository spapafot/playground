import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { VariableState } from './use-dashboard-variables';

/** Menus with more values than this get a filter box. */
const FILTER_THRESHOLD = 10;

interface VariableTextInputProps {
  value: string;
  onChange: (value: string) => void;
}

/** Text applies on Enter or when the field loses focus, not on every key. */
function VariableTextInput({ value, onChange }: VariableTextInputProps) {
  const [text, setText] = useState(value);
  const commit = () => {
    if (text !== value) onChange(text);
  };
  return (
    <Input
      value={text}
      onChange={({ detail }) => setText(detail.value)}
      onBlur={commit}
      onKeyDown={({ detail }) => {
        if (detail.key === 'Enter') commit();
      }}
    />
  );
}

interface VariableControlProps {
  state: VariableState;
  onChange: (value: string) => void;
}

/** A variable's text input, select menu or radio buttons. */
export function VariableControl({ state, onChange }: VariableControlProps) {
  const { variable, options, value, isLoading } = state;
  if (variable.inputType === 'input') {
    // A new value from outside (the address, a reset) starts the field over
    return <VariableTextInput key={value ?? ''} value={value ?? ''} onChange={onChange} />;
  }
  const items = options.map((option) => ({
    value: option.value,
    label: option.label ?? option.value,
  }));
  if (variable.inputType === 'radio') {
    return (
      <RadioGroup
        direction="horizontal"
        value={value}
        items={items}
        onChange={({ detail }) => onChange(detail.value)}
      />
    );
  }
  return (
    <Select
      selectedOption={items.find((item) => item.value === value) ?? null}
      options={items}
      placeholder="Choose a value"
      statusType={isLoading ? 'loading' : 'finished'}
      loadingText="Loading values"
      empty="No values found"
      filteringType={items.length > FILTER_THRESHOLD ? 'auto' : 'none'}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
    />
  );
}

interface DashboardVariablesBarProps {
  states: readonly VariableState[];
  onChange: (id: string, value: string) => void;
}

/** The visible variables at the top of the dashboard, as the console shows them. */
export function DashboardVariablesBar({ states, onChange }: DashboardVariablesBarProps) {
  const visible = states.filter((state) => state.variable.visible);
  if (visible.length === 0) return null;
  return (
    <div role="group" aria-label="Dashboard variables" className="lc-cw-dashboard-variables">
      <SpaceBetween direction="horizontal" size="l">
        {visible.map((state) => (
          <div key={state.variable.index} className="lc-cw-dashboard-variable">
            <FormField label={state.variable.label}>
              <VariableControl
                state={state}
                onChange={(value) => onChange(state.variable.id, value)}
              />
            </FormField>
          </div>
        ))}
      </SpaceBetween>
    </div>
  );
}
