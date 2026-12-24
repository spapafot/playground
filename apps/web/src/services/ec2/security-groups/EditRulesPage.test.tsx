import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  allTrafficFromDefault,
  createGroup,
  createRule,
  GROUP_ID,
  networkLookups,
  SECURITY_GROUPS_API,
} from './security-group-test-data';
import type { RulesEdit } from './security-group-types';

const INBOUND_RULES_API = `${SECURITY_GROUPS_API}/${GROUP_ID}/inbound-rules`;

function mockEditApi() {
  return mockApi({
    ...networkLookups,
    [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
    [`PUT ${INBOUND_RULES_API}`]: { status: 204 },
  });
}

/** The rule editor's autosuggests are named by their column label, "Source". */
function sourceInputs(): HTMLElement[] {
  return screen.getAllByRole('combobox', { name: 'Source' });
}

describe('EditRulesPage', () => {
  it('should save a changed type, a removed rule and a new rule of the inbound rules', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await user.click(await screen.findByRole('button', { name: /Inbound rule 1 Type/ }));
    await user.click(await screen.findByRole('option', { name: 'HTTPS' }));
    await user.click(screen.getByRole('button', { name: 'Inbound rule 2 Delete' }));
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    await user.type(screen.getByRole('textbox', { name: 'Inbound rule 2 Port range' }), '8080');
    await user.type(sourceInputs()[1] as HTMLElement, '10.1.0.0/16');
    await user.tab();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save rules' }));

    // Assert
    expect(
      await screen.findByText(
        `Inbound security group rules successfully modified on security group (${GROUP_ID} | web)`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', INBOUND_RULES_API)).toEqual([
      {
        // The API leaves rules alone that were added since
        loaded: createGroup().inboundRules,
        rules: [
          {
            ruleId: 'sgr-00000000000000001',
            ipProtocol: 'tcp',
            fromPort: 443,
            toPort: 443,
            cidrIpv4: '10.0.0.0/8',
          },
          { ipProtocol: 'tcp', fromPort: 8080, toPort: 8080, cidrIpv4: '10.1.0.0/16' },
        ],
      },
    ]);
  });

  it('should show the number of an ICMP type that the list does not have', async () => {
    // Arrange
    const icmpRule = createRule({ ipProtocol: 'icmp', fromPort: 30, toPort: -1 });
    mockApi({
      ...networkLookups,
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: {
        body: { securityGroup: createGroup({ inboundRules: [icmpRule] }) },
      },
    });

    // Act
    renderApp(ec2Paths.editInboundRules(GROUP_ID));

    // Assert
    expect(
      await screen.findByRole('button', { name: /Inbound rule 1 Protocol/ }),
    ).toHaveTextContent('30');
  });

  it('should not move the page between the press and the release of a click on Save', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));
    const row = sourceInputs().length;
    await user.type(
      screen.getByRole('textbox', { name: `Inbound rule ${row} Port range` }),
      '8080',
    );
    await user.type(sourceInputs()[row - 1] as HTMLElement, '0.0.0.0/0');
    const addedByTheSource = () => [
      screen.queryByRole('button', { name: 'Remove token for 0.0.0.0/0' }),
      screen.queryByText(/allow all IP addresses to access your instance/),
    ];

    // Act
    await user.pointer({
      keys: '[MouseLeft>]',
      target: screen.getByRole('button', { name: 'Save rules' }),
    });
    const whilePressed = addedByTheSource();
    await user.pointer({ keys: '[/MouseLeft]' });

    // Assert
    expect(whilePressed).toEqual([null, null]);
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', INBOUND_RULES_API)).toEqual([
        expect.objectContaining({
          rules: expect.arrayContaining([
            { ipProtocol: 'tcp', fromPort: 8080, toPort: 8080, cidrIpv4: '0.0.0.0/0' },
          ]) as unknown,
        }),
      ]),
    );
  });

  it('should preview the changes and save them from the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const previewApi = `${SECURITY_GROUPS_API}/${GROUP_ID}/rule-changes`;
    const fetchMock = mockApi({
      ...networkLookups,
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`POST ${previewApi}`]: {
        body: {
          ruleChanges: {
            added: [],
            modified: [{ before: createRule(), after: createRule({ fromPort: 443, toPort: 443 }) }],
            deleted: [allTrafficFromDefault],
          },
        },
      },
      [`PUT ${INBOUND_RULES_API}`]: { status: 204 },
    });
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await user.click(await screen.findByRole('button', { name: /Inbound rule 1 Type/ }));
    await user.click(await screen.findByRole('option', { name: 'HTTPS' }));
    await user.click(screen.getByRole('button', { name: 'Inbound rule 2 Delete' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Preview changes' });
    const [, modified, deleted] = within(dialog).getAllByRole('row');
    expect(modified).toHaveTextContent('Modified');
    expect(modified).toHaveTextContent('HTTPSWas: SSH');
    expect(modified).toHaveTextContent('443Was: 22');
    expect(deleted).toHaveTextContent('Deleted');
    expect(getRequestBodies(fetchMock, 'PUT', INBOUND_RULES_API)).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Save rules' }));
    expect(
      await screen.findByText(/Inbound security group rules successfully modified/),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', INBOUND_RULES_API)).toEqual(
      getRequestBodies(fetchMock, 'POST', previewApi).map((body) => {
        const { loaded, rules } = body as RulesEdit;
        return { loaded, rules };
      }),
    );
  });

  it('should read the group again when the preview says that the rules changed', async () => {
    // Arrange
    const user = userEvent.setup();
    let reads = 0;
    mockApi({
      ...networkLookups,
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: () => {
        reads += 1;
        return { body: { securityGroup: createGroup() } };
      },
      [`POST ${SECURITY_GROUPS_API}/${GROUP_ID}/rule-changes`]: {
        status: 409,
        body: errorBody('ChangedSinceOpened', 'The rules changed since you opened this page.'),
      },
    });
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await user.click(await screen.findByRole('button', { name: 'Inbound rule 2 Delete' }));
    const readsBefore = reads;

    // Act
    const previewButton = screen.getByRole('button', { name: 'Preview changes' });
    await user.click(previewButton);

    // Assert
    const message = await screen.findByText('The rules changed since you opened this page.');
    expect(previewButton.closest('form')).toContainElement(message);
    await waitFor(() => expect(reads).toBe(readsBefore + 1));
  });

  it('should show only the last refusal, in the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...networkLookups,
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`POST ${SECURITY_GROUPS_API}/${GROUP_ID}/rule-changes`]: {
        status: 400,
        body: errorBody('InvalidParameterValue', 'The preview was refused.'),
      },
      [`PUT ${SECURITY_GROUPS_API}/${GROUP_ID}/inbound-rules`]: {
        status: 400,
        body: errorBody('RulesPerSecurityGroupLimitExceeded', 'Too many rules.'),
      },
    });
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await user.click(await screen.findByRole('button', { name: 'Inbound rule 2 Delete' }));
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    await screen.findByText('The preview was refused.');

    // Act
    const save = screen.getByRole('button', { name: 'Save rules' });
    await user.click(save);

    // Assert
    expect(save.closest('form')).toContainElement(await screen.findByText('Too many rules.'));
    expect(screen.queryByText('The preview was refused.')).not.toBeInTheDocument();
  });

  it('should show the row errors instead of a preview for an incomplete new rule', async () => {
    // Arrange
    const user = userEvent.setup();
    mockEditApi();
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));

    // Assert
    expect(await screen.findByText('Enter a port range.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Preview changes' })).not.toBeInTheDocument();
  });

  it('should show the row errors and send nothing for an incomplete new rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save rules' }));

    // Assert
    expect(await screen.findByText('Enter a port range.')).toBeInTheDocument();
    expect(screen.getByText('Enter a source.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', INBOUND_RULES_API)).toEqual([]);
  });

  it('should set the source to 0.0.0.0/0 for Anywhere-IPv4 and warn about it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockEditApi();
    renderApp(ec2Paths.editInboundRules(GROUP_ID));
    await screen.findByRole('button', { name: /Inbound rule 1 Source type/ });

    // Act
    await user.click(screen.getByRole('button', { name: /Inbound rule 1 Source type/ }));
    await user.click(await screen.findByRole('option', { name: 'Anywhere-IPv4' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Remove token for 0.0.0.0/0' })).toBeInTheDocument();
    expect(
      screen.getByText(/Rules with source of 0.0.0.0\/0 or ::\/0 allow all IP addresses/),
    ).toBeInTheDocument();
  });

  it('should label the outbound editor with Destination and show its warning', async () => {
    // Arrange
    mockApi({
      ...networkLookups,
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
    });

    // Act
    renderApp(ec2Paths.editOutboundRules(GROUP_ID));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Edit outbound rules' })).toBeInTheDocument();
    expect(await screen.findByText('Destination type')).toBeInTheDocument();
    expect(
      screen.getByText(/Rules with destination of 0.0.0.0\/0 or ::\/0 allow your instances/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove token for 0.0.0.0/0' })).toBeInTheDocument();
  });
});
