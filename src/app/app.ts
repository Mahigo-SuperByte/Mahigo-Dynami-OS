import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {OsState} from './core/services/os-state';
import {CustomCursor} from './core/components/custom-cursor';
import {StartupAuth} from './core/components/startup-auth';
import {DesktopShell} from './core/components/desktop-shell';

@Component({
  selector: 'app-root',
  imports: [CustomCursor, StartupAuth, DesktopShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly os = inject(OsState);
}
