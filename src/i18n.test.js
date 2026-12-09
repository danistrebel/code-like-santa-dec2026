// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import i18n from './i18n.js';

const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

describe('Landing Page i18n Interpolation', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = indexHtml;
  });

  for (const lang of ['en', 'de', 'it', 'es']) {
    it(`resolves all placeholders cleanly on landing page for ${lang}`, () => {
      const translations = JSON.parse(
        readFileSync(resolve(process.cwd(), `locales/${lang}.json`), 'utf8')
      );
      i18n.translations = translations;
      i18n.locale = lang;
      i18n.translatePage();

      const elements = document.querySelectorAll('[data-i18n]');
      expect(elements.length).toBeGreaterThan(0);

      elements.forEach((el) => {
        const attr = el.getAttribute('data-i18n-attr');
        const value = attr ? el.getAttribute(attr) : el.textContent;
        expect(value).not.toMatch(/\{[a-z_]+\}/);
      });

      const titleEl = document.querySelector('title[data-i18n="marketing.hero.title"]');
      expect(titleEl?.textContent).not.toContain('<span');
      expect(titleEl?.textContent).not.toContain('{unified}');

      const waitlistHeading = document.querySelector('[data-i18n="marketing.waitlist.title"]');
      expect(waitlistHeading?.innerHTML).toContain('<span class="gradient-text">SantaNote</span>');

      const heroHeading = document.querySelector('h1[data-i18n="marketing.hero.title"]');
      expect(heroHeading?.innerHTML).toContain('<span class="gradient-text">');
      expect(heroHeading?.textContent).not.toContain('{unified}');
    });
  }
});
