import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { InfoLink } from '../../../../components/InfoLink';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { useHealthChecks } from '../../route53-queries';
import type { HealthCheck } from '../../route53-types';
import './record-fields.css';

const NO_HEALTH_CHECK: SelectProps.Option = { value: '', label: 'No health check' };

interface HealthCheckFieldProps {
  value: string | null;
  onChange: (healthCheckId: string | null) => void;
  error?: string;
  /** The console recommends one for the records of some policies. */
  isRecommended?: boolean;
}

function toOption({ id, name }: Pick<HealthCheck, 'id' | 'name'>): SelectProps.Option {
  return name ? { value: id, label: name, description: id } : { value: id, label: id };
}

export function HealthCheckField({
  value,
  onChange,
  error,
  isRecommended = false,
}: HealthCheckFieldProps) {
  const lookup = useHealthChecks();
  const options = (lookup.data ?? []).map(toOption);
  const selected = value
    ? (options.find((option) => option.value === value) ?? { value, label: value })
    : null;

  return (
    <FormField
      label={<>Health check ID - {isRecommended ? 'Recommended' : <i>optional</i>}</>}
      info={<InfoLink topic="Health check ID" />}
      errorText={error}
      stretch
    >
      <div className="pg-r53-field-row">
        <Select
          placeholder="Choose health check"
          filteringType="auto"
          options={[NO_HEALTH_CHECK, ...options]}
          selectedOption={selected}
          onChange={({ detail }) => onChange(detail.selectedOption.value || null)}
          {...lookupStatusProps(lookup, 'Loading health checks')}
        />
        <Button
          iconName="refresh"
          ariaLabel="Refresh health checks"
          formAction="none"
          loading={lookup.isFetching && !lookup.isPending}
          onClick={() => void lookup.refetch()}
        />
      </div>
    </FormField>
  );
}
