// Run from the repository root with PW_CORE pointing to playwright-core.
const assert = require('node:assert/strict'),
  fs = require('node:fs')
const { chromium } = require(process.env.PW_CORE || 'playwright-core')
;(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
  try {
    const page = await b.newPage({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 0.55 })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    const dates = ['2026-03-01', '2026-11-12', '2026-12-11']
    const account = {
      name: 'Nord',
      initial: 5000,
      currency: 'USD',
      kind: 'demo',
      incomplete: [],
      changes: dates
        .map((date, i) => ({ date, result: [100, -50, 20][i], flow: 0 }))
        .concat({ date: '2026-11-15', result: null, flow: 1000 }),
      outcomes: dates.map((date, i) => ({
        date,
        net: [100, -50, 20][i],
        crv: [2, null, 4][i],
        outcome: i === 1 ? 'verlust' : 'gewinn',
      })),
    }
    let model = {
      today: '2026-12-21',
      year: 2026,
      accounts: [account, { ...account, name: 'Süd', currency: 'EUR' }],
      history: { scope: 'Test', timeline: dates.map((date, i) => ({ date, correct: [1, 1, 2][i] })) },
    }
    await page.route('**/*', (r) => {
      const path = new URL(r.request().url()).pathname
      if (path === '/desk-data/summary') return r.fulfill({ json: model })
      if (path.startsWith('/desk/') && fs.existsSync('public' + path))
        return r.fulfill({ path: 'public' + path })
      return r.abort()
    })
    await page.goto('http://127.0.0.1/desk/6.html')
    const f = page.frameLocator('#stage iframe'),
      get = (s) => f.locator(s),
      values = () => get('output').allTextContents()
    await get('#metrics strong').first().waitFor()
    assert.deepEqual(await values(), ['6.070,00 USD', '50,0 %', '-30,00 USD'])
    assert.deepEqual(await get('#metrics strong').allTextContents(), [
      '70,00 USD',
      '66,7 %',
      '2,40',
      '1 : 3,00',
      '-1,0 %',
    ])
    await get('#hit button').first().click()
    assert.deepEqual(await values(), ['6.070,00 USD', '100,0 %', '-30,00 USD'])
    await get('#pnla').fill('2026-12-01')
    assert.deepEqual(await values(), ['6.070,00 USD', '100,0 %', '20,00 USD'])
    await get('#pnlb').fill('2026-11-01')
    assert.equal(await get('#pnlvalue').innerText(), '–')
    await get('#pnl button').first().click()
    await get('#account').selectOption({ label: 'Süd' })
    assert.equal(await get('#capitalvalue').innerText(), '6.070,00 EUR')
    await get('#months button').last().click()
    assert.equal(await get('#metrics strong').first().innerText(), '20,00 EUR')
    const [download] = await Promise.all([page.waitForEvent('download'), get('#csv').click()])
    assert.match(fs.readFileSync(await download.path(), 'utf8'), /Ergebnis EUR\r?\n.*Süd.*20,00/)
    account.incomplete = ['2026-11-02']
    model.accounts = [account]
    await page.reload()
    await get('#capitalvalue').waitFor()
    assert.equal(await get('#capitalvalue').innerText(), '–')
    assert.equal(await get('#pnlvalue').innerText(), '–')
    model.accounts = []
    model.history.timeline = []
    await page.reload()
    await get('#capitalvalue').waitFor()
    assert.deepEqual(await values(), ['–', '–', '–'])
    const sample = Array.from({ length: 250 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
      result: Math.round(Math.sin(i * 37) * 45 + 3),
      flow: 0,
    }))
    model.accounts = [
      {
        ...account,
        incomplete: [],
        changes: sample,
        outcomes: sample.map((c) => ({
          date: c.date,
          net: c.result,
          crv: 2,
          outcome: c.result > 0 ? 'gewinn' : 'verlust',
        })),
      },
    ]
    model.history.timeline = sample.map((c, i) => ({ date: c.date, correct: Math.floor(i * 0.55) }))
    await page.reload()
    await get('#metrics strong').first().waitFor()
    await get('header img.shown').waitFor()
    await page.waitForTimeout(1200)
    if (process.env.DESK_SHOT) await page.screenshot({ path: process.env.DESK_SHOT + 'desktop.png' })
    await page.evaluate(() => changeDeskTheme('purple'))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(500)
    assert.equal(await get('body').evaluate((n) => n.scrollWidth), 390)
    if (process.env.DESK_SHOT) await page.screenshot({ path: process.env.DESK_SHOT + 'mobile.png' })
    assert.ok(
      await get('#capital canvas').evaluate((n) => Math.abs(n.width - n.clientWidth * devicePixelRatio) < 2),
    )
    assert.deepEqual(errors, [])
    console.log('Desk summary passed')
  } finally {
    await b.close()
  }
})()
