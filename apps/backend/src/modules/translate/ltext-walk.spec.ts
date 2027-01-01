import { collectLTexts, isLText, needsTranslation } from './ltext-walk';

describe('ltext-walk', () => {
  it('finds bilingual texts at any depth, and nothing else', () => {
    const sop = {
      title: { en: 'Paneer Tikka', hi: 'पनीर टिक्का' },
      steps: [{ text: { en: 'Marinate 2 hours' }, photos: ['a.jpg'] }],
      variantMedia: { JAIN: { notes: { en: 'No onion' } } },
      qty: '200 g',
      empty: { en: '' },
      other: { en: 'x', label: 'not ltext' },
    };
    expect(collectLTexts(sop).map((t) => t.en)).toEqual([
      'Paneer Tikka',
      'Marinate 2 hours',
      'No onion',
    ]);
    expect(isLText({ en: 'x', hi: 'y', gu: 'z', mr: 'w' })).toBe(true);
    expect(isLText({ en: '   ' })).toBe(false);
  });

  it('fills blanks, redoes machine text after an English edit, keeps hand-written text', () => {
    const machine = new Map([['धोएं', 'Wash']]);
    const src = (t: string) => machine.get(t);
    expect(needsTranslation('Wash', undefined, src)).toBe(true);
    expect(needsTranslation('Wash', 'धोएं', src)).toBe(false);
    expect(needsTranslation('Wash well', 'धोएं', src)).toBe(true);
    expect(needsTranslation('Wash well', 'अच्छे से धोएं', src)).toBe(false);
    expect(needsTranslation('200 g', undefined, src)).toBe(false);
  });
});
