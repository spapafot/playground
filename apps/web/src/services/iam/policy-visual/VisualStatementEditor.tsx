import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ACCESS_LEVEL_LABELS, ACCESS_LEVELS, type PolicyService } from './policy-actions-api';
import {
  CONDITION_OPERATORS,
  type ConditionDraft,
  type Effect,
  type VisualStatement,
} from './policy-visual-model';

const EMPTY_CONDITION: ConditionDraft = { operator: 'StringEquals', key: '', values: '' };
const ACTION_TOKEN_LIMIT = 8;

function actionOptions(service: PolicyService): MultiselectProps.OptionGroup[] {
  return ACCESS_LEVELS.map((level) => ({
    label: ACCESS_LEVEL_LABELS[level],
    options: service.actions
      .filter((action) => action.accessLevel === level)
      .map((action) => ({ value: action.name, label: action.name })),
  })).filter((group) => group.options.length > 0);
}

interface VisualStatementEditorProps {
  statement: VisualStatement;
  catalog: PolicyService[];
  errors?: { service?: string; actions?: string };
  onChange: (statement: VisualStatement) => void;
}

/** One statement of the visual editor: effect, service, actions, resources and conditions. */
export function VisualStatementEditor({
  statement,
  catalog,
  errors = {},
  onChange,
}: VisualStatementEditorProps) {
  const service = catalog.find((entry) => entry.prefix === statement.service);
  const serviceOptions = catalog.map((entry) => ({
    value: entry.prefix,
    label: entry.name,
    description: entry.prefix,
  }));
  // A statement read from JSON can name a service or actions the catalog does not list
  const selectedService = service
    ? { value: service.prefix, label: service.name }
    : statement.service
      ? { value: statement.service, label: statement.service }
      : null;
  const change = (update: Partial<VisualStatement>) => onChange({ ...statement, ...update });
  const verb = statement.effect === 'Allow' ? 'allowed' : 'denied';

  return (
    <SpaceBetween size="l">
      <FormField label="Effect">
        <RadioGroup
          value={statement.effect}
          onChange={({ detail }) => change({ effect: detail.value as Effect })}
          items={[
            { value: 'Allow', label: 'Allow' },
            { value: 'Deny', label: 'Deny' },
          ]}
        />
      </FormField>
      <FormField
        label="Service"
        description="Specify the service the statement applies to."
        errorText={errors.service}
      >
        <Select
          selectedOption={selectedService}
          placeholder="Choose a service"
          filteringType="auto"
          options={serviceOptions}
          onChange={({ detail }) =>
            change({
              service: detail.selectedOption.value ?? '',
              allActions: false,
              actions: [],
            })
          }
        />
      </FormField>
      {statement.service !== '' && (
        <SpaceBetween size="l">
          <FormField
            label={`Actions ${verb}`}
            description={`Specify actions from the service to be ${verb}.`}
            errorText={errors.actions}
          >
            <SpaceBetween size="xs">
              <Checkbox
                checked={statement.allActions}
                onChange={({ detail }) => change({ allActions: detail.checked, actions: [] })}
              >
                All {service?.name ?? statement.service} actions ({statement.service}:*)
              </Checkbox>
              {!statement.allActions && (
                <Multiselect
                  ariaLabel="Actions"
                  placeholder="Choose actions"
                  filteringType="auto"
                  filteringPlaceholder="Find actions"
                  virtualScroll
                  tokenLimit={ACTION_TOKEN_LIMIT}
                  options={service ? actionOptions(service) : []}
                  selectedOptions={statement.actions.map((name) => ({ value: name, label: name }))}
                  onChange={({ detail }) =>
                    change({
                      actions: detail.selectedOptions.map((option) => option.value ?? ''),
                    })
                  }
                  i18nStrings={{
                    tokenLimitShowMore: 'Show more',
                    tokenLimitShowFewer: 'Show fewer',
                  }}
                />
              )}
            </SpaceBetween>
          </FormField>
          <FormField label="Resources">
            <SpaceBetween size="xs">
              <RadioGroup
                value={statement.allResources ? 'all' : 'specific'}
                onChange={({ detail }) =>
                  change({ allResources: detail.value === 'all', resources: [] })
                }
                items={[
                  {
                    value: 'specific',
                    label: 'Specific',
                    description: 'Name the resources by ARN.',
                  },
                  {
                    value: 'all',
                    label: 'All',
                    description: 'The statement applies to every resource.',
                  },
                ]}
              />
              {!statement.allResources && (
                <AttributeEditor
                  items={statement.resources}
                  addButtonText="Add ARN"
                  removeButtonText="Remove"
                  empty={<Box>No resources. Add an ARN, or choose All.</Box>}
                  onAddButtonClick={() => change({ resources: [...statement.resources, ''] })}
                  onRemoveButtonClick={({ detail }) =>
                    change({
                      resources: statement.resources.filter(
                        (_arn, index) => index !== detail.itemIndex,
                      ),
                    })
                  }
                  definition={[
                    {
                      label: 'ARN',
                      control: (arn, index) => (
                        <Input
                          ariaLabel={`Resource ARN ${index + 1}`}
                          value={arn}
                          placeholder="arn:aws:sqs:us-east-1:000000000000:queue-name"
                          onChange={({ detail }) =>
                            change({
                              resources: statement.resources.map((current, currentIndex) =>
                                currentIndex === index ? detail.value : current,
                              ),
                            })
                          }
                        />
                      ),
                    },
                  ]}
                />
              )}
            </SpaceBetween>
          </FormField>
          <FormField
            label={
              <span>
                Request conditions - <i>optional</i>
              </span>
            }
            description="Separate several values with commas."
          >
            <AttributeEditor
              items={statement.conditions}
              addButtonText="Add condition"
              removeButtonText="Remove"
              empty={<Box>No conditions.</Box>}
              onAddButtonClick={() =>
                change({ conditions: [...statement.conditions, EMPTY_CONDITION] })
              }
              onRemoveButtonClick={({ detail }) =>
                change({
                  conditions: statement.conditions.filter(
                    (_condition, index) => index !== detail.itemIndex,
                  ),
                })
              }
              definition={[
                {
                  label: 'Condition key',
                  control: (condition, index) => (
                    <Input
                      ariaLabel={`Condition key ${index + 1}`}
                      value={condition.key}
                      placeholder="aws:SourceIp"
                      onChange={({ detail }) => changeCondition(index, { key: detail.value })}
                    />
                  ),
                },
                {
                  label: 'Operator',
                  control: (condition, index) => (
                    <Select
                      ariaLabel={`Operator ${index + 1}`}
                      selectedOption={{ value: condition.operator, label: condition.operator }}
                      options={[...new Set([...CONDITION_OPERATORS, condition.operator])].map(
                        (operator) => ({ value: operator, label: operator }),
                      )}
                      onChange={({ detail }) =>
                        changeCondition(index, { operator: detail.selectedOption.value ?? '' })
                      }
                    />
                  ),
                },
                {
                  label: 'Value',
                  control: (condition, index) => (
                    <Input
                      ariaLabel={`Condition value ${index + 1}`}
                      value={condition.values}
                      onChange={({ detail }) => changeCondition(index, { values: detail.value })}
                    />
                  ),
                },
              ]}
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );

  function changeCondition(index: number, update: Partial<ConditionDraft>): void {
    change({
      conditions: statement.conditions.map((condition, conditionIndex) =>
        conditionIndex === index ? { ...condition, ...update } : condition,
      ),
    });
  }
}
