import { Component } from '@angular/core';

import { EMAIL_HREF, SITE } from '../content/site-content';

@Component({
  selector: 'app-contact',
  standalone: true,
  templateUrl: './contact.component.html'
})
export class ContactComponent {
  readonly site = SITE;
  readonly emailHref = EMAIL_HREF;
}
