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
      A style sets the colors, the logo and the layout of the managed login pages. Several app
      clients can share one, and each app client has at most one.
    `,
    'Style information': `
      The name helps you to tell styles apart; users do not see it. A style with the default
      settings of Cognito changes nothing on the managed login pages.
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
    'Session tracking': `
      Cognito keeps a record of the active sessions of each user, so that you can see them on the
      page of the user and revoke one. You also set how many token sessions a user can have at the
      same time. The tokens then name their session in the claim sid.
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
    Sessions: `
      The active sessions of the user. A token session belongs to one app client and lasts as long
      as its refresh token. An SSO session is the browser session of managed login. Revoke one to
      end it before it expires.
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
    'Attribute read and write permissions': `
      Which user attributes this application may read and which it may change. It gets only the
      readable ones in tokens and answers, and a change of any other attribute than the writable
      ones is refused. The required attributes of the user pool are always writable.
    `,
    'Custom domain': `
      Your own address for the sign-in pages, such as auth.example.com, instead of an address of
      Amazon Cognito. It needs a certificate from AWS Certificate Manager in US East (N. Virginia),
      in whatever Region the user pool is.

      The parent domain, here example.com, needs a DNS A record. After you create the domain, add an
      alias record that points to the alias target shown here.
    `,
    'Quick setup guide': `
      Example code that lets users sign in to your application with this app client. Choose the
      language or framework of your application, and check the settings of the app client that the
      example needs.
    `,
    'AWS WAF': `
      AWS WAF is a web application firewall. The rules of a web ACL decide which requests reach your
      user pool, for example by IP address or by the number of requests from one address.
    `,
    'WAF settings': `
      The web ACL that checks the requests to this user pool: those to the sign-in pages and to the
      API operations that need no AWS credentials. A user pool can have one web ACL.
    `,
    'Threat protection': `
      Looks for passwords that have leaked and for sign-ins that are unusual for the user, and can
      react to them. It needs the Plus feature plan.

      An app client can have risk responses of its own, instead of those of the user pool.
    `,
    'Enforcement mode': `
      Audit only records the risks and lets users sign in. Full function also reacts with your risk
      responses. No enforcement turns threat protection off.

      Custom authentication, which runs on your Lambda triggers, has a setting of its own.
    `,
    'Risk responses': `
      What happens at a risk. A leaked password can be blocked. For an unusual sign-in, choose for
      each risk level whether to allow it, to ask for a second factor or to block it, and whether to
      send the user a message.

      The IP address exceptions are always allowed or always blocked, whatever the risk is.
    `,
    'Protect against malicious sign-in attempts': `
      Threat protection compares a sign-in with the earlier ones of the user, such as the place, the
      device and the IP address, and gives it a risk level. Your risk responses say what happens
      then: the user signs in, has to give a second factor, or is blocked.
    `,
    'Protect against unsafe passwords': `
      Threat protection looks for the password of a user in lists of passwords that have leaked from
      other websites. You can block the user until they choose another password.
    `,
    'Log and analyze user activity': `
      Each sign-in of a user is kept with its risk in the event history of the user. Log streaming
      also sends the activity to CloudWatch Logs, Amazon Data Firehose or Amazon S3, where you can
      search it and keep it longer.
    `,
    'Monitor authentication activities for analysis': `
      In the mode Audit only, threat protection records the risks and blocks nobody. Watch the
      results for some time before you choose risk responses that can stop a sign-in.
    `,
    'Log streaming': `
      Sends the activity of users, with the risks that were found, to a place where you can keep and
      search it. It needs the Plus feature plan, and threat protection in the mode Audit only or
      Full function.
    `,
    'Export user activity logs': `
      Choose one destination: a CloudWatch log group, an Amazon Data Firehose stream or an S3
      bucket. Logs are made only while threat protection is in the mode Audit only or Full function.
    `,
    'User event history': `
      The sign-ins of this user with the time, the place, the device and the risk that was found.
      You can tell Amazon Cognito whether an event was really this user. Events are kept for two
      years.
    `,
    'Multi-Region replication': `
      Keeps a copy of the user pool in another AWS Region, so that users can still sign in when a
      Region has a problem. It is an add-on to the Essentials and Plus plans, with a price of its
      own.

      The user pool first needs a multi-Region customer managed key for its encryption at rest.
    `,
    Replicas: `
      The copies of this user pool, one in each Region. The primary replica is the user pool that you
      set up. A secondary replica takes over several of its settings, and lets users sign in while it
      is active. Deactivate it before you delete it.
    `,
    'Identity pools': `
      An identity pool gives the users of your application temporary AWS credentials, so that the
      application can use AWS services directly, for example to upload a file to Amazon S3.

      A user pool says who the user is. An identity pool says what the user may do in AWS.
    `,
    'Identity providers': `
      The services that check who a user is, for example a user pool, Google or the SAML provider of
      a company. Users sign in there, and Amazon Cognito trusts the answer.
    `,
    'User access': `
      Who can get AWS credentials from this identity pool: users who signed in with an identity
      provider, guests without a sign-in, or both. Each of the two has an IAM role of its own.
    `,
    'Authenticated access': `
      Users who signed in with one of the identity providers get the credentials of the
      authenticated role, unless the role settings of their provider choose another one.
    `,
    'Guest access': `
      Everyone who knows the ID of the identity pool can get the credentials of the guest role,
      without a sign-in. Allow this role only what everybody on the internet may do.
    `,
    'Authenticated identity sources': `
      The services where your users sign in. Choose all that your application uses. You set up each
      one in a later step.
    `,
    'Authenticated role': `
      The IAM role of users who signed in. Its policies decide what these users may do in your AWS
      account, so allow only what the application needs. Its trust policy has to let this identity
      pool use the role.
    `,
    'Guest role': `
      The IAM role of users who did not sign in. Anybody can get its credentials, so allow only what
      everybody may do. Its trust policy has to let this identity pool use the role.
    `,
    'Basic (classic) authentication': `
      In the enhanced flow, which always works, the identity pool chooses the role and returns the
      credentials. In the basic flow, your application chooses the role itself and asks AWS STS for
      the credentials.

      The basic flow gives the application more control and is less safe. Leave it off unless you
      need it.
    `,
    'Configure identity pool trust': `
      Choose who can get AWS credentials from the identity pool: users who signed in, guests, or
      both. For users who sign in, also choose the services where they do it. The next steps ask
      only for what you chose here.
    `,
    'Configure permissions': `
      The credentials that the identity pool gives out belong to an IAM role, and the policies of
      the role decide what users may do. Users who signed in and guests have a role each. A new role
      can do almost nothing at first: add policies to it in IAM.
    `,
    'Connect identity providers': `
      Say which application of each provider the identity pool trusts, for example the app client of
      a user pool or the client ID at Google. Tokens that were made for another application get no
      credentials.

      For each provider you can also choose the roles of its users, and which claims of the token
      become session tags.
    `,
    'Configure properties': `
      The name of the identity pool, whether your application may also use the basic (classic) flow,
      and the tags. The name only helps you to find the pool: your application uses its ID.
    `,
    'Review and create': `
      Check your choices, and go back to a step to change them. Nothing is made before you choose
      Create identity pool. New IAM roles are made together with the identity pool.
    `,
    'User pool details': `
      The user pool and the app client whose users get credentials. The identity pool accepts only
      tokens that were made for this app client.
    `,
    'Register your app': `
      The provider signs users in only for applications that it knows. Register your application
      there first. It gets an ID, and the tokens of its users carry this ID, so that the identity
      pool can tell them from the tokens of other applications.
    `,
    'App ID': `
      The ID that the provider gave your application when you registered it. The identity pool
      accepts only tokens that were made for this application.
    `,
    'Client ID': `
      The OAuth 2.0 client ID of your application at Google. It ends in .apps.googleusercontent.com.
      The identity pool accepts only tokens that were made for this client.
    `,
    'Services ID': `
      The identifier of the services ID that you made for your application in your Apple developer
      account. The identity pool accepts only tokens that were made for it.
    `,
    'Consumer key': `
      The key that names your application at Twitter, also called the API key. Together with the
      consumer secret it lets Amazon Cognito check the tokens of your users.
    `,
    'OIDC details': `
      An OpenID Connect provider that you added to IAM, with its URL and the client IDs of your
      applications. The identity pool accepts the tokens of this provider for these client IDs.
    `,
    'SAML details': `
      A SAML provider that you added to IAM with the metadata document of the identity provider, for
      example the directory of a company. The identity pool accepts the assertions that this provider
      signed.
    `,
    'Developer provider details': `
      For users who sign in with your own system. Your backend checks the user, and then asks Amazon
      Cognito with its AWS credentials for a token for this user. The name stands for your system in
      these requests. You can't change or delete the provider later.
    `,
    'Role settings': `
      Which IAM role users of this provider get. Default role gives everyone the authenticated role.
      Rules choose a role by a claim in the token, such as the department: the first rule that
      matches wins. A user pool can also name the role in its token.

      Role resolution says what happens when no rule matches: the user gets the default role, or no
      credentials.
    `,
    'Attributes for access control': `
      Turns claims from the token of a user, such as the department, into tags of the session. IAM
      policies can then compare these tags, so that one role gives different users different access.

      The trust policy of the role has to permit sts:TagSession.
    `,
    Identities: `
      An identity is one user or one guest of this identity pool, with an ID that AWS services can
      use to tell the users apart. It shows the providers that the user has signed in with.
    `,
  },
};
