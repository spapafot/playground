import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EVENT_TYPE_GROUPS, type EventTypeOption, toggleEvent } from './event-types';

interface EventTypeFieldsProps {
  selected: string[];
  onChange: (events: string[]) => void;
  errorText?: string;
}

/** The checkboxes of every event group; ticking "All ..." covers the group's single events. */
export function EventTypeFields({ selected, onChange, errorText }: EventTypeFieldsProps) {
  return (
    <FormField errorText={errorText} stretch>
      <SpaceBetween size="l">
        {EVENT_TYPE_GROUPS.map((group) => {
          const coversAll = group.all !== null && selected.includes(group.all.event);
          const checkbox = ({ event, label }: EventTypeOption, isCovered: boolean) => (
            <Checkbox
              key={event}
              checked={isCovered || selected.includes(event)}
              disabled={isCovered}
              description={event}
              onChange={({ detail }) =>
                onChange(toggleEvent(selected, group, event, detail.checked))
              }
            >
              {label}
            </Checkbox>
          );
          return (
            <SpaceBetween key={group.name} size="xs">
              <Box variant="h3">{group.name}</Box>
              {group.all && checkbox(group.all, false)}
              <Box margin={{ left: group.all ? 'xl' : undefined }}>
                <SpaceBetween size="xs">
                  {group.events.map((option) => checkbox(option, coversAll))}
                </SpaceBetween>
              </Box>
            </SpaceBetween>
          );
        })}
      </SpaceBetween>
    </FormField>
  );
}
