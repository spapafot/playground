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
  changeStatement,
  CONDITION_OPERATORS,
  type ConditionDraft,
  type Effect,
  findConditionErrors,
  findResourceErrors,
  findStatementGap,
  type StatementFields,
  type VisualStatement,
} from './policy-visual-model';

const INCOMPLETE_CONDITIONS_NOTE =
  'The policy keeps its last complete conditions until every row here is complete.';
const INCOMPLETE_RESOURCES_NOTE =
  'The policy keeps its last complete resources until every row here has an ARN.';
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
  /** After a save was refused: each field says what it still needs. */
  showErrors?: boolean;
  onChange: (statement: VisualStatement) => void;
}

/** One statement of the visual editor: effect, service, actions, resources and conditions. */
export function VisualStatementEditor({
  statement,
  catalog,
  showErrors = false,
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
  const change = (update: Partial<StatementFields>) => onChange(changeStatement(statement, update));
  const gap = showErrors ? findStatementGap(statement) : null;
  const resourceErrors = findResourceErrors(statement);
  const conditionErrors = findConditionErrors(statement.conditions);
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
        errorText={gap === 'service' ? 'Choose a service.' : undefined}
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
            errorText={gap === 'actions' ? 'Choose at least one action.' : undefined}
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
          <FormField
            label="Resources"
            errorText={gap === 'resources' ? 'Add an ARN, or choose All.' : undefined}
          >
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
                  additionalInfo={
                    resourceErrors.some(Boolean) ? INCOMPLETE_RESOURCES_NOTE : undefined
                  }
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
                      errorText: (_arn, index) => (showErrors ? resourceErrors[index] : undefined),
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
              additionalInfo={
                conditionErrors.some((errors) => Object.keys(errors).length > 0)
                  ? INCOMPLETE_CONDITIONS_NOTE
                  : undefined
              }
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
                  // Said at once, as two rows can't both be in the policy
                  errorText: (_condition, index) =>
                    conditionErrors[index]?.duplicate ??
                    (showErrors ? conditionErrors[index]?.key : undefined),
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
                  errorText: (_condition, index) =>
                    showErrors ? conditionErrors[index]?.operator : undefined,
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
                  errorText: (_condition, index) =>
                    showErrors ? conditionErrors[index]?.values : undefined,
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
