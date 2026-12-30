import { ValueSelect } from '../components/ValueSelect';
import { ACTION_LABELS, type ActionType } from './action-draft';

const ACTION_DESCRIPTIONS: Readonly<Record<ActionType, string>> = {
  Block: 'Terminates the connection immediately and displays a block page.',
  Challenge:
    'Validates legitimate browser behavior using a JavaScript challenge before granting access.',
  Captcha: 'Presents a human verification challenge that must be completed before granting access.',
  Count: 'Allows the request but logs the incident for monitoring and analysis purposes.',
  Allow: 'Bypasses all remaining WAF rules and permits the request to proceed.',
};

const ACTION_TYPES = Object.keys(ACTION_LABELS) as ActionType[];

interface ActionSelectProps {
  value: ActionType;
  onChange: (type: ActionType) => void;
}

export function ActionSelect({ value, onChange }: ActionSelectProps) {
  return (
    <ValueSelect
      label="Action"
      value={value}
      options={ACTION_TYPES.map((type) => ({
        value: type,
        label: ACTION_LABELS[type],
        description: ACTION_DESCRIPTIONS[type],
      }))}
      constraintText={
        value === 'Captcha' || value === 'Challenge'
          ? 'The emulator answers with the status code of AWS, but its page has no puzzle or challenge to pass.'
          : undefined
      }
      onChange={(type) => onChange(ACTION_TYPES.find((known) => known === type) ?? 'Block')}
    />
  );
}
