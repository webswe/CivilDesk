import { describe, expect, it } from 'vitest';
import { en, fr } from './catalog';

describe('bundled translations', () => {
  it('has a nonempty French value for every keyed English string', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect(fr[key].trim()).not.toBe('');
  });
  it('keeps the English escape control readable in French mode', () => {
    expect(fr['shell.backToEnglish']).toContain('English');
  });
  it('uses matching interpolation placeholders', () => {
    const placeholders = (value: string) => [...value.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(fr[key]), key).toEqual(placeholders(en[key]));
    }
  });
  it('uses a natural French count for routine steps', () => {
    expect(fr['routine.progress'].replace('{done}', '1').replace('{total}', '3')).toBe('Étapes terminées : 1 sur 3');
  });
});
