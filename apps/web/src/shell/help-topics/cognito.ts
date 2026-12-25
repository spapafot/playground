import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl:
    'https://docs.aws.amazon.com/cognito/latest/developerguide/what-is-amazon-cognito.html',
  topics: {
    'User pools': `
      A user pool is a directory of the users of your application. It handles sign-up, sign-in and
      password recovery, and gives your application tokens (JWT) about the user.
    `,
    Overview: `
      The ID, the ARN and the token signing key address of the user pool. Your application and your
      APIs need them to check tokens.
    `,
    'Set up resources for your application': `
      Creates a user pool with an application client in one step. Tell what kind of application you
      have and how users sign in. The rest gets recommended values.
    `,
    'Name your application': `
      The name of the application client. Choose one that says which application uses it.
    `,
    'Application type': `
      A web application on a server can keep a secret. A single-page or mobile application cannot,
      because everyone can read its code. A machine-to-machine application has no users.
    `,
    'Options for sign-in identifiers': `
      What users type to sign in: an email address, a phone number or a user name. This cannot be
      changed after the user pool is created.
    `,
    'Required attributes for sign-up': `
      What every user has to enter when they sign up. This cannot be changed later. Ask only for
      what you really need.
    `,
    'Self-registration': `
      Lets everyone create an account in your application. Without it, only an administrator can
      create users.
    `,
    'Return URL': `
      The address to which Amazon Cognito sends users after they signed in. It has to use HTTPS.
      HTTP works only for localhost, and a mobile application can use a scheme of its own, such as
      myapp://example.
    `,
    'App clients': `
      An app client is the entry of one application to the user pool. It sets the ways to sign in,
      how long tokens are valid and the addresses that users return to. Give each application its
      own.
    `,
    'App clients and analytics': `
      An app client is the entry of one application to the user pool. Give each application its own,
      so that you can change or remove it alone.
    `,
    'App client': `
      The settings of one application: how users sign in, how long tokens are valid and the
      addresses that they return to.
    `,
    'App client information': `
      The client ID identifies your application and is not secret. The client secret is: keep it on
      a server only.
    `,
    'Client secrets': `
      A secret proves that a request comes from your server. Add a second one, move your application
      to it, and then delete the old one, so that sign-in never stops.
    `,
    'Login pages': `
      The sign-in and sign-up pages that Amazon Cognito hosts for you, with the addresses, identity
      providers and OAuth settings of this client.
    `,
    'Managed login settings': `
      The addresses, the identity providers, the OAuth grants and the scopes that this client may
      use on the hosted pages.
    `,
    'Managed login': `
      Web pages for sign-up, sign-in and password recovery that Amazon Cognito hosts on your domain.
      You can change how they look without code.
    `,
    Styles: `
      A style sets the colors, the logo and the texts of the managed login pages for one app client.
    `,
    'Hosted UI (classic) customization': `
      A logo and CSS for the first version of the hosted pages. Managed login offers more, with an
      editor.
    `,
    'Terms documents': `
      Links to your terms of use and your privacy policy, which users see on the managed login
      pages.
    `,
    'Cognito domain': `
      The address of the sign-in pages: a prefix on a domain of Amazon Cognito, or a domain of your
      own with a certificate.
    `,
    'Resource servers': `
      A resource server is an API that your tokens protect. Its scopes name what a client may do,
      for example orders/read. Clients ask for scopes, and the API checks them.
    `,
    'Sign-in': `
      How users sign in, how they prove who they are, and how they get back into their account.
    `,
    'Sign-up': `
      How new users register and which attributes they have, and how they confirm their address.
    `,
    'User attributes': `
      The data about each user. Standard attributes come from OpenID Connect. Required attributes
      cannot be changed after the pool is created.
    `,
    'Custom attributes': `
      Attributes of your own, with the prefix custom:. You can add them at any time, but neither
      change nor remove them.
    `,
    'Cognito user pool sign-in': `
      What users of this pool type to sign in: an email address, a phone number or a user name. It
      was chosen when the pool was created and cannot be changed.
    `,
    'Options for choice-based sign-in': `
      With choice-based sign-in a user picks the first proof: a password, a passkey, or a code by
      email or SMS. Here you decide which of them the pool offers. An app client also has to allow
      this kind of sign-in (ALLOW_USER_AUTH).
    `,
    'Multi-factor authentication': `
      Asks for a second proof after the first one: a code from an authenticator app, by SMS or by
      email. With optional MFA only users who set up a second factor are asked for it. With required
      MFA everyone needs one.
    `,
    'Device tracking': `
      The pool can remember the devices of a user. A sign-in from a remembered device can then skip
      the second factor.
    `,
    'User account recovery': `
      How users who forgot their password get a code to set a new one: by email or by SMS. The
      address or number has to be verified. Without a method, an administrator resets the password.
    `,
    'Attribute verification and user account confirmation': `
      Amazon Cognito can send a code to the email address or phone number of a new user. The right
      code proves that it is theirs and confirms the account. Otherwise an administrator or a Lambda
      function has to confirm it.
    `,
    'Required attributes': `
      What every user has to enter when they sign up. The list was chosen when the pool was created
      and cannot be changed.
    `,
    'Self-service sign-up': `
      Decides whether new users can register by themselves. Without it, only an administrator can
      create users.
    `,
    Email: `
      Sends the messages with codes and invitations. The sender of Amazon Cognito is meant for tests
      and has a low daily limit. Use Amazon SES for a sender address of your own and for more
      messages.
    `,
    SMS: `
      Sends codes to phone numbers with Amazon SNS. The IAM role lets Amazon Cognito use it. Each
      message costs money.
    `,
    'Password policy': `
      The length and the kinds of characters that a password needs. A longer password protects
      better than more kinds of characters.
    `,
    Passkey: `
      Lets users sign in with a fingerprint, a face, a PIN or a security key instead of a password.
      A passkey belongs to one domain, the relying party ID, and works only there.
    `,
    'Authentication methods': `
      The ways to prove an identity: a password, a code by email or SMS, or a passkey. More than one
      factor protects accounts better.
    `,
    'ACR configuration': `
      Tells an application how strong a sign-in was, with the acr claim in the token.
    `,
    'Federated identity provider sign-in': `
      Lets users sign in with an account they have already, at a social provider or at their
      company. Amazon Cognito creates a user for them in the pool.
    `,
    'Identity provider information': `
      The type of the provider, its client ID or metadata, and the scopes that Amazon Cognito asks
      for.
    `,
    'Identity provider details': `
      The type of the provider, its client ID or metadata, and how its attributes are copied to the
      attributes of the user pool.
    `,
    'Add identity provider': `
      Connects Google, Facebook, Amazon, Apple, or a provider with SAML or OpenID Connect.

      Register your user pool there first, with the address of your domain followed by
      /oauth2/idpresponse, or by /saml2/idpresponse for a SAML provider.
    `,
    'Edit identity provider': `
      Change the client ID, the secret, the scopes or the way that attributes are copied. Users who
      signed in with this provider keep their account.
    `,
    Issuer: `
      The address of the OpenID Connect provider. Amazon Cognito reads the other addresses from its
      discovery document.
    `,
    Users: `
      The users of the pool with their status. An administrator can create, disable, confirm and
      delete them, and reset their password.
    `,
    'User details': `
      The attributes, the status and the second factors of the user. The sub identifies
      a user in the pool and never changes.
    `,
    Devices: `
      The devices that the user signed in with and that the pool remembers. Forget one to make its
      next sign-in ask for a second factor again.
    `,
    'Group memberships': `
      The groups of this user. The token lists them in the claim cognito:groups, so that your
      application can decide by them.
    `,
    Groups: `
      A group collects users with the same rights. Its name is in their tokens, and it can have an
      IAM role for access to AWS resources.
    `,
    'Group information': `
      The name, the description, the precedence and the IAM role of the group. The name cannot be
      changed later.
    `,
    'Group details': `
      The name, the description, the precedence and the IAM role of the group. When a user is in
      several groups, the one with the lowest precedence decides the role.
    `,
    'Group members': `
      The users in this group. A change shows up in their tokens after the next sign-in or refresh.
    `,
    'Import users': `
      Creates users from a CSV file. Passwords cannot be imported: each user has to set a new one at
      the first sign-in.
    `,
    'Deletion protection': `
      While it is on, the user pool cannot be deleted by mistake. Turn it off first if you want to
      delete the pool.
    `,
    'Encryption at rest': `
      Amazon Cognito encrypts the data of the pool. Choose a key that AWS owns or an AWS KMS key of
      your own.
    `,
    'Provisioned limits': `
      How many requests per second the pool accepts for each kind of operation. You can raise some
      of them for a price.
    `,
    'User pool security': `
      Settings that protect the users: password rules, multi-factor authentication, threat
      protection and the web application firewall.
    `,
    'Message templates': `
      The texts of the emails and SMS messages with codes and passwords. {####} stands for the code,
      and {username} for the user name.
    `,
    'Lambda triggers': `
      Functions that Amazon Cognito calls at certain moments, for example before a sign-up or before
      it creates a token. They can check, change or refuse what happens.
    `,
    Extensions: `
      Functions that Amazon Cognito calls at certain moments, to add your own checks, messages or
      claims.
    `,
    'Add Lambda trigger': `
      Choose the moment and the function. The function gets an event about the user and has to
      return it, within 5 seconds.
    `,
    'Edit Lambda trigger': `
      Choose another function for this moment. The function gets an event about the user and has to
      return it, within 5 seconds.
    `,
    'Choose API category': `
      User pools API works with the users of a pool. Identity pools API gives users credentials for
      AWS resources.
    `,
  },
};
