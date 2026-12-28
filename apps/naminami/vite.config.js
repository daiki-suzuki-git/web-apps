import { defineConfig } from 'vite';

export default defineConfig({
  // サブディレクトリでの公開 (GitHub Pages) やアプリへの同梱でも動くよう相対パスにする
  base: './',
  // 同梱ライブラリの著作権表示を書き出す（タイトル画面からリンク）
  build: { license: { fileName: 'licenses.txt' } },
});
