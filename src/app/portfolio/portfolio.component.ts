import { Component, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export interface Project {
  readonly name: string;
  readonly description: string;
  readonly stack: readonly string[];
  /** Live URL, only present for the three projects verified as reachable. */
  readonly url?: string;
}

/**
 * Content restored from origin/release
 * (src/app/pages/portfolio/portfolio.component.ts), with light copy-editing
 * only. Every link was re-verified for this branch; the following URLs were
 * deliberately dropped because they no longer resolve, so those cards render
 * no anchor at all instead of a dead or disabled-looking link:
 * - Mazzuma Mobile App: Play Store listing is 404 / delisted.
 * - Mazzuma Website: mazzuma.com is a parked domain.
 * - Mazzuma Keyboard: no separate listing existed; the old data duplicated the
 *   Mazzuma app link.
 * - Mazzuma Developer Documentation: developer.teamcyst.com redirects to a
 *   parked domain.
 * - Ghana Waste Platform: the domain resolves but no web server responds.
 * - Insights By CYST: the subdomain refuses connections.
 * The three retained links were verified live: Akkadian Provisioning Manager,
 * the WooCommerce plugin, and CYST Insurance Hub.
 */
@Component({
  selector: 'app-portfolio',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './portfolio.component.html',
  styleUrl: './portfolio.component.css'
})
export class PortfolioComponent {
  readonly projects: readonly Project[] = [
    {
      name: 'Akkadian Provisioning Manager',
      url: 'https://www.akkadianlabs.com/products/akkadian-provisioning-manager/',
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
      ]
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
      url: 'https://wordpress.org/plugins/woo-mazzuma-payment-gateway/',
      description:
        'A WordPress plugin for Mazzuma that lets shop owners receive mobile money payments in their WooCommerce stores through the Mazzuma service.',
      stack: ['PHP', 'WordPress plugin development', 'SVN']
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
      url: 'https://insurance.teamcyst.com',
      description:
        'A system for insurance claim management. I built the frontend in AngularJS and the back end as an API on an ExpressJS server with a MySQL database, and I maintained it until it was discontinued.',
      stack: ['AngularJS', 'HTML', 'CSS', 'JavaScript', 'MySQL', 'ExpressJS']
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

  /** Cards the visitor has opened. Every card starts closed (title only). */
  private readonly openProjects = signal<ReadonlySet<string>>(new Set<string>());

  isOpen(name: string): boolean {
    return this.openProjects().has(name);
  }

  toggle(name: string): void {
    this.openProjects.update((open) => {
      const next = new Set(open);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  }
}
