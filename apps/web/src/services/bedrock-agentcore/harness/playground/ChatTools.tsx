import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TokenGroup from '@cloudscape-design/components/token-group';

import type { HarnessTool } from '../harness-types';
import { useToolOptions } from '../tool-options';

interface ChatToolsProps {
  toolKeys: string[];
  storedTools: readonly HarnessTool[];
  onChange: (toolKeys: string[]) => void;
}

/** The tools of the chat. What "Add tool" offers is built without a capture. */
export function ChatTools({ toolKeys, storedTools, onChange }: ChatToolsProps) {
  const { options, isLoading } = useToolOptions(storedTools);
  const known = options.flatMap((group) => group.options);
  return (
    <SpaceBetween size="s">
      {toolKeys.length > 0 && (
        <TokenGroup
          alignment="vertical"
          items={toolKeys.map((key) => {
            const option = known.find(({ value }) => value === key);
            const label = option?.label ?? key;
            return { label, description: option?.description, dismissLabel: `Remove ${label}` };
          })}
          onDismiss={({ detail }) =>
            onChange(toolKeys.filter((_key, index) => index !== detail.itemIndex))
          }
        />
      )}
      <ButtonDropdown
        loading={isLoading}
        items={options
          .filter((group) => group.options.length > 0)
          .map((group) => ({
            id: group.label,
            text: group.label ?? '',
            items: group.options.map(({ value = '', label = '', description }) => ({
              id: value,
              text: label,
              secondaryText: description,
              disabled: toolKeys.includes(value),
              disabledReason: 'The chat has this tool already.',
            })),
          }))}
        onItemClick={({ detail }) => onChange([...toolKeys, detail.id])}
      >
        Add tool
      </ButtonDropdown>
    </SpaceBetween>
  );
}
