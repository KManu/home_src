import { Component, ChangeDetectionStrategy } from '@angular/core';

import { EMAIL_HREF, SITE } from '../content/site-content';

@Component({
  selector: 'app-contact',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './contact.component.html'
})
export class ContactComponent {
  readonly site = SITE;
  readonly emailHref = EMAIL_HREF;
}
