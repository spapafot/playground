import { type GuidePlatform, type GuideValues, literal } from './guide-types';

const DEFAULT_SCHEME = 'myapp';

function returnScheme(returnUrl: string): string {
  return /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(returnUrl)?.[1] ?? DEFAULT_SCHEME;
}

function kotlinCode(values: GuideValues): string {
  return `private val authorizationService by lazy { AuthorizationService(this) }

private val signIn = registerForActivityResult(StartActivityForResult()) { result ->
  val data = result.data ?: return@registerForActivityResult
  val response = AuthorizationResponse.fromIntent(data) ?: return@registerForActivityResult
  authorizationService.performTokenRequest(response.createTokenExchangeRequest()) { tokens, error ->
    Log.i("SignIn", if (tokens != null) "Signed in" else "Sign-in failed: $error")
  }
}

fun startSignIn() {
  val configuration = AuthorizationServiceConfiguration(
    Uri.parse(${literal(`${values.domainUrl}/oauth2/authorize`)}),
    Uri.parse(${literal(`${values.domainUrl}/oauth2/token`)}),
  )
  val request = AuthorizationRequest.Builder(
    configuration,
    ${literal(values.clientId)},
    ResponseTypeValues.CODE,
    Uri.parse(${literal(values.returnUrl)}),
  )
    .setScope(${literal(values.scopes.join(' '))})
    // The ID tokens of the emulator have no nonce. Leave this line out for AWS.
    .setNonce(null)
    .build()
  signIn.launch(authorizationService.getAuthorizationRequestIntent(request))
}
`;
}

function swiftCode(values: GuideValues): string {
  return `import AppAuth

var authorizationFlow: OIDExternalUserAgentSession?

func signIn(from viewController: UIViewController) {
  let configuration = OIDServiceConfiguration(
    authorizationEndpoint: URL(string: ${literal(`${values.domainUrl}/oauth2/authorize`)})!,
    tokenEndpoint: URL(string: ${literal(`${values.domainUrl}/oauth2/token`)})!,
    issuer: URL(string: ${literal(values.issuer)})!
  )
  let request = OIDAuthorizationRequest(
    configuration: configuration,
    clientId: ${literal(values.clientId)},
    scopes: [${values.scopes.map(literal).join(', ')}],
    redirectURL: URL(string: ${literal(values.returnUrl)})!,
    responseType: OIDResponseTypeCode,
    // The ID tokens of the emulator have no nonce. Leave this line out for AWS.
    nonce: nil,
    additionalParameters: nil
  )
  authorizationFlow = OIDAuthState.authState(
    byPresenting: request, presenting: viewController
  ) { state, error in
    print(state != nil ? "Signed in" : "Sign-in failed: \\(String(describing: error))")
  }
}
`;
}

/** Apps cannot keep a secret either; AppAuth opens the sign-in page in the system browser. */
export const MOBILE_PLATFORMS: readonly GuidePlatform[] = [
  {
    id: 'android',
    label: 'Android',
    description: 'Kotlin with AppAuth.',
    steps: (values) => [
      {
        title: 'Add AppAuth to build.gradle',
        code: `android {
  defaultConfig {
    manifestPlaceholders = [appAuthRedirectScheme: ${literal(returnScheme(values.returnUrl))}]
  }
}
dependencies {
  implementation 'net.openid:appauth:0.11.1'
}`,
      },
      { title: 'Add the code to your activity', code: kotlinCode(values) },
    ],
    emulatorNote: ({ emulatorPort, caCertificatePath }) =>
      `On a device, 127.0.0.1 is the device itself. Run "adb reverse tcp:${emulatorPort} tcp:${emulatorPort}" to reach the emulator, and install ${caCertificatePath} on the device as a CA certificate that the app trusts.`,
  },
  {
    id: 'ios',
    label: 'iOS',
    description: 'Swift with AppAuth.',
    steps: (values) => [
      {
        title: 'Add AppAuth with Swift Package Manager',
        code: 'https://github.com/openid/AppAuth-iOS',
      },
      { title: 'Add the code to your app', code: swiftCode(values) },
    ],
    emulatorNote: ({ caCertificatePath }) =>
      `The iOS Simulator reaches the emulator at 127.0.0.1, a device does not. Add ${caCertificatePath} to the Simulator as a trusted root certificate.`,
  },
];
