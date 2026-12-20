import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_WAF_FILTER, type WafFilterValues } from './rule-delivery-form';
import type { DeliveryFieldsProps } from './RuleDeliveryFields';
import {
  FILTER_BEHAVIOR_OPTIONS,
  FILTER_REQUIREMENT_OPTIONS,
  WAF_ACTION_OPTIONS,
} from './telemetry-labels';

function selected(
  options: readonly SelectProps.Option[],
  value: string,
): SelectProps.Option | null {
  return options.find((option) => option.value === value) ?? null;
}

/** WAF logging: the request fields to redact and the filters that keep or drop log records. */
export function WafLoggingContainer({ values, errors, onChange }: DeliveryFieldsProps) {
  function changeFilter(index: number, changes: Partial<WafFilterValues>): void {
    onChange({
      wafFilters: values.wafFilters.map((filter, position) =>
        position === index ? { ...filter, ...changes } : filter,
      ),
    });
  }

  return (
    <Container header={<Header variant="h2">WAF logging</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Redacted fields - optional"
          description="Parts of each web request that the logs leave out."
        >
          <SpaceBetween size="xxs">
            <Checkbox
              checked={values.redactUriPath}
              onChange={({ detail }) => onChange({ redactUriPath: detail.checked })}
            >
              URI path
            </Checkbox>
            <Checkbox
              checked={values.redactQueryString}
              onChange={({ detail }) => onChange({ redactQueryString: detail.checked })}
            >
              Query string
            </Checkbox>
            <Checkbox
              checked={values.redactMethod}
              onChange={({ detail }) => onChange({ redactMethod: detail.checked })}
            >
              HTTP method
            </Checkbox>
          </SpaceBetween>
        </FormField>
        <FormField
          label="Redacted headers - optional"
          description="Header names separated by commas."
          errorText={errors.redactedHeaders}
        >
          <Input
            value={values.redactedHeaders}
            placeholder="authorization, cookie"
            onChange={({ detail }) => onChange({ redactedHeaders: detail.value })}
          />
        </FormField>
        <FormField
          label="Filters - optional"
          description="Each filter keeps or drops the log records that match its conditions: rule actions and labels."
          stretch
        >
          <AttributeEditor<WafFilterValues>
            items={values.wafFilters}
            addButtonText="Add filter"
            removeButtonText="Remove"
            empty="No filters. The logs keep every record."
            onAddButtonClick={() =>
              onChange({ wafFilters: [...values.wafFilters, { ...EMPTY_WAF_FILTER }] })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({
                wafFilters: values.wafFilters.filter(
                  (_filter, index) => index !== detail.itemIndex,
                ),
              })
            }
            definition={[
              {
                label: 'Behavior',
                control: (filter, index) => (
                  <Select
                    selectedOption={selected(FILTER_BEHAVIOR_OPTIONS, filter.behavior)}
                    options={FILTER_BEHAVIOR_OPTIONS}
                    onChange={({ detail }) =>
                      changeFilter(index, { behavior: detail.selectedOption.value ?? '' })
                    }
                  />
                ),
              },
              {
                label: 'Requirement',
                control: (filter, index) => (
                  <Select
                    selectedOption={selected(FILTER_REQUIREMENT_OPTIONS, filter.requirement)}
                    options={FILTER_REQUIREMENT_OPTIONS}
                    onChange={({ detail }) =>
                      changeFilter(index, { requirement: detail.selectedOption.value ?? '' })
                    }
                  />
                ),
              },
              {
                label: 'Rule actions',
                control: (filter, index) => (
                  <Multiselect
                    selectedOptions={WAF_ACTION_OPTIONS.filter((option) =>
                      filter.actions.includes(option.value),
                    )}
                    options={WAF_ACTION_OPTIONS}
                    placeholder="Choose rule actions"
                    onChange={({ detail }) =>
                      changeFilter(index, {
                        actions: detail.selectedOptions.flatMap((option) =>
                          option.value ? [option.value] : [],
                        ),
                      })
                    }
                  />
                ),
              },
              {
                label: 'Labels',
                errorText: (_filter, index) => errors[`wafFilters.${index}`],
                control: (filter, index) => (
                  <Input
                    value={filter.labels}
                    placeholder="awswaf:managed:aws:bot-control"
                    onChange={({ detail }) => changeFilter(index, { labels: detail.value })}
                  />
                ),
              },
            ]}
          />
        </FormField>
        {values.wafFilters.length > 0 && (
          <FormField
            label="Default behavior"
            description="What happens to log records that match no filter."
          >
            <Select
              selectedOption={selected(FILTER_BEHAVIOR_OPTIONS, values.wafDefaultBehavior)}
              options={FILTER_BEHAVIOR_OPTIONS}
              onChange={({ detail }) =>
                onChange({ wafDefaultBehavior: detail.selectedOption.value ?? '' })
              }
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
