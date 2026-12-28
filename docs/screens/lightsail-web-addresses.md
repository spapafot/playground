# Amazon Lightsail web addresses (area spec)

A web address is a name under `amazonlightsail.com` that leads to a distribution over HTTPS. `lightsail.md` holds the shared chrome. The header and the empty table are from a saved console page of 2026-11-20, and "Create web address" is from a picture of 2026-12-28; the rows, the row menu and every other dialog were **built without a capture**, with the labels that the Lightsail user guide names. Labels marked "(convention)" are Playground's.

## Route

`/lightsail/web-addresses`. In the side nav before Certificates, with the console's "New" badge left out.

## API routes (`/api/lightsail`)

The API calls a web address a subdomain and names it without `amazonlightsail.com`: `mysite`, or `blog.mysite` for a child.

| Method and path                         | Emulator operations                                      | Answer                                                                                                                                |
| --------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /web-addresses`                    | GetSubdomains (every page)                               | `{ webAddresses }`: name, webAddress, parentName, state, createdAt, attachedResource, attachingResource; children follow their parent |
| `POST /web-addresses`                   | CreateSubdomain                                          | 201 `{ webAddress }`; body `{ name, needsParent? }`; a taken name is 409, a child with `needsParent` whose parent is gone 404         |
| `GET /web-addresses/:name/availability` | CheckSubdomainAvailability, without a reservation        | `{ availability: { name, isAvailable } }`                                                                                             |
| `DELETE /web-addresses/:name`           | DeleteSubdomain                                          | 204; 409 while attached                                                                                                               |
| `POST /web-addresses/:name/attach`      | GetDistributions, UpdateSubdomainAssociation (ASSOCIATE) | 204; body `{ distributionName }`                                                                                                      |
| `POST /web-addresses/:name/transfer`    | GetDistributions, UpdateSubdomainAssociation (TRANSFER)  | 204; body `{ distributionName, loaded? }`                                                                                             |
| `POST /web-addresses/:name/detach`      | UpdateSubdomainAssociation (DISASSOCIATE)                | 204; body `{ loaded? }`                                                                                                               |

`loaded: { resourceArn }` is the resource that the dialog named. When the web address is attached to another one by then, the API answers 409 and changes nothing.

Name rules, checked in the form and in the API: 1 to 39 characters with the period; one part or two parts with a period between them; each part has lower-case letters, numbers and hyphens, starts and ends with a letter or number, and doesn't start with `xn--`.

## Page

- h1 "Lightsail web addresses (n)" with "Info" and the primary "Create web address". Description "Lightsail web addresses are subdomains of **amazonlightsail.com** that are automatically configured for HTTPS traffic. Web addresses are free while they are attached to your Lightsail resources." (the external "Learn more about web addresses" is left out).
- Search "Find web addresses" (the web address, status and attached resource). Table: Lightsail web address, Status, Attached resource (link to the distribution), Creation date, Actions. Children stand under their parent, which starts expanded. Empty: "No web addresses" / "Create a web address to get started." / "Create web address". Polls while a web address changes.
- Row menu: "Create child web address" (not on a child), "Attach to a resource", "Detach", "Transfer to another resource", "Delete". An action that the state doesn't allow is off, with the reason. An Implicit web address has "Claim this web address" and "Create child web address" only.

## Dialogs

- **Create web address:** "Web addresses are subdomains of **amazonlightsail.com** that are automatically configured for HTTPS traffic." Field "Web address name" ("Choose a unique name. You can check the availability of your web address name before you create it.") with ".amazonlightsail.com" and the link "Check availability" next to it, "One or two labels. Maximum of 39 characters. Each label can use lowercase letters, numbers, and hyphens. Use a dot (.) to separate labels (e.g. api.example)." The check answers "... is available." / "... isn't available. Choose another name." (convention); it is optional and reserves nothing. Box "Next steps" with the cost of a web address that is not attached. The two external links and "HTTPS setup can take up to 15 minutes" are left out. Flash "Created the web address <web address>."
- **Create child web address:** the same dialog with the name of the parent behind the field.
- **Claim this web address:** says why Lightsail holds the name; "Claim web address". The same call as a create.
- **Attach to a resource** ("Attach web address"), **Transfer to another resource** ("Transfer web address"): "Select distribution". A distribution that can't take the web address is off, with the reason: it has one, it uses a certificate's custom domains, or it isn't deployed. A transfer says which distribution loses the web address, and that it works once in 24 hours.
- **Detach web address** ("Detach"): names the distribution that stops answering.
- **Changed elsewhere:** when a transfer or detach is refused because the web address was attached to another distribution meanwhile, the dialog stays open and names that one. A second save takes it away from there. When it isn't attached any more, there is nothing to detach and the button is off.
- **Delete web address:** type `confirm`, "Delete web address". For a parent it says that its children stay and that Lightsail holds the name.

## Left out

- Tags: the emulator takes them at creation, and the user guide shows no field for them.
- Costs: 24 free hours a month without an attachment, then a price per month.

## Emulator behaviour

- States change in about half a second: CREATING to UNATTACHED, ATTACHING to ATTACHED, TRANSFERRING to ATTACHED, DETACHING to UNATTACHED. The web address resolves nowhere, as no distribution serves content.
- Only a distribution can be the target. One that has a web address or a certificate is refused; one that is still deploying or disabled is taken, which Playground doesn't offer while it deploys.
- A second transfer within 24 hours is refused with the time when it works again. Detaching and attaching again works at any time.
- `blog.mysite` without `mysite` creates `mysite` with the state IMPLICIT. It stays after its last child is deleted and can't be deleted itself; claiming it and then deleting it removes it. A parent that is deleted while it has children becomes IMPLICIT too.
- The names that AWS reserves (`www`, `admin`, `aws`) are available, and a deleted name is free at once; AWS holds it for a month.
- AWS adds the web address to the domains of a container service that is the distribution's origin, and refuses the attachment when it has 4 already. The emulator does neither.
