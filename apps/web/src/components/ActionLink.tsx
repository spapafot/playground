import Link from '@cloudscape-design/components/link';
import type { ReactNode } from 'react';

interface ActionLinkProps {
  children: ReactNode;
  onClick: () => void;
  ariaLabel?: string;
}

/**
 * An underlined link that runs an action, like the console's "Load more." and "Retry". A
 * Cloudscape Link without an href renders as a bold button, so it gets "#" and the follow
 * event is stopped.
 */
export function ActionLink({ children, onClick, ariaLabel }: ActionLinkProps) {
  return (
    <Link
      href="#"
      variant="primary"
      ariaLabel={ariaLabel}
      onFollow={(event) => {
        event.preventDefault();
        onClick();
      }}
    >
      {children}
    </Link>
  );
}
