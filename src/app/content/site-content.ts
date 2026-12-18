/**
 * Single source of truth for the words and links shown on the site.
 *
 * The copy here is taken from the live site (not from the static prototype in
 * design-directions/, which is a visual reference only). Keep it that way.
 */

export type PageId = 'about' | 'portfolio' | 'toolkit' | 'contact';

export interface PageChrome {
  /** Dossier number shown in the pane's sticky header, e.g. "01". */
  readonly number: string;
  /** Short route name, e.g. "About". */
  readonly label: string;
  /** The pinned page title. */
  readonly heading: string;
  /** Quiet meta line on the right of the header. */
  readonly meta: string;
}

export interface NavItem {
  readonly path: string;
  readonly number: string;
  readonly label: string;
}

export interface ToolGroup {
  readonly name: string;
  readonly items: readonly string[];
}

export interface Project {
  readonly name: string;
  readonly description: string;
  readonly stack: readonly string[];
  readonly url?: string;
}

export const PAGE_ORDER: readonly PageId[] = [
  'about',
  'portfolio',
  'toolkit',
  'contact'
];

export const PAGES: Record<PageId, PageChrome> = {
  about: {
    number: '01',
    label: 'About',
    heading: "Hi, I'm Kwabena",
    meta: 'Kwabena Manu'
  },
  portfolio: {
    number: '02',
    label: 'Portfolio',
    heading: 'Portfolio',
    meta: '9 projects'
  },
  toolkit: {
    number: '03',
    label: 'Toolkit',
    heading: 'Tools I reach for',
    meta: '6 groups'
  },
  contact: {
    number: '04',
    label: 'Contact',
    heading: 'Find me',
    meta: 'Kwabena Manu'
  }
};

export const NAV_ITEMS: readonly NavItem[] = PAGE_ORDER.map((id) => ({
  path: `/${id}`,
  number: PAGES[id].number,
  label: PAGES[id].label
}));

/** Map the current router URL onto a dossier page, defaulting to about. */
export function pageFromUrl(url: string): PageId {
  const segment = url.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '';
  return (PAGE_ORDER as readonly string[]).includes(segment)
    ? (segment as PageId)
    : 'about';
}

export const SITE = {
  name: 'Kwabena Manu',
  role: 'Full-stack software engineer',
  currentRole: 'Software Engineer II · Akkadian Labs · March 2020–present',
  earlierWork: 'Mazzuma at CYST',
  email: 'kobbykmanu7@gmail.com',
  summary:
    'Full-stack software engineer with ten years of building and shipping web and mobile products. Currently at Akkadian Labs; earlier work on Mazzuma at CYST.',
  workLead:
    "Products, websites and plugins I've built and maintained, from mobile money apps to unified communications tooling.",
  toolsLead:
    'I go wherever the problem is, but these are the tools I keep coming back to.',
  /** Single place to update your working situation (shown on About + Contact). */
  availability: 'Open to new work',
  base: 'Accra, Ghana · GMT',
  links: {
    linkedin: 'https://www.linkedin.com/in/kwabena-manu/',
    github: 'https://github.com/KManu'
  }
} as const;

export const EMAIL_HREF = `mailto:${SITE.email}`;

export const TOOLS: readonly ToolGroup[] = [
  {
    name: 'Languages',
    items: [
      'TypeScript',
      'JavaScript',
      'PHP',
      'Python',
      'SQL',
      'Bash',
      'Go',
      'Java',
      'HTML & CSS'
    ]
  },
  {
    name: 'Frontend',
    items: [
      'React',
      'Next.js',
      'AngularJS',
      'Angular',
      'Ionic',
      'Cordova',
      'jQuery',
      'RxJS',
      'SASS',
      'Tailwind CSS'
    ]
  },
  {
    name: 'Backend & data',
    items: [
      'Node.js',
      'Express',
      'NestJS',
      'FastAPI',
      'PHP/Kohana',
      'MySQL',
      'PostgreSQL',
      'MongoDB',
      'Drizzle ORM',
      'Phinx',
      'Alembic',
      'pg-boss'
    ]
  },
  {
    name: 'Integrations & identity',
    items: [
      'Cisco CUCM',
      'Webex / Control Hub',
      'Zoom Phone & Contact Center',
      'Microsoft 365 / Entra',
      'REST',
      'OpenAPI / Swagger',
      'SAML 2.0',
      'OIDC',
      'OAuth',
      'SCIM 2.0',
      'LDAP / AD',
      'RBAC'
    ]
  },
  {
    name: 'Platform & delivery',
    items: [
      'Docker / Compose',
      'Linux',
      'AWS',
      'Jenkins',
      'Ansible',
      'nginx',
      'systemd',
      'RPM packaging',
      'Git'
    ]
  },
  {
    name: 'Testing & practice',
    items: [
      'Vitest',
      'Testing Library',
      'pytest',
      'PHPUnit',
      'Playwright',
      'AI-assisted development'
    ]
  }
];

export const PROJECTS: readonly Project[] = [
  {
    name: 'Akkadian Provisioning Manager',
    description:
      'A system designed to integrate with unified communications environments such as Cisco Collaboration, Webex and Microsoft Teams, giving businesses an easy way to provision and manage users and devices. As a full stack software engineer I was responsible for maintenance and enhancements across the application stack.',
    stack: [
      'HTML',
      'CSS',
      'JavaScript',
      'PHP',
      'Jenkins',
      'Git',
      'systemd',
      'RPM Package Development',
      'Python'
    ],
    url: 'https://www.akkadianlabs.com/products/akkadian-provisioning-manager/'
  },
  {
    name: 'Mazzuma Mobile App',
    description:
      'A cross-platform mobile app for mobile money and cryptocurrency payments and services in Ghana. I was in charge of the creation and maintenance of the mobile application, as well as some aspects of its backend architecture.',
    stack: [
      'Angular',
      'Ionic',
      'NodeJS',
      'HTML',
      'ExpressJS',
      'CSS',
      'TypeScript',
      'MySQL',
      'Cordova'
    ]
  },
  {
    name: 'Mazzuma Website',
    description:
      'The Mazzuma product website. Mazzuma is a financial service that allows users to make payments using mobile money and cryptocurrencies. I was responsible for the creation and maintenance of the website.',
    stack: ['HTML', 'CSS', 'JavaScript', 'PHP']
  },
  {
    name: 'Mazzuma Keyboard',
    description:
      'Created as a plugin for the Mazzuma app, this Android keyboard lets users send money without switching to the main Mazzuma app.',
    stack: [
      'Ionic',
      'Cordova Plugin Development',
      'Java',
      'Android App Development'
    ]
  },
  {
    name: 'Mazzuma WooCommerce Plugin',
    description:
      'A WordPress plugin for Mazzuma that lets shop owners receive mobile money payments in their WooCommerce stores through the Mazzuma service.',
    stack: ['PHP', 'WordPress plugin development', 'SVN'],
    url: 'https://wordpress.org/plugins/woo-mazzuma-payment-gateway/'
  },
  {
    name: 'Mazzuma Developer Documentation',
    description: 'Developer documentation for Mazzuma.',
    stack: ['Slate']
  },
  {
    name: 'Ghana Waste Platform',
    description: 'Website for the Ghana Waste Platform.',
    stack: ['Drupal 8', 'HTML', 'CSS', 'JavaScript']
  },
  {
    name: 'CYST Insurance Hub',
    description:
      'A system for insurance claim management. I built the frontend in AngularJS and the back end as an API on an ExpressJS server with a MySQL database, and I maintained it until it was discontinued.',
    stack: [
      'AngularJS',
      'HTML',
      'CSS',
      'JavaScript',
      'MySQL',
      'ExpressJS'
    ],
    url: 'https://insurance.teamcyst.com'
  },
  {
    name: 'Insights By CYST',
    description:
      'A sentiment analysis tool for website articles and tweets: feed it a link and it retrieves the article or tweet, then reports the sentiment. I built it as a side project exploring the applications of AI.',
    stack: [
      'AngularJS',
      'HTML',
      'CSS',
      'JavaScript',
      'NodeJS',
      'Sentiment Analysis'
    ]
  }
];
