#!/usr/bin/env node
/* puppeteer-coreで1インスタンスのChromeを使い回し、#present=IDを連射で撮る
   使い方: node shots.js ID1 ID2 ... */
'use strict';
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer-core' /* npm i -g か作業ディレクトリに npm i puppeteer-core */);

const SHOTS = path.join(process.cwd(), 'shots');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// リポジトリの位置に追従させる(実行ディレクトリやクローン先に依存しない)
const BASE = 'file://' + path.join(__dirname, '..', 'admin', 'index.html');

(async () => {
  const ids = process.argv.slice(2);
  if (!ids.length) { console.error('no ids'); process.exit(1); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--disable-gpu', '--hide-scrollbars', '--no-first-run'],
    defaultViewport: { width: 1600, height: 900 },
  });
  const page = await browser.newPage();
  for (const id of ids) {
    try {
      // 同一URLのハッシュ違いはsame-document navigationになりinitが走らないため、about:blankを挟む
      await page.goto('about:blank');
      await page.goto(BASE + '#present=' + id, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForSelector('#deck section.slide', { timeout: 8000 });
      await new Promise(r => setTimeout(r, 600)); // フォント・KaTeX・アニメの落ち着き待ち
      await page.screenshot({ path: path.join(SHOTS, id + '.png') });
      console.log('ok ' + id);
    } catch (e) {
      console.log('FAIL ' + id + ' ' + e.message.split('\n')[0]);
    }
  }
  await browser.close();
})();
