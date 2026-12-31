import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/Welcome.html',
  topics: {
    'Route 53 Dashboard': `
      How many hosted zones and health checks Route 53 has. Playground has no page for traffic
      policies and for the registration of domains, so the dashboard leaves them out.
    `,
    'Hosted zones': `
      A hosted zone holds the records of a domain, such as example.com, and of its subdomains. A
      public hosted zone answers the internet, a private one the VPCs that you associate with it.

      The emulator runs no DNS server on this machine. A name of a public hosted zone resolves only
      inside of the emulator, and on the page Test record. Your browser and your system can't
      resolve it.

      A name needs no registration here: any domain works, also one that ends in .test. Playground
      has no page for registered domains.
    `,
    'Create hosted zone': `
      Create one hosted zone for each domain whose records you want to manage. Route 53 adds the NS
      and SOA records.

      Two hosted zones can have the same name. Each one has an ID and name servers of its own.
    `,
    'Domain name': `
      The name of the domain or subdomain, such as example.com. It can't be changed later. Any name
      works in the emulator, and it needs no registration.
    `,
    Description: `
      A text that tells hosted zones with the same name apart. It can have up to 256 characters.
    `,
    Type: `
      A public hosted zone says how traffic of the internet is routed for a domain. A private one
      does so inside of the VPCs that you associate with it. The type can't be changed later.

      Test record can ask only a public hosted zone.
    `,
    'Public DNS fallback': `
      What a private hosted zone does with a name that it has no record for. With the fallback, the
      name is looked up in the public DNS. Without it, the answer is that the name doesn't exist.

      It needs the advanced tier. Turn it off before you go back to the standard tier.

      The emulator keeps the setting, but it has no effect: such a name is always looked up in the
      public hosted zones of the emulator.
    `,
    'VPCs to associate with the hosted zone': `
      The VPCs whose resources can resolve the names of the private hosted zone. A private hosted
      zone needs at least one, so the last one can't be removed.
    `,
    Region: `
      The Region of the VPC. The emulator runs in one Region.
    `,
    'VPC ID': `
      The VPC that can resolve the names of the hosted zone. Two private hosted zones with the same
      name can't have the same VPC.
    `,
    Tags: `
      Keys and values that you give a resource to find it or to assign its cost. A resource can have
      up to 50 tags.
    `,
    'Edit hosted zone': `
      You can change the description, the tags and, for a private hosted zone, its VPCs and the
      public DNS fallback. The name and the type stay as they are.

      Only what you change is saved. A change made elsewhere since you opened the page stays.
    `,
    'Hosted zone details': `
      The records of the hosted zone and its settings. Select a record to see its details and to
      edit it.

      Records resolve inside of the emulator and on the page Test record. The emulator runs no DNS
      server on this machine.
    `,
    Records: `
      Name, type and record ID together tell one record from another. The records of a routing
      policy have the same name and type, and differ in their record ID.

      The NS and SOA records of the hosted zone itself can't be deleted. You can change their values
      and TTL.
    `,
    'Create record': `
      Create one record or several. Route 53 takes all of them together: if one is refused, none is
      created.

      For a routing policy, add one record for each target with the same name and type and a record
      ID of its own.
    `,
    'Choose routing policy': `
      The policy decides which of the records with the same name and type Route 53 answers with. With
      simple routing there is only one such record.

      The emulator doesn't choose by the latency, distance or Availability Zone of the client. You
      can create latency, geoproximity and AZ affinity records, but the client doesn't change the
      answer.
    `,
    'Configure records': `
      Define each record in the dialog. They stand in the list until you choose Create records. Then
      Route 53 takes all of them together: if one is refused, none is created.
    `,
    'Value/Route traffic to': `
      Enter the values of the record, or choose an AWS resource or another record of the hosted zone.
      Then the record is an alias: it answers with the addresses that its target has at the time of
      the query, and it has no TTL of its own.
    `,
    'Record name': `
      The part of the name in front of the hosted zone. Leave it blank for the domain itself. An
      asterisk as the first part, such as *.dev, answers for every name that has no record of its
      own.
    `,
    'Record type': `
      What the record holds. A and AAAA hold addresses, CNAME another name, MX mail servers and TXT
      text. A CNAME record can't have the name of the hosted zone itself, and no other record can
      have the same name as a CNAME record. An alias can.
    `,
    Value: `
      One value on each line, in the format of the type that the placeholder shows.

      Enclose each string of a TXT record in quotation marks. A string can have up to 255
      characters. For longer text, put several strings on one line, with a blank between them.
    `,
    'Route traffic to': `
      An alias takes its answer from an AWS resource, or from another record of the same type in this
      hosted zone. It has no TTL of its own, and it works for the domain itself.

      In the emulator a load balancer, a distribution of CloudFront and a domain name of API Gateway
      answer with 127.0.0.1. The endpoint of an S3 website or of a VPC endpoint answers with its
      name.
    `,
    'TTL (seconds)': `
      How long a resolver can keep the answer before it asks again. A short time makes a change
      visible sooner. All weighted records of one name and type have the same TTL.
    `,
    'Routing policy': `
      How Route 53 picks its answer when several records have the same name and type.

      Simple routing answers with all values of the one record. The other policies choose between
      records by weight, by the place of the client, or by the state of a health check.

      The emulator answers by weight, failover, multivalue and IP address as Route 53 does. For
      geolocation it knows the place of only a few addresses, such as 8.8.8.8 (United States) and
      1.1.1.1 (Australia), and gives every other client the default record.

      It doesn't choose by the latency, distance or Availability Zone of the client. Latency gives
      the record of us-east-1 if there is one, and geoproximity the record nearest to that Region.
      With a resolver IP address in Test record, both give the record whose record ID comes first.
    `,
    'Health check ID': `
      Route 53 leaves the record out of its answers while the health check is unhealthy. A record
      without a health check counts as healthy.

      Health checks of the emulator reach only what the emulator itself serves.
    `,
    'Record ID': `
      Tells the records with the same name and type apart. It can have up to 128 characters. A
      record with a new ID replaces the old one in one step.
    `,
    'Record protection': `
      A protected record can't be changed or deleted until its protection is removed. The protection
      belongs to the name and type, so it covers all records of a routing policy.
    `,
    'Location type': `
      Where the clients are that get this record: in one Availability Zone, one group of zones, one
      Region, one partition, or anywhere. Route 53 takes the closest record.

      You can create and edit these records here, but the emulator doesn't look at the zone of the
      client when it answers.
    `,
    'Import zone file': `
      Paste a zone file, such as one that another DNS provider exports. The table shows the records
      that it makes. Lines with the same name and type become one record with several values.

      A name without a dot at its end belongs to the hosted zone, or to the last $ORIGIN line. A
      record without a TTL has the one of the $TTL line. $INCLUDE and $GENERATE don't work.

      The NS and SOA records of the hosted zone itself are skipped, as Route 53 has its own. One
      import can have up to 1000 values with 32,000 characters in all. All records are created, or
      none.
    `,
    'Test record': `
      Shows what Route 53 answers for a name of this hosted zone, by its routing policy and health
      checks. It works in the emulator, although no DNS server runs on this machine.

      Route 53 can't test the records of a private hosted zone.

      For geolocation the emulator knows only a few addresses, such as 8.8.8.8 (United States) and
      1.1.1.1 (Australia). It doesn't choose by the latency, distance or Availability Zone of the
      client. Leave the resolver IP address blank for latency and geoproximity records, and the
      emulator answers as for US East (N. Virginia).
    `,
    'Record name - optional': `
      The part of the name in front of the hosted zone. Leave it blank for the domain itself. A name
      that only a wildcard record covers works too.
    `,
    'Resolver IP address': `
      The address of the DNS resolver that asks for the client. Geolocation records answer by it.
      Without this address and a client subnet IP they give the default record.

      For latency and geoproximity the emulator doesn't look at the place of the address. With any
      address, the record whose record ID comes first is the answer.

      IP-based records don't look at it in the emulator. Enter a client subnet IP for them.
    `,
    'EDNS0 client subnet IP': `
      The address of the client itself, which some resolvers send along. It counts more than the
      address of the resolver. IP-based records answer by it.
    `,
    'Subnet mask - optional': `
      How many bits of the client subnet IP are sent. A location with a smaller CIDR block than that
      can't be matched. The most is 32 for an IPv4 address and 128 for an IPv6 address.
    `,
    'Accelerated recovery': `
      With it, you can change the records of a public hosted zone again after an impairment of the
      Region US East (N. Virginia), where Route 53 keeps its settings. It has no effect on how names
      are answered.

      The emulator keeps the setting and its status. There is no impairment to recover from.
    `,
    'DNSSEC signing': `
      With DNSSEC, a resolver can check that an answer came from Route 53 and wasn't changed. Route
      53 signs the records of the hosted zone with a key-signing key (KSK). The parent zone needs a
      DS record that names this key.

      To stop, delete the DS record in the parent zone first, wait until its TTL has passed, disable
      signing, deactivate the KSK and then delete it.

      The emulator keeps the keys and the setting, but its answers carry no signatures.
    `,
    'Key-signing keys (KSKs)': `
      A key-signing key is based on a customer managed key of KMS that signs, with the key spec
      ECC_NIST_P256. Playground can create that key with the key policy that Route 53 needs. A hosted
      zone can have two.

      The advanced view has the actions to create, activate, deactivate and delete a KSK. The key in
      KMS stays when its KSK is deleted.
    `,
    'Health checks': `
      A health check says whether an endpoint, a group of other health checks or a CloudWatch alarm
      is healthy. Records can use one, so that Route 53 answers only with healthy resources.

      The status comes from the CloudWatch metric HealthCheckStatus, which has one datapoint a
      minute. A change can take about a minute to show here.
    `,
    'Create health check': `
      In the emulator, a health check reaches only what the emulator serves: a load balancer at
      localhost with the port of its listener, and an API of API Gateway at its execute-api domain
      over HTTPS. Every other endpoint reports a connection timeout.
    `,
    'Edit health check': `
      The resource, the protocol, the request interval, latency graphs, string matching and the way
      that the endpoint is specified can't be changed. Create a new health check for another one.
    `,
    'Health check details': `
      The configuration of the health check and its current status. A disabled health check counts as
      healthy, or as unhealthy when it is inverted.
    `,
    'Endpoint of a health check': `
      The address or name that the health checkers ask, with a port and a path if needed. Without a
      port, HTTP uses 80 and HTTPS uses 443. TCP needs one and has no path.

      The emulator reaches a load balancer at localhost with the port of its listener, such as
      localhost:9301, and an API at its execute-api domain over HTTPS. It reaches nothing else, and a
      public endpoint can't have a private IP address.
    `,
    'Failure threshold': `
      How many checks in a row have to fail before a healthy endpoint counts as unhealthy, and to
      succeed before an unhealthy one counts as healthy. From 1 to 10.
    `,
    'Health check source': `
      A source is a set of subnets of a VPC from which Route 53 asks a private endpoint. It needs two
      subnets or more, and it takes up to a minute until it is available.
    `,
    'Calculated health check': `
      A calculated health check is healthy while enough of the health checks that it monitors are. It
      asks no endpoint itself.
    `,
    'CloudWatch alarm': `
      Route 53 follows the metric of the alarm. It takes alarms on one metric, no composite alarms.
      The emulator has alarms in one Region only.
    `,
    'Health checkers': `
      The servers in several Regions that ask the endpoint, with the answer that each one got last.
      Calculated health checks and those of an alarm have none.
    `,
    'Alarms of a health check': `
      Alarms on the metrics in the namespace AWS/Route53 with the ID of this health check. "Create a
      CloudWatch alarm" opens the form with the metric HealthCheckStatus of this health check. An
      alarm for less than 1 reports an unhealthy endpoint.
    `,
    'CIDR collections': `
      A CIDR collection groups IP address ranges into locations. A record with the IP-based routing
      policy answers the clients of one location, or with the default location everybody else.
    `,
    'Create CIDR collection': `
      A location has a name and one CIDR block or more. The same CIDR block can be in one location of
      the collection only. When the blocks of two locations overlap, the smaller block counts.
    `,
    'CIDR blocks': `
      IPv4 or IPv6 ranges, such as 192.0.2.0/24 and 2001:db8::/32. The address has to be the first one
      of the range. AWS takes IPv4 blocks up to /24 and IPv6 blocks up to /48. The emulator also takes
      smaller ones.
    `,
    'CIDR collection details': `
      The locations of the collection. An edit adds and removes CIDR blocks, and records that use the
      location answer by the new ones at once.

      To see it in the emulator, enter an EDNS0 client subnet IP on the page Test record. The resolver
      IP address doesn't count for IP-based records.
    `,
    'Name server integrity checks': `
      Checks that refuse a change of NS records that would break how names are resolved.

      The emulator runs only the NS occlusion check, which you can switch on and off. In AWS the two
      others are managed by Route 53 and always on, so they have no switch.
    `,
    'Deletion checks': `
      Checks of an advanced hosted zone that refuse to delete a record that is still needed. All of
      them have to be off before the hosted zone can go back to the standard tier.

      The emulator runs the alias target check: a record can't be deleted alone while an alias record
      of the same hosted zone points to it. It keeps the settings of the two checks for active records
      and delegations, but doesn't refuse a deletion because of them.
    `,
    'Change history': `
      Every change of an advanced hosted zone with its records, for 365 days. Select a change to see
      which records it created, changed or deleted.

      The history starts when the hosted zone is upgraded. It is lost when the hosted zone goes back
      to the standard tier.
    `,
    'Record protections': `
      Route 53 refuses to change or delete a protected record. The protection covers all records
      with this name and type, so also every record of a routing policy.

      You can protect a name that has no record yet. Then a record with this name and type can't be
      created until you remove the protection.
    `,
  },
};
