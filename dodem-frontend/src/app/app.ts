import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { RouteFocusService } from './core/services/route-focus.service';
import { ThemeService } from './core/services/theme.service';
import { OverlaysComponent } from './shared/components/ui';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, OverlaysComponent],
  template: `<router-outlet /><dd-overlays />`,
})
export class App {
  constructor() { inject(RouteFocusService); inject(ThemeService); }   // starts listening for navigations
}
