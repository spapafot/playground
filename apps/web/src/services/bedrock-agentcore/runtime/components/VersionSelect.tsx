import Select from '@cloudscape-design/components/select';

import { formatDateTime } from '../../../../utils/format';
import { versionLabel } from '../runtime-format';
import { useAgentRuntimeVersions } from '../runtime-queries';

interface VersionSelectProps {
  agentRuntimeId: string;
  value: string;
  latestVersion: string;
  onChange: (version: string) => void;
  ariaLabel?: string;
}

/** The versions of an agent, the latest marked "(latest)". */
export function VersionSelect({
  agentRuntimeId,
  value,
  latestVersion,
  onChange,
  ariaLabel,
}: VersionSelectProps) {
  const { data: versions, isPending, error } = useAgentRuntimeVersions(agentRuntimeId);
  return (
    <Select
      ariaLabel={ariaLabel}
      selectedOption={{ value, label: versionLabel(value, latestVersion) }}
      options={(versions ?? []).map(({ version, updatedAt }) => ({
        value: version,
        label: versionLabel(version, latestVersion),
        description: formatDateTime(updatedAt),
      }))}
      statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
      loadingText="Loading versions"
      errorText="The versions could not be loaded."
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? latestVersion)}
    />
  );
}
