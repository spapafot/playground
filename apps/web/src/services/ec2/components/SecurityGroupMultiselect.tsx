import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';

import type { SecurityGroupOption } from '../shared/ec2-shared-types';
import { useSecurityGroupOptions } from '../shared/network-queries';
import { lookupStatusProps } from './network-select-status';

/** The console shows the first chosen groups as tokens and hides the rest behind "Show more". */
const TOKEN_LIMIT = 5;

interface SecurityGroupMultiselectProps {
  /** Lists only this VPC's groups; all groups when left out. */
  vpcId?: string;
  /** Also offers the groups of other VPCs that are associated with this VPC. */
  includeAssociated?: boolean;
  selectedGroupIds: readonly string[];
  onChange: (groupIds: string[]) => void;
  disabled?: boolean;
  invalid?: boolean;
  controlId?: string;
  ariaLabel?: string;
}

export function toSecurityGroupOption(group: SecurityGroupOption): MultiselectProps.Option {
  return {
    value: group.groupId,
    label: group.groupName,
    labelTag: group.groupId,
    description: group.description,
    tags: group.vpcId ? [`VPC: ${group.vpcId}`] : undefined,
  };
}

/** "Select security groups" of the launch form and the network interface forms. */
export function SecurityGroupMultiselect({
  vpcId,
  includeAssociated,
  selectedGroupIds,
  onChange,
  disabled,
  invalid,
  controlId,
  ariaLabel,
}: SecurityGroupMultiselectProps) {
  const groups = useSecurityGroupOptions(vpcId, { includeAssociated });
  const options = (groups.data ?? []).map(toSecurityGroupOption);
  // A group outside the list stays visible: hidden, it would get lost with the next choice
  const selectedOptions = selectedGroupIds.map(
    (groupId) =>
      options.find((option) => option.value === groupId) ?? { value: groupId, label: groupId },
  );

  return (
    <Multiselect
      controlId={controlId}
      ariaLabel={ariaLabel}
      disabled={disabled}
      invalid={invalid}
      placeholder="Select security groups"
      filteringType="auto"
      empty="No security groups found"
      tokenLimit={TOKEN_LIMIT}
      i18nStrings={{ tokenLimitShowMore: 'Show more', tokenLimitShowFewer: 'Show fewer' }}
      deselectAriaLabel={(option) => `Remove ${option.label ?? option.value ?? ''}`}
      options={options}
      selectedOptions={selectedOptions}
      onChange={({ detail }) =>
        onChange(detail.selectedOptions.map((option) => option.value ?? '').filter(Boolean))
      }
      {...lookupStatusProps(groups, 'Loading security groups')}
    />
  );
}
