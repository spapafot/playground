import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TokenGroup from '@cloudscape-design/components/token-group';
import { useState } from 'react';

import type { HarnessTool } from '../harness-types';
import { useToolOptions } from '../tool-options';
import { AddToolModal } from './AddToolModal';

interface ChatToolsProps {
  toolKeys: string[];
  storedTools: readonly HarnessTool[];
  onChange: (toolKeys: string[]) => void;
}

/** The tools of the chat with "Add tool". */
export function ChatTools({ toolKeys, storedTools, onChange }: ChatToolsProps) {
  const { groups, others, isLoading } = useToolOptions(storedTools);
  const [isAdding, setIsAdding] = useState(false);
  const known = [...groups.flatMap(({ options }) => options), ...others];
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
      <Button onClick={() => setIsAdding(true)}>Add tool</Button>
      {isAdding && (
        <AddToolModal
          groups={groups}
          others={others}
          isLoading={isLoading}
          toolKeys={toolKeys}
          onDismiss={() => setIsAdding(false)}
          onAdd={(key) => {
            onChange([...toolKeys, key]);
            setIsAdding(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}
