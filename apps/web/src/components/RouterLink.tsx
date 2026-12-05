import Link, { type LinkProps } from '@cloudscape-design/components/link';
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

interface FollowDetail {
  href?: string;
  external?: boolean;
}

/** Routes Cloudscape "follow" events through react-router instead of a full page load. */
export function useFollowLink(): (event: CustomEvent<FollowDetail>) => void {
  const navigate = useNavigate();
  return useCallback(
    (event: CustomEvent<FollowDetail>) => {
      const { href, external } = event.detail;
      if (!href || external) {
        return;
      }
      event.preventDefault();
      navigate(href);
    },
    [navigate],
  );
}

type RouterLinkProps = Omit<LinkProps, 'href' | 'onFollow' | 'external'> & { href: string };

export function RouterLink(props: RouterLinkProps) {
  const followLink = useFollowLink();
  // Links share the body text color in this theme, so the underlined variant is the default.
  return <Link variant="primary" {...props} onFollow={followLink} />;
}
