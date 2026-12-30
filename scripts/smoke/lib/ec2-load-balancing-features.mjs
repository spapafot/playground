// The settings half of the load balancing smoke test: the subnets, IP address type, web ACL,
// resource map and graphs of an Application Load Balancer. It starts and ends on its detail page.
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';

const WAF_SCOPE = 'REGIONAL';
const ADDED_ZONE = 'us-east-1c';
const METRICS_TIMEOUT_MS = 30_000;
const METRICS_POLL_MS = 2000;

/** A web ACL that lets everything through; Playground has no page to create one. */
export async function createWebAcl(clientSettings, name) {
  const client = new WAFV2Client(clientSettings);
  const { Summary: summary } = await client.send(
    new CreateWebACLCommand({
      Name: name,
      Scope: WAF_SCOPE,
      DefaultAction: { Allow: {} },
      VisibilityConfig: {
        SampledRequestsEnabled: false,
        CloudWatchMetricsEnabled: false,
        MetricName: name,
      },
    }),
  );
  return {
    async remove() {
      const id = { Name: name, Id: summary.Id, Scope: WAF_SCOPE };
      const { LockToken } = await client.send(new GetWebACLCommand(id));
      await client.send(new DeleteWebACLCommand({ ...id, LockToken }));
    },
  };
}

async function openAction(page, name) {
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
  return page.getByRole('dialog', { name });
}

async function editNetworkSettings({ page, flash, screenshot }) {
  const subnets = await openAction(page, 'Edit subnets');
  await subnets.getByRole('checkbox', { name: new RegExp(ADDED_ZONE) }).check();
  await screenshot('edit-subnets');
  await subnets.getByRole('button', { name: 'Save changes' }).click();
  await flash('Successfully updated subnets.');
  await page.getByRole('tab', { name: 'Network mapping' }).click();
  await page.getByRole('rowheader', { name: ADDED_ZONE }).waitFor();

  // The default subnets have no IPv6 CIDR block, so the dialog says why dualstack is off
  const ipAddressType = await openAction(page, 'Edit IP address type');
  await ipAddressType.getByText('These subnets have no IPv6 CIDR block').first().waitFor();
  await screenshot('edit-ip-address-type');
  await ipAddressType.getByRole('button', { name: 'Cancel' }).click();
}

async function protectWithWebAcl({ page, flash, webAclName, screenshot }) {
  await page.getByRole('tab', { name: 'Integrations' }).click();
  // The form made the distribution together with the load balancer
  await page
    .getByRole('table', { name: 'Amazon CloudFront' })
    .getByRole('row', { name: /Enabled/ })
    .waitFor();
  await page.getByText('No web ACL protects this load balancer.').waitFor();
  await page.getByRole('button', { name: 'Associate web ACL' }).click();
  const dialog = page.getByRole('dialog', { name: 'Associate web ACL' });
  await dialog.getByRole('button', { name: /Select a web ACL/ }).click();
  await page.getByRole('option', { name: webAclName }).click();
  await dialog.getByRole('button', { name: 'Associate web ACL' }).click();
  await flash('Successfully associated the web ACL.');
  // It stays on, so deleting the load balancer has to take it off
  await page.getByRole('button', { name: 'Disassociate web ACL' }).waitFor();
  await screenshot('load-balancer-integrations');
}

async function showResourceMap({ page, targetGroupName, screenshot }) {
  await page.getByRole('tab', { name: 'Resource map' }).click();
  await page.getByRole('region', { name: 'Targets' }).getByRole('listitem').first().waitFor();
  await page.getByRole('button', { name: targetGroupName, exact: true }).click();
  await screenshot('load-balancer-resource-map');
}

async function showMetrics({ page, url, screenshot }) {
  await page.getByRole('tab', { name: 'Monitoring' }).click();
  await page.getByRole('region', { name: 'Healthy hosts', exact: true }).waitFor();
  if (url) {
    await fetch(url);
    const requests = page.getByRole('region', { name: 'Requests', exact: true });
    const deadline = Date.now() + METRICS_TIMEOUT_MS;
    while ((await requests.getByText('No data available.').count()) > 0) {
      if (Date.now() > deadline) throw new Error('The request never reached the Requests graph');
      await page.waitForTimeout(METRICS_POLL_MS);
      await page.getByRole('button', { name: 'Refresh metrics' }).click();
    }
  }
  await screenshot('load-balancer-monitoring');
}

/**
 * @param options.flash waits for a success message
 * @param options.url the address of the load balancer, or null when its ports are not published
 */
export async function useLoadBalancerFeatures(options) {
  options.log('Subnets and IP address type');
  await editNetworkSettings(options);
  options.log('Web ACL');
  await protectWithWebAcl(options);
  options.log('Resource map');
  await showResourceMap(options);
  options.log('Metrics');
  await showMetrics(options);
}
