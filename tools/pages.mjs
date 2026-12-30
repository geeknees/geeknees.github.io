// ABOUTME: Writes the English, Japanese, and Chinese pages and the sitemap from one template.
// ABOUTME: Run `node tools/pages.mjs` after changing any text here.
import { writeFileSync } from 'node:fs'

const SITE = 'https://geeknees.com'
const DIARY = 'https://nikki.geeknees.com'
const MANABI = 'https://manabi.geeknees.com/'
const COMMONS = 'https://experimental.geeknees.com/'
const WORK = [['Catal', 'CTO & PM', 'https://catal.jp/company/'], ['nendworks', 'Software & team development', 'https://nendworks.com/']]
const TITLES = ['Rubyist', 'Independent Researcher', 'Antidisciplinarian', 'Digital Pluralist', 'Seeker', 'Poet']
const PROFILES = [
  ['GitHub', 'https://github.com/geeknees', 'geeknees'],
  ['Twitter', 'https://twitter.com/_geeknees', '@_geeknees'],
  ['LinkedIn', 'https://www.linkedin.com/in/geeknees/', 'geeknees'],
  ['Zenn', 'https://zenn.dev/geeknees', 'geeknees']
]
const COUNT = '<span id="count">46</span>'

// Everything the scene needs, so the browser fetches it all at once instead of file by file.
const MODULES = ['main', 'world', 'camera', 'sky', 'models', 'life', 'shaders', 'worker']

const LANGUAGES = {
  en: { path: '/', name: 'English', lang: 'en', locale: 'en_US', diaryPath: '/en' },
  ja: { path: '/ja/', name: '日本語', lang: 'ja', locale: 'ja_JP', diaryPath: '' },
  zh: { path: '/zh/', name: '中文', lang: 'zh-CN', locale: 'zh_CN', diaryPath: '/zh' }
}

const TITLE = 'Masumi Kawasaki (geeknees) — A diary, textbooks, and experiments'

const TEXT = {
  en: {
    description: 'Masumi Kawasaki (geeknees) — Rubyist, independent researcher, poet. CTO &amp; PM at Catal. Software &amp; team development at nendworks. Records of trial and error. I write, then think again. The questions are outgrowing the answers.',
    menu: 'On this page', languages: 'Languages', nav: ['Diary', 'Textbooks', 'Research', 'About'],
    sound: 'Music', on: 'on', off: 'off',
    hero: 'A diary, textbooks, and records of experiments.',
    diary: 'Web Diary', diaryText: 'Engineering, products, learning, and everyday life.',
    diaryScene: `Each lantern on the trail is one of ${COUNT} posts written since 2015. The higher it hangs, the newer the post.`,
    all: 'All posts', feed: 'RSS',
    manabi: 'Manabi Commons', manabiText: 'Free textbooks for elementary, junior high, and high school students, written in Japanese.',
    manabiScene: 'The color of each field stands for a subject.', manabiLink: 'Open the textbooks',
    commonsText: 'A digital garden that looks at one question from three fields: education research, organization design, and creative work. It also keeps the points where the thinking changed. Written in Japanese.',
    commonsLink: 'See the current question',
    name: 'Masumi Kawasaki', alias: 'geeknees', privacy: 'Analytics and privacy'
  },
  ja: {
    description: '川崎 真素実（geeknees）— Rubyist, independent researcher, poet. CTO &amp; PM at Catal. Software &amp; team development at nendworks. 試行錯誤したことの記録。書いては考え直しています。答えより、問いのほうが増えていきます。',
    menu: 'ページ内', languages: '言語', nav: ['日記', '教科書', '実験', '自己紹介'],
    sound: '音楽', on: 'オン', off: 'オフ',
    hero: '日記と、教科書と、実験の記録を置いています。',
    diary: 'Web日記', diaryText: 'エンジニアリング、プロダクト、学び、日々のこと。',
    diaryScene: `山道の灯りは2015年から書いた${COUNT}本の記事で、上へ行くほど新しくなります。`,
    all: '記事の一覧', feed: 'RSS',
    manabi: 'まなびコモンズ', manabiText: '小中高生のための無料教科書です。',
    manabiScene: '畑の色が教科を表しています。', manabiLink: '教科書をひらく',
    commonsText: '教育研究、組織設計、創作。一つの問いを三つの分野から考えるデジタルガーデンです。実験の途中で考え直したことも残しています。',
    commonsLink: 'いま追っている問いを見る',
    name: '川崎 真素実', alias: 'Masumi Kawasaki / geeknees', privacy: 'アクセス解析について'
  },
  zh: {
    description: '川崎 真素実（geeknees）— Rubyist, independent researcher, poet. CTO &amp; PM at Catal. Software &amp; team development at nendworks. 记录反复尝试的过程。边写边重新思考，问题总比答案多。',
    menu: '页内导航', languages: '语言', nav: ['日记', '教科书', '实验', '关于'],
    sound: '音乐', on: '开', off: '关',
    hero: '这里有日记、教科书和实验记录。',
    diary: 'Web日记', diaryText: '工程、产品、学习与日常生活。',
    diaryScene: `山路上的每盏灯都是一篇文章，从 2015 年至今共 ${COUNT} 篇，越往上越新。`,
    all: '所有文章', feed: 'RSS',
    manabi: 'Manabi Commons', manabiText: '面向小学生、初中生和高中生的免费教科书，内容为日语。',
    manabiScene: '每种田地的颜色代表一个科目。', manabiLink: '打开教科书',
    commonsText: '从教育研究、组织设计和创作三个领域思考同一个问题的数字花园，也保留了实验途中重新思考的过程。内容为日语。',
    commonsLink: '查看正在追问的问题',
    name: '川崎 真素実', alias: 'Masumi Kawasaki / geeknees', privacy: '关于访问统计'
  }
}

const alternates = [...Object.values(LANGUAGES).map((l) => [l.lang, l.path]), ['x-default', '/']]
const switcher = (code, className) => `<ul class="${className}">
${Object.entries(LANGUAGES).map(([k, l]) => `<li><a href="${l.path}" lang="${l.lang}" hreflang="${l.lang}"${k === code ? ' aria-current="page"' : ''}>${l.name}</a></li>`).join('\n')}
</ul>`

// Tells search engines that this site and the profiles belong to the same person.
const person = (code) => ({
  '@context': 'https://schema.org', '@type': 'ProfilePage', url: SITE + LANGUAGES[code].path, inLanguage: LANGUAGES[code].lang,
  mainEntity: { '@type': 'Person', '@id': `${SITE}/#person`, name: TEXT[code].name, alternateName: ['geeknees', 'Masumi Kawasaki', '川崎 真素実'].filter((n) => n !== TEXT[code].name), url: `${SITE}/`, sameAs: PROFILES.map((p) => p[1]) }
})

function page(code) {
  const l = LANGUAGES[code], t = TEXT[code], diary = DIARY + l.diaryPath
  const ids = ['nikki', 'manabi', 'experimental', 'about']
  return `<!DOCTYPE html>
<html lang="${l.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${TITLE}</title>
<meta name="description" content="${t.description}">
<link rel="canonical" href="${SITE}${l.path}">
${alternates.map(([lang, path]) => `<link rel="alternate" hreflang="${lang}" href="${SITE}${path}">`).join('\n')}
<meta property="og:title" content="${TITLE}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${l.path}">
<meta property="og:locale" content="${l.locale}">
<meta property="og:image" content="${SITE}/assets/og-${code}.jpg">
<meta property="og:description" content="${t.description}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0b1020">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${['display-latin', 'text-latin', ...(code === 'en' ? [] : [`display-${code}`])].map((f) => `<link rel="preload" href="/assets/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="/style.css">
${MODULES.map((m) => `<link rel="modulepreload" href="/assets/${m}.js">`).join('\n')}
<link rel="preload" href="/assets/posts-${code}.json" as="fetch" crossorigin>
<link rel="preconnect" href="${DIARY}" crossorigin>
<script type="application/ld+json">${JSON.stringify(person(code))}</script>
<script type="module" src="/assets/main.js"></script>
<script type="module" src="/assets/sound.js"></script>
<script defer src="/assets/analytics.js"></script>
</head>
<body>
<div class="stage" aria-hidden="true"><canvas id="scene"></canvas></div>
<div id="labels"></div>

<header>
<a class="home" href="#top">geeknees</a>
<div class="tools">
<nav aria-label="${t.menu}">
${ids.map((id, i) => `<a href="#${id}">${t.nav[i]}</a>`).join('\n')}
</nav>
${switcher(code, 'languages')}
<button id="sound" type="button" aria-pressed="false" aria-label="${t.sound}" data-on="${t.on}" data-off="${t.off}" hidden><svg viewBox="0 0 22 16" width="22" height="16" aria-hidden="true"><path d="M1.5 5.5v5h3l4 3.5V2l-4 3.5z"/><path class="wave" d="M12 5.2a4 4 0 0 1 0 5.6M14.8 2.6a7.6 7.6 0 0 1 0 10.8"/><path class="mute" d="M13 5.5l5 5M18 5.5l-5 5"/></svg><span>${t.sound} <b>${t.off}</b></span></button>
</div>
</header>
<div class="day" aria-hidden="true"><i></i><span id="clock">05:24</span></div>

<main>
<section data-chapter id="top" class="hero on">
<div>
<h1>geeknees</h1>
<p>${t.hero}</p>
${switcher(code, 'languages')}
</div>
</section>

<section data-chapter id="nikki">
<div>
<h2><a href="${diary}/">${t.diary}</a></h2>
<p>${t.diaryText}<span class="scenic">${code === 'en' ? ' ' : ''}${t.diaryScene}</span></p>
<a id="post" href="${diary}/archive/"><time></time><b>${t.all}</b></a>
<ul>
<li><a href="${diary}/archive/">${t.all}</a></li>
<li><a href="${diary}/atom.xml">${t.feed}</a></li>
</ul>
</div>
</section>

<section data-chapter id="manabi">
<div>
<h2><a href="${MANABI}" hreflang="ja">${t.manabi}</a></h2>
<p>${t.manabiText}<span class="scenic">${code === 'en' ? ' ' : ''}${t.manabiScene}</span></p>
<ul>
<li><a href="${MANABI}" hreflang="ja">${t.manabiLink}</a></li>
</ul>
</div>
</section>

<section data-chapter id="experimental">
<div>
<h2><a href="${COMMONS}" lang="en" hreflang="ja">experimental commons</a></h2>
<p>${t.commonsText}</p>
<ul>
<li><a href="${COMMONS}" hreflang="ja">${t.commonsLink}</a></li>
</ul>
</div>
</section>

<section data-chapter id="about">
<div>
<h2${code === 'zh' ? ' lang="ja"' : ''}>${t.name}</h2>
<p class="alias" lang="en">${t.alias}</p>
<ul class="work" lang="en">
${WORK.map(([name, role, url]) => `<li><b>${url ? `<a href="${url}">${name}</a>` : name}</b> <span>${role.replace('&', '&amp;')}</span></li>`).join('\n')}
</ul>
<p class="titles" lang="en">${TITLES.map((x) => `<span>${x}</span>`).join(' / ')}</p>
<ul class="profiles">
${PROFILES.map(([site, url, id]) => `<li><a href="${url}" rel="me"><b>${site}</b><span>${id}</span></a></li>`).join('\n')}
</ul>
<p class="privacy"><a href="/privacy/">${t.privacy}</a></p>
</div>
</section>
</main>
</body>
</html>
`
}

const root = new URL('../', import.meta.url)
for (const [code, l] of Object.entries(LANGUAGES)) writeFileSync(new URL(`.${l.path}index.html`, root), page(code))
writeFileSync(new URL('sitemap.xml', root), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.values(LANGUAGES).map((l) => `  <url>
    <loc>${SITE}${l.path}</loc>
${alternates.map(([lang, path]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${SITE}${path}"/>`).join('\n')}
  </url>`).join('\n')}
</urlset>
`)
