import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Grid from '@cloudscape-design/components/grid';

/** One address or prefix per row, with its button on the right. */
export const ADDRESS_ROW_GRID = [{ colspan: 8 }, { colspan: 4 }];

/** The list with or without the item: what "Unassign" and "Undo" do. */
export function toggled(items: readonly string[], item: string): string[] {
  return items.includes(item) ? items.filter((other) => other !== item) : [...items, item];
}

interface AssignedItemRowProps {
  /** An IP address or a prefix. */
  item: string;
  isUnassigned: boolean;
  /** The primary address stays as long as its network interface. */
  isPrimary?: boolean;
  onToggle: () => void;
}

/** An assigned address or prefix with "Unassign", or "Undo" until the dialog is saved. */
export function AssignedItemRow({
  item,
  isUnassigned,
  isPrimary = false,
  onToggle,
}: AssignedItemRowProps) {
  return (
    <Grid gridDefinition={ADDRESS_ROW_GRID}>
      <Box padding={{ top: 'xxs' }} color={isUnassigned ? 'text-status-inactive' : 'inherit'}>
        {item}
        {isUnassigned && ' (will be unassigned)'}
      </Box>
      {isPrimary ? (
        <Box padding={{ top: 'xxs' }} color="text-body-secondary">
          Primary
        </Box>
      ) : (
        <Button
          ariaLabel={`${isUnassigned ? 'Undo unassign' : 'Unassign'} ${item}`}
          onClick={onToggle}
        >
          {isUnassigned ? 'Undo' : 'Unassign'}
        </Button>
      )}
    </Grid>
  );
}
