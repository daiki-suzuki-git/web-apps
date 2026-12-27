export const MAX_NAME_LENGTH = 8;

/** 入力欄の内容をプレイヤー名に整える。空欄は P1, P2… とする */
export function normalizeNames(inputs) {
  return inputs.map((text, i) => [...text.trim()].slice(0, MAX_NAME_LENGTH).join('') || `P${i + 1}`);
}
