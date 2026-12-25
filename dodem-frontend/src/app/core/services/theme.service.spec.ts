import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute('data-theme'); TestBed.resetTestingModule(); });

  it('toggles between light and dark, remembers the choice and marks the page', () => {
    const t = TestBed.inject(ThemeService);
    t.set('light');
    TestBed.tick();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    t.toggle();
    TestBed.tick();
    expect(t.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('dd-theme')).toBe('dark');
  });

  it('starts from the saved choice', () => {
    localStorage.setItem('dd-theme', 'dark');
    expect(TestBed.inject(ThemeService).theme()).toBe('dark');
  });
});
