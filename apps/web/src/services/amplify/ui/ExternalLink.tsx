import { Link } from '@aws-amplify/ui-react';

import { Icon } from './Icon';

/** What screen readers hear after the text of a link that opens in a new tab. */
export const OPENS_IN_NEW_TAB_LABEL = '(opens in a new tab)';

export interface ExternalLinkProps {
  href: string;
  children: string;
  /**
   * Shows the external icon after the text. The console draws it only on some links (a
   * branch's deployed URL); its inline "Learn more", "docs" and "info" links have none.
   */
  icon?: boolean;
}

/**
 * A link that opens in a new tab. The new-tab note is in the accessible name, not in hidden text:
 * a hidden span needs a space before it, and that space shows before the punctuation that
 * follows an inline link ("the docs .").
 */
export function ExternalLink({ href, children, icon = false }: ExternalLinkProps) {
  return (
    <Link
      className={icon ? 'amplify-external-link' : undefined}
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`${children} ${OPENS_IN_NEW_TAB_LABEL}`}
    >
      {children}
      {icon && <Icon name="external-link" size={16} />}
    </Link>
  );
}
