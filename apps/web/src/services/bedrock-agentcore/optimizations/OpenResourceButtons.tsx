import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

interface ViewResourceButtonProps {
  /** For example "gateway of the A/B test". */
  resourceLabel: string;
  /** Null until a resource is chosen. */
  href: string | null;
}

/** Opens the chosen resource without leaving the form. */
export function ViewResourceButton({ resourceLabel, href }: ViewResourceButtonProps) {
  return (
    <Button
      href={href ?? undefined}
      target="_blank"
      iconName="external"
      iconAlign="right"
      formAction="none"
      disabled={href === null}
      ariaLabel={`View ${resourceLabel} (opens in a new tab)`}
    >
      View
    </Button>
  );
}

interface OpenResourceButtonsProps extends ViewResourceButtonProps {
  createHref: string;
  /** Reads the list again, because the other tab changed it. */
  onRefresh: () => void;
  isRefreshing: boolean;
}

export function OpenResourceButtons({
  createHref,
  onRefresh,
  isRefreshing,
  ...view
}: OpenResourceButtonsProps) {
  const { resourceLabel } = view;
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        iconName="refresh"
        formAction="none"
        ariaLabel={`Refresh ${resourceLabel}`}
        loading={isRefreshing}
        onClick={onRefresh}
      />
      <ViewResourceButton {...view} />
      <Button
        href={createHref}
        target="_blank"
        formAction="none"
        ariaLabel={`Create new ${resourceLabel} (opens in a new tab)`}
      >
        Create new
      </Button>
    </SpaceBetween>
  );
}
