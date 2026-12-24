import Select from '@cloudscape-design/components/select';

interface VersionSelectProps {
  controlId?: string;
  ariaLabel?: string;
  /** The newest version offered; the oldest one is 1. */
  lastVersion: number;
  /** Marks one version as the current one. */
  currentVersion?: number;
  selectedVersion: number | null;
  invalid?: boolean;
  onChange: (version: number) => void;
}

/** The versions of a prefix list, the newest first. */
export function VersionSelect({
  controlId,
  ariaLabel,
  lastVersion,
  currentVersion,
  selectedVersion,
  invalid,
  onChange,
}: VersionSelectProps) {
  const options = Array.from({ length: lastVersion }, (_unused, index) => {
    const version = lastVersion - index;
    const label =
      version === currentVersion ? `Version ${version} (current)` : `Version ${version}`;
    return { value: String(version), label };
  });
  return (
    <Select
      controlId={controlId}
      ariaLabel={ariaLabel}
      invalid={invalid}
      placeholder="Select a version"
      options={options}
      selectedOption={options.find((option) => option.value === String(selectedVersion)) ?? null}
      onChange={({ detail }) => onChange(Number(detail.selectedOption.value))}
    />
  );
}
