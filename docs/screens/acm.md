# AWS Certificate Manager screen specs

AWS Certificate Manager (ACM): the certificates of one Region. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/acm.md` records what is built and what is left out.

## Captures

Saved console pages of 2026-12-28: the certificates list, "Request certificate" (the certificate type), "Request public certificate", "Import certificate", the page of an issued certificate and the dashboard. They are private: they hold domain names, an account and the user. Never copy a value from them into the repo.

Built without a capture (from console conventions):

- The side navigation, which was closed on every page.
- The items of "More actions" on the list, which was never opened.
- The empty list.
- "Reimport certificate": the action and its page.
- The page of an imported certificate, a pending one and a failed one, and the text of the status popover.
- The search properties of the list.
- What follows a request or an import: Playground opens the page of the certificate.
- The columns of the exported CSV file.

## Shared chrome

- **Browser title:** "Certificates", "Request public certificate", "Import certificate" and "Certificate details | `<certificate ID>`", each followed by "| Certificate Manager | `<region>`".
- **Breadcrumbs:** "AWS Certificate Manager" > "Certificates" > "Request public certificate", "Import certificate" or the certificate ID. The console has "Request certificate" in between for the page with the certificate type, which is left out.
- **Side nav** (convention): "List certificates", "Request certificate", "Import certificate". The forms open with the nav closed.
- **Dates:** "December 1, 2026, 10:00:00 (UTC+2:00)", with an hour that has no leading zero in the offset.

## Playground routes

| Path                           | Page                                      |
| ------------------------------ | ----------------------------------------- |
| `/acm`                         | Redirects to the list                     |
| `/acm/certificates`            | Certificates list                         |
| `/acm/certificates/request`    | Request public certificate                |
| `/acm/certificates/import`     | Import certificate                        |
| `/acm/certificates/:id`        | Certificate page, by ID as in the console |
| `/acm/certificates/:id/import` | Reimport certificate                      |

The API is mounted at `/api/acm`. It takes the certificate ID and makes the ARN from the Region and the account of the emulator.

## Certificates list

- **Header:** "Certificates" with "(n)", "Last updated" over the time of the last load, refresh, "More actions", "Import", and the primary "Request".
- **More actions** (convention): "Reimport certificate" (one imported certificate) and "Delete" (one or more). A disabled item says why.
- **Search:** a property filter with the placeholder "Search certificates". It looks through the columns.
- **Columns** with their widths: "Certificate ID" (link, 420), "Common name" (280), "Type" (140; Playground moves 20 from the common name here for its wider font), "Status" (210), "In use" ("Yes" or "No", 112), "Renewal eligibility" ("Eligible" or "Ineligible", 140), "Key algorithm" (140). Every column sorts; the newest certificate comes first.
- **Types:** "Amazon Issued"; "Imported" and "Private" (convention).
- **Statuses:** "Issued" (green), "Expired" (grey info icon); "Pending validation", "Failed", "Validation timed out", "Revoked" and "Inactive" (convention).
- **Key algorithms:** "RSA 2048", "ECDSA P 256", "ECDSA P 384"; other sizes follow the same form.
- **Selection:** several rows.
- **Empty** (convention): "No certificates", with "Request certificate".
- **Polling:** every 2 seconds in the first minute after a request, every 15 seconds while a certificate waits for its validation, and not at all without one or once the certificate is gone.

## Request public certificate

- **"Domain names"**, "Provide one or more domain names for your certificate.": rows "Fully qualified domain name" (Info) with "Remove", the button "Add another name to this certificate", and the hint `You can add additional names to this certificate. For example, if you're requesting a certificate for "www.example.com", you might want to add the name "example.com" so that customers can reach your site by either name.` The only row cannot be removed.
- **"Allow export"** (Info), two tiles:
  - "Disable export": "Use this certificate only with integrated AWS services. The private key for this certificate will be disallowed for exporting from AWS."
  - "Enable export": "Export this certificate and private key for use with any TLS workflow." The console goes on about charges; Playground says here how to export with the AWS CLI, because it has no export action.
- **"Validation method"** (Info), "Select a method for validating domain ownership.": "DNS validation", "Choose this option if you are authorized to modify the DNS configuration for the domains in your certificate request." "Email validation" is left out. An info alert (Playground's own) says that the emulator looks only at its own Route 53.
- **"Key algorithm"** (Info), "Select an encryption algorithm. Some algorithms may not be supported by all AWS services.":
  - "RSA 2048": "RSA is the most widely used key type."
  - "ECDSA P 256": "Equivalent in cryptographic strength to RSA 3072."
  - "ECDSA P 384": "Equivalent in cryptographic strength to RSA 7680."
- **"Tags"** (Info): "No tags associated with the resource.", "Add new tag", "You can add up to 50 tags."
- **Footer:** "Cancel" and "Request". "Previous" leads to the certificate type and is left out with it.
- **Checks:** a name needs at least two labels, and an asterisk only as the whole first one; the first name has up to 64 characters, the others up to 253; up to 100 names; no name twice.

## Import certificate

- **"Certificate details"** (Info), three text areas of three rows over two thirds of the width:
  - "Certificate body": "Paste the PEM-encoded certificate body below."
  - "Certificate private key": "Paste the PEM-encoded certificate private key below."
  - "Certificate chain - optional" (Info): "Paste the PEM-encoded certificate chain below."
- **"Tags"** (Info), as on the request page.
- **Footer:** "Cancel" and "Import certificate".
- **Checks:** the form checks the shape of each text. The API parses each one with Node.js, checks that the key belongs to the certificate, and sends only what Node.js writes out again. A message of the API shows at its field.
- **Private key:** it lives in the form only. The answer of the API never holds it, and the cache of the page drops the request with the form.

**Reimport certificate** (built without a capture): the same fields without "Tags", which ACM refuses here. An alert names the certificate that is replaced. For a certificate that is not imported, the page says so and has no form.

## Certificate page

- **Header:** the certificate ID, "Delete", and "Reimport certificate" for an imported certificate (convention).
- **Alerts** (convention): a pending certificate with DNS validation says what it waits for in the emulator, and one with another validation, or a private one, that the emulator never completes it; a failed one says why in words.
- **"Certificate status"**, five columns: "Status" (a popover explains it), "In use", "Renewal eligibility", "Type", "Key source" ("AWS managed"; "Customer provided" and "ACME" by convention).
- **"Details"**, three columns:
  - "Identifier", "ARN" (copy), "Domain name", "Subject alternative names".
  - "Key algorithm", "Signature algorithm" ("SHA-256 with RSA"), "Serial number", "Export option" ("Enabled" or "Disabled"), "Validation method" ("DNS"), "Can be used with" ("CloudFront, Elastic Load Balancing, API Gateway and other integrated services.", with a link to the guide).
  - "Owning account" and "Region of issuance". "Account email" is left out: the emulator's account has none.
- **"Validity"**, four columns: "Requested at", "Issued at", "Not before", "Not after". An imported certificate has "Imported at" in place of the first two (convention).
- **"Domain validation (n)"**: "Export to CSV" (download icon on the right), pages of 10, and the columns "Domain" (280), "Status" ("Success", 210), "Renewal status" (210), "Type" ("CNAME", 140), "CNAME name" (copy, 420), "CNAME value" (copy, 420). "Create records in Route 53" stands before "Export to CSV" (convention) and opens the page below. An imported certificate has no such table (convention). The CSV file is named after the certificate ID and has "Domain Name", "Record Name", "Record Type", "Record Value" (convention).
- **"Associated resources (n)"**: the column "Resources" with ARNs. An ARN is a link when Playground has a page for the resource.
- **"Tags (n)"**: "A tag is a label that you assign to an AWS resource.", the columns "Key" and "Value", "Manage tags", and "No tags" / "No tags associated with this resource." when empty.
- **"Manage tags"** opens the dialog "Tags" with "Add new tag", "Cancel" and "Submit".

### Create DNS records in Amazon Route 53

From a saved console page of 2026-12-29. Document title "Create DNS records | <certificate ID>".

- **Table "Create DNS records in Amazon Route 53 (1/1)"** (selected / all domains), multi-select with every row ticked, pages of 10. Columns: "Domain" (280), "Validation status" (210, "Pending validation"), "Is domain in Route 53?" ("Yes" or "No").
- **Property filter** "Search domains" with the match count, which starts with: "Validation status = Pending validation" or "Validation status = Failed", and "Is domain in Route 53? = Yes". "Clear filters" shows every domain. A domain without a public hosted zone can't be ticked (convention).
- **Footer:** the number of domains that get a record (Playground's own: "14 domains selected. The filter hides 11 of them.", because a filter leaves the selection as it is), "Cancel" and "Create records". Both lead back to the certificate. The success flash "Successfully created DNS records in Amazon Route 53 for certificate with ID <certificate ID>." is a convention.
- **Playground's own alerts:**
  - A certificate without any domain in Route 53 gets a link to "Create hosted zone".
  - A failed request says that records don't change it, and to request a new certificate: now, or once every domain has a hosted zone.
  - "ACM doesn't ask every hosted zone" names each more specific hosted zone of a domain that DNS doesn't get to, with the zone that gets the records instead. It also names a domain that an NS record sends to name servers outside of Route 53. Such a domain shows "No" and can't be ticked.
- **What it writes:** one CNAME record with a TTL of 300 seconds per validation record, in the public hosted zone that ACM asks for the domain ("Emulator behaviour", "The hosted zone of a domain"). A record that is there already is written again, which changes nothing. If several public hosted zones have the same name, each of them gets the record: the emulator reads only one of them.

### Delete

- Title "Delete certificate?" on the certificate page and "Delete selected certificates?" on the list.
- "Delete the following certificates permanently? This action cannot be undone.", the certificates, and `To confirm deletion, type "delete" in the field below.`
- A certificate in use: the error "Certificate in use", "1 of the 1 selected certificates to delete is in use (associated with other AWS resources) and cannot be deleted. Disassociate the certificate below from each of its associated resources and try again.", then the domain name with the certificate ID. Playground adds the resources that use it. The dialog has no field then, and "Delete" is disabled.
- The dialog asks ACM anew when it opens, so a certificate that was let go meanwhile can be deleted.

## Left out

- The dashboard, with its monitoring offer, timeline and charts.
- The page with the certificate type, and private certificates: they need a certificate authority of AWS Private CA, for which Playground has no pages.
- Email validation: the emulator sends no email.
- "Export", "Renew" and "Revoke" of a certificate.
- The management of expiry events.

## Emulator behaviour

- **Imported certificates** are issued at once. RSA and EC keys work; an Ed25519 key is refused ("Passed PEM was not a private key of a valid type."). A chain that does not belong to the certificate is accepted, and so is a certificate without its chain.
- **A broken PEM stops the emulator.** Every PEM goes through `apps/api/src/services/shared/pem.ts`.
- **Reimport** keeps the ARN, the creation date, the tags and the export option, and may change the domain name. ACM refuses tags with it, and refuses a new certificate with fewer key usages than the old one. It also works while a resource uses the certificate.
- **Requests** get their CNAME records at once. A name and its wildcard share one record.
- **Validation** looks only at the emulator's own Route 53. About 3 seconds after every record is in the hosted zone that answers for its domain there, the certificate is issued for 395 days. The domain also has to be registered in the emulator's Route 53 Domains. Reserved names (`example.com`, `.test`, `.local` and the like) need only their hosted zone, and it has to be there before the request.
- **The hosted zone of a domain:** ACM starts at the public hosted zone nearest the root and follows the NS records down, as DNS does.
  - A zone below gets asked only when the zone above has an NS record with at least one of its name servers. The NS record can be several labels below its zone (`a.b.example.com` in `example.com`).
  - Without that NS record, only a record in the zone above counts, even if a more specific zone exists.
  - The NS record nearest the root counts. One below it in the same zone is never read.
  - An NS record with name servers of no hosted zone leaves the domain without an answer: a record helps in none of its zones.
- **Reserved names without a hosted zone** fail after about 3 seconds with `ADDITIONAL_VERIFICATION_REQUIRED`. Only the first such name shows "Failed" in the table; the others stay at "Pending validation".
- **Without the records** a request stays pending for 72 hours and then times out.
- **Export** works for an issued certificate that was requested with it.
- **ListCertificates** returns only RSA 1024 and 2048 without a filter for the key types, and orders by ARN. Playground asks for every key type and puts the newest first. The certificate fields of the other services ask for every key type too.
- **Key algorithms** read "RSA-2048" and "EC-prime256v1" in answers, but "RSA_2048" and "EC_prime256v1" in requests.
- **In use:** load balancers and custom domain names of API Gateway count. After such a resource is deleted, the certificate stays in use for about 3 seconds. The refusal of a delete does not name the resource, so the dialog reads it from the certificate.
- **A missing certificate** answers `ResourceNotFoundException`, also for an ID that is not well formed.
