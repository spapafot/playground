import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import type { ReactNode } from 'react';

import { ec2Paths } from '../ec2-paths';
import { useTargetGroups } from '../target-groups/target-groups-queries';
import type { TargetGroupSummary } from '../target-groups/target-group-types';

interface TargetGroupFieldProps {
  controlId: string;
  /** Only this VPC's target groups (Lambda groups have no VPC and are always offered). */
  vpcId: string | null;
  /** The target group protocols the listener can forward to. */
  protocols: readonly string[];
  /** Application Load Balancers can forward to Lambda target groups too. */
  includeLambda?: boolean;
  selectedArn: string | null;
  onChange: (arn: string) => void;
  errorText?: string;
  label?: string;
  description?: ReactNode;
}

export function isCompatibleTargetGroup(
  group: TargetGroupSummary,
  options: Pick<TargetGroupFieldProps, 'vpcId' | 'protocols' | 'includeLambda'>,
): boolean {
  if (group.targetType === 'lambda') return options.includeLambda ?? false;
  return group.vpcId === options.vpcId && options.protocols.includes(group.protocol ?? '');
}

function toOption(group: TargetGroupSummary): SelectProps.Option {
  return {
    value: group.arn,
    label: group.name,
    labelTag: group.protocol ? `${group.protocol}:${group.port ?? ''}` : 'Lambda',
    description: `Target type: ${group.targetType ?? '-'}`,
  };
}

/**
 * "Target group" with the refresh button and a "create target group" link that opens the
 * create form in a new tab, as the console does.
 */
export function TargetGroupField({
  controlId,
  vpcId,
  protocols,
  includeLambda,
  selectedArn,
  onChange,
  errorText,
  label = 'Target group',
  description,
}: TargetGroupFieldProps) {
  const groups = useTargetGroups();
  const options = (groups.data ?? [])
    .filter((group) => isCompatibleTargetGroup(group, { vpcId, protocols, includeLambda }))
    .map(toOption);

  return (
    <FormField
      label={label}
      controlId={controlId}
      description={
        description ?? (
          <>
            Choose a target group or{' '}
            <Link href={ec2Paths.createTargetGroup} external variant="primary" fontSize="inherit">
              create target group
            </Link>
            .
          </>
        )
      }
      errorText={errorText}
      secondaryControl={
        <Button
          iconName="refresh"
          ariaLabel="Refresh Target groups"
          formAction="none"
          loading={groups.isFetching}
          onClick={() => void groups.refetch()}
        />
      }
    >
      <Select
        controlId={controlId}
        placeholder="Select a target group"
        filteringType="auto"
        empty="No compatible target groups"
        invalid={Boolean(errorText)}
        statusType={groups.isPending ? 'loading' : groups.error ? 'error' : 'finished'}
        loadingText="Loading target groups"
        errorText={groups.error?.message}
        options={options}
        selectedOption={options.find((option) => option.value === selectedArn) ?? null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
