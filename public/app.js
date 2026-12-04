const get = (id) => document.getElementById(id);
const service = get('service'),
  state = get('state'),
  result = get('result');
const number = new Intl.NumberFormat('en');
const dateLabel = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const formatDate = (value) => dateLabel.format(new Date(value + 'T00:00:00Z'));
const formatRange = (range) => range.map(formatDate).join(' to ');
function setComparisonDates(key, [from, to]) {
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  for (const [suffix, value] of [
    ['from', from],
    ['to', to],
  ]) {
    const label = get(key + '-' + suffix);
    const date = new Date(value + 'T00:00:00Z');
    const parts = Object.fromEntries(
      dateLabel.formatToParts(date).map(({ type, value }) => [type, value]),
    );
    const month = suffix === 'to' || !sameMonth ? ' ' + parts.month : '';
    const year = sameYear ? '' : ' ' + parts.year;
    label.dateTime = value;
    label.textContent = parts.weekday + ' ' + parts.day + month + year;
    label.setAttribute('title', formatDate(value));
  }
}
const fmt = (x) => number.format(x);
const pct = (x) => (x == null ? '—' : (x * 100).toFixed(2) + '%');
const pp = (x) => {
  if (x == null) return '—';
  if (x === 0) return '0.00 pp';
  const magnitude = Math.abs(x * 100);
  return (x > 0 ? '+' : '−') + (magnitude < 0.005 ? '<0.01' : magnitude.toFixed(2)) + ' pp';
};
const put = (id, value) => {
  get(id).textContent = value;
};
let request = 0;
let trendMode = 'month';
let trendData = null;
const trendOffsets = { month: 0, week: 0 };

function navigateTrend(direction) {
  if (!trendData) return;
  const step = trendMode === 'month' ? 30 : 7;
  const width = trendMode === 'month' ? 30 : 14;
  const offset = trendOffsets[trendMode] + direction * step;
  if (offset < 0 || offset + width > trendData.historyDays) return;
  trendOffsets[trendMode] = offset;
  showTrend(trendData.days, trendData.scope, trendData.historyDays);
}

function setTrendMode(mode) {
  trendMode = mode;
  for (const key of ['month', 'week'])
    get('trend-' + key + '-button').setAttribute('aria-pressed', String(key === mode));
  if (trendData) showTrend(trendData.days, trendData.scope, trendData.historyDays);
}

function showAttention(a, entries, ranges) {
  get('focus').closest('section').dataset.level = a ? 'attention' : 'quiet';
  put('priority', a ? 'Investigate first' : 'Triage summary');
  get('comparison').hidden = !a;
  if (a) {
    put('focus', a.name + ': error rate rose ' + pp(a.delta).slice(1));
    put('detail', 'Check recent changes or incidents for this service.');
    setComparisonDates('prior', ranges.prior);
    setComparisonDates('latest', ranges.latest);
    put('prior-rate', pct(a.prior.errorRate));
    put('latest-rate', pct(a.latest.errorRate));
    put('prior-errors', fmt(a.prior.errors) + ' errors');
    put('latest-errors', fmt(a.latest.errors) + ' errors');
  } else {
    const comparable = entries.filter((item) => item.delta != null).length;
    put('focus', comparable ? 'No error-rate increase' : 'Not enough data to compare');
    put(
      'detail',
      comparable
        ? 'None of the services with data in both windows had a higher error rate.'
        : 'A comparison needs traffic and data in both seven-day windows.',
    );
  }
}

function showTrend(days, scope, historyDays) {
  const figure = get('trend-title').closest('figure');
  figure.hidden = days.length === 0;
  if (!days.length) return;
  const month = trendMode === 'month';
  const width = month ? 30 : 14;
  const step = month ? 30 : 7;
  const offset = trendOffsets[trendMode];
  const end = days.length - offset;
  const visible = days.slice(Math.max(0, end - width), end);
  const prev = get('trend-prev-button'),
    next = get('trend-next-button');
  prev.disabled = offset + step + width > historyDays;
  next.disabled = offset === 0;
  const periodText = formatRange([visible[0].date, visible.at(-1).date]);
  put('trend-window', periodText + (prev.disabled && next.disabled ? ' · No other window' : ''));
  const earlier = visible.slice(0, -14);
  const groups = [
    ['earlier', 'Earlier', month ? earlier : []],
    ['prior', 'Prior 7 days', visible.slice(-14, -7)],
    ['latest', offset ? 'Later 7 days' : 'Latest 7 days', visible.slice(-7)],
  ];
  get('trend-earlier-group').hidden = !month || !earlier.length;
  get('trend-prior-group').hidden = !groups[1][2].length;
  get('trend-chart').dataset.view =
    month && earlier.length ? 'month' : !groups[1][2].length ? 'latest' : 'week';
  const peak = visible.reduce(
    (highest, d) =>
      d.errorRate != null && (!highest || d.errorRate > highest.errorRate) ? d : highest,
    null,
  );
  // Keep one vertical scale across date windows for the selected service.
  const maxRate = Math.max(
    0.005,
    Math.ceil(Math.max(0, ...days.map((d) => d.errorRate ?? 0)) * 200) / 200,
  );
  put('trend-max', pct(maxRate));
  put(
    'trend-caption',
    (scope || 'All services') +
      (peak
        ? ' · Highest day: ' + formatDate(peak.date) + ' (' + pct(peak.errorRate) + ')'
        : ' · No request data to chart.'),
  );
  get('trend-note').hidden = visible.every((d) => d.errorRate != null);
  const shortDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const short = (date) => shortDate.format(new Date(date + 'T00:00:00Z'));
  for (const [key, label, period] of groups) {
    const list = get('trend-' + key);
    list.replaceChildren();
    list.style.setProperty('--day-count', String(period.length || 1));
    for (const d of period) {
      const item = document.createElement('li');
      const date = new Date(d.date + 'T00:00:00Z');
      const parts = Object.fromEntries(
        dateLabel.formatToParts(date).map(({ type, value }) => [type, value]),
      );
      const value = d.errorRate == null ? 'No data' : pct(d.errorRate);
      item.tabIndex = 0;
      item.addEventListener('click', () => item.focus());
      const description = document.createElement('span');
      description.className = 'sr';
      description.textContent = formatDate(d.date) + ': ' + value;

      const plot = document.createElement('span');
      plot.className = 'trend-plot';
      plot.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('span');
      bar.className = 'trend-bar';
      if (d.errorRate == null) item.dataset.missing = '';
      else bar.style.setProperty('--height', (d.errorRate / maxRate) * 100 + '%');
      const tooltip = document.createElement('span');
      tooltip.className = 'trend-tooltip';
      tooltip.textContent = value;
      plot.append(bar, tooltip);

      const tick = document.createElement('time');
      tick.className = 'trend-day';
      tick.dateTime = d.date;
      tick.setAttribute('aria-hidden', 'true');
      const weekday = document.createElement('span');
      weekday.textContent = parts.weekday;
      const day = document.createElement('strong');
      day.textContent = parts.day;
      tick.append(weekday, day);
      item.append(description, plot, tick);
      list.append(item);
    }
    put(
      'trend-' + key + '-label',
      period.length
        ? label + ' · ' + short(period[0].date) + ' to ' + short(period.at(-1).date)
        : '',
    );
  }
}

function showRows(entries, attention) {
  const tbody = get('rows');
  tbody.replaceChildren();
  for (const item of entries) {
    const tr = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = item.name;
    if (attention?.name === item.name) {
      tr.dataset.focus = '';
      const flag = document.createElement('span');
      flag.className = 'row-flag';
      flag.textContent = 'Investigate';
      name.append(flag);
    }
    tr.append(name);
    for (const value of [
      item.latest.days ? fmt(item.latest.requests) : '—',
      item.latest.days ? fmt(item.latest.errors) : '—',
      pct(item.latest.errorRate),
    ]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      tr.append(cell);
    }
    const cell = document.createElement('td');
    if (item.delta == null) {
      cell.textContent = '—';
      cell.setAttribute('aria-label', 'No comparable data');
    } else {
      const chip = document.createElement('span');
      chip.className = 'change' + (item.delta > 0 ? ' rise' : item.delta < 0 ? ' fall' : '');
      chip.textContent = pp(item.delta);
      cell.append(chip);
    }
    tr.append(cell);
    tbody.append(tr);
  }
  put('service-count', entries.length + (entries.length === 1 ? ' service' : ' services'));
}

function showDataNotes(q) {
  const list = get('quality');
  list.replaceChildren();
  const add = (tone, heading, decision, reason) => {
    const point = document.createElement('li');
    point.dataset.tone = tone;
    const label = document.createElement('strong');
    label.textContent = heading;
    point.append(label);
    for (const [key, copy] of [
      ['What we did', decision],
      ['Why', reason],
    ]) {
      const detail = document.createElement('span');
      const lead = document.createElement('b');
      lead.textContent = key + ': ';
      detail.append(lead, document.createTextNode(copy));
      point.append(detail);
    }
    list.append(point);
  };
  const label = (n, singular, plural) => fmt(n) + ' ' + (n === 1 ? singular : plural);

  if (q.duplicates)
    add(
      'counted',
      label(q.duplicates, 'exact duplicate', 'exact duplicates'),
      'We counted the original entry once and ignored any identical copies.',
      'Counting it twice would add requests and errors that never happened.',
    );
  if (q.labelFlags)
    add(
      'skipped',
      label(q.labelFlags, 'unclear service name', 'unclear service names'),
      'We left the affected entries out rather than assuming which service they belonged to.',
      'Guessing could assign requests and errors to the wrong service.',
    );
  if (q.invalidRows)
    add(
      'skipped',
      label(q.invalidRows, 'entry with invalid details', 'entries with invalid details'),
      'We left out entries with missing details or impossible counts, such as more errors than requests.',
      'Including them could make a service look healthier or worse than it was.',
    );
  if (q.conflictingKeys)
    add(
      'skipped',
      label(q.conflictingKeys, 'set of conflicting entries', 'sets of conflicting entries'),
      'When entries for the same service, region and day disagreed, we left them all out.',
      'We could not tell which entry was right, so we did not guess.',
    );
  if (q.missingLatency)
    add(
      'kept',
      label(
        q.missingLatency,
        'missing or invalid response time',
        'missing or invalid response times',
      ),
      'We kept the request and error counts and treated the response time as unknown.',
      'We can still count how many requests failed. Unknown does not mean the service replied instantly.',
    );
  if (q.costFlags)
    add(
      'kept',
      label(q.costFlags, 'missing or invalid cost', 'missing or invalid costs'),
      'We kept the request and error counts. We did not use the missing or invalid cost.',
      'Cost is not needed to tell what share of requests failed.',
    );
  if (!list.children.length)
    add(
      'counted',
      '0 data issues found',
      'We kept every entry.',
      'None of the checks found anything to exclude or treat as unknown.',
    );
  get('data-notes').hidden = false;
}

async function render() {
  // Ignore stale responses if a previous service request finishes late.
  const current = ++request;
  trendData = null;
  state.hidden = false;
  state.textContent = 'Loading usage data…';
  result.hidden = true;
  try {
    const resp = await fetch(
      '/api/usage' + (service.value ? '?' + new URLSearchParams({ service: service.value }) : ''),
    );
    const data = await resp.json();
    if (current !== request) return;
    if (!resp.ok) throw new Error(data.error || 'Unable to load usage.');
    if (service.options.length === 1) {
      for (const name of data.services) service.add(new Option(name, name));
    }
    put('source', data.source);
    get('source').hidden = false;
    showDataNotes(data.quality);
    if (data.ranges) {
      put('range', formatRange(data.ranges.latest));
      put('prior', 'Compared with ' + formatRange(data.ranges.prior));
    }
    if (!data.ranges) {
      state.textContent = 'No usable usage data for this selection.';
      return;
    }
    showAttention(data.attention, data.table, data.ranges);
    put('rate', pct(data.summary.errorRate));
    const hasRecentData = data.summary.days > 0;
    put(
      'requests',
      hasRecentData ? fmt(data.summary.requests) + ' requests' : 'No data in the latest 7 days',
    );
    put('errors', hasRecentData ? fmt(data.summary.errors) : '—');
    put('delta', pp(data.attention?.delta));
    const days = data.dailyHistory ?? data.daily ?? [];
    trendData = { days, scope: service.value, historyDays: data.historyDays ?? days.length };
    showTrend(trendData.days, trendData.scope, trendData.historyDays);
    showRows(data.table, data.attention);

    state.hidden = true;
    result.hidden = false;
  } catch (e) {
    if (current === request) {
      state.textContent = e.message || 'Unable to load usage.';
      get('data-notes').hidden = true;
    }
  }
}

get('trend-month-button').addEventListener('click', () => setTrendMode('month'));
get('trend-week-button').addEventListener('click', () => setTrendMode('week'));
get('trend-prev-button').addEventListener('click', () => navigateTrend(1));
get('trend-next-button').addEventListener('click', () => navigateTrend(-1));
service.addEventListener('change', render);
render();
