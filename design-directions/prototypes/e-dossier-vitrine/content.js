/* Copy for the E × G dossier, taken verbatim from the existing site:
   src/app/about/about.component.html and
   src/app/portfolio/portfolio.component.ts.
   No invented availability, quotes, highlights or contact prose. */

(function () {
  "use strict";

  var SITE = window.SITE || {};

  SITE.summary =
    "Full-stack software engineer with ten years of building and shipping web and mobile products across the stack.";

  SITE.bioHtml = [
    "Hi. I'm Kwabena, a software developer and a <s>huge nerd</s> lover of all things technological.",
    "I work mostly across Angular and TypeScript on the front, Node.js and PHP behind it, and the plumbing in between — integrations, security hardening and the release automation that makes shipping boring. Check out some of what I've done in my <a href=\"#/work\">portfolio</a>.",
    "I have a bachelor's degree in Computer Engineering from the University of Ghana."
  ];

  SITE.workLead =
    "Products, websites and plugins I've built and maintained, from mobile money apps to unified communications tooling.";

  SITE.toolsLead =
    "I go wherever the problem is, but these are the tools I keep coming back to.";

  SITE.footer = "This is my website.";
  SITE.availability = "";
  SITE.remote = "";

  SITE.tools = [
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
  ];

  SITE.work = [
    {
      id: "akkadian",
      title: "Akkadian Provisioning Manager",
      short:
        "A system designed to integrate with unified communications environments such as Cisco Collaboration, Webex and Microsoft Teams, giving businesses an easy way to provision and manage users and devices.",
      body:
        "A system designed to integrate with unified communications environments such as Cisco Collaboration, Webex and Microsoft Teams, giving businesses an easy way to provision and manage users and devices. As a full stack software engineer I was responsible for maintenance and enhancements across the application stack.",
      stack: ["HTML", "CSS", "JavaScript", "PHP", "Jenkins", "Git", "systemd", "RPM Package Development", "Python"],
      url: "https://www.akkadianlabs.com/products/akkadian-provisioning-manager/"
    },
    {
      id: "mazzuma-app",
      title: "Mazzuma Mobile App",
      short:
        "A cross-platform mobile app for mobile money and cryptocurrency payments and services in Ghana.",
      body:
        "A cross-platform mobile app for mobile money and cryptocurrency payments and services in Ghana. I was in charge of the creation and maintenance of the mobile application, as well as some aspects of its backend architecture.",
      stack: ["Angular", "Ionic", "NodeJS", "HTML", "ExpressJS", "CSS", "TypeScript", "MySQL", "Cordova"]
    },
    {
      id: "mazzuma-site",
      title: "Mazzuma Website",
      short: "The Mazzuma product website.",
      body:
        "The Mazzuma product website. Mazzuma is a financial service that allows users to make payments using mobile money and cryptocurrencies. I was responsible for the creation and maintenance of the website.",
      stack: ["HTML", "CSS", "JavaScript", "PHP"]
    },
    {
      id: "mazzuma-keyboard",
      title: "Mazzuma Keyboard",
      short:
        "Created as a plugin for the Mazzuma app, this Android keyboard lets users send money without switching to the main Mazzuma app.",
      body:
        "Created as a plugin for the Mazzuma app, this Android keyboard lets users send money without switching to the main Mazzuma app.",
      stack: ["Ionic", "Cordova Plugin Development", "Java", "Android App Development"]
    },
    {
      id: "mazzuma-woocommerce",
      title: "Mazzuma WooCommerce Plugin",
      short:
        "A WordPress plugin for Mazzuma that lets shop owners receive mobile money payments in their WooCommerce stores through the Mazzuma service.",
      body:
        "A WordPress plugin for Mazzuma that lets shop owners receive mobile money payments in their WooCommerce stores through the Mazzuma service.",
      stack: ["PHP", "WordPress plugin development", "SVN"],
      url: "https://wordpress.org/plugins/woo-mazzuma-payment-gateway/"
    },
    {
      id: "mazzuma-docs",
      title: "Mazzuma Developer Documentation",
      short: "Developer documentation for Mazzuma.",
      body: "Developer documentation for Mazzuma.",
      stack: ["Slate"]
    },
    {
      id: "ghana-waste",
      title: "Ghana Waste Platform",
      short: "Website for the Ghana Waste Platform.",
      body: "Website for the Ghana Waste Platform.",
      stack: ["Drupal 8", "HTML", "CSS", "JavaScript"]
    },
    {
      id: "cyst-insurance",
      title: "CYST Insurance Hub",
      short: "A system for insurance claim management.",
      body:
        "A system for insurance claim management. I built the frontend in AngularJS and the back end as an API on an ExpressJS server with a MySQL database, and I maintained it until it was discontinued.",
      stack: ["AngularJS", "HTML", "CSS", "JavaScript", "MySQL", "ExpressJS"],
      url: "https://insurance.teamcyst.com"
    },
    {
      id: "insights-cyst",
      title: "Insights By CYST",
      short:
        "A sentiment analysis tool for website articles and tweets: feed it a link and it retrieves the article or tweet, then reports the sentiment.",
      body:
        "A sentiment analysis tool for website articles and tweets: feed it a link and it retrieves the article or tweet, then reports the sentiment. I built it as a side project exploring the applications of AI.",
      stack: ["AngularJS", "HTML", "CSS", "JavaScript", "NodeJS", "Sentiment Analysis"]
    }
  ];

  window.SITE = SITE;
})();
