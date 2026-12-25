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
const EDITOR_PAGE = `${MANAGED_LOGIN_PAGE}/styles/${TEST_STYLE_ID}`;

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
  await screen.findByRole('heading', { level: 1, name: 'Branding editor' });
  return user;
}

const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Save changes' }));
const colorField = (name: string) => screen.getByRole('textbox', { name });

function preview(): HTMLElement {
  return screen.getByRole('img', { name: 'Preview of the sign-in page', hidden: true });
}

describe('StyleEditorPage', () => {
  it('should open from the list of styles and name the app client', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStyle();
    renderApp(MANAGED_LOGIN_PAGE);

    // Act
    await user.click(await screen.findByRole('link', { name: TEST_STYLE_ID }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Branding editor' })).toBeVisible();
    expect(await screen.findByRole('link', { name: createStyle().clientName })).toBeVisible();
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
    await user.click(screen.getByRole('button', { name: 'Dark mode' }));
    expect(colorField('Page background color')).toHaveValue('#0f1b2a');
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
    await user.click(screen.getByRole('tab', { name: 'Components' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Border radius (px)' }), {
      target: { value: '101' },
    });
    await user.click(screen.getByRole('tab', { name: 'Foundation' }));

    // Act
    await save(user);

    // Assert
    expect(await screen.findByText('Enter a whole number from 0 to 100.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([]);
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
    await user.click(screen.getByRole('button', { name: /Display mode/ }));
    await user.click(await screen.findByRole('option', { name: 'Browser adaptive' }));
    await save(user);

    // Assert
    await screen.findByText(`Style ${TEST_STYLE_ID} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.style())).toEqual([
      { settings: { categories: { global: { colorSchemeMode: 'DYNAMIC' } } } },
    ]);
  });

  it('should show settings without documented values as JSON and send none of them', async () => {
    // Arrange
    const style = createStyleDetail();
    const settings = {
      ...style.settings,
      categories: {
        global: { colorSchemeMode: 'LIGHT', spacingDensity: 'COMPACT' },
        form: { location: { horizontal: 'END' }, instructions: { enabled: true } },
      },
    };
    const fetchMock = mockStyle({
      [applicationsApiUrls.style()]: { body: { style: { ...style, settings } } },
    });
    const user = await openEditor();
    fireEvent.change(colorField('Page background color'), { target: { value: '#7d2105' } });

    // Act
    await user.click(screen.getByRole('tab', { name: 'Foundation' }));
    for (const label of ['Spacing', 'Horizontal alignment', 'Show instructions']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    await user.click(screen.getByRole('tab', { name: 'JSON' }));
    expect(screen.getByLabelText('Style settings as JSON')).toHaveTextContent(
      '"spacingDensity": "COMPACT"',
    );
    expect(screen.getByLabelText('Style settings as JSON')).toHaveTextContent(
      '"horizontal": "END"',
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
    await screen.findByRole('heading', { level: 1, name: /Managed login/ });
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
    expect(colorField('Page background color')).toHaveValue('#7d2105');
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
    await user.click(screen.getByRole('tab', { name: 'Images' }));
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
    await user.click(screen.getByRole('tab', { name: 'Images' }));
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

    await user.click(screen.getByRole('button', { name: 'Dark mode' }));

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
});
