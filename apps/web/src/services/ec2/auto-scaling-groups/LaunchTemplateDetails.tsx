import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { RouterLink } from '../../../components/RouterLink';
import { formatDetailDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { formatList } from './asg-format';
import type { LaunchTemplateVersionSummary } from './auto-scaling-groups-types';

const DETAIL_COLUMNS = 3;

interface LaunchTemplateDetailsProps {
  launchTemplateId: string;
  launchTemplateName: string | null;
  /** The resolved version; undefined while it loads or when it no longer exists. */
  version: LaunchTemplateVersionSummary | undefined;
  /** The group's version as text ("Default", "Latest", "2"); left out in the wizard. */
  versionText?: string;
}

/** The launch template summary of wizard step 1 and of the group's Details tab. */
export function LaunchTemplateDetails({
  launchTemplateId,
  launchTemplateName,
  version,
  versionText,
}: LaunchTemplateDetailsProps) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'Launch template',
          value: (
            <>
              <RouterLink href={ec2Paths.launchTemplate(launchTemplateId)}>
                {launchTemplateName ?? launchTemplateId}
              </RouterLink>
              <Box variant="small" display="block">
                {launchTemplateId}
              </Box>
            </>
          ),
        },
        ...(versionText === undefined ? [] : [{ label: 'Version', value: versionText }]),
        { label: 'Description', value: formatValue(version?.versionDescription) },
        { label: 'AMI ID', value: formatValue(version?.imageId) },
        { label: 'Instance type', value: formatValue(version?.instanceType) },
        { label: 'Key pair name', value: formatValue(version?.keyName) },
        { label: 'Security groups', value: formatList(version?.securityGroupNames ?? []) },
        { label: 'Security group IDs', value: formatList(version?.securityGroupIds ?? []) },
        {
          label: 'Request Spot Instances',
          value: version ? (version.requestSpotInstances ? 'Yes' : 'No') : formatValue(null),
        },
        { label: 'Date created', value: formatDetailDate(version?.createTime) },
      ]}
    />
  );
}
