import { route53Paths } from '../../route53/route53-paths';
import { ExternalLink } from '../ui';

/** The text under the headings of "Custom domains" and "Add domain". */
export function DomainsDescription() {
  return (
    <>
      Use your own custom domain with free HTTPS to provide a secure, friendly URL for your app.
      Register your domain on{' '}
      <ExternalLink href={route53Paths.hostedZones}>Amazon Route53</ExternalLink> for a one-click
      setup, or connect any domain registered on a 3rd party provider.
    </>
  );
}
