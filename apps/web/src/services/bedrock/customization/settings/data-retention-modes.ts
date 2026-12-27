import type { DataRetentionMode } from '../customization-types';

export const DATA_RETENTION_MODES: {
  value: DataRetentionMode;
  label: string;
  description: string;
}[] = [
  {
    value: 'inherit',
    label: 'Inherit',
    description:
      "Uses the policy configured for this account. If none is configured, the model's default applies.",
  },
  {
    value: 'default',
    label: 'Default',
    description: "Retains data according to each model's default policy.",
  },
  {
    value: 'provider_data_share',
    label: 'Share with provider',
    description:
      'Shares retained inputs and outputs with the model provider for abuse detection and potential human review.',
  },
  {
    value: 'aws_review',
    label: 'AWS review',
    description:
      'Allows inputs and outputs to be retained for human review by AWS. This is required by model providers for access to some models. If the model does not require retention or human review, AWS will not retain nor review inputs and outputs.',
  },
  {
    value: 'none',
    label: 'No data retention',
    description: 'No data is retained from inference requests.',
  },
];
