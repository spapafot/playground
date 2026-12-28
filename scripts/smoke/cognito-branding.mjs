// Browser smoke test for the branding of a Cognito user pool: a custom domain, the logo of the
// classic hosted UI, and the branding editor of a style (settings menu, settings, preview, images,
// reset). Needs
// the API, the web dev server and the emulator running. Everything it creates is deleted at the
// end.
// Usage: node scripts/smoke/cognito-branding.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_ENDPOINT (default https://127.0.0.1:9297), EMULATOR_DIR
// (default ~/.aws/emulator).
import { Buffer } from 'node:buffer';

import { deleteCertificate, importCertificate } from './lib/acm-certificate.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const name = `lc-cog-brand-${uniqueSuffix()}`;
const domain = `auth.${name}.example.com`;
const ids = { pool: '', client: '', style: '', certificate: '' };
/** One orange pixel. */
const LOGO_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const LOGO_SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40"><rect width="160" height="40" rx="8" fill="#7d2105"/></svg>',
);

async function createResources() {
  const { userPool } = await (
    await api('POST', '/cognito/user-pools/setup', {
      applicationType: 'spa',
      applicationName: name,
      signInIdentifiers: ['email'],
      selfRegistration: true,
      requiredAttributes: [],
      returnUrl: 'https://example.com/callback',
    })
  ).json();
  ids.pool = userPool.id;
  const { appClients } = await (
    await api('GET', `/cognito/user-pools/${ids.pool}/app-clients`)
  ).json();
  ids.client = appClients[0].clientId;
  ids.clientName = appClients[0].clientName;
  const styles = `/cognito/user-pools/${ids.pool}/managed-login/styles`;
  const existing = (await (await api('GET', styles)).json()).styles[0];
  const style =
    existing ?? (await (await api('POST', styles, { clientId: ids.client })).json()).style;
  ids.style = style.managedLoginBrandingId;
  ids.certificate = await importCertificate(domain);
}

/** Menu, card and the title above its settings where that is another one. */
const SECTIONS = [
  ['Foundation', 'Form behavior'],
  ['Components', 'Divider', 'Dividers'],
  ['Components', 'Favicon'],
  ['Components', 'Focus state'],
  ['Components', 'Form container'],
  ['Components', 'Indications', 'Status indicator'],
  ['Components', 'Option controls'],
  ['Components', 'Page background'],
  ['Components', 'Input', 'Inputs'],
  ['Components', 'Link'],
  ['Components', 'Text for pages'],
  ['Components', 'Text for fields'],
];

/** Everything in it can be seen at the width of the window. */
async function expectNoSidewaysScroll(locator) {
  const hidden = await locator.evaluate((element) => element.scrollWidth - element.clientWidth);
  if (hidden > 1) throw new Error(`${hidden} px of ${await locator.innerText()} are cut off.`);
}

async function walk({ page, log, openPage, screenshot, expectText, chooseOption }) {
  const branding = `/cognito/user-pools/${ids.pool}/branding`;
  const stylePage = `${branding}/managed-login/styles/${ids.style}`;
  const heading = (title) => page.getByRole('heading', { level: 1, name: title }).waitFor();
  const save = () => page.getByRole('button', { name: 'Save changes' }).click();
  const dialog = page.getByRole('dialog');
  const readStyle = async () =>
    (
      await (
        await api('GET', `/cognito/user-pools/${ids.pool}/managed-login/styles/${ids.style}`)
      ).json()
    ).style;

  log('Create a custom domain');
  await openPage(`${branding}/domain`);
  await page.getByRole('button', { name: 'Create domain' }).click();
  await heading('Create custom domain');
  await page.getByRole('textbox', { name: 'Custom domain' }).fill(domain);
  await chooseOption(/ACM certificate/, domain);
  await screenshot('create-custom-domain');
  await page.getByRole('button', { name: 'Create custom domain' }).click();
  await expectText(`Domain ${domain} created.`);
  await expectText('Alias target');
  await page.getByText('Active', { exact: true }).waitFor();
  await screenshot('custom-domain');

  log('Change its branding version');
  await page.getByRole('button', { name: 'Edit custom domain' }).click();
  await heading('Edit custom domain');
  await page.getByRole('radio', { name: /Hosted UI \(classic\)/ }).check();
  await screenshot('edit-custom-domain');
  await save();
  await expectText(`Domain ${domain} updated.`);

  log('Logo of the classic hosted UI');
  await openPage(`${branding}/managed-login?tab=hosted-ui`);
  await page.getByRole('button', { name: 'Upload logo' }).click();
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: LOGO_PNG });
  await screenshot('upload-logo');
  await dialog.getByRole('button', { name: 'Upload', exact: true }).click();
  await expectText('Hosted UI (classic) logo updated.');
  const logo = page.getByRole('img', { name: 'Logo of the hosted UI (classic)' });
  await logo.waitFor();
  await page.waitForFunction((image) => image.naturalWidth === 1, await logo.elementHandle());
  await screenshot('hosted-ui-logo');
  await page.getByRole('button', { name: 'Remove logo' }).click();
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await expectText('No logo.');

  log('Branding editor: settings menu');
  const settings = (title) => page.getByRole('region', { name: `Settings: ${title}` });
  const openMenu = async (item) => {
    await page.getByRole('button', { name: 'View all settings' }).click();
    await dialog.getByRole('link', { name: item, exact: true }).click();
  };
  const openCard = async (menu, card, title = card) => {
    await openMenu(menu);
    await dialog.getByText(card, { exact: true }).click();
    await settings(title).waitFor();
  };
  const viewSwitch = (name) => page.getByRole('group', { name: 'Change view' }).getByText(name);
  await openPage(`${branding}/managed-login`);
  await page.getByRole('link', { name: ids.style }).click();
  await heading(`Style: ${ids.style}`);
  await expectText('Cognito default settings');
  await screenshot('style');
  await page.getByRole('tab', { name: 'Foundation' }).click();
  await expectText('Light mode only');
  await screenshot('style-foundation');
  await page.getByRole('tab', { name: 'Components' }).click();
  await expectText('Primary button color - Default state');
  await screenshot('style-components');

  log('Rename the style');
  await page.getByRole('button', { name: 'Rename' }).click();
  await dialog.getByRole('textbox', { name: 'Style name' }).fill('Smoke style');
  await screenshot('rename-style');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectText('Style renamed to Smoke style.');

  log('Remove the app client and assign it again');
  await page.getByRole('tab', { name: 'Assigned app clients' }).click();
  const clients = page.getByRole('table', { name: 'Assigned app clients' });
  await clients.getByText('Login page URL').waitFor();
  await screenshot('style-app-clients');
  await clients.getByRole('checkbox', { name: `Select ${ids.clientName}` }).check();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await expectText(`Style removed from ${ids.clientName}.`);
  await expectText('No app client uses this style.');
  await page.getByRole('button', { name: 'Assign more app clients' }).click();
  await dialog.getByRole('button', { name: /^App clients/ }).click();
  await page.getByRole('option', { name: ids.clientName }).click();
  await page.keyboard.press('Escape');
  await screenshot('assign-app-clients');
  await dialog.getByRole('button', { name: 'Assign', exact: true }).click();
  await expectText(`Style assigned to ${ids.clientName}.`);

  log('Branding editor: sections');
  await page.getByRole('button', { name: 'Edit in branding editor' }).click();
  await heading(`Edit style: ${ids.style}`);
  await expectText(`Applied to: `);
  await settings('Quick setup').waitFor();
  await screenshot('branding-editor');
  await openMenu('Foundation');
  await screenshot('settings-menu-foundation');
  await dialog.getByRole('link', { name: 'Components' }).click();
  await dialog.getByText('Text for fields').waitFor();
  await screenshot('settings-menu-components');
  await dialog.getByRole('button', { name: 'Close settings menu' }).click();
  await openCard('Foundation', 'General styles');
  await screenshot('general-styles');
  await openCard('Components', 'Buttons');
  await expectNoSidewaysScroll(settings('Buttons').locator('.pane__body'));
  await screenshot('buttons');
  for (const [menu, card, title] of SECTIONS) {
    await openCard(menu, card, title);
    await expectNoSidewaysScroll(settings(title ?? card).locator('.pane__body'));
    await screenshot(card.toLowerCase().replaceAll(' ', '-'));
  }

  log('Branding editor: images');
  await openMenu('Images');
  await settings('Images').waitFor();
  await screenshot('branding-editor-images');
  await page.getByRole('button', { name: 'Upload image' }).click();
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: LOGO_SVG });
  await screenshot('upload-image');
  await dialog.getByRole('button', { name: 'Upload', exact: true }).click();
  await expectText('Form logo uploaded.');
  await expectText('Uploaded (SVG)');
  await expectNoSidewaysScroll(settings('Images').locator('.pane__body'));
  await expectNoSidewaysScroll(page.getByRole('table', { name: 'Images' }).locator('..'));

  log('Branding editor: settings and preview');
  await openMenu('JSON');
  await page
    .getByLabel('Style settings as JSON')
    .getByText(/"spacingDensity": "REGULAR"/)
    .waitFor();
  await screenshot('branding-editor-json');
  await openMenu('Quick setup');
  const quickSetup = settings('Quick setup');
  await quickSetup.getByRole('radio', { name: 'Compact' }).check();
  await quickSetup.getByRole('spinbutton', { name: 'Border radius' }).fill('16');
  await quickSetup.getByRole('radio', { name: 'End' }).check();
  await quickSetup.getByRole('radio', { name: 'Outside of the form' }).check();
  await quickSetup
    .getByRole('textbox', { name: 'Primary branding color', exact: true })
    .fill('7D2105');
  await quickSetup.getByRole('checkbox', { name: 'Include header' }).check();
  await screenshot('quick-setup');
  await expectText('Unsaved changes');
  await openCard('Components', 'Global header');
  await settings('Global header').getByRole('radio', { name: 'Center' }).check();
  await screenshot('global-header');
  await page.getByRole('button', { name: 'Change view' }).click();
  await viewSwitch('Dark').click();
  await viewSwitch('Page').click();
  await page.getByRole('img', { name: 'Preview of the sign-in page' }).waitFor();
  await screenshot('global-header-dark-page');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog.getByText('Are you sure that you want to leave').waitFor();
  await screenshot('leave-page');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await save();
  await expectText(`Style ${ids.style} updated.`);
  const { settings: stored, assets } = await readStyle();
  const primary = stored.components.primaryButton.lightMode.defaults.backgroundColor;
  if (primary !== '7d2105ff') throw new Error(`The primary color is ${primary}.`);
  const { global, form } = stored.categories;
  if (!global.pageHeader.enabled) throw new Error('No header.');
  if (stored.components.pageHeader.logo.location !== 'CENTER') throw new Error('No header logo.');
  if (global.spacingDensity !== 'COMPACT') throw new Error(`Spacing ${global.spacingDensity}.`);
  if (form.location.horizontal !== 'END') throw new Error('The form is not at the end.');
  if (stored.components.form.logo.formInclusion !== 'OUT') throw new Error('The logo is inside.');
  if (!assets.some((asset) => asset.category === 'FORM_LOGO' && asset.image)) {
    throw new Error('The form logo is gone.');
  }

  log('Reset the style');
  await openPage(`${stylePage}/edit`);
  await page.getByRole('button', { name: 'Reset to Cognito defaults' }).click();
  await dialog.getByRole('button', { name: 'Reset', exact: true }).click();
  await expectText(`Style ${ids.style} reset to the Cognito defaults.`);
  if ((await readStyle()).assets.some((asset) => asset.image)) throw new Error('Not reset.');

  log('Delete the custom domain');
  await openPage(`${branding}/domain`);
  await page.getByRole('button', { name: 'Delete custom domain' }).click();
  await dialog.getByPlaceholder(domain).fill(domain);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText(`Domain ${domain} deleted.`);
}

async function cleanUp() {
  // Cognito keeps a pool that has a domain, and the setup made one
  await api('DELETE', `/cognito/user-pools/${ids.pool}/custom-domain`);
  await api('DELETE', `/cognito/user-pools/${ids.pool}/domain`);
  await api('DELETE', `/cognito/user-pools/${ids.pool}`);
  if (ids.certificate) await deleteCertificate(ids.certificate);
}

await createResources();
await runSmoke({
  name: 'cognito-branding',
  warmUpPaths: [
    'domain',
    'domain/custom/create',
    'domain/custom/edit',
    'managed-login',
    `managed-login/styles/${ids.style}`,
    `managed-login/styles/${ids.style}/edit`,
  ].map((section) => `/cognito/user-pools/${ids.pool}/branding/${section}`),
  walk,
  cleanUp,
});
