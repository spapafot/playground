import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  activeTabPanel,
  createKeyDetail,
  createRotation,
  CUSTOMER_KEY_ID,
  kmsApiUrls,
  ROOT_ONLY_POLICY,
} from '../kms-test-data';
import type { KeyDetail, KeyMaterial } from '../kms-types';

const MATERIAL_ID = 'c'.repeat(64);
const MATERIAL_URL = kmsApiUrls.key(CUSTOMER_KEY_ID, '/key-material');
const importedKey = createKeyDetail(CUSTOMER_KEY_ID, { origin: 'EXTERNAL' });
const currentMaterial: KeyMaterial = {
  keyMaterialId: MATERIAL_ID,
  description: 'first',
  importState: 'IMPORTED',
  keyMaterialState: 'CURRENT',
  expirationModel: 'KEY_MATERIAL_DOES_NOT_EXPIRE',
  validTo: null,
  rotationDate: null,
  rotationType: null,
};
const pendingKey = createKeyDetail(CUSTOMER_KEY_ID, {
  origin: 'EXTERNAL',
  keyState: 'PendingImport',
  currentKeyMaterialId: null,
});
const pendingMaterial: KeyMaterial = {
  ...currentMaterial,
  keyMaterialId: null,
  description: null,
  importState: 'PENDING_IMPORT',
  keyMaterialState: 'NON_CURRENT',
  expirationModel: null,
};

function materialRoutes(
  key: KeyDetail = importedKey,
  materials: KeyMaterial[] = [currentMaterial],
  overrides: Parameters<typeof mockApi>[0] = {},
) {
  return {
    [kmsApiUrls.key(CUSTOMER_KEY_ID)]: { body: { key } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotation')]: { body: { rotation: createRotation() } },
    [MATERIAL_URL]: { body: { keyMaterials: materials } },
    [`POST ${MATERIAL_URL}`]: { status: 201, body: { keyMaterialId: MATERIAL_ID } },
    ...overrides,
  };
}

async function openImport(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('table', { name: 'Key material' });
  await user.click(activeTabPanel().getByRole('button', { name: 'Import key material' }));
  return screen.findByRole('dialog', { name: 'Import key material' });
}

function fileInput(dialog: HTMLElement): HTMLInputElement {
  const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('The dialog has no file input.');
  return input;
}

describe('Key material tab', () => {
  it('should replace Key rotation with Key material on a key with imported material', async () => {
    // Arrange
    mockApi(materialRoutes());

    // Act
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

    // Assert
    await screen.findByRole('button', { name: 'Key actions' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Key policy',
      'Cryptographic configuration',
      'Key material',
      'Tags',
      'Aliases',
      'Grants',
    ]);
  });

  it('should list the key material with its state and expiration', async () => {
    // Arrange
    mockApi(materialRoutes());

    // Act
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);

    // Assert
    const table = within(await screen.findByRole('table', { name: 'Key material' }));
    expect(await table.findByText(MATERIAL_ID)).toBeInTheDocument();
    expect(table.getByText('Current')).toBeInTheDocument();
    expect(table.getByText('Imported')).toBeInTheDocument();
    expect(table.getByText('Does not expire')).toBeInTheDocument();
  });

  it('should say when the emulator no longer reports an earlier material expiration', async () => {
    // Arrange
    const rotatedMaterial: KeyMaterial = {
      ...currentMaterial,
      keyMaterialId: 'd'.repeat(64),
      keyMaterialState: 'NON_CURRENT',
      description: null,
      expirationModel: null,
    };
    mockApi(materialRoutes(importedKey, [rotatedMaterial, currentMaterial]));

    // Act
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);

    // Assert
    const table = within(await screen.findByRole('table', { name: 'Key material' }));
    expect(await table.findByText('Not reported by the emulator')).toBeInTheDocument();
    expect(table.getByText('Does not expire')).toBeInTheDocument();
  });

  describe('when the key is pending import', () => {
    it('should show no key material state before the first import', async () => {
      // Arrange
      mockApi(materialRoutes(pendingKey, [pendingMaterial]));

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);

      // Assert
      const table = within(await screen.findByRole('table', { name: 'Key material' }));
      expect(await table.findByText('Pending import')).toBeInTheDocument();
      expect(table.queryByText('Not current')).toBeNull();
    });

    it('should import the chosen file with an expiration date', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(materialRoutes(pendingKey, [pendingMaterial]));
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);
      expect(
        await screen.findByText('This key cannot be used until you import its key material.'),
      ).toBeInTheDocument();
      const dialog = await openImport(user);
      const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

      // Act
      await user.upload(fileInput(dialog), new File([new Uint8Array(32).fill(1)], 'key.bin'));
      await user.click(within(dialog).getByRole('radio', { name: /Key material expires/ }));
      fireEvent.change(within(dialog).getByLabelText(/^Expiration date: date/), {
        target: { value: expiresAt.replaceAll('-', '/') },
      });
      fireEvent.change(within(dialog).getByLabelText(/^Expiration date: time/), {
        target: { value: '12:00:00' },
      });
      await user.click(within(dialog).getByRole('button', { name: 'Import key material' }));

      // Assert
      expect(
        await screen.findByText(`Imported the key material of ${CUSTOMER_KEY_ID}.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', MATERIAL_URL)).toEqual([
        {
          material: btoa(String.fromCharCode(...new Uint8Array(32).fill(1))),
          expiresAt: `${expiresAt}T12:00:00Z`,
          importType: 'EXISTING_KEY_MATERIAL',
        },
      ]);
    });

    it('should refuse to import without a file', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(materialRoutes(pendingKey, [pendingMaterial]));
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);
      const dialog = await openImport(user);

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Import key material' }));

      // Assert
      expect(within(dialog).getByText('Choose a key material file.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', MATERIAL_URL)).toEqual([]);
    });
  });

  it('should import new key material for rotation with a description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(materialRoutes());
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);
    const dialog = await openImport(user);

    // Act
    await user.click(within(dialog).getByRole('radio', { name: /New key material/ }));
    await user.upload(fileInput(dialog), new File([new Uint8Array(32)], 'key.bin'));
    await user.type(
      within(dialog).getByRole('textbox', { name: /Key material description/ }),
      'second',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Import key material' }));

    // Assert
    expect(
      await screen.findByText('Imported new key material. Rotate the key to make it current.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', MATERIAL_URL)).toEqual([
      expect.objectContaining({ importType: 'NEW_KEY_MATERIAL', description: 'second' }),
    ]);
  });

  it("should keep the API's refusal of the material inside the dialog", async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      materialRoutes(pendingKey, [pendingMaterial], {
        [`POST ${MATERIAL_URL}`]: {
          status: 400,
          body: errorBody(
            'ValidationException',
            'Symmetric key material must be 256 bits (32 bytes). This file has 3 bytes.',
          ),
        },
      }),
    );
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);
    const dialog = await openImport(user);

    // Act
    await user.upload(fileInput(dialog), new File(['abc'], 'key.bin'));
    await user.click(within(dialog).getByRole('button', { name: 'Import key material' }));

    // Assert
    expect(
      await within(dialog).findByText(/Symmetric key material must be 256 bits/),
    ).toBeInTheDocument();
  });

  it('should delete the selected key material after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteUrl = `${MATERIAL_URL}?keyMaterialId=${MATERIAL_ID}`;
    const fetchMock = mockApi(
      materialRoutes(undefined, undefined, { [`DELETE ${deleteUrl}`]: { status: 204 } }),
    );
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);
    await user.click(await screen.findByRole('radio', { name: `Select ${MATERIAL_ID}` }));
    await user.click(activeTabPanel().getByRole('button', { name: 'Delete key material' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete key material' }));
    expect(dialog.getByRole('button', { name: 'Delete key material' })).toBeDisabled();

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Confirm that you want to delete/ }));
    await user.click(dialog.getByRole('button', { name: 'Delete key material' }));

    // Assert
    expect(
      await screen.findByText(`Deleted the key material of ${CUSTOMER_KEY_ID}.`),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([input]) => String(input) === deleteUrl)).toHaveLength(1);
  });

  describe('when the key is asymmetric', () => {
    it('should show its single key material without a list or rotation', async () => {
      // Arrange
      const rsaKey = createKeyDetail(CUSTOMER_KEY_ID, {
        origin: 'EXTERNAL',
        keySpec: 'RSA_2048',
        keyUsage: 'SIGN_VERIFY',
        expirationModel: 'KEY_MATERIAL_DOES_NOT_EXPIRE',
      });
      mockApi(materialRoutes(rsaKey));

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyMaterial`);

      // Assert
      expect(await screen.findByText('Does not expire')).toBeInTheDocument();
      expect(screen.queryByRole('table', { name: 'Key material' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Rotate now' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete key material' })).toBeEnabled();
    });
  });
});
