import { describe, expect, it } from 'vitest';
import { MAX_NAME_LENGTH, normalizeNames } from '../src/core/names.js';

describe('プレイヤー名', () => {
  it('入力した名前を順番どおりに使い、前後の空白は除く', () => {
    expect(normalizeNames(['たろう', ' 花子　'])).toEqual(['たろう', '花子']);
  });

  it('空欄は P1, P2… になる', () => {
    expect(normalizeNames(['', 'はな', '　 '])).toEqual(['P1', 'はな', 'P3']);
  });

  it('長すぎる名前は切り詰め、絵文字を途中で壊さない', () => {
    expect(normalizeNames(['あ'.repeat(30)])[0]).toHaveLength(MAX_NAME_LENGTH);
    expect(normalizeNames(['🐳'.repeat(30)])).toEqual(['🐳'.repeat(MAX_NAME_LENGTH)]);
  });
});
