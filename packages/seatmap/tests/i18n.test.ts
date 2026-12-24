import { describe, expect, it } from 'vitest';
import { createI18n } from '../src/i18n';

const zone = 'Africa/Cairo';

describe('price', () => {
  it('draws the sign of the riyal left of the figure in both languages', () => {
    for (const lang of ['ar', 'en'] as const) {
      const html = createI18n(lang, 'SAR', zone).price(157_500);
      // The sign comes first in an island that reads left to right: it stands on the left.
      expect(html).toMatch(/^<bdi dir="ltr" class="sm-money"><svg class="sm-riyal"[^]*<\/svg>[\d٠-٩]/);
      expect(html).not.toMatch(/SAR|ر\.س/);
    }
  });

  it('writes the figure in the digits of the language and names the currency for screen readers', () => {
    expect(createI18n('en', 'SAR', zone).price(157_500)).toContain('</svg>1,575<span class="sm-said">\u00a0Saudi riyals</span>');
    expect(createI18n('ar', 'SAR', zone).price(157_500)).toContain('</svg>١٬٥٧٥<span class="sm-said">\u00a0ريال سعودي</span>');
  });

  it('drops the decimals of whole riyals and keeps real halalas', () => {
    const { price } = createI18n('en', 'SAR', zone);
    expect(price(32_550)).toContain('</svg>325.50<');
    expect(price(10_000)).toContain('</svg>100<');
  });

  it('writes any other currency out, without the sign of the riyal', () => {
    const html = createI18n('en', 'EUR', zone).price(1_250);
    expect(html).not.toContain('<svg');
    expect(html).toBe(createI18n('en', 'EUR', zone).money(1_250));
  });
});

describe('money', () => {
  it('stays plain text, for places that take no markup', () => {
    expect(createI18n('en', 'SAR', zone).money(157_500)).toBe('SAR\u00a01,575');
    expect(createI18n('ar', 'SAR', zone).money(157_500)).not.toMatch(/[<>]/);
  });
});
