import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { RiskSettingsErrors, RiskSettingsFormValue } from './risk-settings-form';

type IpExceptions = Pick<RiskSettingsFormValue, 'allowedIpRanges' | 'blockedIpRanges'>;

interface IpRangeListProps {
  /** Names each input ("Always-allow range 1") so it can be told apart. */
  name: string;
  ranges: string[];
  itemErrors: (string | undefined)[];
  onChange: (ranges: string[]) => void;
}

function IpRangeList({ name, ranges, itemErrors, onChange }: IpRangeListProps) {
  return (
    <AttributeEditor<{ range: string }>
      items={ranges.map((range) => ({ range }))}
      definition={[
        {
          label: 'IP address range',
          control: (item, index) => (
            <Input
              value={item.range}
              placeholder="192.0.2.0/24"
              ariaLabel={`${name} range ${index + 1}`}
              onChange={({ detail }) =>
                onChange(ranges.map((range, other) => (other === index ? detail.value : range)))
              }
            />
          ),
          errorText: (_item, index) => itemErrors[index],
        },
      ]}
      addButtonText={`Add ${name.toLowerCase()} range`}
      removeButtonText="Remove"
      empty="No IP address ranges"
      onAddButtonClick={() => onChange([...ranges, ''])}
      onRemoveButtonClick={({ detail }) =>
        onChange(ranges.filter((_range, index) => index !== detail.itemIndex))
      }
    />
  );
}

interface IpExceptionsFieldsProps {
  value: IpExceptions;
  errors?: RiskSettingsErrors;
  onChange: (change: Partial<IpExceptions>) => void;
}

export function IpExceptionsFields({ value, errors, onChange }: IpExceptionsFieldsProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Always allow or always block the sign-ins from ranges of IP addresses, in CIDR notation."
        >
          IP address exceptions
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Always-allow"
          description="Sign-ins from these IP addresses get no risk evaluation."
          errorText={errors?.ipRangeCount}
        >
          <IpRangeList
            name="Always-allow"
            ranges={value.allowedIpRanges}
            itemErrors={errors?.allowedIpRanges ?? []}
            onChange={(allowedIpRanges) => onChange({ allowedIpRanges })}
          />
        </FormField>
        <FormField
          stretch
          label="Always-block"
          description="Cognito refuses every sign-in from these IP addresses."
        >
          <IpRangeList
            name="Always-block"
            ranges={value.blockedIpRanges}
            itemErrors={errors?.blockedIpRanges ?? []}
            onChange={(blockedIpRanges) => onChange({ blockedIpRanges })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
