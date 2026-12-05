# Amazon Lightsail networking (area spec)

The networking area of the Lightsail console: the Networking page, static IPs, load balancers and distributions. `lightsail.md` holds the shared chrome, the captured Networking landing ("Connect your project!" and its three cards) and the emulator probe; this file holds what was built without a capture, the API and the facts found while building. Every page, tab and dialog below was **built without a capture** (no networking resource, form or dialog was captured); labels marked "(convention)" are Playground's. Static IPs use the instances area's API (`lightsail-instances.md`).

## Routes

| Route                                         | Page                                                                                                            |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/lightsail/networking`                       | Networking (captured landing; tables with resources)                                                            |
| `/lightsail/networking/static-ips/create`     | Create a static IP                                                                                              |
| `/lightsail/networking/static-ips/:name`      | Static IP page, tab in `?tab=` (`attach` default, `delete`)                                                     |
| `/lightsail/networking/load-balancers/create` | Create a load balancer                                                                                          |
| `/lightsail/networking/load-balancers/:name`  | Load balancer page, tab in `?tab=` (`targets` default, `inbound`, `health`, `sessions`, `tags`, `delete`)       |
| `/lightsail/networking/distributions/create`  | Create a distribution                                                                                           |
| `/lightsail/networking/distributions/:name`   | Distribution page, tab in `?tab=` (`general` default, `origin`, `caching`, `domains`, `plan`, `tags`, `delete`) |

## API routes (`/api/lightsail`)

| Method and path                                               | Emulator operations                                 | Answer                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /load-balancers`                                         | GetLoadBalancers (every page)                       | `{ loadBalancers }` (LoadBalancerSummary: name, dnsName, state, protocol, publicPorts, instancePort, healthCheckPath, instanceHealthSummary, tlsCertificateSummaries, configurationOptions, httpsRedirectionEnabled, tlsPolicyName, ipAddressType, location, tags, createdAt)                                        |
| `POST /load-balancers`                                        | CreateLoadBalancer, GetLoadBalancer                 | 201 `{ loadBalancer }`; body `{ loadBalancerName, instancePort, healthCheckPath = "/", certificate?: { certificateName, domainName, alternativeNames }, ipAddressType?, tags? }`; a taken name is 409                                                                                                                |
| `GET /load-balancer-tls-policies`                             | GetLoadBalancerTlsPolicies                          | `{ tlsPolicies }` (name, isDefault, description, protocols, ciphers)                                                                                                                                                                                                                                                 |
| `GET /load-balancers/:name`                                   | GetLoadBalancer                                     | `{ loadBalancer }`; 404 when missing                                                                                                                                                                                                                                                                                 |
| `DELETE /load-balancers/:name`                                | DeleteLoadBalancer                                  | 204; 400 with the emulator's message while it is a distribution's origin                                                                                                                                                                                                                                             |
| `POST /load-balancers/:name/instances`                        | AttachInstancesToLoadBalancer                       | 204; body `{ instanceNames }` (1 to 50)                                                                                                                                                                                                                                                                              |
| `DELETE /load-balancers/:name/instances/:instanceName`        | DetachInstancesFromLoadBalancer                     | 204                                                                                                                                                                                                                                                                                                                  |
| `PATCH /load-balancers/:name/attributes`                      | UpdateLoadBalancerAttribute, one call per attribute | 204; body with any of `healthCheckPath`, `sessionStickinessEnabled`, `cookieDurationSeconds`, `httpsRedirectionEnabled`, `tlsPolicyName`                                                                                                                                                                             |
| `GET /load-balancers/:name/certificates`                      | GetLoadBalancerTlsCertificates                      | `{ certificates }` by name, with `domainValidationRecords` (`recordName`, `recordType`, `recordValue`, `validationStatus`)                                                                                                                                                                                           |
| `POST /load-balancers/:name/certificates`                     | CreateLoadBalancerTlsCertificate, the list          | 201 `{ certificate }` (PENDING_VALIDATION); body `{ certificateName, domainName, alternativeNames? }`                                                                                                                                                                                                                |
| `POST /load-balancers/:name/certificates/:certificate/attach` | AttachLoadBalancerTlsCertificate                    | 204; 409 while PENDING_VALIDATION                                                                                                                                                                                                                                                                                    |
| `DELETE /load-balancers/:name/certificates/:certificate`      | DeleteLoadBalancerTlsCertificate (`?force=true`)    | 204; 409 for an attached certificate without `force`                                                                                                                                                                                                                                                                 |
| `GET /distributions`                                          | GetDistributions (every page)                       | `{ distributions }` (DistributionSummary: status, isEnabled, domainName, bundleId, ableToUpdateBundle, origin with resourceType and protocolPolicy, originPublicDns, defaultCacheBehavior, cacheBehaviorSettings, cacheBehaviors, certificateName, alternativeDomainNames, ipAddressType, location, tags, createdAt) |
| `POST /distributions`                                         | CreateDistribution                                  | 201 `{ distribution }`; body `{ distributionName, origin: { name, regionName?, protocolPolicy? }, defaultCacheBehavior, cacheBehaviorSettings?, cacheBehaviors?, bundleId, ipAddressType?, tags? }`; a missing origin is 404                                                                                         |
| `GET /distributions/:name`                                    | GetDistributions (`distributionName`)               | `{ distribution }`; 404 when missing                                                                                                                                                                                                                                                                                 |
| `PATCH /distributions/:name`                                  | UpdateDistribution                                  | 204; body with any of `origin`, `defaultCacheBehavior`, `cacheBehaviorSettings`, `cacheBehaviors`, `isEnabled`                                                                                                                                                                                                       |
| `DELETE /distributions/:name`                                 | DeleteDistribution                                  | 204                                                                                                                                                                                                                                                                                                                  |
| `PUT /distributions/:name/bundle`                             | UpdateDistributionBundle                            | 204; 409 once the plan was changed this cycle                                                                                                                                                                                                                                                                        |
| `POST /distributions/:name/cache-reset`                       | ResetDistributionCache                              | 201 `{ cacheReset: { status, createdAt } }`                                                                                                                                                                                                                                                                          |
| `GET /distributions/:name/cache-reset`                        | GetDistributionLatestCacheReset                     | `{ cacheReset }`, null before the first reset                                                                                                                                                                                                                                                                        |
| `POST /distributions/:name/certificate`                       | AttachCertificateToDistribution                     | 204; body `{ certificateName }`; 409 unless ISSUED, 404 for a missing certificate                                                                                                                                                                                                                                    |
| `DELETE /distributions/:name/certificate`                     | DetachCertificateFromDistribution                   | 204                                                                                                                                                                                                                                                                                                                  |

Checks Playground makes that the emulator does not (400 `VALIDATION_ERROR`):

- Load balancers: instance port 1 to 65535 (the emulator takes -1); the health check path starts with `/` and has no spaces (the emulator stores `ping`); cookie duration 1 to 604,800 s (the emulator checks too); certificate domains are DNS names (an optional `*.` first label), up to 9 unique alternative names.
- Distributions: allowed methods `GET,HEAD`, `GET,HEAD,OPTIONS` or `GET,HEAD,OPTIONS,PUT,PATCH,POST,DELETE` (the emulator checks too) and cached methods `GET,HEAD` or `GET,HEAD,OPTIONS`; TTLs whole seconds from 0 (the emulator takes -5), minimum <= default <= maximum; forwarded headers from the SDK's HeaderEnum; override paths non-empty, without spaces, one behavior each; origin protocol policy `http-only` or `https-only`; IP address type `dualstack` or `ipv4`.

## Networking (built without a capture, with resources)

- Header: the greeting h1 and the filter (`lightsail.md`). With no static IP, load balancer or distribution: the captured landing.
- With resources: three container tables, each with "Create ..." (primary) in its header and a counter: **Static IPs** (Name link, IP address, Attached to link, Location), **Load balancers** (Name link, DNS name, State, Target instances "1 instance"), **Distributions** (Name link, Domain name, Status, Origin "name (Instance)"). Empty table: "No static IPs" / "No load balancers" / "No distributions" with a one-line description and the create button.
- The filter matches name, type ("static IP", "load balancer", "distribution"), Region, location, tags, and the IP address, attached instance, DNS name, domain and origin; "No matches", "No <resources> match the filter." with "Clear filter".
- Load errors show ResourceErrorAlert "Failed to load <resources>" with Retry.

## Create a static IP

- h1 "Create a static IP", description "A static IP is a fixed, public IP address that you can attach to an instance. It stays the same when the instance stops and starts." (convention).
- "Static IP location": "You are creating this static IP in Virginia, all zones (us-east-1)" (Region-wide, no button).
- "Attach to an instance": checkbox "Attach this static IP to an instance"; when checked, "Instance" select (instances without a static IP). Error "Choose an instance."
- "Identify your static IP": "Static IP name", default the first free `StaticIp-<n>`; errors "Enter a static IP name.", the instances area's name rules, "A static IP named <name> already exists."
- Primary "Create". Flash "Created the static IP <name>." or "Created the static IP <name> and attached it to <instance>.", then the static IP page.

## Static IP page

- h1 the name, description the address. Summary: Static IP address (copy), Attached to (link), Location, Created. Static IPs take no tags.
- Tab **Attached instance**: attached: "Attached instance" with "Attached to" and the address, "Detach" (the instances area's "Detach <name>?" dialog). Not attached: "This static IP is not attached to an instance.", "Instance" select and primary "Attach"; flash "Attached the static IP <name> to <instance>."
- Tab **Delete**: while attached, info alert "Detach the static IP first"; "Delete static IP" opens "Delete static IP <name>?". Playground refuses to release an attached static IP (409, the message shows as a flash). Flash "Deleted the static IP <name>.", back to Networking.
- Not found: "Static IP not found" with "View networking".

## Create a load balancer

- h1 "Create a load balancer"; "Load balancer location" (Region-wide).
- "Configure your load balancer": "Health check path" (default `/`, "Start the path with /."), "Instance port" (default 80, "Enter a port from 1 to 65535.").
- "Identify your load balancer": "Load balancer name", default the first free `LoadBalancer-<n>`; "A load balancer named <name> already exists."
- "Tagging options - optional". Primary "Create load balancer"; flash "Created the load balancer <name>.", then its page. The API takes a certificate at create; the form leaves it to the Inbound traffic tab.

## Load balancer page

- h1 the name, description "HTTP · port 80" / "HTTP and HTTPS · ports 80, 443". Summary: State, DNS name (copy), Protocol, Public ports, Target instances, IP address type, Location, Created; info alert "No traffic in the emulator" (the DNS name does not resolve, no health checks, no metrics). Polls while provisioning.
- **Target instances**: table Instance (link), Health ("Initial"), Reason (`Lb.RegistrationInProgress`), "Detach" per row (dialog "Detach <instance>?"); below, "Attach an instance" select (instances not yet attached) and "Attach".
- **Inbound traffic**: "Protocols" (Protocol, Public ports, Instance port); "SSL/TLS certificates" table (Name, Domains, Status, Attached, Actions "Attach" when ISSUED, "Delete"), "Create certificate" disabled at 2 certificates; "Domain validation records" table (Certificate, Domain, Record name, Type, Value, Status); "HTTPS": toggle "Redirect HTTP to HTTPS" and "TLS security policy" select with "Save", both disabled until a certificate is attached. Deleting an attached certificate sends `force`.
- Dialog **Create SSL/TLS certificate**: "Primary domain", "Alternative domain names - optional" (commas or new lines, up to 9), "Certificate name" (default the first free `Certificate-<n>`); flash "Created the certificate <name>. Attach it once it is issued."
- **Health checks**: "Health checking" with "Health check path" and "Save".
- **Session persistence**: toggle "Enable session persistence", "Cookie duration (seconds)" (1 to 604800), "Save".
- **Tags**, **Delete** ("Delete load balancer"; deleting also deletes its certificates).
- Left out: metrics (the emulator answers no data), changing the IP address type (SetIpAddressType not wired).

## Create a distribution

- h1 "Create a distribution".
- "Choose your origin": "Origin type" radio (Instance, Bucket, Load balancer), "Origin" select of that type, "Origin protocol policy" (HTTP only, HTTPS only) for instances and load balancers; "Choose an instance." / "Choose a bucket." / "Choose a load balancer."
- "Choose your caching preset" tiles (convention): **Cache everything** (default behavior `cache`, TTL 86,400 / 0 / 31,536,000 s, GET and HEAD, nothing forwarded), **Cache nothing** (`dont-cache`, same settings for overrides), **Best for dynamic content** (`cache`, default TTL 0 so the origin's headers decide, every method allowed, all cookies and query strings forwarded). Then the collapsed "Cache settings" (Default, Minimum and Maximum TTL, Allowed and Cached HTTP methods, Forward cookies / headers None, Allow list, All with the names, Forward query strings) and "Directory and file overrides - optional" (Path, Behavior Cache / Don't cache, "Add override").
- "Choose your distribution plan" tiles from GetDistributionBundles ("$2.50 USD per month", "50 GB transfer per month"); "IP address type" (Dual-stack, IPv4); "Identify your distribution" ("Distribution name", default the first free `Distribution-<n>`); tags. Primary "Create distribution".

## Distribution page

- h1 the name, description the default domain. Summary: Status (Disabled when disabled), Default domain, Origin, Default behavior, Plan. Polls while InProgress.
- **General**: Status, Distribution (Enabled / Disabled), Default domain (copy), IP address type, ARN, Created; "Disable distribution" / "Enable distribution" (disabled while a change deploys); info alert "No content delivery in the emulator".
- **Origin**: "Current origin" (link, type, protocol policy, origin public DNS) and "Change origin" with the create form's fields and "Save changes".
- **Caching**: "Default behavior" radio (Cache everything / Cache nothing), the cache settings and overrides, "Save changes" (the full settings are sent); "Reset cache" with the latest reset's status and time ("The cache has not been reset yet.").
- **Custom domains**: no certificate: "Certificate" select of ISSUED certificates (from `GET /certificates`) and "Attach", with a link to the SSL/TLS certificates page; attached: Certificate and Alternative domain names, "Detach certificate".
- **Change plan**: plan tiles and "Change plan"; once changed, an info alert and disabled tiles.
- **Tags**, **Delete** ("Delete distribution").
- Left out: metrics (no data), the console's custom error responses and response timeout, changing the IP address type after create, container service origins (the emulator takes them; the brief keeps instances, buckets and load balancers).

## Emulator behaviour (probed 2026-11-21)

- Load balancer TLS certificates are PENDING_VALIDATION for about half a second, then ISSUED (not ISSUED at once); attaching before that is `OperationFailureException` (409). Their validation records have `name`, `type` and status but **no value**.
- A load balancer holds at most 2 certificates ("already has the 2 certificates one Lightsail load balancer may have", `InvalidInputException`, 400).
- Attaching a certificate turns `protocol` into `HTTP_HTTPS` and `publicPorts` into `[80, 443]`. `tlsPolicyName` is absent until set; `configurationOptions` then holds `TlsPolicyName`. HttpsRedirectionEnabled is accepted without a certificate.
- UpdateLoadBalancerAttribute accepts a health check path without `/`; it refuses a cookie duration outside 1 to 604800 and an unknown TLS policy (400 with the valid names).
- Deleting an instance detaches it from its load balancers; deleting a load balancer that is a distribution's origin is `InvalidInputException` "LoadBalancer is in use: ..." (400).
- CreateDistribution with a missing origin answers `NotFoundException` ("... is not an instance, bucket, container service or load balancer ..."), so container services are origins too. A load balancer origin created without a protocol policy has none; its `originPublicDNS` is the load balancer's DNS name.
- UpdateDistribution replaces `cacheBehaviorSettings` as a whole (left-out fields disappear) and accepts negative TTLs and override paths without `/`. ResetDistributionCache goes InProgress -> Completed; GetDistributionLatestCacheReset answers an empty body before the first reset.
- AttachCertificateToDistribution refuses a PENDING_VALIDATION certificate; a certificate attached to a distribution can't be deleted (`InvalidInputException`, 400). Detaching when none is attached succeeds.
- GetLoadBalancerMetricData and GetDistributionMetricData answer empty data.
