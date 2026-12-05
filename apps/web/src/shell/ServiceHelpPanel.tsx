import HelpPanel from '@cloudscape-design/components/help-panel';
import Link from '@cloudscape-design/components/link';

import { PRODUCT_NAME } from '../config';
import type { ServiceDefinition } from '../services/types';
import { AWS_EMULATOR_URL } from './HelpMenu';

export function LearnMoreFooter() {
  return (
    <div>
      <h3>Learn more</h3>
      <ul>
        <li>
          <Link external href={AWS_EMULATOR_URL}>
            AWS Emulator
          </Link>
        </li>
      </ul>
    </div>
  );
}

/** Default help of a service page; pages have no help content of their own yet. */
export function ServiceHelpPanel({ service }: { service: ServiceDefinition }) {
  return (
    <HelpPanel header={<h2>{service.fullName}</h2>} footer={<LearnMoreFooter />}>
      <p>{service.description}.</p>
      <p>
        {PRODUCT_NAME} shows the parts of {service.name} that the AWS Emulator supports. Pages, tabs
        and actions that the emulator does not implement are left out.
      </p>
    </HelpPanel>
  );
}
