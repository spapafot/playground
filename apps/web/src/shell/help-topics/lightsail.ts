import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl:
    'https://docs.aws.amazon.com/lightsail/latest/userguide/what-is-amazon-lightsail.html',
  topics: {
    'Pick your instance image': `
      An image contains an operating system, alone or with an application such as WordPress, LAMP or
      Node.js that is ready to use.
    `,
    'Choose your instance plan': `
      A plan has a fixed price per month and includes memory, vCPUs, an SSD disk and an amount of
      data transfer. To move to a larger plan later, take a snapshot and create a new instance from
      it.
    `,
    'Select a plan type': `
      General purpose fits most workloads. Memory-optimized plans have more memory for each vCPU, for
      databases and analytics that keep their data in memory. They start at the size Large.
    `,
    'Select a network type': `
      A dual-stack instance has a public IPv4 and a public IPv6 address. An IPv6-only instance has no
      public IPv4 address and costs less. Clients and services that know only IPv4 can't reach it.

      Some applications don't run on an IPv6-only plan. You can change the network type later on the
      Networking tab of the instance.
    `,
    'Launch script': `
      A shell script that runs once, as root, when the instance starts for the first time. Use it to
      install packages or to download your application.
    `,
    'SSH key': `
      You use the private key to connect to the instance. The default key of the Region is stored by
      Lightsail. A key of your own can be created or uploaded.

      A key cannot be changed for an existing instance from here.
    `,
    'Automatic snapshots': `
      Lightsail takes a snapshot every day and keeps the last seven. You choose the hour. Copy one
      to a manual snapshot to keep it for longer.
    `,
    'Tagging options': `
      Tags with a value help you to filter resources and to sort your bill. A key-only tag is a
      simple label.
    `,
    'Instance location': `
      The Region and the Availability Zone where the instance runs. Choose one near your users.
      Resources can be attached to each other only when they are in the same place. The location
      cannot be changed later.
    `,
    Location: `
      The Region, and for some resources the Availability Zone, where the resource is created.
      Choose one near your users. It cannot be changed later.
    `,
    'Static IP location': `
      The Region of the static IP. It can be attached only to an instance in the same Region.
    `,
    'Bucket location': `
      The Region where the bucket stores its objects. Choose one near your users. It cannot be
      changed later.
    `,
    'Container service location': `
      The Region where the containers run. Choose one near your users. It cannot be changed later.
    `,
    'Database location': `
      The Region and the Availability Zone where the database runs. Choose the Region of your
      instances, so that they reach it with a short delay. It cannot be changed later.
    `,
    'Load balancer location': `
      The Region of the load balancer. It can send requests only to instances in the same Region.
    `,
    'New disk location': `
      A disk can be attached only to instances in the same Region and Availability Zone.
    `,
    'Choose your container service capacity': `
      The power sets the memory and the vCPUs of each node. The scale sets how many nodes run the
      same containers, up to 20. Lightsail spreads the traffic over the nodes.

      The price is the price of the power times the scale.
    `,
    'Set up your first deployment': `
      A deployment names the containers to run, with their images, ports and environment variables.
      One container can be the public endpoint, which answers at the address of the service.

      You can skip this and deploy later.
    `,
    'Pick your database': `
      Lightsail runs MySQL and PostgreSQL databases for you, with updates and daily backups. The
      engine cannot be changed later.
    `,
    'Choose your database plan': `
      A plan has a fixed price per month and includes memory, vCPUs, disk space and data transfer. A
      high availability plan keeps a standby in another Availability Zone that takes over when the
      primary fails.
    `,
    'Choose your storage plan': `
      A plan has a fixed price per month and includes storage and data transfer. You can change it
      once within a billing month.
    `,
    'Choose your disk size': `
      The disk is an SSD that you attach to an instance, in addition to its system disk. A disk
      cannot shrink. To make it larger, take a snapshot and create a larger disk from it.
    `,
    'Lightsail web addresses': `
      A web address is a name under amazonlightsail.com, such as mysite.amazonlightsail.com. It
      works with HTTPS and needs no domain of your own. Attach it to a distribution to reach your
      content there.

      A web address with a period, such as blog.mysite, is a child of mysite. Each one is attached
      by itself.
    `,
    'SSL/TLS certificates': `
      A certificate lets browsers reach your domain with HTTPS. Lightsail validates it with a DNS
      record that you add to the domain, and renews it as long as this record exists.

      Certificates for distributions and container services are created here. A load balancer has
      its own.
    `,
    'Primary domain': `
      The main name that the certificate protects, for example example.com. Add other names, such as
      www.example.com, as alternate domains. They cannot be changed after the certificate is
      created.
    `,
    'Specify a domain': `
      Enter the name of a domain that you own. Lightsail then manages its DNS records. After that,
      set the name servers of the zone at the company where you registered the domain.
    `,
    'Choose your origin': `
      The origin is the resource with your content: an instance with a static IP, a load balancer, a
      bucket or a container service. The distribution reads a file from there when it does not have
      it in its cache.
    `,
    'Web Application Firewall (WAF)': `
      WAF looks at each request before the distribution answers it. A rule group is a set of rules
      against one kind of attack. Turn on only those that fit your application, because a rule
      group can also block a request that you want. The emulator stores the rule groups and blocks
      nothing.
    `,
    'Choose your caching preset': `
      Best for static content caches everything except what you exclude. Best for dynamic content
      caches nothing except what you name. Best for WordPress leaves out the admin pages. You can
      change each setting later.
    `,
    'Choose your distribution plan': `
      A plan has a fixed price per month and includes an amount of data transfer. You can change it
      once within a billing month.
    `,
    'Configure your load balancer': `
      The load balancer spreads the requests over the instances that you attach, and leaves out
      those that do not pass the health check. It accepts HTTP and, with a certificate, HTTPS.
    `,
    'Attach to an instance': `
      A static IP stays the same when the instance is stopped and started, and it can be moved to
      another instance. It costs nothing while it is attached.
    `,
    Exports: `
      An export copies a snapshot of an instance or a disk to Amazon EC2, as an AMI or an EBS
      snapshot. You can then use it there. Lightsail does not change the original.
    `,
  },
};
