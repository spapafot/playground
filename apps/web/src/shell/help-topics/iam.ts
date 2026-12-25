import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction.html',
  topics: {
    'IAM Dashboard': `
      Shows how many users, groups, roles and policies the account has, and advice to make it safer,
      such as MFA for the root user.
    `,
    'IAM users': `
      An IAM user is an identity with a password or access keys that stay valid until someone
      changes them.

      For people, AWS recommends IAM Identity Center. For applications, it recommends roles, because
      their credentials expire by themselves.
    `,
    Users: `
      An IAM user is an identity with a password or access keys that stay valid until someone
      changes them.

      A user has no permissions at first. Give them through a group, so that you manage them in one
      place.
    `,
    'IAM user groups': `
      A group collects users that need the same permissions. A policy on the group applies to all
      its users. A group cannot contain other groups, and a policy cannot name a group as its
      principal.
    `,
    Roles: `
      A role is an identity with permissions, but without a password or keys of its own. A user, an
      application or an AWS service assumes the role and gets credentials that expire after a while.
    `,
    Policies: `
      A policy is a JSON document that allows or denies actions on resources. Attach it to users,
      groups and roles.

      AWS managed policies are written and updated by AWS. Customer managed policies belong to you.
    `,
    'Permissions policies': `
      The policies that say what this identity may do. A managed policy can be attached to several
      identities. An inline policy belongs to only one and is deleted with it.

      Something is allowed when one policy allows it and no policy denies it.
    `,
    'Other permissions policies': `
      Choose the policies to attach. AWS managed policies are written and updated by AWS. Customer
      managed policies belong to your account.
    `,
    'Attach permissions policies': `
      Choose the policies that apply to every user of the group. You can attach and detach policies
      later.
    `,
    'Permissions defined in this policy': `
      The summary lists the services of the policy, and for each one the actions, the resources and
      the conditions. The JSON view shows the document itself.
    `,
    'Versions of this policy': `
      IAM keeps up to five versions of a customer managed policy. Only the default version has an
      effect. Set an older version as the default to go back to it.
    `,
    'Specify permissions': `
      Write the policy as JSON, or choose services, actions, resources and conditions in the visual
      editor. Give only the permissions that a task needs.
    `,
    'Review and create': `
      Check the name, the description and the permissions before you create the policy. The name
      cannot be changed later.
    `,
    'Add permissions': `
      Add the user to a group, copy the permissions of another user or attach policies directly.
      Groups are the easiest to manage.
    `,
    'Set description tag': `
      The description says what the access key is for. It is stored as a tag of the user, so that
      you can tell the keys apart later.
    `,
    'Access key best practices & alternatives': `
      An access key stays valid until someone deactivates it, so a leaked key is dangerous. Choose
      your use case to see a safer way, such as a role or IAM Identity Center.
    `,
    'Retrieve access keys': `
      This is the only time that the secret access key can be shown or downloaded. If you lose it,
      create a new key and delete the old one.
    `,
    'Retrieve password': `
      This is the only time that the password can be shown or downloaded. If it gets lost, set a new
      one.
    `,
    'Select trusted entity': `
      The trust policy says who may assume the role: an AWS service, another AWS account, users of a
      web identity or SAML provider, or a principal that you write yourself.
    `,
    'Identity providers': `
      An identity provider lets people or applications that sign in elsewhere assume a role in this
      account, without an IAM user. IAM supports OpenID Connect and SAML 2.0.
    `,
    'Account settings': `
      The password policy for the IAM users of the account, and the settings of the Security Token
      Service (STS).
    `,
    'Credential report': `
      A CSV file with all users of the account and the state of their passwords, access keys and MFA
      devices. IAM creates a new report at most once every four hours.
    `,
    'Last accessed information': `
      Shows which services an identity may use and when it last used them. Take away permissions
      that nobody has used for a long time.
    `,
    'Select MFA device': `
      Multi-factor authentication asks for a second proof next to the password: a passkey or
      security key, a code from an authenticator app or a hardware token.
    `,
    'Set up device': `
      Scan the QR code with an authenticator app, or type the secret key into it. Then enter two
      codes that follow each other, so that IAM can check that the clock of the device is right.
    `,
    Analyzers: `
      IAM Access Analyzer looks for resources that others can reach. An external access analyzer
      finds access from outside your zone of trust. An unused access analyzer finds roles, keys and
      permissions that nobody uses.
    `,
    Findings: `
      A finding says that a resource can be reached from outside or that a permission is not used.
      Solve it by changing the policy, or archive it when the access is intended.
    `,
    'Archive rules': `
      An archive rule archives new findings that match its filter, for example all findings about
      one account that you trust. Use it to keep the list short.
    `,
  },
};
