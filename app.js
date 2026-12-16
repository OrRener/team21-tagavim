const TIMEZONE = 'Asia/Jerusalem';

const HEBREW_MONTHS = [
  'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
  'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'
];

const HEBREW_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

let cachedData = null;

/**
 * Convert YYYY-MM-DD + HH:MM (in Asia/Jerusalem) into an exact UTC timestamp (ms).
 */
function parseIsraelDateTime(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '23:59').split(':').map(Number);

  const utcGuess = Date.UTC(y, m - 1, d, hh, mm, 0);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(new Date(utcGuess));

  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const tzHour = Number(map.hour) === 24 ? 0 : Number(map.hour);
  const tzAsUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    tzHour,
    Number(map.minute),
    0
  );

  const offsetMs = tzAsUtc - utcGuess;
  return utcGuess - offsetMs;
}

function getIsraelDateParts(ts) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short'
  }).formatToParts(new Date(ts));
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    weekday: dayMap[map.weekday]
  };
}

function formatTodayBadge(nowMs) {
  const p = getIsraelDateParts(nowMs);
  return `יום ${HEBREW_DAYS[p.weekday]}, ${p.day} ב${HEBREW_MONTHS[p.month - 1]}`;
}

function formatShortDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${d}.${m}`;
}

function formatDateDisplay(item) {
  if (item.dateLabel) {
    return item.dateLabel;
  }
  if (!item.date) {
    return 'תג"ב טרם נקבע';
  }
  const [y, m, d] = item.date.split('-').map(Number);
  const p = getIsraelDateParts(item.sortTs);
  const dayName = HEBREW_DAYS[p.weekday];
  const datePart = `יום ${dayName}, ${d}.${m}.${y}`;
  return item.time ? `${datePart} · ${item.time}` : datePart;
}

function getRelativeStatus(item, nowMs) {
  if (!item.date) {
    return { text: 'טרם נקבע', level: 'upcoming' };
  }
  if (item.expireTs <= nowMs) {
    return { text: 'עבר', level: 'past' };
  }

  // Weekly range item (happens sometime during the week, not on a specific day)
  if (item.endDate) {
    if (item.sortTs <= nowMs && nowMs <= item.expireTs) {
      return { text: 'השבוע', level: 'urgent' };
    }
    const nowParts = getIsraelDateParts(nowMs);
    const startParts = getIsraelDateParts(item.sortTs);
    const nowDayUtc = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day);
    const startDayUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
    const diffDays = Math.round((startDayUtc - nowDayUtc) / (1000 * 60 * 60 * 24));
    if (diffDays <= 3) {
      return { text: 'שבוע הבא', level: 'urgent' };
    }
    if (diffDays <= 7) {
      return { text: 'שבוע הבא', level: 'soon' };
    }
    return { text: item.weekNum ? `במהלך שבוע ${item.weekNum}` : `בעוד ${diffDays} ימים`, level: 'upcoming' };
  }

  const targetTs = item.expireTs;
  const diffMs = targetTs - nowMs;
  const diffHours = diffMs / (1000 * 60 * 60);
  const nowParts = getIsraelDateParts(nowMs);
  const itemParts = getIsraelDateParts(targetTs);

  const nowDayUtc = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day);
  const itemDayUtc = Date.UTC(itemParts.year, itemParts.month - 1, itemParts.day);
  const diffDays = Math.round((itemDayUtc - nowDayUtc) / (1000 * 60 * 60 * 24));

  if (diffHours <= 6) {
    const mins = Math.max(1, Math.round(diffMs / 60000));
    if (mins < 60) return { text: `בעוד ${mins} דק'`, level: 'urgent' };
    const hrs = Math.round(diffHours);
    return { text: `בעוד ${hrs} שע'`, level: 'urgent' };
  }
  if (diffDays <= 0) {
    return { text: item.time ? `היום ב-${item.time}` : 'היום', level: 'urgent' };
  }
  if (diffDays === 1) {
    return { text: item.time ? `מחר ב-${item.time}` : 'מחר', level: 'urgent' };
  }
  if (diffDays === 2) {
    return { text: 'בעוד יומיים', level: 'urgent' };
  }
  if (diffDays <= 3) {
    return { text: `בעוד ${diffDays} ימים`, level: 'urgent' };
  }
  if (diffDays <= 7) {
    return { text: `בעוד ${diffDays} ימים`, level: 'soon' };
  }
  return { text: `בעוד ${diffDays} ימים`, level: 'upcoming' };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSchedule(nowMs) {
  const container = document.getElementById('schedule-container');
  const weeks = cachedData.weeks || [];
  if (weeks.length === 0) {
    container.innerHTML = `<div class="empty-state">אין לו"ז שבועי מוגדר כרגע.</div>`;
    return;
  }

  container.innerHTML = weeks.map(w => {
    const startTs = parseIsraelDateTime(w.start, '00:00');
    const endTs = parseIsraelDateTime(w.end, '23:59');
    const isPast = endTs < nowMs;
    const isCurrent = startTs <= nowMs && nowMs <= endTs;
    const cls = `week-card${isPast ? ' is-past' : ''}${isCurrent ? ' is-current' : ''}`;

    let statusBadge = '';
    if (w.weekend === 'סוגרים') {
      statusBadge = `<span class="badge badge-close">סוגרים</span>`;
    } else if (w.weekend === 'יוצאים') {
      statusBadge = `<span class="badge badge-out">יוצאים</span>`;
    } else if (w.weekend) {
      statusBadge = `<span class="badge badge-upcoming">${escapeHtml(w.weekend)}</span>`;
    }

    const currentTag = isCurrent ? `<span class="badge badge-upcoming">השבוע</span>` : '';

    return `
      <article class="${cls}">
        <div class="week-top">
          <div class="week-title">שבוע ${w.week} · ${escapeHtml(w.title)}</div>
          <div style="display:flex;gap:6px;align-items:center;">
            ${currentTag}
            ${statusBadge}
          </div>
        </div>
        <div class="week-dates">${formatShortDate(w.start)} – ${formatShortDate(w.end)}</div>
        ${w.note ? `<div class="week-note">${escapeHtml(w.note)}</div>` : ''}
      </article>
    `;
  }).join('');
}

function render() {
  if (!cachedData) return;

  const nowMs = Date.now();
  const showPast = document.getElementById('show-past-toggle').checked;

  document.getElementById('today-badge').textContent = formatTodayBadge(nowMs);
  if (cachedData.team) {
    document.getElementById('site-title').textContent = `תג"בים · ${cachedData.team}`;
  }
  if (cachedData.subtitle) {
    document.getElementById('site-subtitle').textContent = cachedData.subtitle;
  }
  document.getElementById('demo-banner').classList.toggle('hidden', !cachedData.isDemo);

  // Enrich items
  const items = (cachedData.items || []).map((raw, idx) => {
    const hasDate = Boolean(raw.date);
    const sortTs = hasDate
      ? parseIsraelDateTime(raw.date, raw.endDate ? '00:00' : raw.time)
      : Number.MAX_SAFE_INTEGER;
    const expireTs = hasDate
      ? (raw.endDate
          ? parseIsraelDateTime(raw.endDate, '23:59')
          : parseIsraelDateTime(raw.date, raw.time))
      : Number.MAX_SAFE_INTEGER;
    const isPast = hasDate && expireTs <= nowMs;
    let monthKey = '9999-99';
    let monthLabel = 'טרם נקבע תג"ב';
    if (hasDate) {
      const [y, m] = raw.date.split('-').map(Number);
      monthKey = `${y}-${String(m).padStart(2, '0')}`;
      monthLabel = `${HEBREW_MONTHS[m - 1]} ${y}`;
    }
    const enriched = {
      ...raw,
      _idx: idx,
      sortTs,
      expireTs,
      isPast,
      monthKey,
      monthLabel
    };
    enriched.rel = getRelativeStatus(enriched, nowMs);
    return enriched;
  });

  const activeItems = items.filter(i => !i.isPast).sort((a, b) => a.sortTs - b.sortTs);
  const nextItem = activeItems.find(i => Boolean(i.date)) || activeItems[0] || null;

  // Update count
  const countEl = document.getElementById('active-count');
  if (items.length === 0) {
    countEl.textContent = 'אין תג"בים כרגע';
  } else if (activeItems.length === 0) {
    countEl.textContent = 'כל התג"בים הסתיימו';
  } else if (activeItems.length === 1) {
    countEl.textContent = 'תג"ב פתוח אחד';
  } else {
    countEl.textContent = `${activeItems.length} תג"בים פתוחים`;
  }

  // Render hero "Next Deadline"
  const nextSection = document.getElementById('next-section');
  const nextCard = document.getElementById('next-card');
  if (nextItem) {
    nextSection.classList.remove('hidden');
    nextCard.className = 'next-card' +
      (nextItem.rel.level === 'urgent' ? ' is-urgent' : nextItem.rel.level === 'soon' ? ' is-soon' : '');
    nextCard.innerHTML = `
      <div class="next-card-top">
        <div class="next-card-title">${escapeHtml(nextItem.title)}</div>
        <span class="badge badge-${nextItem.rel.level}">${escapeHtml(nextItem.rel.text)}</span>
      </div>
      <div class="next-card-meta">
        <span>${escapeHtml(formatDateDisplay(nextItem))}</span>
        ${nextItem.category ? `<span class="cat-pill">${escapeHtml(nextItem.category)}</span>` : ''}
      </div>
      ${nextItem.notes ? `<div class="next-card-notes">${escapeHtml(nextItem.notes)}</div>` : ''}
    `;
  } else {
    nextSection.classList.add('hidden');
  }

  // Group by month
  const monthMap = new Map();
  for (const item of items) {
    if (!showPast && item.isPast) continue;
    if (!monthMap.has(item.monthKey)) {
      monthMap.set(item.monthKey, {
        key: item.monthKey,
        label: item.monthLabel,
        active: [],
        past: []
      });
    }
    const group = monthMap.get(item.monthKey);
    if (item.isPast) {
      group.past.push(item);
    } else {
      group.active.push(item);
    }
  }

  // Sort items within each month: active (soonest first), then past (most recent first)
  const monthGroups = Array.from(monthMap.values()).map(g => {
    g.active.sort((a, b) => a.sortTs - b.sortTs);
    g.past.sort((a, b) => b.expireTs - a.expireTs);
    g.allPast = g.active.length === 0;
    return g;
  });

  // Order months: months with active items first (chronological), then fully-past months (most recent first)
  monthGroups.sort((a, b) => {
    if (a.allPast !== b.allPast) return a.allPast ? 1 : -1;
    if (!a.allPast) return a.key.localeCompare(b.key);
    return b.key.localeCompare(a.key);
  });

  const container = document.getElementById('months-container');
  if (monthGroups.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        אין תג"בים להצגה כרגע.
      </div>
    `;
  } else {
    container.innerHTML = monthGroups.map(group => {
      const ordered = [...group.active, ...group.past];
      const countLabel = group.active.length > 0
        ? `${group.active.length} פתוחים`
        : 'הסתיים';

      const cardsHtml = ordered.map(item => {
        const isNext = nextItem && item._idx === nextItem._idx;
        const levelCls = !item.isPast && item.rel.level === 'urgent'
          ? ' is-urgent'
          : !item.isPast && item.rel.level === 'soon'
            ? ' is-soon'
            : '';
        const cls = `task-card${item.isPast ? ' is-past' : ''}${isNext ? ' is-next' : ''}${levelCls}`;
        return `
          <article class="${cls}">
            <div class="task-top">
              <div class="task-title">${escapeHtml(item.title)}</div>
              <span class="badge badge-${item.rel.level}">${escapeHtml(item.rel.text)}</span>
            </div>
            <div class="task-meta">
              <span>${escapeHtml(formatDateDisplay(item))}</span>
              ${item.category ? `<span class="cat-pill">${escapeHtml(item.category)}</span>` : ''}
            </div>
            ${item.notes ? `<div class="task-notes">${escapeHtml(item.notes)}</div>` : ''}
          </article>
        `;
      }).join('');

      return `
        <div class="month-group${group.allPast ? ' is-all-past' : ''}">
          <div class="month-header">
            <h2 class="month-title">${escapeHtml(group.label)}</h2>
            <span class="month-count">${countLabel}</span>
          </div>
          <div class="month-list">
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join('');
  }

  // Guidelines
  const guidelinesBox = document.getElementById('guidelines-box');
  const guidelinesList = document.getElementById('guidelines-list');
  if (cachedData.guidelines && cachedData.guidelines.length > 0) {
    guidelinesBox.classList.remove('hidden');
    guidelinesList.innerHTML = cachedData.guidelines
      .map(g => `<li>${escapeHtml(g)}</li>`)
      .join('');
  } else {
    guidelinesBox.classList.add('hidden');
  }

  // Schedule tab
  renderSchedule(nowMs);
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => {
      const isActive = b.dataset.tab === target;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', String(isActive));
    });
    document.getElementById('tab-tagavim').classList.toggle('hidden', target !== 'tagavim');
    document.getElementById('tab-schedule').classList.toggle('hidden', target !== 'schedule');
  });
});

document.getElementById('show-past-toggle').addEventListener('change', render);

async function init() {
  try {
    const res = await fetch(`./data/tagavim.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    cachedData = await res.json();
    render();
  } catch (err) {
    document.getElementById('active-count').textContent = 'שגיאה בטעינת הנתונים';
    document.getElementById('months-container').innerHTML = `
      <div class="empty-state">לא הצלחתי לטעון את רשימת התג"בים. נסה לרענן את הדף.</div>
    `;
    console.error(err);
  }
}

init();
setInterval(render, 60 * 1000);
