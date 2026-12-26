// Stable v1 indices. Append only. Keep in sync with lib/journal-psychology.ts.
const psychology = (() => {
  const $ = (s) => document.querySelector(s),
    F = [
      'Angst, sich zu irren',
      'Angst, Geld zu verlieren',
      'Angst, etwas zu verpassen',
      'Angst, Geld auf dem Tisch liegen zu lassen',
      'Keine dieser Ängste',
      'Kann ich nicht beurteilen',
    ],
    G = {
      Einstieg: [
        'Gezögert',
        'Voreilig gehandelt',
        'Zu früh eingestiegen',
        'Zu spät eingestiegen',
        'Gültiges Setup ausgelassen',
        'Ohne gültiges Setup gehandelt',
        'Der Bewegung hinterhergelaufen',
      ],
      'Risiko und Stopp': [
        'Risiko vorher nicht festgelegt',
        'Position zu groß gewählt',
        'Festgelegten Verlust nicht akzeptiert',
        'Verlust größer werden lassen',
        'Stopp zu nah an den Einstieg verschoben',
        'Stopp erweitert oder entfernt',
      ],
      Gewinnmitnahme: [
        'Gewinn zu früh mitgenommen',
        'Keine Gewinne mitgenommen',
        'Gewinntrade zum Verlusttrade werden lassen',
      ],
      'Weitere Fehler': [
        'Gegen die eigene Analyse gehandelt',
        'Verlust zurückholen wollen',
        'Zu viel gehandelt',
        'Tradingplan missachtet',
        'Sonstiger Handelsfehler',
      ],
    },
    E = ['Kein Handelsfehler', ...Object.values(G).flat()],
    S = [
      'Ungeduld',
      'Frustration',
      'Euphorie',
      'Selbstüberschätzung',
      'Rachebedürfnis',
      'Selbstzweifel',
      'Gier',
      'Erwartungsdruck',
      'Geduld',
      'Gelassenheit',
      'Objektivität',
      'Selbstvertrauen',
      'Disziplin',
      'Akzeptanz der Unsicherheit',
      'Risikoakzeptanz',
      'Konzentration',
    ]
  function btn(el, label, fn, on) {
    let b = document.createElement('button')
    b.textContent = label
    b.onclick = fn
    if (on !== undefined) b.setAttribute('aria-pressed', on)
    el.append(b)
    return b
  }
  const plot = $('#plot')
  let a = {},
    states = [],
    focusFear,
    step = 0,
    year,
    data,
    m
  function detail(title, rows) {
    $('#detailTitle').textContent = title
    const list = $('#detailList')
    list.replaceChildren()
    for (const r of rows) {
      const item = part(list, 'journalItem')
      part(item, 'kicker', r.d + '.' + r.m + '.' + year + ' · ' + r.type)
      if (r.tradeLabel) part(item, 'kicker', r.tradeLabel)
      part(item, '', r.t)
      for (const [k, v] of Object.entries(r.a)) part(item, '', F[k] + ' → ' + v.map((i) => E[i]).join(', '))
      part(item, '', r.s.map((i) => S[i]).join(' · '))
      if (r.tradeId)
        btn(item, 'Trade-Akte #' + r.tradeId, () => window.top.location.assign('/journal?tradeId=' + r.tradeId))
    }
    $('#journalDetails').showModal()
  }
  let selected = null
  function part(el, cls, txt = '') {
    let d = document.createElement('div')
    d.className = cls
    d.textContent = txt
    el.append(d)
    return d
  }
  function ranking(root, names, groups, all = false) {
    let list = part(root, 'rank')
    let pairs = names
      .map((name, i) => [name, groups[i]])
      .filter((x) => x[1].length)
      .sort((a, b) => b[1].length - a[1].length)
    if (!pairs.length) part(list, 'quiet', 'Keine Angaben im Zeitraum.')
    function show(limit) {
      list.replaceChildren()
      pairs.slice(0, limit).forEach(([name, rows], i) => {
        let b = btn(list, '', () => detail(name, rows))
        b.innerHTML =
          '<small>' +
          String(i + 1).padStart(2, '0') +
          '</small><span>' +
          name +
          '</span><i><em style="width:' +
          (100 * rows.length) / pairs[0][1].length +
          '%"></em></i><b>' +
          rows.length +
          '</b><span>›</span>'
      })
      if (pairs.length > 5 && !all)
        btn(list, limit === 5 ? 'Alle ' + pairs.length + ' anzeigen' : 'Weniger anzeigen', () =>
          show(limit === 5 ? pairs.length : 5),
        ).className = 'link'
    }
    show(all ? pairs.length : 5)
  }
  function heading(root, title, info) {
    let line = part(root, 'flex spread heading'),
      h = document.createElement('h2')
    h.textContent = title
    line.append(h)
    if (info) part(line, 'metric', info)
    return line
  }
  function draw() {
    plot.replaceChildren()
    $('#tabs').replaceChildren()
    if (!data.length) return
    const groups = F.map((_, i) => data.filter((r) => i in r.a)),
      max = Math.max(1, ...groups.slice(0, 4).map((g) => g.length))
    if (selected === null || !groups[selected]?.length)
      selected = groups.slice(0, 4).findIndex((g) => g.length === max)
    const sections = ['Ängste', 'Reaktionen', 'Handelsfehler', 'Zustände', 'Kalender'].map((name) => {
      let box = part(plot, 'chapter')
      btn($('#tabs'), name, () => box.scrollIntoView({ behavior: 'smooth' }))
      return box
    })
    let [intro, react, errors, mood, days] = sections
    let line = heading(intro, 'Die vier Handelsängste')
    btn(line, data.length + (data.length === 1 ? ' Eintrag ↗' : ' Einträge ↗'), () =>
      detail('Einträge', data),
    ).className = 'link metric'
    let chart = part(intro, 'towers')
    groups.slice(0, 4).forEach((rows, i) => {
      let b = btn(
        chart,
        '',
        () => {
          selected = i
          draw()
          document.querySelectorAll('.chapter')[1].scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        },
        selected === i,
      )
      b.disabled = !rows.length
      let tower = part(b, 'tower'),
        fill = part(tower, 'fill')
      fill.style.height = (rows.length * 100) / max + '%'
      part(fill, 'value', rows.length)
      part(b, 'caption', F[i])
      part(b, 'share', Math.round((rows.length * 100) / data.length) + ' %')
    })
    let note = part(intro, 'flex spread footline')
    part(note, '', 'Anteil an allen Einträgen · Mehrfachauswahl möglich')
    for (let i of [4, 5])
      if (groups[i].length)
        btn(note, F[i] + ' · ' + groups[i].length, () => detail(F[i], groups[i])).className = 'link'
    if (selected < 0) selected = groups[4].length ? 4 : 5
    let rows = groups[selected],
      clean = rows.filter((r) => r.a[selected].includes(0))
    let h = heading(react, 'Meine Reaktionen'),
      sel = document.createElement('select')
    sel.setAttribute('aria-label', 'Reaktionen nach Angst')
    groups.forEach((g, i) => {
      if (g.length) sel.add(new Option(F[i], i))
    })
    sel.value = selected
    sel.onchange = () => {
      selected = +sel.value
      draw()
    }
    h.append(sel)
    let duo = part(react, 'duo'),
      circle = btn(duo, '', () => detail('Ohne Handelsfehler · ' + F[selected], clean))
    circle.className = 'balance'
    circle.disabled = !clean.length
    circle.innerHTML =
      '<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="87" stroke="#203237"/><circle cx="100" cy="100" r="87" stroke="var(--a)" pathLength="100" stroke-dasharray="' +
      (clean.length * 100) / rows.length +
      ' 100" transform="rotate(-90 100 100)"/><text x="100" y="101">' +
      clean.length +
      ' von ' +
      rows.length +
      '</text><text x="100" y="125" style="font:12px Segoe UI,sans-serif">ohne Fehler</text></svg>'
    let matches = part(duo, 'dots')
    let reactions = E.slice(1)
      .map((label, i) => [label, rows.filter((r) => r.a[selected].includes(i + 1))])
      .filter((x) => x[1].length)
      .sort((a, b) => b[1].length - a[1].length)
    if (!reactions.length) part(matches, 'quiet', 'Kein Handelsfehler zugeordnet.')
    else part(matches, 'dotkey', 'Ein Punkt pro Eintrag · Mehrere Reaktionen möglich')
    for (let [label, subset] of reactions) {
      let b = btn(matches, '', () => detail(label, subset))
      b.className = 'dotrow'
      b.innerHTML =
        '<span>' +
        label +
        '</span><b>' +
        subset.length +
        '</b><div aria-hidden="true">' +
        '<i></i>'.repeat(subset.length) +
        '<i class="off"></i>'.repeat(rows.length - subset.length) +
        '</div>'
    }
    btn(
      matches,
      rows.length === 1 ? 'Eintrag ansehen ↗' : 'Alle ' + rows.length + ' Einträge ansehen ↗',
      () => detail(F[selected], rows),
    ).className = 'link'
    let n = data.filter((r) => Object.values(r.a).flat().some(Boolean)).length
    heading(errors, 'Häufigste Handelsfehler', n + ' von ' + data.length + ' mit Fehler')
    let grid = part(errors, 'matrix')
    let categories = Object.entries(G)
    let count = categories.map(([name, items]) =>
      data.filter((r) => items.some((item) => Object.values(r.a).flat().includes(E.indexOf(item)))),
    )
    categories.forEach(([name], i) => {
      let b = btn(grid, '', () => detail(name, count[i]))
      b.innerHTML = '<strong>' + count[i].length + '</strong>' + name
      b.disabled = !count[i].length
    })
    ranking(
      errors,
      E.slice(1),
      E.slice(1).map((_, i) =>
        data.filter((r) =>
          Object.values(r.a)
            .flat()
            .includes(i + 1),
        ),
      ),
    )
    heading(mood, 'Wie habe ich mich gefühlt?')
    feel(mood, data)
    heading(days, 'Handelsfehler im Kalender')
    calendar(part(days, ''), data, m)
  }
  function div(el, cls) {
    return part(el, cls)
  }
  let err = -1
  function calendar(plot, data, m) {
    let filter = div(plot, 'flex'),
      sel = document.createElement('select')
    sel.setAttribute('aria-label', 'Handelsfehler filtern')
    filter.append(sel)
    function matches(r, i) {
      let v = Object.values(r.a).flat()
      return i < 0 ? v.some(Boolean) : i ? v.includes(i) : v.every((x) => !x)
    }
    ;['Mindestens ein Fehler', ...E].forEach((name, j) => {
      let n = data.filter((r) => matches(r, j - 1)).length
      if (n || j === 0) sel.add(new Option(name + ' · ' + n, j - 1))
    })
    sel.value = err
    if (sel.selectedIndex < 0) sel.selectedIndex = 0
    err = +sel.value
    sel.onchange = () => {
      err = +sel.value
      plot.replaceChildren()
      calendar(plot, data, m)
    }
    let hits = data.filter((r) => matches(r, err))
    btn(filter, 'Einträge öffnen (' + hits.length + ')', () =>
      detail(sel.selectedOptions[0].text, hits),
    ).disabled = !hits.length
    filter.insertAdjacentHTML(
      'afterend',
      '<p>Große Zahl = passende Einträge · 0 = kein Treffer · Strich = keine Notiz</p>',
    )
    let grid = div(plot, m ? '' : 'months')
    for (let month of m ? [m] : [...new Set(data.map((r) => r.m))].sort((a, b) => a - b)) {
      let box = div(grid, '')
      if (!m)
        box.insertAdjacentHTML(
          'beforeend',
          '<h3>' + new Date(year, month - 1, 1).toLocaleString('de', { month: 'long' }) + '</h3>',
        )
      let cal = div(box, 'cal')
      for (let day of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) div(cal, '').textContent = day
      for (let d = 1; d <= new Date(year, month, 0).getDate(); d++) {
        let all = data.filter((r) => r.m === month && r.d === d),
          v = all.filter((r) => matches(r, err))
        let b = btn(cal, '', () => detail(d + '.' + month + '.' + year, v.length ? v : all))
        b.disabled = !all.length
        if (d === 1) b.style.gridColumnStart = ((new Date(year, month - 1, 1).getDay() + 6) % 7) + 1
        b.innerHTML = '<span>' + d + '</span><b>' + (all.length ? v.length : '–') + '</b>'
        if (v.length) {
          b.style.background = 'rgba(54,255,229,' + Math.min(1, 0.32 + v.length * 0.24) + ')'
          b.style.color = '#041614'
        }
      }
    }
  }
  function feel(plot, data) {
    const colors = ['#ff917d', '#36ffe5', '#bba2ff', '#62737a'],
      names = ['Nur belastend', 'Nur förderlich', 'Beides', 'Ohne Angabe']
    let groups = names.map((_, i) =>
      data.filter(
        (r) => (!r.s.length ? 3 : r.s.every((x) => x < 8) ? 0 : r.s.every((x) => x >= 8) ? 1 : 2) === i,
      ),
    )
    let wrap = div(plot, 'feel'),
      ring = div(wrap, 'stateRing'),
      legend = div(wrap, 'stateLegend'),
      pos = 0
    let svg =
      '<svg viewBox="0 0 240 240"><text x="120" y="121" text-anchor="middle" fill="white" font-size="46">' +
      data.length +
      '</text><text x="120" y="146" text-anchor="middle" fill="#adbec1" font-size="13">Einträge</text>'
    groups.forEach((rows, i) => {
      let pct = (rows.length * 100) / data.length
      if (pct)
        svg +=
          '<circle data-id="' +
          i +
          '" cx="120" cy="120" r="96" fill="none" stroke="' +
          colors[i] +
          '" stroke-width="31" pathLength="100" stroke-dasharray="' +
          Math.max(0.05, pct - 0.55) +
          ' 100" stroke-dashoffset="' +
          -pos +
          '" transform="rotate(-90 120 120)"/>'
      pos += pct
      let b = btn(legend, '', () => detail(names[i], rows))
      b.disabled = !rows.length
      b.innerHTML =
        '<i style="background:' +
        colors[i] +
        '"></i>' +
        names[i] +
        '<b>' +
        rows.length +
        '</b><small>' +
        Math.round(pct) +
        ' %</small>'
    })
    ring.innerHTML = svg + '</svg>'
    ring.querySelectorAll('circle').forEach((c) => (c.onclick = () => legend.children[c.dataset.id].click()))
    let tags = part(wrap, 'tags')
    part(tags, 'subtitle', 'Einzelne Zustände')
    S.map((s, i) => [s, data.filter((r) => r.s.includes(i)), i])
      .sort((a, b) => b[1].length - a[1].length)
      .forEach(([s, v, i]) => {
        if (v.length) {
          let b = btn(tags, s + ' · ' + v.length, () => detail(s, v))
          b.style.color = colors[+(i >= 8)]
        }
      })
  }
  function toggle(arr, i) {
    return arr.includes(i) ? arr.filter((x) => x !== i) : [...arr, i]
  }

  function edit() {
    const o = $('#options'),
      keys = Object.keys(a).map(Number)
    o.replaceChildren()
    $('#words').hidden = step !== 2
    $('#heading').textContent = [
      'Welche Angst hat dich begleitet?',
      'Wie hast du reagiert?',
      'Dein Rückblick',
    ][step]
    $('#forward').textContent = step === 0 && !keys.length ? 'Ohne Zuordnung weiter' : 'Weiter'
    function group(title) {
      let h = document.createElement('h3')
      h.textContent = title
      o.append(h)
      let el = document.createElement('div')
      el.className = 'flex group'
      o.append(el)
      return el
    }
    if (!step) {
      let g = group('Die vier primären Handelsängste')
      F.forEach((f, i) => {
        if (i === 4) g = group('Weitere Antworten')
        btn(
          g,
          f,
          () => {
            if (i in a) delete a[i]
            else {
              if (i >= 4 || 4 in a || 5 in a) a = {}
              a[i] = []
            }
            edit()
          },
          i in a,
        )
      })
    }
    if (step === 1) {
      if (!keys.includes(focusFear)) focusFear = keys[0]
      let g = group('Zuordnung')
      keys.forEach((i) =>
        btn(
          g,
          F[i] + (a[i].length ? ' ✓' : ''),
          () => {
            focusFear = i
            edit()
          },
          i === focusFear,
        ),
      )
      let arr = a[focusFear]
      function choice(el, i) {
        btn(
          el,
          E[i],
          () => {
            a[focusFear] = !i || arr.includes(0) ? (arr.includes(i) ? [] : [i]) : toggle(arr, i)
            edit()
          },
          arr.includes(i),
        )
      }
      choice(group('Bewertung'), 0)
      for (let [name, list] of Object.entries(G)) {
        let el = group(name)
        list.forEach((v) => choice(el, E.indexOf(v)))
      }
    }
    if (step === 2 && keys.length) {
      let g
      S.forEach((v, i) => {
        if (i % 8 === 0) g = group(i ? 'Förderlich' : 'Belastend')
        btn(
          g,
          v,
          () => {
            states = toggle(states, i)
            edit()
          },
          states.includes(i),
        )
      })
      if (keys.length) g = group('Deine Zuordnung')
      keys.forEach((k) =>
        btn(g, F[k] + ' → ' + a[k].map((i) => E[i]).join(', '), () => {
          step = 1
          focusFear = k
          edit()
          $('#fields').scrollTop = 0
          $('#editor').scrollTop = 0
        }),
      )
    }
  }
  function page(n) {
    step = n
    edit()
    $('#editor').scrollTop = 0
    $('#fields').scrollTop = 0
  }
  $('#options').addEventListener('click', () => $('#editor').dispatchEvent(new Event('input')))
  return {
    reset() {
      step = 0
      a = {}
      states = []
      focusFear = null
    },
    show() {
      page(step)
    },
    back() {
      if (!step) return false
      page(step === 2 && Object.keys(a).length ? 1 : 0)
      return true
    },
    advance() {
      const keys = Object.keys(a).map(Number)
      if (step === 2) return false
      if (!step) {
        if (!keys.length) states = []
        page(keys.length ? 1 : 2)
      } else {
        const missing = keys.find((k) => !a[k].length)
        if (missing !== undefined) {
          focusFear = missing
          page(1)
          $('#error').textContent = 'Bitte eine Reaktion oder „Kein Handelsfehler“ wählen.'
        } else page(2)
      }
      return true
    },
    value() {
      return Object.keys(a).length ? { a, s: states } : undefined
    },
    review() {
      return Object.keys(a).length
        ? [
            ...Object.entries(a).map(([k, v]) => F[k] + ' → ' + v.map((i) => E[i]).join(', ')),
            states.map((i) => S[i]).join(' · '),
          ]
            .filter(Boolean)
            .join('\n')
        : ''
    },
    errors:E, render(entries, y, month) {
      year = y
      m = month + 1
      data = entries
        .filter((e) => e.psychology)
        .map((e) => ({
          ...e.psychology,
          d: e.day,
          m: e.month + 1,
          t: e.summary || e.lesson,
          type: e.type,
          tradeId: e.tradeId, tradeLabel: e.tradeLabel,
        }))
      selected = null
      err = -1
      draw()
      if (!data.length) {
        part(
          plot,
          'quiet',
          'Keine Zuordnung in diesem Zeitraum. Die Grafiken kannst du unter „Beispieldaten“ ansehen.',
        )
      }
      $('#coverage').textContent = entries.length
        ? 'Mit Zuordnung · ' + data.length + ' von ' + entries.length
        : 'Keine Einträge im Zeitraum.'
    },
    samples(entries) {
      const samples = [
        [2, [3, 7], 0, 'Ich bin vor dem Schluss der Signalkerze eingestiegen.'],
        [
          1,
          [14],
          5,
          'Ich habe beim ersten Rücksetzer den Gewinn gesichert, obwohl das Ziel noch weit weg war.',
        ],
        [2, [3], 7, 'Ich habe die Bestätigung nicht abgewartet.'],
        [0, [10, 13], 3, 'Ich wollte an meiner Analyse festhalten und habe den Stopp versetzt.'],
        [2, [0], 8, 'Der Kurs lief ohne mich weiter. Ich habe auf den geplanten Rücklauf gewartet.'],
        [3, [15, 16], 6, 'Ich wollte die ganze Bewegung mitnehmen und habe den geplanten Ausstieg verpasst.'],
        [1, [5], 5, 'Das Signal war da. Ich habe die Order trotzdem ausgelassen.'],
        [2, [7], 0, 'Nach dem Ausbruch bin ich dem Kurs nachgelaufen.'],
        [4, [0], 12, 'Einstieg und Ausstieg nach Plan.'],
        [2, [6], 2, 'Ich war im Markt, bevor ich das Setup geprüft hatte.'],
        [0, [1], 5, 'Ich habe nach weiteren Bestätigungen gesucht.'],
        [2, [3], 0, 'Ich bin schon beim ersten Anlauf an die Marke eingestiegen.'],
        [1, [0], 14, 'Den vorher festgelegten Verlust habe ich akzeptiert.'],
        [3, [15], 6, 'Am Ziel habe ich auf einen weiteren Schub gehofft.'],
      ]

      entries.forEach((e, i) => {
        const [f, errors, s, text] = samples[i % samples.length]
        Object.assign(e, {
          day: 1 + ((i * 7) % 26),
          summary: text,
          psychology: { a: { [f]: errors }, s: i % 6 === 1 ? [s, 9] : [s] },
        })
      })
    },
  }
})()
