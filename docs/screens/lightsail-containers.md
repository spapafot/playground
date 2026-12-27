# Amazon Lightsail containers (area spec)

The containers area of the Lightsail console: the Containers page, Create a container service and the container service page. `lightsail.md` holds the shared chrome, the captured "Containers" empty state and "Create a container service" form, and the emulator behaviour of the whole service; this file adds what was built without a capture and what the build found. Labels marked "(convention)" were not captured.

## Routes

| Route                          | Page                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `/lightsail/containers`        | Containers (cards; captured empty state)                                                                |
| `/lightsail/containers/create` | Create a container service                                                                              |
| `/lightsail/containers/:name`  | Container service page, tab in `?tab=` (default `deployments`; `capacity`, `domains`, `tags`, `delete`) |

## API routes (`/api/lightsail`)

| Method and path                                                                      | Emulator operations                                                | Answer                                                                                                                                                                           |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /container-services`                                                            | GetContainerServices (does not page)                               | `{ containerServices }` (ContainerServiceSummary: name, power, powerId, scale, state, stateDetail, isDisabled, url, publicDomainNames, currentDeploymentVersion, location, tags) |
| `POST /container-services`                                                           | CreateContainerService (with the optional `deployment`)            | 201 `{ containerService }`; body `{ serviceName, power, scale, tags?, deployment? }`; a taken name is 409                                                                        |
| `GET /container-services/:name`                                                      | GetContainerServices (`serviceName`)                               | `{ containerService }` (the summary plus privateDomainName, principalArn, currentDeployment, nextDeployment); 404 when missing                                                   |
| `PATCH /container-services/:name`                                                    | UpdateContainerService                                             | 204; body with at least one of `power`, `scale`, `isDisabled`                                                                                                                    |
| `DELETE /container-services/:name`                                                   | DeleteContainerService                                             | 204; 404 when missing                                                                                                                                                            |
| `POST /container-services/:name/certificates`                                        | GetContainerServices, UpdateContainerService (`publicDomainNames`) | 204; body `{ certificateName }`; attaches it without a domain                                                                                                                    |
| `POST /container-services/:name/certificates/:certificateName/detach`                | the same two                                                       | 204; body `{ loaded? }`, the domains that the dialog named; 409 when they changed                                                                                                |
| `POST /container-services/:name/domains`                                             | the same two                                                       | 204; body `{ certificateName, domainName }`; 409 when the certificate is not attached                                                                                            |
| `DELETE /container-services/:name/certificates/:certificateName/domains/:domainName` | the same two                                                       | 204; the certificate stays attached                                                                                                                                              |
| `GET /container-services/:name/deployments`                                          | GetContainerServiceDeployments                                     | `{ deployments }`, newest version first                                                                                                                                          |
| `POST /container-services/:name/deployments`                                         | CreateContainerServiceDeployment                                   | 201 `{ containerService }` (its `nextDeployment` is the new version); body `{ containers, publicEndpoint? }`                                                                     |

A deployment is `{ containers: { <name>: { image, command?, environment?, ports? } }, publicEndpoint?: { containerName, containerPort, healthCheck?: { path, successCodes, healthyThreshold, unhealthyThreshold, timeoutSeconds, intervalSeconds } } }`, with `ports` as `{ "<port>": "HTTP" | "HTTPS" | "TCP" | "UDP" }`. The answers turn the SDK's maps into lists: containers by name, ports by number, environment variables in the order given, custom domains by certificate.

Checks Playground makes that the emulator does not (400 `VALIDATION_ERROR`):

- Service names: 1 to 63 lower-case letters, digits and hyphens, starting and ending with a letter or digit (AWS's rule; the emulator also takes upper case and underscores). Container names: the same with at most 53 characters.
- Ports 1 to 65535 (the emulator takes 0 and 70000). Environment variable names: letters, digits and underscores, not starting with a digit (convention).
- The health check path starts with `/`; thresholds 2 to 10, timeout 2 to 60 s, interval 5 to 300 s (the ContainerServiceHealthCheckConfig documentation).
- The public endpoint container is in the deployment and its port is open (the emulator checks both too, with its own message).
- Safety limits (Playground's): 50 containers per deployment, 50 ports and 100 environment variables per container, 100 command parts, a 256-character image.

The web form adds: the public endpoint port must be an HTTP or HTTPS port of that container (convention; the emulator accepts a UDP port).

## Containers (built without a capture, with services)

- Header: the greeting h1 and the filter (`lightsail.md`), plus the primary "Create container service" once there are services.
- One Cloudscape card per service: the name (link to the service page) with an icon menu "Actions for <name>", then the capacity ("Micro (1 GB RAM, 0.25 vCPUs) × 1 node"), the location ("Virginia (us-east-1)"), the state ("Running", "Ready", "Deploying", "Disabled") and "Public domain: <url>".
- Menu: Manage, Disable (Enable when disabled; both disabled while the service is pending, deploying, updating or deleting), Delete (modal "Delete <name>?", "Deleting <name> is permanent and cannot be undone." and "Deleting a container service removes it permanently, with every deployment version and its public domain.").
- Flash messages: "Disabling <name>.", "Enabling <name>.", "Deleted the container service <name>."; failures "Failed to disable <name>" and similar.
- The filter matches the name, the location, "container service" and tags ("key: value"); "No matches" / "No container services match the filter." with "Clear filter".
- The list polls every second while a service is PENDING, DEPLOYING, UPDATING or DELETING.

## Create a container service

Built from the capture (`lightsail.md`): the location block without a button, the power tiles, the scale slider, the cost line, "Set up your first deployment", "Identify your service" and the Summary. Built without a capture:

- Power tiles: a blue badge (Na, Mi, Sm, Md, Lg, Xl) and the name, then "$7 USD", "per node", "512 MB Memory", "0.25 vCPUs Processing", sorted by price. The scale slider (aria-label "Scale") shows "× n" beside it. The cost line is the captured "Your container service will cost $ 10 USD per month." (price × scale, with the captured space after "$").
- "Set up deployment" (link-style) reveals the deployment fields and a "Remove deployment" header button (convention). Leaving it closed creates the service without a deployment (it turns Ready).
- Deployment fields (all conventions): one "Container entry <n>" container per container with "Remove container entry" (when there is more than one); "Container name" ("1 to 53 lower-case letters, numbers and hyphens, unique in the deployment."), "Image" ("An image from a public registry, for example nginx:latest."), "Launch command - optional" ("The command the container runs instead of the image's default. Quote the parts that hold spaces."; split like a shell: `nginx -g "daemon off;"` is three parts), "Environment variables - optional" (Key / Value, "Add environment variable"), "Open ports - optional" (Port / Protocol HTTP, HTTPS, TCP, UDP, "Add open port"); "Add container entry". Then "Public endpoint" ("The container and port that serve your container service's public URL. Only HTTP and HTTPS ports can be the public endpoint."): "Container" (None or a container entry); once chosen, "Port" (its HTTP and HTTPS ports), "Health check path" (default `/`) and "Success codes" (default `200-499`, "HTTP codes from 200 to 499: one code, several (200,202) or a range (200-299).").
- Field errors: "Enter a container name.", "Use lower-case letters, numbers and hyphens; start and end with a letter or number.", "Each container needs a different name.", "Enter an image, for example nginx:latest.", "Close the quote in the launch command.", "Enter a key.", "Use letters, numbers and underscores, not starting with a number.", "Each key can be used once.", "Enter a port from 1 to 65535.", "Each port can be opened once.", "Open an HTTP or HTTPS port on this container to make it the public endpoint.", "Choose the port that serves the public endpoint.", "Start the path with /.", "Use HTTP codes from 200 to 499, for example 200-299 or 200,202."
- "Identify your service": field "Container service name" (convention) with "1 to 63 lower-case letters, numbers and hyphens, starting and ending with a letter or number."; default `container-service-1`, or the next free number. Errors: "Enter a name for your container service.", the lower-case rule above, "A container service named <name> already exists." Instead of the console's amazonlightsail.com domain line: "The emulator serves your container service at its own URL once it is created:" `https://127.0.0.1:9297/lightsail-container-service/us-east-1/<name>/<id>`.
- Summary: the cost line, "Your container service configuration:", a green check with "Micro (1 GB RAM, 0.25 vCPUs) × 1 node" ("nodes" from 2), and the warning "It might take a few minutes for your container service to be available for use."
- Success: the service page with "Created the container service <name>."; an API error shows as a red flash "Failed to create the container service <name>".

## Container service page (built without a capture)

- Header: h1 the name, description the capacity line, action "Disable" (or "Enable" when disabled), disabled while the service changes state. The page polls while the state is transitional.
- Summary container: State (with the state detail message while deploying, for example "Creating deployment version 2"), Capacity, Monthly cost ("$10 USD per month"), Location, Public domain, Private domain (`<name>.service.local`), Principal ARN (all three copyable), Created. Info alert "No container runtime in the emulator": "The emulator runs no containers, so the public domain answers 501 Not Implemented while a container is the public endpoint, and 404 without one. Deployments, capacity and states change as in Lightsail."
- Not found: "Container service not found", "The container service <name> does not exist. It may have been deleted." with "View container services". Errors: ResourceErrorAlert with Retry.

### Deployments

- While a version activates: info alert "Version <n> is being deployed." (or "Version <n> starts when you enable this container service." on a disabled service).
- "Current deployment", description "Version <n>, created <date>", action "Modify your deployment". One container per deployed container (h3 its name): Image, Launch command, Environment variables (`KEY=value`), Open ports ("80 (HTTP), 443 (HTTPS)"). Then "Public endpoint": Container, Port, Health check path, Success codes, Healthy threshold, Unhealthy threshold, Timeout ("2 seconds"), Interval ("5 seconds"); without one, "No container is the public endpoint of this deployment, so the public domain answers 404."
- Without a deployment: "No deployment" with the deployment description and "Create your first deployment".
- "Modify your deployment" / "Create your first deployment" replace the view with the deployment fields of the create form, filled from the current deployment, or from the newer one that a disabled service holds back until it is enabled (the health check thresholds and timings are kept and sent back unchanged), with "Cancel" and "Save and deploy". On a disabled service an info alert says "This container service is disabled. The new deployment starts when you enable it." Flash "Deploying version <n> of <name>."; failures "Failed to deploy <name>". The request names the version that the form started from (`loadedVersion`, null for the first deployment); when a newer one exists the API answers 409, the form keeps what was typed and says so, and a second save deploys it. Both buttons are disabled while the service is pending, deploying or updating (convention).
- "Deployment versions (<n>)", "Every deployment of this container service, newest first.": Version ("Version 2"), State (Activating, Active, Inactive, Failed), Containers ("web (nginx:latest)"), Created. It polls while a version is activating.

### Custom domains (built without a capture; the buttons and the steps are those of the AWS docs)

- "Attached certificates (<n>)", description "A custom domain needs an SSL/TLS certificate that covers it. Only issued certificates can be attached.": Certificate, Valid for, Expires, Actions ("Detach"). Header actions "Create certificate" (the certificates area's page) and "Attach certificate" (dialog with the issued certificates that are not attached yet, button "Attach"). Empty: "No attached certificates", "The container service answers on its public domain only."
- "Custom domains (<n>/4)", description "Point each domain at the container service with an alias record in its DNS zone.": Domain name, Certificate, Actions ("Remove"). Header action "Add domain assignment", disabled without a certificate ("Attach a certificate first.") and with four domains ("A container service has at most 4 custom domains."); its dialog has Certificate and Domain name (suggests the names of the certificate until a whole name is typed) and the button "Add assignment".
- Playground checks what the emulator does not, with the reason at the field: the certificate covers the domain, where a wildcard of a certificate made outside of Playground stands for one label ("The certificate <name> is not valid for this domain, so browsers would show a warning. It covers <names>."), and no container service has it yet ("The container service <name> already has this domain."). The API checks the second one again right before the save, and the limit of four domains too (409).
- "Detach <certificate>?" lists the domains that go with the certificate. When they changed since the dialog was opened (409), nothing is saved, the dialog lists the current ones, and a second click detaches them.
- Each change is made to the state as it is now: a domain added elsewhere stays. The API makes the changes one after the other, so domains that are added at the same moment are all kept. A domain is not added to a certificate that was detached meanwhile (409).
- All changes are disabled while the service is pending, deploying or updating.
- Not said on the page: on AWS the default domain of a distribution is added here when the service is its origin. The emulator does not do that.

### Capacity, Tags, Delete

- Capacity: "Change capacity" with the create form's description, power tiles, scale slider and cost line; actions "Reset" and "Save" (only when something changed, and not while the service changes state, with an info alert "The capacity can be changed once the container service has finished its current change."). Only the changed values are sent. The power and the scale are one unit, as they make the price together: when either changed since the form was opened, the save is refused (409) and the form names the stored capacity. Flash "Changing the capacity of <name>."
- Tags: the shared ResourceTagsTab (TagResource / UntagResource work on container services).
- Delete: the shared DeleteResourceTab ("Delete container service", text "Deleting a container service removes it permanently, with every deployment version and its public domain."); after the delete, back to Containers with "Deleted the container service <name>."

## Left out

- **Logs** tab: GetContainerLog answers no events (the emulator runs no containers).
- **Images** tab and images from the service's own registry (`:<service>.<label>.<version>`): GetContainerImages is empty, and RegisterContainerImage needs an image pushed to the emulator's registry first, which refuses the login of CreateContainerServiceRegistryLogin (401).
- **Metrics** tab: GetContainerServiceMetricData answers no data.
- Private registry access (the ECR image puller role) and the console's "featured images" picker.

## Emulator behaviour found while building (2026-11-21, release 1.0.553)

- Powers have lower-case names (`micro`) and ids `<name>-1` (`micro-1`); the console capitalises them.
- A deployment's public endpoint without a health check gets the defaults: healthy and unhealthy threshold 2, timeout 2 s, interval 5 s, path `/`, success codes `200-499`.
- Deployment states: ACTIVATING while the service is DEPLOYING, then ACTIVE; the previous version turns INACTIVE. The service's `stateDetail` is `CREATING_DEPLOYMENT` / "Creating deployment version <n>" while deploying, and absent otherwise.
- The public URL answers **404** "No public endpoint is specified in the current deployment of this container service." without a public endpoint, and **501** with one.
- A deployment created while the service is DISABLED is accepted and waits as `nextDeployment`; enabling the service activates it. Changing the scale of a disabled service answers UPDATING.
- Disabling a READY service (no deployment) gives DISABLED; enabling it gives READY again.
- A second deployment right after a first (while DEPLOYING) is accepted.
- The emulator refuses: an empty `containers` map ("deployment.containers must describe at least one container to launch"), a container without an image, a public endpoint naming another container or a closed port, success codes outside 200 to 499, scale outside 1 to 20, an unknown power, a name over 63 characters. It accepts upper-case and underscore service and container names, ports 0 and 70000, and a UDP port as the public endpoint.
- `publicDomainNames` is replaced as a whole and kept when it is left out. A certificate must be ISSUED, and stays attached with an empty list. More than four domains are refused, wildcards too. The emulator does not check that a certificate covers its domain, or that another service has it.
- DeleteContainerService answers at once: the next GetContainerServices answers NotFoundException (no DELETING state seen). Missing services answer NotFoundException on every operation (404).
