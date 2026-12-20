import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo } from 'react';

import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { TagsEditor } from '../../../components/TagsEditor';
import { useMetrics } from '../metrics/metrics-queries';
import {
  METRIC_STREAMS_PRINCIPAL,
  OUTPUT_FORMAT_OPTIONS,
  type MetricStreamFormErrors,
  type MetricStreamFormValues,
  type NamespaceFilterDraft,
  type StatisticsDraft,
} from './metric-stream-model';
import type { MetricStreamFilterMode, MetricStreamOutputFormat } from './metric-streams-types';

interface MetricStreamFormFieldsProps {
  values: MetricStreamFormValues;
  onChange: (changes: Partial<MetricStreamFormValues>) => void;
  errors: MetricStreamFormErrors;
  /** The name and tags are set when the stream is created. */
  isCreate: boolean;
  defaultRoleName: string;
}

const FILTER_MODE_ITEMS: { value: MetricStreamFilterMode; label: string; description: string }[] = [
  {
    value: 'all',
    label: 'All metrics',
    description: 'Stream every metric of the account, including metrics added later.',
  },
  {
    value: 'include',
    label: 'Include namespaces',
    description: 'Stream only the metrics of the namespaces you list.',
  },
  {
    value: 'exclude',
    label: 'Exclude namespaces',
    description: 'Stream every metric except those of the namespaces you list.',
  },
];

const EMPTY_FILTER: NamespaceFilterDraft = { namespace: '', metricNames: '' };
const EMPTY_STATISTICS: StatisticsDraft = { namespace: '', metricName: '', statistics: '' };

function replaceAt<Item>(items: readonly Item[], index: number, changes: Partial<Item>): Item[] {
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...changes } : item));
}

/** The settings of the create and edit pages (built without a capture). */
export function MetricStreamFormFields({
  values,
  onChange,
  errors,
  isCreate,
  defaultRoleName,
}: MetricStreamFormFieldsProps) {
  const metrics = useMetrics();
  const namespaceOptions = useMemo(
    () =>
      [...new Set((metrics.data ?? []).map((metric) => metric.namespace))]
        .sort((first, second) => first.localeCompare(second))
        .map((namespace) => ({ value: namespace })),
    [metrics.data],
  );
  const selectedFormat = OUTPUT_FORMAT_OPTIONS.find(
    (option) => option.value === values.outputFormat,
  );

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Choose which metrics stream continuously to the destination."
          >
            Metrics to be streamed
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField errorText={errors.filters}>
            <RadioGroup
              ariaLabel="Metrics to be streamed"
              value={values.filterMode}
              items={FILTER_MODE_ITEMS}
              onChange={({ detail }) =>
                onChange({ filterMode: detail.value as MetricStreamFilterMode })
              }
            />
          </FormField>
          {values.filterMode !== 'all' && (
            <AttributeEditor<NamespaceFilterDraft>
              items={values.filters}
              addButtonText="Add namespace"
              removeButtonText="Remove"
              empty="No namespaces added."
              onAddButtonClick={() => onChange({ filters: [...values.filters, EMPTY_FILTER] })}
              onRemoveButtonClick={({ detail }) =>
                onChange({
                  filters: values.filters.filter((_filter, index) => index !== detail.itemIndex),
                })
              }
              definition={[
                {
                  label: 'Namespace',
                  errorText: (_filter, index) => errors.filterRows?.[index],
                  control: (filter, index) => (
                    <Autosuggest
                      value={filter.namespace}
                      options={namespaceOptions}
                      placeholder="Enter a namespace"
                      enteredTextLabel={(text) => `Use: "${text}"`}
                      empty="No namespaces with metrics"
                      onChange={({ detail }) =>
                        onChange({
                          filters: replaceAt(values.filters, index, { namespace: detail.value }),
                        })
                      }
                    />
                  ),
                },
                {
                  label: 'Metric names - optional',
                  control: (filter, index) => (
                    <Input
                      value={filter.metricNames}
                      placeholder="All metrics of the namespace"
                      onChange={({ detail }) =>
                        onChange({
                          filters: replaceAt(values.filters, index, {
                            metricNames: detail.value,
                          }),
                        })
                      }
                    />
                  ),
                },
              ]}
              additionalInfo="Separate metric names with commas. Leave them empty to include every metric of the namespace."
            />
          )}
        </SpaceBetween>
      </Container>

      <Container
        header={
          <Header
            variant="h2"
            description="Percentiles and other extended statistics to stream for some metrics. Minimum, maximum, sample count and sum are always streamed."
          >
            Additional statistics - <i>optional</i>
          </Header>
        }
      >
        <AttributeEditor<StatisticsDraft>
          items={values.additionalStatistics}
          addButtonText="Add additional statistics"
          removeButtonText="Remove"
          empty="No additional statistics."
          onAddButtonClick={() =>
            onChange({ additionalStatistics: [...values.additionalStatistics, EMPTY_STATISTICS] })
          }
          onRemoveButtonClick={({ detail }) =>
            onChange({
              additionalStatistics: values.additionalStatistics.filter(
                (_row, index) => index !== detail.itemIndex,
              ),
            })
          }
          definition={[
            {
              label: 'Namespace',
              errorText: (_row, index) => errors.statisticRows?.[index]?.namespace,
              control: (row, index) => (
                <Autosuggest
                  value={row.namespace}
                  options={namespaceOptions}
                  placeholder="Enter a namespace"
                  enteredTextLabel={(text) => `Use: "${text}"`}
                  empty="No namespaces with metrics"
                  onChange={({ detail }) =>
                    onChange({
                      additionalStatistics: replaceAt(values.additionalStatistics, index, {
                        namespace: detail.value,
                      }),
                    })
                  }
                />
              ),
            },
            {
              label: 'Metric name',
              errorText: (_row, index) => errors.statisticRows?.[index]?.metricName,
              control: (row, index) => (
                <Input
                  value={row.metricName}
                  onChange={({ detail }) =>
                    onChange({
                      additionalStatistics: replaceAt(values.additionalStatistics, index, {
                        metricName: detail.value,
                      }),
                    })
                  }
                />
              ),
            },
            {
              label: 'Statistics',
              errorText: (_row, index) => errors.statisticRows?.[index]?.statistics,
              control: (row, index) => (
                <Input
                  value={row.statistics}
                  placeholder="p99, p50"
                  onChange={({ detail }) =>
                    onChange({
                      additionalStatistics: replaceAt(values.additionalStatistics, index, {
                        statistics: detail.value,
                      }),
                    })
                  }
                />
              ),
            },
          ]}
        />
      </Container>

      <Container
        header={
          <Header
            variant="h2"
            description="The metric stream sends its records to an Amazon Data Firehose stream."
          >
            Destination
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Firehose stream ARN"
            description="Playground can't create Firehose streams. Enter the ARN of an existing stream."
            errorText={errors.firehoseArn}
          >
            <Input
              value={values.firehoseArn}
              ariaLabel="Firehose stream ARN"
              placeholder="arn:aws:firehose:<region>:<account id>:deliverystream/<name>"
              onChange={({ detail }) => onChange({ firehoseArn: detail.value })}
            />
          </FormField>
          <FormField label="Output format">
            <Select
              ariaLabel="Output format"
              selectedOption={selectedFormat ?? null}
              options={OUTPUT_FORMAT_OPTIONS.map((option) => ({ ...option }))}
              onChange={({ detail }) =>
                onChange({
                  outputFormat: detail.selectedOption.value as MetricStreamOutputFormat,
                })
              }
            />
          </FormField>
          <ServiceRoleField
            value={values.role}
            defaultRoleName={defaultRoleName}
            errorText={errors.role}
            serviceId="cloudwatch"
            servicePrincipal={METRIC_STREAMS_PRINCIPAL}
            onChange={(role) => onChange({ role })}
          />
        </SpaceBetween>
      </Container>

      {isCreate && (
        <Container header={<Header variant="h2">Metric stream name</Header>}>
          <FormField
            label="Metric stream name"
            constraintText="Up to 255 letters, numbers, hyphens (-) and underscores (_). The name can't be changed later."
            errorText={errors.name}
          >
            <Input
              value={values.name}
              ariaLabel="Metric stream name"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
        </Container>
      )}

      {isCreate && (
        <Container
          header={
            <Header variant="h2">
              Tags - <i>optional</i>
            </Header>
          }
        >
          <TagsEditor
            tags={values.tags}
            keyErrors={errors.tags}
            empty="No tags are associated with this metric stream."
            onChange={(tags) => onChange({ tags })}
          />
        </Container>
      )}
    </SpaceBetween>
  );
}
