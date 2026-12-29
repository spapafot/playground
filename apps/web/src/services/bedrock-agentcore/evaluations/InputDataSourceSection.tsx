import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { CollapsibleSection } from '../components/CollapsibleSection';
import type { LogGroupChoice } from '../components/log-groups';
import type { ConfigurationFormErrors, ConfigurationFormValues } from './configuration-form';
import './evaluations.css';

const MAX_LOG_GROUPS = 5;
const NAME_RULE =
  'Use letters, numbers, periods (.), hyphens (-), underscores (_), forward slashes (/), and number signs (#).';

/** The fields of each choice. Those of a log group are built without a capture. */
const CHOICES: Record<
  LogGroupChoice,
  { label: string; plural: string; placeholder: string; constraint: string }
> = {
  NAMES: {
    label: 'Cloudwatch log group',
    plural: 'Cloudwatch log groups',
    placeholder: 'Enter Cloudwatch log group',
    constraint: `The log group must exist. ${NAME_RULE}`,
  },
  PREFIXES: {
    label: 'Cloudwatch log group prefix',
    plural: 'Cloudwatch log group prefixes',
    placeholder: 'Enter Cloudwatch log group prefix',
    constraint: NAME_RULE,
  },
};

interface InputDataSourceSectionProps {
  values: ConfigurationFormValues;
  errors: ConfigurationFormErrors | null;
  onChange: (changes: Partial<ConfigurationFormValues>) => void;
}

function LogGroupRows({ values, errors, onChange }: InputDataSourceSectionProps) {
  const { label, plural, placeholder, constraint } = CHOICES[values.logGroupChoice];
  // The form keeps the names as lines, an empty line for a new one
  const names = values.logGroups.split('\n');
  const free = Math.max(MAX_LOG_GROUPS - names.length, 0);
  const update = (next: string[]) => onChange({ logGroups: next.join('\n') });
  return (
    <SpaceBetween size="m">
      <FormField label={label} constraintText={constraint} errorText={errors?.logGroups}>
        <SpaceBetween size="xs">
          {names.map((name, index) => (
            <div key={index} className="evaluation-log-group">
              <div className="evaluation-log-group__input">
                <Input
                  value={name}
                  placeholder={placeholder}
                  ariaLabel={names.length > 1 ? `${label} ${index + 1}` : label}
                  onChange={({ detail }) =>
                    update(names.map((other, at) => (at === index ? detail.value : other)))
                  }
                />
              </div>
              {names.length > 1 && (
                <Button
                  formAction="none"
                  iconName="remove"
                  ariaLabel={`Remove ${label} ${index + 1}`}
                  onClick={() => update(names.filter((_name, at) => at !== index))}
                />
              )}
            </div>
          ))}
        </SpaceBetween>
      </FormField>
      <SpaceBetween size="xxs">
        <Button
          formAction="none"
          iconName="add-plus"
          disabled={free === 0}
          onClick={() => update([...names, ''])}
        >
          Add {label}
        </Button>
        <Box variant="small" color="text-body-secondary">
          {`You can add ${free} more ${free === 1 ? label : plural}`}
        </Box>
      </SpaceBetween>
    </SpaceBetween>
  );
}

/** "Input data source": the log groups with the traces and the agent that wrote them. */
export function InputDataSourceSection(props: InputDataSourceSectionProps) {
  const { values, errors, onChange } = props;
  return (
    <CollapsibleSection
      header="Input data source"
      hasError={Boolean(errors?.logGroups ?? errors?.serviceName)}
    >
      <SpaceBetween size="l">
        <FormField label="Data source">
          <Tiles
            columns={2}
            value={values.logGroupChoice}
            onChange={({ detail }) => onChange({ logGroupChoice: detail.value as LogGroupChoice })}
            items={[
              {
                value: 'NAMES',
                label: 'Select a Cloudwatch log group',
                description: 'Refer to Cloudwatch log groups if you are using an external agent',
              },
              {
                value: 'PREFIXES',
                label: 'Define with a Cloudwatch log group prefix',
                description: 'Select log groups with a shared prefix naming pattern.',
              },
            ]}
          />
        </FormField>
        <LogGroupRows {...props} />
        <FormField
          label="Service name"
          description="Service name from agent observability configuration. This should match the service.name resource attribute in your agent traces."
          constraintText="Format: ${agentName}.${endpointName}"
          errorText={errors?.serviceName}
        >
          <Input
            value={values.serviceName}
            placeholder="Enter service name"
            onChange={({ detail }) => onChange({ serviceName: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </CollapsibleSection>
  );
}
