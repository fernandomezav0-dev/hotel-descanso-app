import { Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PageSkeleton } from './components/skeletons/page-skeleton';
import { AuthService } from './services/auth.service';

@Component({
  imports: [RouterOutlet, PageSkeleton],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  readonly auth = inject(AuthService);

  ngOnInit(): void {
    void this.auth.ensureHydrated();
  }
}
