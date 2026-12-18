import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  BLOCK_ALL_PUBLIC_ACCESS_LABEL,
  PUBLIC_ACCESS_SETTINGS,
} from '../permissions/public-access-settings';
import type { PublicAccessBlock } from '../s3-types';

const BLOCK_ALL_DESCRIPTION =
  'Turning this setting on is the same as turning on all four settings below. Each of the ' +
  'following settings are independent of one another.';

export function blocksAllPublicAccess(settings: PublicAccessBlock): boolean {
  return PUBLIC_ACCESS_SETTINGS.every((setting) => settings[setting.id]);
}

export function blockAllPublicAccess(isBlocked: boolean): PublicAccessBlock {
  return {
    blockPublicAcls: isBlocked,
    ignorePublicAcls: isBlocked,
    blockPublicPolicy: isBlocked,
    restrictPublicBuckets: isBlocked,
  };
}

interface PublicAccessBlockFieldsProps {
  value: PublicAccessBlock;
  /** Left out for a read-only view. */
  onChange?: (value: PublicAccessBlock) => void;
}

/** "Block all public access" and the four settings it stands for, as the console nests them. */
export function PublicAccessBlockFields({ value, onChange }: PublicAccessBlockFieldsProps) {
  const isAllBlocked = blocksAllPublicAccess(value);

  return (
    <SpaceBetween size="s">
      <Checkbox
        checked={isAllBlocked}
        disabled={!onChange}
        description={BLOCK_ALL_DESCRIPTION}
        onChange={({ detail }) => onChange?.(blockAllPublicAccess(detail.checked))}
      >
        {BLOCK_ALL_PUBLIC_ACCESS_LABEL}
      </Checkbox>
      <Box margin={{ left: 'xl' }}>
        <SpaceBetween size="s">
          {PUBLIC_ACCESS_SETTINGS.map((setting) => (
            <Checkbox
              key={setting.id}
              checked={value[setting.id]}
              disabled={!onChange || isAllBlocked}
              description={setting.description}
              onChange={({ detail }) => onChange?.({ ...value, [setting.id]: detail.checked })}
            >
              {setting.label}
            </Checkbox>
          ))}
        </SpaceBetween>
      </Box>
    </SpaceBetween>
  );
}
