#!/usr/bin/env node
/* ============================================================
   週次AIニュースの検査/運用補助
   使い方:
     node tools/news-workflow.js
     node tools/news-workflow.js --issue 2026-07-06
     node tools/news-workflow.js --check-urls

   役割:
   - news/index.js の号一覧から対象号を読み込む
   - 記事・用語・前提章リンクの構造を検査する
   - 記事日付が号の週から大きく外れている場合は警告する
   - --check-urls 指定時だけ出典URLへ実アクセスする
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { ROOT, content } = require('./paths');
const CHECK_URLS = process.argv.includes('--check-urls');

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : '';
}
function runJs(file, sandbox) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
}
function loadDeck() {
  const sandbox = { window: { DECK: {} } };
  vm.createContext(sandbox);
  runJs(content('registry.js'), sandbox);
  runJs(content('news', 'index.js'), sandbox);
  return sandbox;
}
function loadIssue(sandbox, id) {
  const D = sandbox.window.DECK;
  const issue = (D.newsIssues || []).find(i => i.id === id) || (D.newsIssues || [])[0];
  if (!issue) return { issue: null, ep: null };
  runJs(path.join(ROOT, issue.src), sandbox);
  return { issue, ep: D.newsEpisode };
}
function daysBetween(a, b) {
  return Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
}
function collectSources(ep) {
  const out = [...(ep.sources || [])];
  (ep.articles || []).forEach(a => (a.sources || []).forEach(s => out.push(s)));
  return out;
}
async function urlOk(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ctl.signal });
    if (res.status === 405 || res.status === 403) {
      res = await fetch(url, { method: 'GET', redirect: 'follow', signal: ctl.signal });
    }
    return res.ok || (res.status >= 300 && res.status < 400);
  } finally {
    clearTimeout(timer);
  }
}

(async () => {
  const sandbox = loadDeck();
  const D = sandbox.window.DECK;
  const wanted = argValue('--issue') || D.latestNewsIssue;
  const { issue, ep } = loadIssue(sandbox, wanted);
  const reg = new Set((D.registry || []).map(r => r.id));
  const errors = [];
  const warnings = [];
  const note = (s) => warnings.push(s);
  const err = (s) => errors.push(s);

  if (!issue) err(`${path.relative(ROOT, content('news', 'index.js'))} に号がありません`);
  if (!ep) err(`${wanted} の newsEpisode が読み込めません`);
  if (!ep || errors.length) {
    console.error(errors.map(e => `❌ ${e}`).join('\n'));
    process.exit(1);
  }

  if (!ep.week) err('week がありません');
  if (!ep.title) err('title がありません');
  if (!ep.lead) err('lead がありません');
  if (!Array.isArray(ep.articles) || !ep.articles.length) err('articles がありません');
  if (!Array.isArray(ep.turns) || !ep.turns.length) err('turns がありません');

  const ids = new Set();
  (ep.articles || []).forEach((a, i) => {
    const tag = `articles[${i}]`;
    if (!a.id) err(`${tag}: id がありません`);
    if (a.id && ids.has(a.id)) err(`${tag}: id が重複しています (${a.id})`);
    if (a.id) ids.add(a.id);
    ['date', 'title', 'summary'].forEach(k => { if (!a[k]) err(`${tag}: ${k} がありません`); });
    if (!Array.isArray(a.relatedUnits) || !a.relatedUnits.length) err(`${tag}: relatedUnits がありません`);
    (a.relatedUnits || []).forEach(id => { if (!reg.has(id)) err(`${tag}: relatedUnits に存在しないIDがあります (${id})`); });
    (a.terms || []).forEach(t => {
      if (!t.label || !t.unitId) err(`${tag}: terms は label/unitId が必要です`);
      else if (!reg.has(t.unitId)) err(`${tag}: terms の unitId が存在しません (${t.unitId})`);
    });
    if (!Array.isArray(a.sections) || !a.sections.length) err(`${tag}: sections がありません`);
    (a.sections || []).forEach((s, j) => {
      if (!s.heading) err(`${tag}.sections[${j}]: heading がありません`);
      if (!Array.isArray(s.body) || !s.body.length) err(`${tag}.sections[${j}]: body がありません`);
    });
    if (ep.week && a.date) {
      const d = daysBetween(a.date, ep.week);
      if ((d < -35 || d > 7) && !a.weeklyReason) {
        note(`${a.title}: 記事日付 ${a.date} が号の週 ${ep.week} から離れています。週次ニュースとして採用理由を weeklyReason に記録してください`);
      }
    }
  });

  collectSources(ep).forEach((s, i) => {
    if (!s.label) err(`sources[${i}]: label がありません`);
    if (!/^https?:\/\/\S+$/.test(s.url || '')) err(`sources[${i}]: url が不正です (${s.url || ''})`);
  });

  if (CHECK_URLS && !errors.length) {
    for (const s of collectSources(ep)) {
      try {
        if (!(await urlOk(s.url))) err(`URL確認失敗: ${s.label} (${s.url})`);
      } catch (e) {
        err(`URL確認失敗: ${s.label} (${s.url}) — ${e.message}`);
      }
    }
  }

  console.log(`=== news-workflow: ${ep.week} ${ep.title}`);
  console.log(`articles: ${(ep.articles || []).length}, turns: ${(ep.turns || []).length}, sources: ${collectSources(ep).length}`);
  warnings.forEach(w => console.log(`⚠️  ${w}`));
  if (errors.length) {
    errors.forEach(e => console.error(`❌ ${e}`));
    process.exit(1);
  }
  console.log('OK');
})().catch(e => { console.error(`❌ ${e.message}`); process.exit(1); });
