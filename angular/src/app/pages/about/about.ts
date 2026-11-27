import { Component } from '@angular/core';
import { LucideBookOpen, LucideCompass, LucideTarget } from '@lucide/angular';

@Component({
  imports: [LucideBookOpen, LucideCompass, LucideTarget],
  selector: 'app-about',
  styleUrl: './about.css',
  templateUrl: './about.html',
})
export class About {}
