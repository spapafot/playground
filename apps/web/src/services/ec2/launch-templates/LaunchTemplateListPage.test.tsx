import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import {
  launchTemplatesApiUrls,
  TEMPLATE_ID,
  TEMPLATE_NAME,
  templateSummary,
  twoVersionTemplate,
} from './launch-templates-test-data';

const OTHER_TEMPLATE_ID = 'lt-0000000000000034c';

async function selectTemplate(user: ReturnType<typeof userEvent.setup>, launchTemplateId: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${launchTemplateId}` }));
}

function actionsMenu(): HTMLElement {
  const button = screen
    .getAllByRole('button', { name: 'Actions' })
    .find((candidate) => candidate.hasAttribute('aria-haspopup'));
  if (!button) throw new Error('No Actions menu');
  return button;
}

describe('LaunchTemplateListPage', () => {
  describe('when there are no launch templates', () => {
    it('should show the captured landing page', async () => {
      // Arrange
      mockApi({ [launchTemplatesApiUrls.list]: { body: { launchTemplates: [] } } });

      // Act
      renderApp(ec2Paths.launchTemplates);

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'EC2 launch templates' }),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Streamline, simplify and standardize instance launches'),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Benefits and features' })).toBeInTheDocument();
      for (const benefit of ['Streamline provisioning', 'Simplify permissions', 'Governance']) {
        expect(screen.getByRole('heading', { name: benefit })).toBeInTheDocument();
      }
      expect(screen.getByRole('heading', { name: 'New launch template' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create launch template' })).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  describe('when there are launch templates', () => {
    it('should list each template with the owner taken from its creator', async () => {
      // Arrange
      mockApi({
        [launchTemplatesApiUrls.list]: {
          body: {
            launchTemplates: [
              templateSummary(),
              templateSummary({
                launchTemplateId: OTHER_TEMPLATE_ID,
                launchTemplateName: 'batch',
                defaultVersionNumber: 3,
                latestVersionNumber: 4,
              }),
            ],
          },
        },
      });

      // Act
      renderApp(ec2Paths.launchTemplates);

      // Assert
      expect(await screen.findByRole('link', { name: TEMPLATE_ID })).toHaveAttribute(
        'href',
        ec2Paths.launchTemplate(TEMPLATE_ID),
      );
      expect(screen.getByRole('heading', { name: /Launch templates/ })).toHaveTextContent('(2)');
      const row = screen.getByRole('link', { name: OTHER_TEMPLATE_ID }).closest('tr');
      if (!row) throw new Error('No row');
      expect(within(row).getByText('batch')).toBeInTheDocument();
      expect(within(row).getByText('3')).toBeInTheDocument();
      expect(within(row).getByText('4')).toBeInTheDocument();
      expect(within(row).getByText('arn:aws:iam::000000000000:root')).toBeInTheDocument();
      expect(within(row).getByText('000000000000')).toBeInTheDocument();
    });

    it('should show the selected template and its versions in the split panel', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [launchTemplatesApiUrls.list]: { body: { launchTemplates: [templateSummary()] } },
        [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
          body: { launchTemplate: twoVersionTemplate() },
        },
      });
      renderApp(ec2Paths.launchTemplates);

      // Act
      await selectTemplate(user, TEMPLATE_ID);

      // Assert
      expect(
        await screen.findByRole('heading', { name: `${TEMPLATE_ID} (${TEMPLATE_NAME})` }),
      ).toBeInTheDocument();
      expect(await screen.findByText('1 (Default)')).toBeInTheDocument();
      expect(screen.getByText('Version 2')).toBeInTheDocument();
    });

    it('should link the template actions to the launch and new version forms', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [launchTemplatesApiUrls.list]: { body: { launchTemplates: [templateSummary()] } },
        [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
          body: { launchTemplate: twoVersionTemplate() },
        },
      });
      renderApp(ec2Paths.launchTemplates);
      await selectTemplate(user, TEMPLATE_ID);

      // Act
      await user.click(actionsMenu());

      // Assert
      expect(
        screen.getByRole('menuitem', { name: 'Launch instance from template' }),
      ).toHaveAttribute('href', `/ec2/instances/launch?launchTemplateId=${TEMPLATE_ID}`);
      expect(
        screen.getByRole('menuitem', { name: 'Modify template (Create new version)' }),
      ).toHaveAttribute('href', `/ec2/launch-templates/${TEMPLATE_ID}/create-version`);
      expect(screen.getByRole('menuitem', { name: 'Create Spot Fleet' })).toHaveAttribute(
        'href',
        `/ec2/spot-requests/create-fleet?launchTemplateId=${TEMPLATE_ID}`,
      );
      expect(screen.getByRole('menuitem', { name: 'Create Auto Scaling group' })).toHaveAttribute(
        'href',
        `/ec2/auto-scaling-groups/create?launchTemplateId=${TEMPLATE_ID}`,
      );
    });

    it('should delete the selected template after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [launchTemplatesApiUrls.list]: () => ({
          body: { launchTemplates: isDeleted ? [] : [templateSummary()] },
        }),
        [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
          body: { launchTemplate: twoVersionTemplate() },
        },
        [`DELETE ${launchTemplatesApiUrls.detail(TEMPLATE_ID)}`]: changeSeenByListFirst(() => {
          isDeleted = true;
        }),
      });
      renderApp(ec2Paths.launchTemplates);
      await selectTemplate(user, TEMPLATE_ID);
      await user.click(actionsMenu());
      await user.click(screen.getByRole('menuitem', { name: 'Delete template' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete launch template' }));

      // Act
      await user.type(dialog.getByRole('textbox'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(`Successfully deleted launch template ${TEMPLATE_NAME}.`),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              String(url) === launchTemplatesApiUrls.detail(TEMPLATE_ID) &&
              (init as RequestInit | undefined)?.method === 'DELETE',
          ),
        ).toBe(true),
      );
    });
  });
});
