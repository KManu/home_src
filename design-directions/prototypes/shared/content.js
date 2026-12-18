/* One content spine for all nine prototypes. Loaded before proto.js. */
window.SITE = {
  name: "Kwabena Manu",
  first: "Kwabena",
  initials: "KM",
  role: "Full-stack software engineer",
  location: "Accra, Ghana",
  availability: "Open to senior roles",
  remote: "Remote · GMT",
  summary:
    "Full-stack software engineer with ten years of building and shipping web and mobile products across the stack.",
  intro:
    "I work mostly across Angular and TypeScript on the front, Node.js and PHP behind it, and the plumbing in between — integrations, security hardening and the release automation that makes shipping boring.",
  bio: [
    "I work mostly across Angular and TypeScript on the front, Node.js and PHP behind it, and the plumbing in between — integrations, security hardening and the release automation that makes shipping boring.",
    "I have a bachelor's degree in Computer Engineering from the University of Ghana, and a soft spot for telescopes."
  ],
  approach:
    "Fewer moving parts, clearer failure modes, and documentation that survives the person who wrote it.",
  quote: "The best interface is the one you stop noticing.",
  highlights: [
    {
      num: "01",
      title: "Provisioning platform",
      role: "Core engineer · multi-vendor",
      summary:
        "Cisco UC, Webex, Zoom and Microsoft 365 provisioning with observability and rollback built in."
    },
    {
      num: "02",
      title: "Identity & access",
      role: "Security hardening · SSO",
      summary:
        "SSO, LDAP/AD, OAuth and PKI/TLS across enterprise systems, with WCAG/508 accessibility."
    },
    {
      num: "03",
      title: "Release automation",
      role: "CI/CD · Jenkins",
      summary: "Pipelines, packaging and release notes that make shipping boring."
    }
  ],
  tools: [
    {
      label: "Languages",
      items: ["TypeScript", "JavaScript", "PHP", "Python", "Bash", "SQL", "HTML & CSS"]
    },
    {
      label: "Front end",
      items: ["Angular", "RxJS", "Ionic", "SASS", "Tailwind"]
    },
    {
      label: "Back end & data",
      items: ["Node.js", "NestJS", "Express", "MySQL", "MongoDB"]
    },
    {
      label: "Integrations & APIs",
      items: ["REST", "Swagger / OpenAPI", "Cisco UC", "Zoom", "Webex", "Microsoft 365"]
    },
    {
      label: "Platform & security",
      items: ["Docker", "AWS", "Linux", "Jenkins", "SSO & OAuth", "LDAP / AD"]
    }
  ],
  work: [
    {
      id: "akkadian",
      title: "Akkadian Provisioning Manager",
      short: "Multi-vendor provisioning for Cisco UC, Webex and Microsoft 365.",
      body:
        "A system that integrates with unified communications environments such as Cisco Collaboration, Webex and Microsoft Teams, giving businesses an easy way to provision and manage users and devices. I worked across the application stack, from maintenance and enhancements to release packaging.",
      stack: ["HTML", "CSS", "JavaScript", "PHP", "Jenkins", "Git", "systemd", "RPM", "Python"],
      url: "https://www.akkadianlabs.com/products/akkadian-provisioning-manager/"
    },
    {
      id: "mazzuma-app",
      title: "Mazzuma Mobile App",
      short: "Mobile money and cryptocurrency payments, built with Angular and Ionic.",
      body:
        "A cross-platform mobile app for mobile money and cryptocurrency payments and services in Ghana. I was in charge of the creation and maintenance of the app, as well as some aspects of its backend architecture.",
      stack: ["Angular", "Ionic", "Node.js", "Express", "TypeScript", "MySQL", "Cordova"]
    },
    {
      id: "mazzuma-site",
      title: "Mazzuma Website",
      short: "The product site for a mobile-money and crypto payments service.",
      body:
        "The Mazzuma product website. Mazzuma lets people make payments with mobile money and cryptocurrencies. I built and maintained the site.",
      stack: ["HTML", "CSS", "JavaScript", "PHP"]
    },
    {
      id: "mazzuma-keyboard",
      title: "Mazzuma Keyboard",
      short: "Send money without leaving the app you are already in.",
      body:
        "An Android keyboard plugin for the Mazzuma app that lets people send money without switching back to the main app.",
      stack: ["Ionic", "Cordova plugin development", "Java", "Android"]
    },
    {
      id: "mazzuma-woocommerce",
      title: "Mazzuma WooCommerce Plugin",
      short: "A WordPress gateway for mobile-money payments.",
      body:
        "A WordPress plugin for Mazzuma that lets shop owners receive mobile money payments in their WooCommerce stores through the Mazzuma service.",
      stack: ["PHP", "WordPress plugin development", "SVN"],
      url: "https://wordpress.org/plugins/woo-mazzuma-payment-gateway/"
    },
    {
      id: "mazzuma-docs",
      title: "Mazzuma Developer Documentation",
      short: "API documentation a new integration could actually follow.",
      body:
        "Developer documentation for Mazzuma, written in Slate and kept close to the API surface.",
      stack: ["Slate"]
    },
    {
      id: "ghana-waste",
      title: "Ghana Waste Platform",
      short: "A Drupal 8 site for a national waste platform.",
      body:
        "The website for the Ghana Waste Platform, built on Drupal 8 with a small front-end layer.",
      stack: ["Drupal 8", "HTML", "CSS", "JavaScript"]
    },
    {
      id: "cyst-insurance",
      title: "CYST Insurance Hub",
      short: "Insurance claim management, from front end to database.",
      body:
        "A system for insurance claim management. I built the front end in AngularJS and the back end as an API on an Express server with a MySQL database.",
      stack: ["AngularJS", "HTML", "CSS", "JavaScript", "MySQL", "Express"],
      url: "https://insurance.teamcyst.com"
    },
    {
      id: "insights-cyst",
      title: "Insights By CYST",
      short: "Sentiment analysis for articles and tweets.",
      body:
        "A sentiment analysis tool for website articles and tweets: feed it a link and it retrieves the article or tweet, then reports the sentiment. I built it as a side project exploring the applications of AI.",
      stack: ["AngularJS", "Node.js", "Sentiment analysis"]
    }
  ],
  links: {
    email: "kobbykmanu7@gmail.com",
    linkedin: "https://www.linkedin.com/in/kwabena-manu/",
    github: "https://github.com/KManu",
    site: "https://kmanu.github.io"
  },
  nav: [
    { id: "about", label: "About" },
    { id: "work", label: "Portfolio" },
    { id: "contact", label: "Contact" }
  ],
  footer: "Built in Accra. No tracking, no cookie banner."
};
