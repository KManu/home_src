import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EMAIL_HREF, SITE } from '../content/site-content';

@Component({
  selector: 'app-about',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './about.component.html'
})
export class AboutComponent {
  readonly site = SITE;
  readonly summary = SITE.summary;
  readonly emailHref = EMAIL_HREF;
}
