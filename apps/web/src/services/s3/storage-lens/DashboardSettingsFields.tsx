import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { useBuckets } from '../../../api/queries';
import {
  METRIC_CATEGORIES,
  METRIC_CATEGORY_LABELS,
  PREFIX_DEPTH_RANGE,
  PREFIX_THRESHOLD_RANGE,
  SCOPE_LABELS,
  TIER_LABELS,
  type DashboardFormErrors,
  type DashboardFormValues,
  type StorageLensTier,
} from './storage-lens-form';
import type { MetricCategory, ScopeMode } from './storage-lens-types';
import { StorageLensGroupFields } from './StorageLensGroupFields';

export interface SettingsSectionProps {
  form: DashboardFormValues;
  /** Empty until the form was submitted. */
  errors: DashboardFormErrors;
  onChange: (update: Partial<DashboardFormValues>) => void;
}

export function ScopeSection({ form, errors, onChange }: SettingsSectionProps) {
  const { data: buckets, error, isPending } = useBuckets();

  return (
    <Container header={<Header variant="h2">Dashboard scope</Header>}>
      <SpaceBetween size="l">
        <FormField label="Buckets">
          <RadioGroup
            value={form.scopeMode}
            items={Object.entries(SCOPE_LABELS).map(([value, label]) => ({ value, label }))}
            onChange={({ detail }) => onChange({ scopeMode: detail.value as ScopeMode })}
          />
        </FormField>
        {form.scopeMode !== 'all' && (
          <FormField
            label={form.scopeMode === 'include' ? 'Buckets to include' : 'Buckets to exclude'}
            constraintText="You can choose up to 50 buckets."
            errorText={errors.scopeBuckets}
          >
            <Multiselect
              selectedOptions={form.scopeBuckets.map((name) => ({ value: name, label: name }))}
              options={(buckets ?? []).map(({ name }) => ({ value: name, label: name }))}
              onChange={({ detail }) =>
                onChange({
                  scopeBuckets: detail.selectedOptions.map(({ value }) => value ?? ''),
                })
              }
              placeholder="Choose buckets"
              filteringType="auto"
              filteringAriaLabel="Find buckets"
              statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
              loadingText="Loading buckets"
              errorText="The buckets could not be loaded."
              empty="No buckets"
              deselectAriaLabel={({ label }) => `Remove ${label}`}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

function toggleCategory(
  categories: readonly MetricCategory[],
  category: MetricCategory,
  isSelected: boolean,
): MetricCategory[] {
  return METRIC_CATEGORIES.filter((item) =>
    item === category ? isSelected : categories.includes(item),
  );
}

export function TierSection({ form, errors, onChange }: SettingsSectionProps) {
  return (
    <Container header={<Header variant="h2">Storage Lens tier</Header>}>
      <SpaceBetween size="l">
        <Tiles
          ariaLabel="Storage Lens tier"
          value={form.tier}
          onChange={({ detail }) => onChange({ tier: detail.value as StorageLensTier })}
          items={[
            {
              value: 'free',
              label: TIER_LABELS.free,
              description: 'Usage metrics at the bucket level. Queries cover 14 days.',
            },
            {
              value: 'advanced',
              label: TIER_LABELS.advanced,
              description:
                'More metric categories, prefix and Storage Lens group aggregation, CloudWatch publishing and the expanded prefixes report. Queries cover 15 months.',
            },
          ]}
        />
        {form.tier === 'advanced' && (
          <FormField label="Advanced metric categories" errorText={errors.metricCategories}>
            <SpaceBetween size="xs">
              {METRIC_CATEGORIES.map((category) => (
                <Checkbox
                  key={category}
                  checked={form.metricCategories.includes(category)}
                  onChange={({ detail }) =>
                    onChange({
                      metricCategories: toggleCategory(
                        form.metricCategories,
                        category,
                        detail.checked,
                      ),
                    })
                  }
                >
                  {METRIC_CATEGORY_LABELS[category]}
                </Checkbox>
              ))}
            </SpaceBetween>
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** Only dashboards of the advanced tier aggregate by prefix or by Storage Lens group. */
export function AggregationSection({ form, errors, onChange }: SettingsSectionProps) {
  return (
    <Container header={<Header variant="h2">Metrics aggregation</Header>}>
      <SpaceBetween size="l">
        <Checkbox
          checked={form.hasPrefixAggregation}
          description="Collects the metrics of the largest prefixes of each bucket."
          onChange={({ detail }) => onChange({ hasPrefixAggregation: detail.checked })}
        >
          Prefix aggregation
        </Checkbox>
        {form.hasPrefixAggregation && (
          <SpaceBetween size="l">
            <FormField
              label="Prefix delimiter"
              description="The character that separates the levels of a prefix."
              errorText={errors.delimiter}
            >
              <Input
                value={form.delimiter}
                onChange={({ detail }) => onChange({ delimiter: detail.value })}
              />
            </FormField>
            <FormField
              label="Prefix depth"
              constraintText={`The number of levels to analyze, from ${PREFIX_DEPTH_RANGE.min} to ${PREFIX_DEPTH_RANGE.max}.`}
              errorText={errors.prefixDepth}
            >
              <Input
                type="number"
                value={form.prefixDepth}
                onChange={({ detail }) => onChange({ prefixDepth: detail.value })}
              />
            </FormField>
            <FormField
              label="Prefix threshold"
              constraintText={`The smallest share of the bucket's storage in percent, from ${PREFIX_THRESHOLD_RANGE.min} to ${PREFIX_THRESHOLD_RANGE.max}.`}
              errorText={errors.prefixThreshold}
            >
              <Input
                type="number"
                value={form.prefixThreshold}
                onChange={({ detail }) => onChange({ prefixThreshold: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        )}
        <Checkbox
          checked={form.hasGroupAggregation}
          description="Collects the metrics of the objects that match each Storage Lens group."
          onChange={({ detail }) => onChange({ hasGroupAggregation: detail.checked })}
        >
          Storage Lens group aggregation
        </Checkbox>
        {form.hasGroupAggregation && (
          <StorageLensGroupFields form={form} errors={errors} onChange={onChange} />
        )}
      </SpaceBetween>
    </Container>
  );
}
