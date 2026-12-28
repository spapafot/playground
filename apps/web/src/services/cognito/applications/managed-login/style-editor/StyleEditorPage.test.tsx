import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../../cognito-test-data';
import {
  applicationsApiUrls,
  createStyle,
  createStyleAsset,
  createStyleDetail,
  TEST_STYLE_ID,
} from '../../applications-test-data';

const MANAGED_LOGIN_PAGE = `/cognito/user-pools/${TEST_POOL_ID}/branding/managed-login`;
const STYLE_PAGE = `${MANAGED_LOGIN_PAGE}/styles/${TEST_STYLE_ID}`;
const EDITOR_PAGE = `${STYLE_PAGE}/edit`;
const EDITOR_TITLE = `Edit style: ${TEST_STYLE_ID}`;

type Routes = Parameters<typeof mockApi>[0];

function mockStyle(routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [applicationsApiUrls.domain]: { body: { domain: null } },
    [applicationsApiUrls.customDomain]: { body: { customDomain: null } },
    [applicationsApiUrls.terms]: { body: { termsDocuments: [] } },
    [applicationsApiUrls.styles]: { body: { styles: [createStyle()] } },
    [applicationsApiUrls.style()]: { body: { style: createStyleDetail() } },
    [`PATCH ${applicationsApiUrls.style()}`]: { status: 204 },
    ...routes,
  });
}

async function openEditor(): Promise<UserEvent> {
  const user = userEvent.setup();
  renderApp(EDITOR_PAGE);
  await screen.findByRole('heading', { level: 1, name: EDITOR_TITLE });
  return user;
}

/** Opens a section by its card, or by the link of one without a card. */
async function openSection(
  user: UserEvent,
  menu: string,
  card?: string,
  settingsTitle = card ?? menu,
): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'View all settings' }));
  const dialog = await screen.findByRole('dialog', { name: 'Settings menu' });
  await user.click(within(dialog).getByRole('link', { name: menu }));
  if (card) await user.click(await within(dialog).findByRole('radio', { name: `Open ${card}` }));
  await screen.findByRole('region', { name: `Settings: ${settingsTitle}` });
}

/** Opens the bar "Change view" and turns one of its switches. */
async function changeView(user: UserEvent, toggle: 'Dark' | 'Page'): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Change view' }));
  await user.click(screen.getByRole('checkbox', { name: toggle }));
  await user.click(screen.getByRole('button', { name: 'Close the view options' }));
}

const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Save changes' }));
const colorField = (name: string) => screen.getByRole('textbox', { name });

function preview(): HTMLElement {
  return screen.getByRole('img', { name: 'Preview of the sign-in page', hidden: true });
}

describe('StyleEditorPage', () => {
  it('should open from the page of the style and name the app client', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStyle();
    renderApp(STYLE_PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit in branding editor' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: EDITOR_TITLE })).toBeVisible();
    expect(screen.getByText('Applied to: lc-cog-apps-web')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Settings: Quick setup' })).toBeVisible();
    expect(screen.getByRole('link', { name: `Style: ${TEST_STYLE_ID}` })).toBeVisible();
  });

  it('should show a change in the preview and send only that setting', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();

    // Act
    fireEvent.change(colorField('Page background color'), { target: { value: '#7D2105' } });
    expect(preview()).toHaveStyle({ backgroundColor: '#7d2105' });
    await save(user);

    // Assert
    expect(await screen.findByText(`Style ${TEST_STYLE_ID} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings: { components: { pageBackground: { lightMode: { color: '7d2105ff' } } } } },
    ]);
  });

  it('should set the primary branding color on every element that has it', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();

    // Act
    fireEvent.change(colorField('Primary branding color'), { target: { value: '#7d2105' } });
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toMatchObject([
      {
        settings: {
          componentClasses: {
            link: { lightMode: { defaults: { textColor: '7d2105ff' } } },
            focusState: { lightMode: { borderColor: '7d2105ff' } },
          },
          components: {
            primaryButton: { lightMode: { defaults: { backgroundColor: '7d2105ff' } } },
          },
        },
      },
    ]);
  });

  it('should change the colors of the mode that the preview shows', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();

    // Act
    await changeView(user, 'Dark');
    expect(colorField('Page background color')).toHaveValue('0F1B2A');
    expect(screen.getByText(/The colors are those of the dark mode/)).toBeVisible();
    fireEvent.change(colorField('Page background color'), { target: { value: '#000000' } });
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings: { components: { pageBackground: { darkMode: { color: '000000ff' } } } } },
    ]);
  });

  it('should go back to the field of a wrong value instead of saving', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    await openSection(user, 'Components', 'Indications', 'Status indicator');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Border radius' }), {
      target: { value: '41' },
    });
    await openSection(user, 'Foundation', 'General styles');

    // Act
    await save(user);

    // Assert
    expect(await screen.findByText('Enter a whole number from 0 to 40.')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Settings: Status indicator' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([]);
  });

  it.each([
    ['Form container', 'Form container', { components: { form: { borderRadius: 30 } } }],
    [
      'Input',
      'Inputs',
      { componentClasses: { input: { borderRadius: 30 }, dropDown: { borderRadius: 30 } } },
    ],
  ])('should save a radius of %s above the limit of quick setup', async (card, title, settings) => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    await openSection(user, 'Components', card, title);

    // Act
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Border radius' }), {
      target: { value: '30' },
    });
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings },
    ]);
  });

  it('should keep a stored color that the editor does not accept', async () => {
    // Arrange
    const style = createStyleDetail();
    const settings = {
      ...style.settings,
      components: { pageBackground: { lightMode: { color: 'red' } } },
    };
    const fetchMock = mockStyle({
      [applicationsApiUrls.style()]: { body: { style: { ...style, settings } } },
    });
    const user = await openEditor();
    expect(colorField('Page background color')).toHaveValue('red');

    // Act
    await user.click(screen.getByRole('radio', { name: 'Browser adaptive' }));
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings: { categories: { global: { colorSchemeMode: 'DYNAMIC' } } } },
    ]);
  });

  it('should set the spacing, the alignment and the place of the logo', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Compact' }));
    await user.click(screen.getByRole('radio', { name: 'End' }));
    await user.click(screen.getByRole('radio', { name: 'Outside of the form' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include header' }));
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      {
        settings: {
          categories: {
            global: { spacingDensity: 'COMPACT', pageHeader: { enabled: true } },
            form: { location: { horizontal: 'END' } },
          },
          components: { form: { logo: { enabled: true, formInclusion: 'OUT' } } },
        },
      },
    ]);
  });

  it('should keep the opacity of a color while its hex code is typed', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    const opacity = screen.getByRole('spinbutton', { name: 'Alpha value: Page background color' });

    // Act
    fireEvent.change(opacity, { target: { value: '50' } });
    await user.clear(colorField('Page background color'));
    await user.type(colorField('Page background color'), '7D2105');
    expect(opacity).toHaveValue(50);
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings: { components: { pageBackground: { lightMode: { color: '7d210580' } } } } },
    ]);
  });

  it('should show the colors of one kind of button and its picture', async () => {
    // Arrange
    mockStyle();
    const user = await openEditor();

    // Act
    await openSection(user, 'Components', 'Buttons');

    // Assert
    expect(screen.getByText('Primary button (disabled state)')).toBeVisible();
    const primary = screen.getByRole('region', { name: 'Primary button color' });
    const defaults = within(primary).getByRole('group', { name: 'Default state' });
    expect(within(defaults).getByRole('textbox', { name: 'Background' })).toHaveValue('0972D3');
    await user.click(screen.getByRole('button', { name: 'Secondary' }));
    expect(screen.getByRole('region', { name: 'Secondary button color' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Primary button color' })).not.toBeInTheDocument();
  });

  it('should open the group of a wrong color, also when another one is shown', async () => {
    // Arrange
    mockStyle();
    const user = await openEditor();
    await openSection(user, 'Components', 'Buttons');
    await user.click(screen.getByRole('button', { name: 'Secondary' }));
    const group = screen.getByRole('region', { name: 'Secondary button color' });
    const hover = within(group).getByRole('group', { name: 'Hover state' });
    fireEvent.change(within(hover).getByRole('textbox', { name: 'Border' }), {
      target: { value: 'blue' },
    });
    await user.click(screen.getByRole('button', { name: 'Primary' }));

    // Act
    await save(user);

    // Assert
    expect(await screen.findByText('Enter six hex digits, such as 0972d3.')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Secondary button color' })).toBeVisible();
  });

  it('should find a component by its words and offer the header only when the style has one', async () => {
    // Arrange
    mockStyle();
    const user = await openEditor();
    await user.click(screen.getByRole('checkbox', { name: 'Include header' }));
    await user.click(screen.getByRole('button', { name: 'View all settings' }));
    const dialog = await screen.findByRole('dialog', { name: 'Settings menu' });
    expect(within(dialog).getByRole('radio', { name: 'Open General styles' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('link', { name: 'Components' }));
    expect(within(dialog).getByRole('radio', { name: 'Open Global header' })).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('radio', { name: 'Open Global footer' }),
    ).not.toBeInTheDocument();

    // Act
    fireEvent.change(within(dialog).getByPlaceholderText('Find components'), {
      target: { value: 'browser tabs' },
    });

    // Assert
    expect(within(dialog).getAllByRole('radio')).toHaveLength(1);
    expect(within(dialog).getByRole('radio', { name: 'Open Favicon' })).toBeInTheDocument();
  });

  it('should show settings without a field as JSON and send none of them', async () => {
    // Arrange
    const style = createStyleDetail();
    const settings = {
      ...style.settings,
      categories: {
        global: { colorSchemeMode: 'LIGHT', spacingDensity: 'LOOSE' },
        form: { location: { vertical: 'MIDDLE' }, instructions: { enabled: true } },
      },
    };
    const fetchMock = mockStyle({
      [applicationsApiUrls.style()]: { body: { style: { ...style, settings } } },
    });
    const user = await openEditor();
    expect(screen.getByText('Stored value: LOOSE')).toBeVisible();
    fireEvent.change(colorField('Page background color'), { target: { value: '#7d2105' } });

    // Act
    await openSection(user, 'Foundation', 'Form behavior');
    expect(screen.getByText('Stored value: MIDDLE')).toBeVisible();
    expect(screen.queryByText(/instructions/i)).not.toBeInTheDocument();
    await openSection(user, 'JSON');
    expect(screen.getByLabelText('Style settings as JSON')).toHaveTextContent(
      '"instructions": { "enabled": true }',
    );
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings: { components: { pageBackground: { lightMode: { color: '7d2105ff' } } } } },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();

    // Act
    await save(user);

    // Assert
    await screen.findByRole('heading', { level: 1, name: /^Style: / });
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([]);
  });

  it('should set the place of the form and of the logo in it', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    const choose = async (field: string, option: string) =>
      user.click(
        within(screen.getByRole('radiogroup', { name: field })).getByRole('radio', {
          name: option,
        }),
      );

    // Act
    await openSection(user, 'Foundation', 'Form behavior');
    await choose('Vertical alignment', 'Top');
    expect(screen.getByRole('region', { name: 'Asset' })).toBeVisible();
    await choose('Visual display', 'Basic');
    expect(screen.queryByRole('region', { name: 'Asset' })).not.toBeInTheDocument();
    await openSection(user, 'Components', 'Form container');
    await choose('Logo inclusion', 'Within the form');
    await choose('Logo location', 'Bottom of the form');
    await choose('Logo alignment', 'Start');
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      {
        settings: {
          categories: { form: { location: { vertical: 'TOP' }, displayGraphics: false } },
          components: {
            form: {
              logo: { enabled: true, formInclusion: 'IN', position: 'BOTTOM', location: 'START' },
            },
          },
        },
      },
    ]);
  });

  it('should set the logo of the header', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    await user.click(screen.getByRole('checkbox', { name: 'Include header' }));
    await openSection(user, 'Components', 'Global header');

    // Act
    await user.click(screen.getByRole('radio', { name: 'Center' }));
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      {
        settings: {
          categories: { global: { pageHeader: { enabled: true } } },
          components: { pageHeader: { logo: { enabled: true, location: 'CENTER' } } },
        },
      },
    ]);
  });

  it('should count a file type that is ticked again as no change', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    await openSection(user, 'Components', 'Favicon');
    const icoBox = screen.getByRole('checkbox', { name: 'ICO' });

    // Act
    await user.click(icoBox);
    expect(screen.getByText('Unsaved changes')).toBeVisible();
    await user.click(icoBox);
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'SVG' }));
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings: { components: { favicon: { enabledTypes: ['ICO'] } } } },
    ]);
  });

  it('should set the colors of a message and of its status together', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    await openSection(user, 'Components', 'Indications', 'Status indicator');
    const success = screen.getByRole('group', { name: 'Success' });

    // Act
    fireEvent.change(within(success).getByRole('textbox', { name: 'Border' }), {
      target: { value: '7d2105' },
    });
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    const colors = { lightMode: { success: { borderColor: '7d2105ff' } } };
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      {
        settings: { componentClasses: { statusIndicator: colors }, components: { alert: colors } },
      },
    ]);
  });

  it('should show the whole page instead of the component', async () => {
    // Arrange
    mockStyle();
    const user = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Change view' }));
    expect(screen.getByRole('checkbox', { name: 'Page' })).toBeDisabled();
    await openSection(user, 'Components', 'Buttons');
    expect(screen.getByRole('img', { name: 'Preview of the page elements' })).toBeVisible();

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Page' }));

    // Assert
    expect(preview()).toBeVisible();
  });

  it('should ask before it leaves unsaved changes', async () => {
    // Arrange
    const fetchMock = mockStyle();
    const user = await openEditor();
    fireEvent.change(colorField('Page background color'), { target: { value: '#7d2105' } });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    let dialog = await screen.findByRole('dialog', { name: 'Leave page' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(colorField('Page background color')).toHaveValue('7D2105');

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    dialog = await screen.findByRole('dialog', { name: 'Leave page' });
    await user.click(within(dialog).getByRole('button', { name: 'Leave' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /^Style: / })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([]);
  });

  it('should show why a save was refused and keep the changes', async () => {
    // Arrange
    mockStyle({
      [`PATCH ${applicationsApiUrls.style()}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'The style does not exist.'),
      },
    });
    const user = await openEditor();
    fireEvent.change(colorField('Page background color'), { target: { value: '#7d2105' } });

    // Act
    await save(user);

    // Assert
    expect(await screen.findByText('The style does not exist.')).toBeVisible();
    expect(colorField('Page background color')).toHaveValue('7D2105');
  });

  it('should reset the style after a confirmation', async () => {
    // Arrange
    const fetchMock = mockStyle({
      [`POST ${applicationsApiUrls.styleReset}`]: { status: 204 },
    });
    const user = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Reset to Cognito defaults' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Reset style?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reset' }));

    // Assert
    expect(
      await screen.findByText(`Style ${TEST_STYLE_ID} reset to the Cognito defaults.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.styleReset)).toHaveLength(1);
  });

  it('should say that a style does not exist', async () => {
    mockStyle({
      [applicationsApiUrls.style()]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'No style.'),
      },
    });

    renderApp(EDITOR_PAGE);

    expect(await screen.findByText('Style not found')).toBeVisible();
  });
});

describe('StyleImages', () => {
  async function openImages(): Promise<UserEvent> {
    const user = await openEditor();
    await openSection(user, 'Images');
    return user;
  }

  it('should upload an image at once and keep the unsaved settings', async () => {
    // Arrange
    let image: string | null = null;
    const uploadUrl = applicationsApiUrls.styleImage('FORM_LOGO/LIGHT');
    const fetchMock = mockStyle({
      [applicationsApiUrls.style()]: () => ({
        body: { style: createStyleDetail({ assets: [createStyleAsset({ image })] }) },
      }),
      [`PUT ${uploadUrl}`]: () => {
        image = 'AQID';
        return { status: 204 };
      },
    });
    const user = await openEditor();
    fireEvent.change(colorField('Page background color'), { target: { value: '#7d2105' } });
    await openSection(user, 'Images');
    await user.click(screen.getByRole('button', { name: 'Upload image' }));
    const dialog = await screen.findByRole('dialog', { name: 'Upload image' });
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('The dialog has no file input.');

    // Act
    fireEvent.change(input, {
      target: { files: [new File([new Uint8Array([1, 2, 3])], 'logo.svg')] },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

    // Assert
    expect(await screen.findByText('Form logo uploaded.')).toBeVisible();
    expect(await screen.findByRole('img', { name: 'Form logo' })).toHaveAttribute(
      'src',
      'data:image/svg+xml;base64,AQID',
    );
    expect(getRequestBodies(fetchMock, 'PUT', uploadUrl)).toEqual([
      { extension: 'SVG', image: 'AQID' },
    ]);
    expect(preview()).toHaveStyle({ backgroundColor: '#7d2105' });
  });

  it('should list the images of the mode that the preview shows', async () => {
    mockStyle();
    const user = await openImages();
    const table = screen.getByRole('table', { name: 'Images' });
    expect(within(table).getByText('Favicon (ICO)')).toBeVisible();

    await changeView(user, 'Dark');

    expect(within(table).getByText('Form logo')).toBeVisible();
    expect(within(table).queryByText('Favicon (ICO)')).not.toBeInTheDocument();
  });

  it('should remove only an uploaded image', async () => {
    // Arrange
    const key = 'IDP_BUTTON_ICON/LIGHT?resourceId=Google';
    let image: string | null = 'AQID';
    const fetchMock = mockStyle({
      [applicationsApiUrls.style()]: () => ({
        body: {
          style: createStyleDetail({
            assets: [
              createStyleAsset(),
              createStyleAsset({ category: 'IDP_BUTTON_ICON', resourceId: 'Google', image }),
            ],
          }),
        },
      }),
      [`DELETE ${applicationsApiUrls.styleImage(key)}`]: () => {
        image = null;
        return { status: 204 };
      },
    });
    const user = await openImages();
    await user.click(screen.getByRole('radio', { name: 'Select Form logo' }));
    expect(screen.getByRole('button', { name: 'Remove image' })).toBeDisabled();
    await user.click(
      screen.getByRole('radio', { name: 'Select Identity provider button icon (Google)' }),
    );
    await user.click(screen.getByRole('button', { name: 'Remove image' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Remove image?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText('Identity provider button icon (Google) removed.'),
    ).toBeVisible();
    await waitFor(() => expect(screen.getAllByText('Cognito')).toHaveLength(2));
    expect(getRequestBodies(fetchMock, 'DELETE', applicationsApiUrls.styleImage(key))).toHaveLength(
      1,
    );
  });

  it('should replace the image of a setting and show its size', async () => {
    // Arrange
    let image: string | null = null;
    const uploadUrl = applicationsApiUrls.styleImage('PAGE_BACKGROUND/LIGHT');
    const fetchMock = mockStyle({
      [applicationsApiUrls.style()]: () => ({
        body: {
          style: createStyleDetail({
            assets: [createStyleAsset({ category: 'PAGE_BACKGROUND', image })],
          }),
        },
      }),
      [`PUT ${uploadUrl}`]: () => {
        image = 'A'.repeat(2000);
        return { status: 204 };
      },
    });
    const user = await openEditor();
    expect(screen.getByText('From Cognito. The preview leaves it out.')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Replace: Page background image' }));
    const dialog = await screen.findByRole('dialog', { name: 'Upload image' });
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('The dialog has no file input.');
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(3)], 'page.svg')] } });
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

    // Assert
    expect(await screen.findByText('1.5 KB • svg')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', uploadUrl)).toHaveLength(1);
    await user.click(screen.getByRole('checkbox', { name: 'Show image' }));
    expect(screen.queryByText('1.5 KB • svg')).not.toBeInTheDocument();
  });

  it('should replace an image for both modes by another one for both', async () => {
    // Arrange
    const uploadUrl = applicationsApiUrls.styleImage('PAGE_BACKGROUND/DYNAMIC');
    const asset = createStyleAsset({ category: 'PAGE_BACKGROUND', colorMode: 'DYNAMIC' });
    const fetchMock = mockStyle({
      [applicationsApiUrls.style()]: { body: { style: createStyleDetail({ assets: [asset] }) } },
      [`PUT ${uploadUrl}`]: { status: 204 },
    });
    const user = await openEditor();

    // Act
    await user.click(screen.getByRole('button', { name: 'Replace: Page background image' }));
    const dialog = await screen.findByRole('dialog', { name: 'Upload image' });
    const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('The dialog has no file input.');
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(3)], 'page.svg')] } });
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

    // Assert
    expect(await screen.findByText('Page background uploaded.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', uploadUrl)).toHaveLength(1);
  });
});
