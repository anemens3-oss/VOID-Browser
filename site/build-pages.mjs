import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const pages = ['', 'features', 'interfaces', 'platforms', 'security', 'about', 'download'];
const names = {
  ru: ['Главная', 'Возможности', 'Интерфейсы', 'Платформы', 'Безопасность', 'О проекте', 'Скачать'],
  en: ['Home', 'Features', 'Interfaces', 'Platforms', 'Security', 'About', 'Download'],
};
for (const language of ['ru', 'en']) {
  for (const [index, page] of pages.entries()) {
    const segments = [...(language === 'en' ? ['en'] : []), ...(page ? [page] : [])];
    const directory = path.join(root, ...segments);
    const prefix = '../'.repeat(segments.length) || './';
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'index.html'), `<!doctype html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#101014"><meta name="description" content="${language === 'ru' ? 'VOID Browser — один браузер, одиннадцать интерфейсов. Узнайте о возможностях и статусе выпусков.' : 'VOID Browser — one browser, eleven interfaces. Explore features and release availability.'}">
<meta property="og:title" content="VOID Browser — ${names[language][index]}"><meta property="og:type" content="website"><meta property="og:image" content="${prefix}assets/void-logo-1.png">
<title>VOID Browser — ${names[language][index]}</title><link rel="icon" href="${prefix}assets/void-logo-1.png"><link rel="stylesheet" href="${prefix}styles.css"></head>
<body data-page="${page || 'home'}" data-lang="${language}" data-prefix="${prefix}"><div id="app"></div><script type="module" src="${prefix}app.js"></script></body></html>\n`);
  }
}

