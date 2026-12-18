import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { PublicAccessBlock } from '../s3-types';
import {
  BLOCK_ALL_PUBLIC_ACCESS_LABEL,
  BLOCK_EVERYTHING,
  BLOCK_NOTHING,
  blocksAllPublicAccess,
  PUBLIC_ACCESS_SETTINGS,
} from './public-access-settings';

interface PublicAccessFieldsProps {
  value: PublicAccessBlock;
  onChange: (value: PublicAccessBlock) => void;
}

/** "Block all public access" and the four settings under it, which it turns on together. */
export function PublicAccessFields({ value, onChange }: PublicAccessFieldsProps) {
  const isEverythingBlocked = blocksAllPublicAccess(value);
  return (
    <SpaceBetween size="s">
      <Checkbox
        checked={isEverythingBlocked}
        description={
          'Turning this setting on is the same as turning on all four settings below. Each of ' +
          'the following settings are independent of one another.'
        }
        onChange={({ detail }) => onChange(detail.checked ? BLOCK_EVERYTHING : BLOCK_NOTHING)}
      >
        {BLOCK_ALL_PUBLIC_ACCESS_LABEL}
      </Checkbox>
      <Box margin={{ left: 'xl' }}>
        <SpaceBetween size="s">
          {PUBLIC_ACCESS_SETTINGS.map((setting) => (
            <Checkbox
              key={setting.id}
              checked={value[setting.id]}
              disabled={isEverythingBlocked}
              description={setting.description}
              onChange={({ detail }) => onChange({ ...value, [setting.id]: detail.checked })}
            >
              {setting.label}
            </Checkbox>
          ))}
        </SpaceBetween>
      </Box>
    </SpaceBetween>
  );
}
