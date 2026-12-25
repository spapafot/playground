import HelpPanel from '@cloudscape-design/components/help-panel';
import Link from '@cloudscape-design/components/link';
import type { ReactNode } from 'react';

import { PRODUCT_NAME } from '../config';
import type { ServiceDefinition } from '../services/types';
import { AWS_EMULATOR_URL } from './HelpMenu';

/** Links at the end of the help. The children are one more link, shown first. */
export function LearnMoreFooter({ children }: { children?: ReactNode }) {
  return (
    <div>
      <h3>Learn more</h3>
      <ul>
        {children && <li>{children}</li>}
        <li>
          <Link external href={AWS_EMULATOR_URL}>
            AWS Emulator
          </Link>
        </li>
      </ul>
    </div>
  );
}

/** Default help of a service page, for the toolbar button and topics without a text. */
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
