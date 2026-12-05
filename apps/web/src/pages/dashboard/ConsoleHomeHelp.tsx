import HelpPanel from '@cloudscape-design/components/help-panel';

import { PRODUCT_NAME } from '../../config';
import { LearnMoreFooter } from '../../shell/ServiceHelpPanel';
import { CONSOLE_HOME_TITLE } from './console-home-title';

export function ConsoleHomeHelp() {
  return (
    <HelpPanel header={<h2>{CONSOLE_HOME_TITLE}</h2>} footer={<LearnMoreFooter />}>
      <p>
        {CONSOLE_HOME_TITLE} is the start page of {PRODUCT_NAME}. Its widgets show the services you
        visited recently, how many resources each service holds in the emulator, and whether{' '}
        {PRODUCT_NAME} can reach the emulator.
      </p>
      <h3>Arrange the widgets</h3>
      <ul>
        <li>Drag a widget by its handle to move it, or by its bottom corner to resize it.</li>
        <li>
          Remove a widget from its actions menu, and bring it back with <b>Add widgets</b>.
        </li>
        <li>
          <b>Reset to default layout</b> restores the original widgets and their positions.
        </li>
      </ul>
      <p>{PRODUCT_NAME} keeps the layout in this browser.</p>
    </HelpPanel>
  );
}

export function RecentlyVisitedHelp() {
  return (
    <HelpPanel header={<h2>Recently visited</h2>}>
      <p>
        Lists the {PRODUCT_NAME} services you opened, most recent first. {PRODUCT_NAME} keeps this
        list in this browser.
      </p>
      <p>
        <b>All services</b> opens the Services menu with every service {PRODUCT_NAME} offers.
      </p>
    </HelpPanel>
  );
}

export function ResourcesHelp() {
  return (
    <HelpPanel header={<h2>Resources</h2>}>
      <p>
        Shows how many resources each service holds in the emulator, counted when the page loads and
        again after you create or delete a resource.
      </p>
      <p>A dash means {PRODUCT_NAME} could not count the resources of that service.</p>
    </HelpPanel>
  );
}

export function EmulatorHealthHelp() {
  return (
    <HelpPanel header={<h2>Emulator health</h2>} footer={<LearnMoreFooter />}>
      <p>
        Shows whether {PRODUCT_NAME} can reach the AWS Emulator, and the endpoint, Region and
        account it uses. {PRODUCT_NAME} checks the connection every few seconds.
      </p>
      <p>
        The emulator keeps its resources in memory. Restarting its container deletes every resource.
      </p>
    </HelpPanel>
  );
}
