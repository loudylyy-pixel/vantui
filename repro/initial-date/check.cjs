const { build } = require('esbuild')
const fs = require('node:fs')
const path = require('node:path')
const { strict: assert } = require('node:assert')
const { setTimeout: delay } = require('node:timers/promises')
const React = require('react')
const { act, create } = require('react-test-renderer')
const target = path.resolve(
  process.argv[2] || path.resolve(__dirname, '..', '..'),
  'packages/vantui/src'
)
let Picker
const stubs = {
  '@tarojs/components': "export const View='view'",
  '@tarojs/taro':
    "export const pxTransform=n=>n+'px',nextTick=fn=>queueMicrotask(fn)",
  '../icon/index': "export const Icon='icon'",
  '../loading/index': "export const Loading='loading'",
  '../popup': "export const Popup='popup'",
  '../common/utils':
    'export const range=(num,min,max)=>Math.min(Math.max(num,min),max)',
}
async function compile() {
  const file = path.join(__dirname, 'test-bundle-' + process.pid + '.cjs')
  await build({
    entryPoints: [path.join(target, 'datetime-picker/index.tsx')],
    outfile: file,
    format: 'cjs',
    platform: 'node',
    bundle: true,
    jsx: 'automatic',
    external: [
      'react',
      'react/jsx-runtime',
      'use-deep-compare-effect',
      'classnames',
    ],
    plugins: [
      {
        name: 'local',
        setup(build) {
          build.onResolve({ filter: /.*/ }, (args) =>
            Object.hasOwn(stubs, args.path)
              ? { namespace: 'shim', path: args.path }
              : undefined
          )
          build.onLoad({ filter: /.*/, namespace: 'shim' }, (args) => ({
            contents: stubs[args.path],
          }))
        },
      },
    ],
  })
  try {
    Picker = require(file).default
  } finally {
    fs.unlinkSync(file)
  }
}
const local = (d) =>
  [
    d.getFullYear(),
    d.getMonth() + 1,
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
  ].map((n) => String(n).padStart(2, '0'))
const fakeNow = new Date(2026, 1, 22, 16, 19)
function content(el) {
  return el
    .findAllByType('view')
    .find((n) => n.props.className?.split(' ').includes('van-picker-content'))
}
function btn(el, kind) {
  return el
    .findAllByType('view')
    .find((n) => n.props.className?.split(' ').includes('van-picker__' + kind))
}
const time = (n) =>
  act(async () => {
    await delay(n)
  })
const clock = Date.now
async function runCase(name, props, want, opts = {}) {
  const ref = React.createRef()
  let el,
    inputs = []
  const make = (p) =>
    React.createElement(Picker, {
      ref,
      mode: 'content',
      type: 'date',
      onInput: (e) => inputs.push(e.detail),
      ...p,
    })
  try {
    if (opts.frozen) Date.now = () => fakeNow.getTime()
    await act(() => {
      el = create(make(props))
    })
    Date.now = clock
    if (opts.change) {
      await time(opts.changedAt ?? 55)
      await act(() => el.update(make({ ...props, ...opts.change })))
    }
    await time(144)
    const before = content(el.root)?.children[0]
    const cols = ref.current.columns.length
    assert.equal(cols, want.length, 'columns must exist before opening')
    if (props.mode !== 'normal') {
      assert.deepEqual(inputs, [], 'content 不应在打开或预览前触发 onInput')
      await act(() => content(el.root).props.onClick())
      await time(228)
      assert.deepEqual(inputs, [], '滑轮初始化不应提前提交')
    }
    const raw = ref.current.pickerInstance.getValues()
    const frozen = raw.slice()
    console.log(
      name,
      'columns',
      cols,
      'text',
      before,
      'wheel',
      frozen.join('|') || '(empty)'
    )
    assert.deepEqual(frozen, want)
    if (opts.text != null) assert.equal(before, opts.text)
    if (opts.cancel) {
      await act(() =>
        btn(el.root, 'cancel').props.onClick({
          currentTarget: { dataset: { type: 'cancel' } },
        })
      )
      assert.deepEqual(inputs, [])
      assert.equal(content(el.root).children[0], before)
    }
    if (opts.confirm) {
      await act(() =>
        btn(el.root, 'confirm').props.onClick({
          currentTarget: { dataset: { type: 'confirm' } },
        })
      )
      assert.equal(inputs.length, 1)
      assert.equal(inputs[0].value, opts.confirm)
    }
    return true
  } catch (e) {
    console.log('FAIL', name, e.message.split('\n').slice(0, 12).join(' '))
    return false
  } finally {
    Date.now = clock
    if (el) await act(() => el.unmount())
    await time(10)
  }
}
const d = new Date(2024, 1, 29, 13, 47)
async function main() {
  await compile()
  const tests = [
    [
      'date-object',
      { value: d },
      ['2024', '02', '29'],
      { text: '2024-02-29', confirm: '2024-02-29' },
    ],
    [
      'datetime-object',
      { type: 'datetime', value: d },
      local(d),
      { text: '2024-02-29 13:47', cancel: true },
    ],
    [
      'stable-now',
      { value: fakeNow.getTime() },
      local(fakeNow).slice(0, 3),
      { frozen: true },
    ],
    [
      'number',
      { value: d.getTime() },
      ['2024', '02', '29'],
      { confirm: '2024-02-29' },
    ],
    [
      'unselected',
      {},
      [String(new Date().getFullYear() - 10), '01', '01'],
      { text: '请选择', cancel: true },
    ],
    ['string', { value: '2024-03-18 12:43:00' }, ['2024', '03', '18']],
    [
      'time',
      { type: 'time', value: '08:09' },
      ['08', '09'],
      { text: '08:09', confirm: '08:09' },
    ],
    ['year-month', { type: 'year-month', value: d }, ['2024', '02']],
    [
      'zero-epoch',
      { value: 0, minDate: new Date(1960, 0, 1).getTime() },
      local(new Date(0)).slice(0, 3),
    ],
    [
      'above-max',
      {
        value: new Date(2028, 9, 13),
        maxDate: new Date(2024, 6, 19).getTime(),
      },
      ['2024', '07', '19'],
    ],
    [
      'below-min',
      {
        value: new Date(2022, 7, 10).getTime(),
        minDate: new Date(2024, 6, 19).getTime(),
      },
      ['2024', '07', '19'],
    ],
    ['normal', { mode: 'normal', value: d }, ['2024', '02', '29']],
    [
      'max-end',
      {
        type: 'datetime',
        value: new Date(2028, 3, 12, 5, 12),
        maxDate: d.getTime(),
      },
      local(d),
      { confirm: '2024-02-29 13:47' },
    ],
    [
      'empty-string',
      { value: '' },
      [String(new Date().getFullYear() - 10), '01', '01'],
      { text: '请选择', cancel: true },
    ],
    [
      'null-after-date',
      { value: d },
      [String(new Date().getFullYear() - 10), '01', '01'],
      { text: '请选择', change: { value: null }, changedAt: 172, cancel: true },
    ],
    ['first-day', { value: new Date(2025, 0, 1) }, ['2025', '01', '01']],
    ['last-day', { value: new Date(2024, 11, 31) }, ['2024', '12', '31']],
    [
      'epoch-after-date',
      { value: d, minDate: new Date(1969, 10, 2).getTime() },
      local(new Date(0)).slice(0, 3),
      { changedAt: 172, change: { value: 0 } },
    ],
    [
      'changed',
      { value: d },
      ['2025', '11', '18'],
      { change: { value: new Date(2025, 10, 18) } },
    ],
  ]
  let failed = 0
  for (const row of tests) if (!(await runCase(...row))) failed++
  console.log('TOTAL', tests.length, 'FAIL', failed)
  process.exitCode = failed ? 1 : 0
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 2
})
