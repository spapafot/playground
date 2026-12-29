import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CollapsibleSection } from '../components/CollapsibleSection';
import { EntrySummaries } from '../components/EntrySummaries';
import { AddHookPanel } from './AddHookPanel';
import { describeHook, type HookErrors, type HookValues, toHook } from './hook-values';

interface HooksSectionProps {
  hooks: HookValues[];
  errors: HookErrors[] | undefined;
  onChange: (hooks: HookValues[]) => void;
}

function keptHookHint({ kept }: HookValues): string | undefined {
  if (!kept) return undefined;
  return kept.event === 'AFTER_TOOL_CALL'
    ? 'The harness keeps this hook, but the emulator never runs one after a tool call.'
    : 'The harness keeps this hook, but the emulator sends nothing to its target.';
}

/** "Lifecycle hooks - optional": the functions that decide about the steps of the harness. */
export function HooksSection({ hooks, errors, onChange }: HooksSectionProps) {
  const [isAdding, setIsAdding] = useState(false);

  function firstError(index: number): string | undefined {
    return Object.values(errors?.[index] ?? {}).find(Boolean);
  }

  return (
    <CollapsibleSection
      header="Lifecycle hooks"
      isOptional
      startsOpen={false}
      count={hooks.length}
      description="Add lifecycle hooks to deterministically run actions at specified points in the agent loop. You can point the hook to AWS Lambda."
      hasError={Boolean(errors)}
    >
      <SpaceBetween size="s">
        {hooks.length > 0 && (
          <EntrySummaries
            entries={hooks}
            noun="hook"
            errorText={firstError}
            onRemove={(index) => onChange(hooks.filter((_hook, other) => other !== index))}
          >
            {(hook) => (
              <>
                <div>{describeHook(toHook(hook))}</div>
                <Box color="text-body-secondary" fontSize="body-s">
                  {keptHookHint(hook)}
                </Box>
              </>
            )}
          </EntrySummaries>
        )}
        <Button formAction="none" onClick={() => setIsAdding(true)}>
          Add lifecycle hook
        </Button>
      </SpaceBetween>
      {isAdding && (
        <AddHookPanel
          hooks={hooks}
          onDismiss={() => setIsAdding(false)}
          onSave={(saved) => {
            onChange(saved);
            setIsAdding(false);
          }}
        />
      )}
    </CollapsibleSection>
  );
}
