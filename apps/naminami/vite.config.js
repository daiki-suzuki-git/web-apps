import { defineConfig } from 'vite';

// サブディレクトリでの公開 (GitHub Pages) やアプリへの同梱でも動くよう相対パスにする
export default defineConfig({ base: './' });
