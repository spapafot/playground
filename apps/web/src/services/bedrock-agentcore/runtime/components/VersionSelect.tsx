import Select from '@cloudscape-design/components/select';

import { versionLabel, versionNumbers } from '../runtime-format';

interface VersionSelectProps {
  value: string;
  latestVersion: string;
  onChange: (version: string) => void;
  ariaLabel?: string;
}

/** Every version from the latest down to 1, the latest marked "(latest)". */
export function VersionSelect({ value, latestVersion, onChange, ariaLabel }: VersionSelectProps) {
  return (
    <Select
      ariaLabel={ariaLabel}
      selectedOption={{ value, label: versionLabel(value, latestVersion) }}
      options={versionNumbers(latestVersion).map((version) => ({
        value: version,
        label: versionLabel(version, latestVersion),
      }))}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? latestVersion)}
    />
  );
}
