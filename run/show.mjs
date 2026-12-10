import {micromark, parse, preprocess, postprocess} from 'micromark'
import {stream} from 'micromark/stream'

function types(md) {
  const ev = postprocess(
    parse()
      .document()
      .write(preprocess()(md, undefined, true))
  )
  return ev.filter((e) => e[0] === 'enter').map((e) => e[1].type)
}

function streamHtml(md, chunks) {
  return new Promise((resolve, reject) => {
    const s = stream()
    let out = ''
    s.on('data', (c) => {
      out += c
    })
    s.on('end', () => resolve(out))
    s.on('error', reject)
    for (const chunk of chunks) {
      s.write(chunk)
    }
    s.end()
  })
}

// 每次写入一个码点。
const byteHtml = (md) => streamHtml(md, Array.from(md))

// 在 cut 位置把原文切成两段写入（切点测试）。
const cutHtml = (md, cut) => streamHtml(md, [md.slice(0, cut), md.slice(cut)])

/**
 * @typedef {Object} Case
 * @property {string} name
 * @property {string} md
 * @property {number | null} cut 切点（两段写入的切分下标），null 表示不测切点
 * @property {string} want 一次写满时期望的 HTML
 * @property {Record<string, number>} [typeCounts] 期望的 enter 记号出现次数
 */

/** @type {Array<Case>} */
const cases = [
  {
    name: '三颗星夹 bold：***bold***',
    md: '***bold***\n',
    cut: 2, // 第二颗星与第三颗星之间
    want: '<p><b>bold</b></p>\n',
    typeCounts: {strong: 1, emphasis: 0}
  },
  {
    name: '两颗星夹单字母 b：**b**',
    md: '**b**\n',
    cut: 1, // 两颗星中间
    want: '<p><b>b</b></p>\n',
    typeCounts: {strong: 1, emphasis: 0}
  },
  {
    name: '一颗星夹 b：*b*',
    md: '*b*\n',
    cut: 1, // 星号与字母 b 之间
    want: '<p><em>b</em></p>\n',
    typeCounts: {strong: 0, emphasis: 1}
  },
  {
    name: '两颗星夹 bold：**bold**',
    md: '**bold**\n',
    cut: 3, // bold 的 b 与 o 之间
    want: '<p><b>bold</b></p>\n',
    typeCounts: {strong: 1, emphasis: 0}
  },
  {
    name: '三颗星夹 word：***word***',
    md: '***word***\n',
    cut: 1, // word 行第一颗星与第二颗星之间
    want: '<p><b>word</b></p>\n',
    typeCounts: {strong: 1, emphasis: 0}
  },
  {
    name: '一颗星夹 word：*word*',
    md: '*word*\n',
    cut: 1, // 星号与 w 之间
    want: '<p><em>word</em></p>\n',
    typeCounts: {strong: 0, emphasis: 1}
  },
  {
    name: 'note 同段三行：**note** / ***note*** / *note*',
    md: '**note**\n***note***\n*note*\n',
    cut: null,
    want: '<p><b>note</b>\n<b>note</b>\n<em>note</em></p>\n',
    typeCounts: {strong: 2, emphasis: 1}
  }
]

/** @type {Array<string>} */
const failures = []

for (const c of cases) {
  const whole = micromark(c.md)
  const byte = await byteHtml(c.md)
  const cut = c.cut === null ? null : await cutHtml(c.md, c.cut)
  const ts = types(c.md)

  /** @type {Array<[string, boolean, string]>} */
  const checks = []
  checks.push([
    '一次写满 == 期望 HTML',
    whole === c.want,
    JSON.stringify(whole)
  ])
  checks.push(['码点流 == 一次写满', byte === whole, JSON.stringify(byte)])
  if (cut !== null) {
    checks.push([
      `切点 @${c.cut} 两段写入 == 一次写满`,
      cut === whole,
      JSON.stringify(cut)
    ])
  }

  if (c.typeCounts) {
    for (const [type, count] of Object.entries(c.typeCounts)) {
      const actual = ts.filter((t) => t === type).length
      checks.push([
        `记号 ${type} 出现 ${count} 次（实际 ${actual}）`,
        actual === count,
        ts.join(',')
      ])
    }
  }

  // 硬性标签纪律：任何产物里都不允许再出现 strong 标签名。
  for (const [label, html] of [
    ['一次写满', whole],
    ['码点流', byte],
    ...(cut === null ? [] : [['切点', cut]])
  ]) {
    checks.push([`${label} 不含 <strong>`, !html.includes('<strong'), html])
  }

  const ok = checks.every(([, pass]) => pass)
  console.log(`\n=== ${c.name} === ${ok ? '  PASS' : '  FAIL'}`)
  console.log('markdown', JSON.stringify(c.md))
  console.log('types  ', ts.join(','))
  console.log('whole  ', JSON.stringify(whole))
  console.log('byte   ', JSON.stringify(byte))
  if (cut !== null) {
    console.log('cut    ', JSON.stringify(cut), `(at ${c.cut})`)
  }
  for (const [label, pass, detail] of checks) {
    if (!pass) {
      console.log(`  ✗ ${label}\n    detail: ${detail}`)
      failures.push(`${c.name}: ${label}`)
    }
  }
  if (ok) {
    console.log('  ✓ 全部对上')
  }
}

console.log(`\n${cases.length - failures.length}/${cases.length} 组通过`)
if (failures.length) {
  console.log('失败项：')
  for (const f of failures) {
    console.log(`  - ${f}`)
  }
  process.exit(1)
}
console.log('ALL PASS')
