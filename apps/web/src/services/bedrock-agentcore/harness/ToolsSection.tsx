import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type ReactNode, useId, useState } from 'react';

import { CollapsibleSection } from '../components/CollapsibleSection';
import './harness-form.css';
import type { HarnessTool } from './harness-types';
import { type AddableToolType, type ToolOption, useToolOptions } from './tool-options';
import { TOOL_TEXTS } from './tool-texts';

interface ToolSelectProps {
  ariaLabel: string;
  options: readonly ToolOption[];
  toolKeys: readonly string[];
  placeholder: string;
  empty?: string;
  isLoading: boolean;
  hasError: boolean;
  onChange: (toolKeys: string[]) => void;
}

function ToolSelect({
  ariaLabel,
  options,
  toolKeys,
  placeholder,
  empty,
  isLoading,
  hasError,
  onChange,
}: ToolSelectProps) {
  return (
    <Multiselect
      ariaLabel={ariaLabel}
      placeholder={placeholder}
      selectedOptions={toolKeys.map(
        (key) => options.find(({ value }) => value === key) ?? { value: key, label: key },
      )}
      options={options}
      filteringType="auto"
      statusType={isLoading ? 'loading' : hasError ? 'error' : 'finished'}
      loadingText="Loading tools"
      errorText="The tools could not be loaded."
      empty={empty}
      deselectAriaLabel={({ label = '' }) => `Remove ${label}`}
      onChange={({ detail }) => onChange(detail.selectedOptions.map(({ value }) => value ?? ''))}
    />
  );
}

/** The switch of one type of tool. Its description has a link, which must not turn it on. */
function ToolToggle({
  texts: { label, description, create },
  isOn,
  onToggle,
  children,
}: {
  texts: (typeof TOOL_TEXTS)[AddableToolType];
  isOn: boolean;
  onToggle: (isOn: boolean) => void;
  children: ReactNode;
}) {
  const descriptionId = useId();
  return (
    <div>
      <Toggle
        checked={isOn}
        ariaDescribedby={descriptionId}
        onChange={({ detail }) => onToggle(detail.checked)}
      >
        <b>{label}</b>
      </Toggle>
      <div id={descriptionId} className="harness-tool__description">
        {description}
        {create && (
          <>
            {' '}
            <Link external variant="primary" fontSize="inherit" href={create.href}>
              {create.text}
            </Link>
            .
          </>
        )}
      </div>
      {isOn && <div className="harness-tool__select">{children}</div>}
    </div>
  );
}

interface ToolsSectionProps {
  toolKeys: string[];
  storedTools: readonly HarnessTool[];
  onChange: (toolKeys: string[]) => void;
}

const isOfType = (key: string, type: AddableToolType) => key.startsWith(`${type}:`);

/** "Tools - optional": a switch for each type of tool, and what it can be. */
export function ToolsSection({ toolKeys, storedTools, onChange }: ToolsSectionProps) {
  const { groups, others, isLoading, hasError } = useToolOptions(storedTools);
  // A type can be on before one of its tools is chosen
  const [typesOn, setTypesOn] = useState<ReadonlySet<AddableToolType>>(new Set());
  const isAddable = (key: string) => groups.some(({ type }) => isOfType(key, type));
  const otherTools = others.filter(({ value }) => !isAddable(value));

  function toggle(type: AddableToolType, isOn: boolean): void {
    setTypesOn((current) => {
      const next = new Set(current);
      if (isOn) next.add(type);
      else next.delete(type);
      return next;
    });
    if (!isOn) onChange(toolKeys.filter((key) => !isOfType(key, type)));
  }

  return (
    <CollapsibleSection
      header="Tools"
      isOptional
      startsOpen={false}
      count={toolKeys.length}
      description="Configure the tools available to your Harness during invocation. The Harness uses these tools to take actions, retrieve information, and interact with external systems."
    >
      <SpaceBetween size="l">
        {groups.map(({ type, options }) => {
          const texts = TOOL_TEXTS[type];
          const chosen = toolKeys.filter((key) => isOfType(key, type));
          const isOn = typesOn.has(type) || chosen.length > 0;
          return (
            <ToolToggle
              key={type}
              texts={texts}
              isOn={isOn}
              onToggle={(turnedOn) => toggle(type, turnedOn)}
            >
              <FormField
                constraintText={
                  chosen.length === 0 && 'The harness gets this tool only when you select one.'
                }
              >
                <ToolSelect
                  ariaLabel={texts.label}
                  placeholder={texts.placeholder}
                  empty={texts.empty}
                  options={[...options, ...others.filter(({ value }) => isOfType(value, type))]}
                  toolKeys={chosen}
                  isLoading={isLoading}
                  hasError={hasError}
                  onChange={(next) => {
                    // The switch stays on when the last tool is taken away
                    setTypesOn((current) => new Set(current).add(type));
                    onChange([...toolKeys.filter((key) => !isOfType(key, type)), ...next]);
                  }}
                />
              </FormField>
            </ToolToggle>
          );
        })}
        {otherTools.length > 0 && (
          <FormField
            label="Other tools of this harness"
            description="Playground can take these tools away, but not add new ones."
          >
            <ToolSelect
              ariaLabel="Other tools of this harness"
              placeholder="None of them"
              options={otherTools}
              toolKeys={toolKeys.filter((key) => !isAddable(key))}
              isLoading={false}
              hasError={false}
              onChange={(next) => onChange([...toolKeys.filter(isAddable), ...next])}
            />
          </FormField>
        )}
      </SpaceBetween>
    </CollapsibleSection>
  );
}
