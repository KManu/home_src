import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatDividerModule } from '@angular/material/divider';

@Component({
  selector: 'nav-content',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, MatDividerModule],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.scss',
})
export class MenuComponent {}
