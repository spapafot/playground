import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  BROWSER_ID,
  BUILT_IN_BROWSER,
  customBrowser,
  PROFILE,
  ROLE_ARN,
  SERVICE_ROLES,
} from '../tools-test-data';

describe('Browser pages', () => {
  describe('BrowserPage', () => {
    it('should list the built-in browser under its console name and keep Delete disabled', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [API.browsers]: { body: { browsers: [BUILT_IN_BROWSER] } } });
      renderApp('/bedrock-agentcore/browser');

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Select AgentCore Browser Tool' }));

      // Assert
      expect(screen.getByRole('heading', { name: /Browser/, level: 2 })).toHaveTextContent('(1)');
      expect(
        screen.getByText('AWS built-in browser sandbox for secure web browsing'),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    });

    it('should delete a custom browser after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [API.browsers]: () => ({
          body: { browsers: [BUILT_IN_BROWSER, ...(isDeleted ? [] : [customBrowser()])] },
        }),
        [`DELETE ${API.browser(BROWSER_ID)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp('/bedrock-agentcore/browser');
      await user.click(
        await screen.findByRole('radio', { name: 'Select lc_agentcore_tools_browser' }),
      );
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', {
        name: 'Delete lc_agentcore_tools_browser?',
      });

      // Act
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Browser lc_agentcore_tools_browser deleted.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.browser(BROWSER_ID))).toHaveLength(1);
    });

    it('should show the empty Profiles tab as the console does', async () => {
      // Arrange
      mockApi({ [API.profiles]: { body: { browserProfiles: [] } } });

      // Act
      renderApp('/bedrock-agentcore/browser?tab=profiles');

      // Assert
      expect(await screen.findByText('No profiles')).toBeVisible();
      expect(screen.getByRole('tab', { name: 'Profiles' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });

    it('should offer no delete for a selected profile that was deleted elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      mockApi({
        [API.profiles]: () => ({ body: { browserProfiles: isDeleted ? [] : [PROFILE] } }),
        [`DELETE ${API.profile(PROFILE.id)}`]: () => {
          isDeleted = true;
          return { status: 404, body: errorBody('ResourceNotFoundException', 'No such profile') };
        },
      });
      renderApp('/bedrock-agentcore/browser?tab=profiles');
      await user.click(await screen.findByRole('radio', { name: `Select ${PROFILE.name}` }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act: the failed delete refreshes the list
      await user.type(dialog.getByRole('textbox'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('No such profile')).toBeVisible();
      expect(await screen.findByText('No profiles')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    });

    it('should delete the selected profile after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [API.profiles]: () => ({ body: { browserProfiles: isDeleted ? [] : [PROFILE] } }),
        [`DELETE ${API.profile(PROFILE.id)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp('/bedrock-agentcore/browser?tab=profiles');
      await user.click(await screen.findByRole('radio', { name: `Select ${PROFILE.name}` }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${PROFILE.name}?` });

      // Act
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Profile ${PROFILE.name} deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.profile(PROFILE.id))).toHaveLength(1);
      expect(await screen.findByText('No profiles')).toBeVisible();
    });
  });

  describe('CreateBrowserPage', () => {
    it('should show the errors after a submit without a name or S3 location', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({});
      renderApp('/bedrock-agentcore/browser/create');
      await user.click(await screen.findByRole('checkbox', { name: /Enable session recording/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Create browser' }));

      // Assert
      expect(screen.getByText('Enter a name.')).toBeVisible();
      expect(
        screen.getAllByText('Enter an S3 URI with a prefix, such as s3://bucket/recordings/.'),
      ).toHaveLength(2);
      expect(getRequestBodies(fetchMock, 'POST', API.browsers)).toHaveLength(0);
    });

    it('should create a recording browser with an existing role and open it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.serviceRoles]: { body: SERVICE_ROLES },
        [`POST ${API.browsers}`]: { status: 201, body: { browser: customBrowser() } },
        [API.browser(BROWSER_ID)]: { body: { browser: customBrowser() } },
        [API.readTags(customBrowser().arn)]: { body: { tags: { team: 'support' } } },
      });
      renderApp('/bedrock-agentcore/browser/create');
      await user.type(
        await screen.findByPlaceholderText('Enter name'),
        'lc_agentcore_tools_browser',
      );
      await user.click(screen.getByRole('checkbox', { name: /Enable session recording/ }));
      await user.type(
        screen.getByRole('textbox', { name: 'S3 location' }),
        's3://lc-recordings/sessions/',
      );
      await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
      await user.click(screen.getByRole('button', { name: /Service role/ }));
      await user.click(await screen.findByRole('option', { name: /lc-agentcore-tools-role/ }));
      await user.click(screen.getByRole('button', { name: 'Add new tag' }));
      await user.type(screen.getByPlaceholderText('Enter key'), 'team');
      await user.type(screen.getByPlaceholderText('Enter value'), 'support');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create browser' }));

      // Assert
      expect(await screen.findByText('Browser lc_agentcore_tools_browser created.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.browsers)).toEqual([
        {
          name: 'lc_agentcore_tools_browser',
          executionRoleArn: ROLE_ARN,
          recordingS3Uri: 's3://lc-recordings/sessions/',
          tags: { team: 'support' },
        },
      ]);
      expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
      expect(await screen.findByText('s3://lc-recordings/sessions/')).toBeVisible();
      expect(await screen.findByRole('row', { name: 'team support' })).toBeVisible();
    });

    it('should create the new role with permission to write to the recording location', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.serviceRoles]: { body: SERVICE_ROLES },
        [`POST ${API.serviceRoles}`]: {
          status: 201,
          body: {
            role: { name: 'lc-new-role', arn: ROLE_ARN, servicePrincipals: [], createdAt: null },
          },
        },
        [`POST ${API.browsers}`]: { status: 201, body: { browser: customBrowser() } },
        [API.browser(BROWSER_ID)]: { body: { browser: customBrowser() } },
        [API.readTags(customBrowser().arn)]: { body: { tags: { team: 'support' } } },
      });
      renderApp('/bedrock-agentcore/browser/create');
      await user.type(
        await screen.findByPlaceholderText('Enter name'),
        'lc_agentcore_tools_browser',
      );
      await user.click(screen.getByRole('checkbox', { name: /Enable session recording/ }));
      await user.type(
        screen.getByRole('textbox', { name: 'S3 location' }),
        's3://lc-recordings/sessions/',
      );
      const roleName = screen.getByRole('textbox', { name: /Service role name/ });
      await user.clear(roleName);
      await user.type(roleName, 'lc-new-role');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create browser' }));

      // Assert
      expect(await screen.findByText('Browser lc_agentcore_tools_browser created.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
        {
          roleName: 'lc-new-role',
          recordingS3Uri: 's3://lc-recordings/sessions/',
          permissionId: expect.any(String),
        },
      ]);
      expect(getRequestBodies(fetchMock, 'POST', API.browsers)).toEqual([
        {
          name: 'lc_agentcore_tools_browser',
          executionRoleArn: ROLE_ARN,
          recordingS3Uri: 's3://lc-recordings/sessions/',
          tags: {},
        },
      ]);
    });
  });

  describe('CreateProfilePage', () => {
    it('should create a profile and return to the Profiles tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`POST ${API.profiles}`]: { status: 201, body: { browserProfile: PROFILE } },
        [API.profiles]: { body: { browserProfiles: [PROFILE] } },
      });
      renderApp('/bedrock-agentcore/browser/profiles/create');
      await user.type(
        await screen.findByPlaceholderText('Enter name'),
        'lc_agentcore_tools_profile',
      );
      await user.type(screen.getByPlaceholderText('Enter description'), 'Signed in');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      // Assert
      expect(await screen.findByText('Profile lc_agentcore_tools_profile created.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.profiles)).toEqual([
        { name: 'lc_agentcore_tools_profile', description: 'Signed in', tags: {} },
      ]);
      expect(await screen.findByText('lc_agentcore_tools_profile')).toBeVisible();
    });

    it('should not create a profile with one tag key twice', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({});
      renderApp('/bedrock-agentcore/browser/profiles/create');
      await user.type(await screen.findByPlaceholderText('Enter name'), 'lc_profile');
      for (const index of [0, 1]) {
        await user.click(screen.getByRole('button', { name: 'Add new tag' }));
        const key = screen.getAllByPlaceholderText('Enter key')[index];
        if (key) await user.type(key, 'team');
      }

      // Act
      await user.click(screen.getByRole('button', { name: 'Create profile' }));

      // Assert
      expect(getRequestBodies(fetchMock, 'POST', API.profiles)).toHaveLength(0);
    });
  });

  describe('ProfileDetailsPage', () => {
    it('should open from the list and show the profile and its tags', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [API.profiles]: { body: { browserProfiles: [PROFILE] } },
        [API.profile(PROFILE.id)]: { body: { browserProfile: PROFILE } },
        [API.readTags(PROFILE.arn)]: { body: { tags: { team: 'support' } } },
      });
      renderApp('/bedrock-agentcore/browser?tab=profiles');

      // Act
      await user.click(await screen.findByRole('link', { name: PROFILE.name }));

      // Assert
      expect(await screen.findByRole('row', { name: 'team support' })).toBeVisible();
      expect(screen.getByText(PROFILE.arn)).toBeVisible();
      expect(screen.getByRole('button', { name: 'Manage tags' })).toBeEnabled();
    });
  });

  describe('BrowserDetailsPage', () => {
    it('should show the built-in browser without Delete', async () => {
      // Arrange
      mockApi({
        [API.browser('aws.browser.v1')]: {
          body: {
            browser: {
              ...BUILT_IN_BROWSER,
              networkMode: 'PUBLIC',
              executionRoleArn: null,
              recording: null,
            },
          },
        },
      });

      // Act
      renderApp('/bedrock-agentcore/browser/aws.browser.v1');

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'AgentCore Browser Tool' }),
      ).toBeVisible();
      expect(screen.getByText('Built-in')).toBeVisible();
      expect(screen.getByText('Disabled')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Manage tags' })).toBeNull();
    });

    it('should say when the browser does not exist', async () => {
      // Arrange
      mockApi({
        [API.browser('missing')]: {
          status: 404,
          body: errorBody('ResourceNotFoundException', 'Browser with ID missing does not exist'),
        },
      });

      // Act
      renderApp('/bedrock-agentcore/browser/missing');

      // Assert
      expect(await screen.findByText('Browser not found')).toBeVisible();
    });
  });
});
