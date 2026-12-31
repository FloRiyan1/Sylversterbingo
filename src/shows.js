'use strict';

const CACHE_TTL_MS = 3 * 60 * 1000;
const REFRESH_COOLDOWN_MS = 25 * 1000;

const GLOBAL_SHOWS_CATALOG = [
  {
    id: 'sydney',
    city: 'Sydney',
    country: 'Australien',
    flag: '🇦🇺',
    venue: 'Sydney Harbour Bridge & Opera House',
    region: 'Asien & Ozeanien',
    utcOffsetHours: 11,
    scaleScore: 100,
    scaleTier: 'Gigantisch',
    scaleInfo: '~1 Mio. vor Ort · ~9 t Pyrotechnik',
    keywords: ['sydney', 'australia', 'harbour bridge', 'opera house'],
    fallbackQuery: 'Sydney New Year fireworks live'
  },
  {
    id: 'dubai',
    city: 'Dubai',
    country: 'VAE',
    flag: '🇦🇪',
    venue: 'Burj Khalifa & Downtown Dubai',
    region: 'Naher Osten',
    utcOffsetHours: 4,
    scaleScore: 99,
    scaleTier: 'Gigantisch',
    scaleInfo: 'Weltrekord-Laser-, LED- & Feuerwerksshow',
    keywords: ['dubai', 'burj khalifa', 'uae', 'emaar'],
    fallbackQuery: 'Dubai Burj Khalifa New Year fireworks live'
  },
  {
    id: 'rio',
    city: 'Rio de Janeiro',
    country: 'Brasilien',
    flag: '🇧🇷',
    venue: 'Copacabana Beach',
    region: 'Amerika',
    utcOffsetHours: -3,
    scaleScore: 96,
    scaleTier: 'Gigantisch',
    scaleInfo: '~2 Mio. am Strand · 10 Feuerwerks-Floße',
    keywords: ['rio', 'copacabana', 'brazil', 'brasil'],
    fallbackQuery: 'Rio de Janeiro Copacabana New Year fireworks live'
  },
  {
    id: 'newyork',
    city: 'New York',
    country: 'USA',
    flag: '🇺🇸',
    venue: 'Times Square Ball Drop',
    region: 'Amerika',
    utcOffsetHours: -5,
    scaleScore: 95,
    scaleTier: 'Gigantisch',
    scaleInfo: '~1 Mio. vor Ort · legendärer Ball Drop',
    keywords: ['new york', 'times square', 'ball drop', 'nyc'],
    fallbackQuery: 'Times Square New Year Eve Ball Drop live'
  },
  {
    id: 'london',
    city: 'London',
    country: 'Großbritannien',
    flag: '🇬🇧',
    venue: 'London Eye & Themse',
    region: 'Europa',
    utcOffsetHours: 0,
    scaleScore: 94,
    scaleTier: 'Sehr groß',
    scaleInfo: '12.000+ Feuerwerkskörper · Drohnen & Musik',
    keywords: ['london', 'big ben', 'london eye', 'uk new year', 'bbc new year'],
    fallbackQuery: 'London New Year fireworks live BBC'
  },
  {
    id: 'berlin',
    city: 'Berlin',
    country: 'Deutschland',
    flag: '🇩🇪',
    venue: 'Brandenburger Tor',
    region: 'Europa',
    utcOffsetHours: 1,
    scaleScore: 90,
    scaleTier: 'Sehr groß',
    scaleInfo: 'Deutschlands größte Silvesterparty & Show',
    keywords: ['berlin', 'brandenburger tor', 'brandenburg gate', 'silvester deutschland', 'zdf silvester'],
    fallbackQuery: 'Berlin Brandenburger Tor Silvester Feuerwerk live'
  },
  {
    id: 'paris',
    city: 'Paris',
    country: 'Frankreich',
    flag: '🇫🇷',
    venue: 'Champs-Élysées & Arc de Triomphe',
    region: 'Europa',
    utcOffsetHours: 1,
    scaleScore: 89,
    scaleTier: 'Sehr groß',
    scaleInfo: '~1 Mio. Besucher · Video-Mapping & Feuerwerk',
    keywords: ['paris', 'champs', 'arc de triomphe', 'eiffel', 'france new year'],
    fallbackQuery: 'Paris Arc de Triomphe New Year fireworks live'
  },
  {
    id: 'taipei',
    city: 'Taipei',
    country: 'Taiwan',
    flag: '🇹🇼',
    venue: 'Taipei 101',
    region: 'Asien & Ozeanien',
    utcOffsetHours: 8,
    scaleScore: 88,
    scaleTier: 'Sehr groß',
    scaleInfo: '508 m Wolkenkratzer · 16.000+ Effekte',
    keywords: ['taipei', 'taiwan', 'taipei 101'],
    fallbackQuery: 'Taipei 101 New Year fireworks live'
  },
  {
    id: 'hongkong',
    city: 'Hongkong',
    country: 'China',
    flag: '🇭🇰',
    venue: 'Victoria Harbour',
    region: 'Asien & Ozeanien',
    utcOffsetHours: 8,
    scaleScore: 87,
    scaleTier: 'Sehr groß',
    scaleInfo: '12-Minuten-Pyromusical über der Skyline',
    keywords: ['hong kong', 'victoria harbour'],
    fallbackQuery: 'Hong Kong Victoria Harbour New Year fireworks live'
  },
  {
    id: 'singapore',
    city: 'Singapur',
    country: 'Singapur',
    flag: '🇸🇬',
    venue: 'Marina Bay',
    region: 'Asien & Ozeanien',
    utcOffsetHours: 8,
    scaleScore: 85,
    scaleTier: 'Groß',
    scaleInfo: 'Skyline-Feuerwerk & Drohnenshow über der Bucht',
    keywords: ['singapore', 'marina bay'],
    fallbackQuery: 'Singapore Marina Bay New Year fireworks live'
  },
  {
    id: 'tokyo',
    city: 'Tokio',
    country: 'Japan',
    flag: '🇯🇵',
    venue: 'Shibuya Crossing & Tokyo Tower',
    region: 'Asien & Ozeanien',
    utcOffsetHours: 9,
    scaleScore: 84,
    scaleTier: 'Groß',
    scaleInfo: 'Kult-Countdown, Tempel-Glocken & Lichtshows',
    keywords: ['tokyo', 'tokio', 'japan', 'shibuya'],
    fallbackQuery: 'Tokyo Japan New Year celebration live'
  },
  {
    id: 'auckland',
    city: 'Auckland',
    country: 'Neuseeland',
    flag: '🇳🇿',
    venue: 'Sky Tower',
    region: 'Asien & Ozeanien',
    utcOffsetHours: 13,
    scaleScore: 82,
    scaleTier: 'Groß',
    scaleInfo: 'Erste große Metropole im neuen Jahr · 328 m Turm',
    keywords: ['auckland', 'new zealand', 'sky tower', 'neuseeland'],
    fallbackQuery: 'Auckland Sky Tower New Year fireworks live'
  },
  {
    id: 'global',
    city: 'Weltweit (Multi-Cam)',
    country: 'Alle Zeitzonen',
    flag: '🌍',
    venue: 'Globale Silvester-Konferenz & Live-Cams',
    region: 'Weltweit',
    utcOffsetHours: null,
    scaleScore: 98,
    scaleTier: 'Welt-Konferenz',
    scaleInfo: 'Alle großen Städte nacheinander im Live-Mix',
    keywords: ['around the world', 'worldwide', 'global', 'from sydney to new york', 'new year'],
    fallbackQuery: 'New Year fireworks around the world live'
  }
];

function parseCountText(text) {
  if (!text || typeof text !== 'string') return 0;
  const cleaned = text.trim().toLowerCase();
  // Match compact notation like "1.2M", "450K", "1,4 mio", "25 tsd"
  const compact = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(k|m|b|mio\.?|mrd\.?|tsd\.?)\b/i);
  if (compact) {
    const num = Number(compact[1].replace(',', '.'));
    if (!Number.isFinite(num)) return 0;
    const unit = compact[2].toLowerCase();
    if (unit === 'k' || unit.startsWith('tsd')) return Math.round(num * 1000);
    if (unit === 'm' || unit.startsWith('mio')) return Math.round(num * 1000000);
    if (unit === 'b' || unit.startsWith('mrd')) return Math.round(num * 1000000000);
  }
  // Match full integer with separators like "8,991 watching" or "12.345 Aufrufe"
  const digitsMatch = cleaned.match(/(\d[\d.,]*)/);
  if (!digitsMatch) return 0;
  const rawDigits = digitsMatch[1].replace(/[.,]/g, '');
  const parsed = Number(rawDigits);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatGermanViews(count, isLive) {
  if (!count || count <= 0) {
    return isLive ? 'Gerade LIVE' : 'Video verfügbar';
  }
  let formatted;
  if (count >= 1000000) {
    formatted = `${(count / 1000000).toFixed(1).replace('.', ',')} Mio.`;
  } else if (count >= 10000) {
    formatted = `${Math.round(count / 1000)} Tsd.`;
  } else {
    formatted = count.toLocaleString('de-DE');
  }
  return isLive ? `${formatted} Zuschauer live` : `${formatted} Aufrufe`;
}

function extractVideosFromYoutubeHtml(html) {
  const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!match) return [];

  let data;
  try {
    data = JSON.parse(match[1]);
  } catch {
    return [];
  }

  const sections =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const videos = [];

  for (const sec of sections) {
    const items = sec?.itemSectionRenderer?.contents || [];
    for (const item of items) {
      const v = item && item.videoRenderer;
      if (!v || !v.videoId) continue;

      const title = (v.title?.runs || []).map((r) => r.text).join('') || v.title?.simpleText || '';
      const channel = (v.ownerText?.runs || []).map((r) => r.text).join('') || '';
      const rawViewText =
        (v.viewCountText?.runs || []).map((r) => r.text).join('') ||
        v.viewCountText?.simpleText ||
        (v.shortViewCountText?.runs || []).map((r) => r.text).join('') ||
        v.shortViewCountText?.simpleText ||
        '';
      const durationText = v.lengthText?.simpleText || '';

      const badgesStr = JSON.stringify(v.badges || []) + JSON.stringify(v.thumbnailOverlays || []);
      const isLive =
        /\bwatching\b|\bzuschauer\b/i.test(rawViewText) ||
        /"style":"LIVE"|"label":"LIVE"|"iconType":"LIVE"/i.test(badgesStr);

      const viewsCount = parseCountText(rawViewText);

      videos.push({
        videoId: v.videoId,
        title,
        channel,
        isLive,
        viewsCount,
        viewsLabel: formatGermanViews(viewsCount, isLive),
        duration: isLive ? 'LIVE' : durationText,
        thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        watchUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${v.videoId}?autoplay=1&rel=0`
      });
    }
  }

  return videos;
}

async function fetchYoutubeSearch(query, { liveOnly = false, fetchImpl = fetch } = {}) {
  const sp = liveOnly ? '&sp=EgJAAQ%253D%253D' : '';
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${sp}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9,de;q=0.8'
      }
    });
    if (!res.ok) return [];
    const html = await res.text();
    return extractVideosFromYoutubeHtml(html);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

const STREAM_LOCATION_PATTERNS = [
  { label: 'Sydney Harbour', flag: '🇦🇺', patterns: ['sydney harbour', 'harbour bridge', 'opera house'] },
  { label: 'Sydney', flag: '🇦🇺', patterns: ['sydney'] },
  { label: 'Auckland', flag: '🇳🇿', patterns: ['auckland', 'sky tower'] },
  { label: 'Neuseeland', flag: '🇳🇿', patterns: ['new zealand', 'neuseeland'] },
  { label: 'Australien', flag: '🇦🇺', patterns: ['australia', 'australien'] },
  { label: 'Burj Khalifa, Dubai', flag: '🇦🇪', patterns: ['burj khalifa'] },
  { label: 'Dubai', flag: '🇦🇪', patterns: ['dubai', 'emaar', 'uae'] },
  { label: 'Times Square, New York', flag: '🇺🇸', patterns: ['times square', 'ball drop'] },
  { label: 'New York', flag: '🇺🇸', patterns: ['new york', 'nyc'] },
  { label: 'Las Vegas', flag: '🇺🇸', patterns: ['las vegas'] },
  { label: 'Rio (Copacabana)', flag: '🇧🇷', patterns: ['copacabana', 'rio de janeiro', 'rio '] },
  { label: 'Brasilien', flag: '🇧🇷', patterns: ['brazil', 'brasil'] },
  { label: 'London Eye', flag: '🇬🇧', patterns: ['london eye', 'big ben'] },
  { label: 'London', flag: '🇬🇧', patterns: ['london'] },
  { label: 'Edinburgh', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', patterns: ['edinburgh', 'hogmanay'] },
  { label: 'Berlin (Brandenburger Tor)', flag: '🇩🇪', patterns: ['brandenburger tor', 'brandenburg gate'] },
  { label: 'Berlin', flag: '🇩🇪', patterns: ['berlin'] },
  { label: 'Deutschland', flag: '🇩🇪', patterns: ['deutschland', 'germany'] },
  { label: 'Paris (Arc de Triomphe)', flag: '🇫🇷', patterns: ['arc de triomphe', 'champs'] },
  { label: 'Paris', flag: '🇫🇷', patterns: ['paris', 'eiffel'] },
  { label: 'Wien', flag: '🇦🇹', patterns: ['vienna', 'wien'] },
  { label: 'Zürich', flag: '🇨🇭', patterns: ['zurich', 'zürich'] },
  { label: 'Taipei 101', flag: '🇹🇼', patterns: ['taipei 101'] },
  { label: 'Taipei', flag: '🇹🇼', patterns: ['taipei'] },
  { label: 'Taiwan', flag: '🇹🇼', patterns: ['taiwan'] },
  { label: 'Hongkong', flag: '🇭🇰', patterns: ['hong kong', 'victoria harbour'] },
  { label: 'Singapur (Marina Bay)', flag: '🇸🇬', patterns: ['marina bay'] },
  { label: 'Singapur', flag: '🇸🇬', patterns: ['singapore', 'singapur'] },
  { label: 'Tokio', flag: '🇯🇵', patterns: ['tokyo', 'tokio', 'shibuya'] },
  { label: 'Japan', flag: '🇯🇵', patterns: ['japan'] },
  { label: 'Seoul', flag: '🇰🇷', patterns: ['seoul', 'korea'] },
  { label: 'Bangkok', flag: '🇹🇭', patterns: ['bangkok', 'thailand'] },
  { label: 'Kuala Lumpur', flag: '🇲🇾', patterns: ['kuala lumpur', 'malaysia', 'petronas'] },
  { label: 'Philippinen', flag: '🇵🇭', patterns: ['philippines', 'manila', 'philippinen'] },
  { label: 'China', flag: '🇨🇳', patterns: ['china', 'beijing', 'shanghai'] },
  { label: 'Indien', flag: '🇮🇳', patterns: ['india', 'mumbai', 'delhi'] }
];

function detectStreamLocationLabel(video, fallbackLabel = '🌍 Weltweit') {
  const haystack = `${video.title || ''} ${video.channel || ''}`.toLowerCase();
  const matched = [];
  const usedFlags = new Set();

  for (const entry of STREAM_LOCATION_PATTERNS) {
    if (entry.patterns.some((p) => haystack.includes(p))) {
      // Avoid redundant country+city from the same flag (e.g. Sydney Harbour + Sydney + Australien)
      if (usedFlags.has(entry.flag)) continue;
      usedFlags.add(entry.flag);
      matched.push(`${entry.flag} ${entry.label}`);
      if (matched.length >= 3) break;
    }
  }

  if (matched.length > 0) {
    return matched.join(' · ');
  }
  return fallbackLabel;
}

function matchVideoToCityId(video) {
  const haystack = `${video.title} ${video.channel}`.toLowerCase();
  // Try specific cities first (exclude 'global' catch-all)
  for (const show of GLOBAL_SHOWS_CATALOG) {
    if (show.id === 'global') continue;
    if (show.keywords.some((kw) => haystack.includes(kw))) {
      return show.id;
    }
  }
  return 'global';
}

function getTargetYearForNye(now = new Date()) {
  // On Jan 1-3, celebrate the year that just began; otherwise count down to next year
  return now.getMonth() === 0 && now.getDate() <= 3
    ? now.getFullYear()
    : now.getFullYear() + 1;
}

function formatBerlinTime(utcMs) {
  try {
    return new Intl.DateTimeFormat('de-DE', {
      timeZone: 'Europe/Berlin',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(utcMs)) + ' Uhr';
  } catch {
    return '';
  }
}

function computeCityMidnightInfo(utcOffsetHours, now = new Date()) {
  const targetYear = getTargetYearForNye(now);
  if (utcOffsetHours === null || utcOffsetHours === undefined) {
    return {
      targetYear,
      status: 'global',
      statusLabel: `Neujahr ${targetYear} weltweit`,
      msUntilMidnight: 0,
      midnightUtcMs: null,
      germanTime: '',
      isLiveWindow: false
    };
  }
  // Midnight of Jan 1 targetYear in city's local time = Date.UTC(targetYear, 0, 1) - utcOffsetHours * 3600000
  const midnightUtcMs = Date.UTC(targetYear, 0, 1, 0, 0, 0) - utcOffsetHours * 3600 * 1000;
  const diffMs = midnightUtcMs - now.getTime();
  const germanTime = formatBerlinTime(midnightUtcMs);

  // Live fireworks window: 5 minutes before midnight until 20 minutes after midnight
  const isLiveWindow = diffMs <= 5 * 60 * 1000 && diffMs >= -20 * 60 * 1000;

  if (isLiveWindow) {
    return {
      targetYear,
      status: 'now',
      statusLabel: `🎆 JETZT Mitternacht (${germanTime})`,
      msUntilMidnight: diffMs,
      midnightUtcMs,
      germanTime,
      isLiveWindow: true
    };
  }
  if (diffMs < 0) {
    return {
      targetYear,
      status: 'celebrated',
      statusLabel: `🕐 ${germanTime}`,
      msUntilMidnight: diffMs,
      midnightUtcMs,
      germanTime,
      isLiveWindow: false
    };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  return {
    targetYear,
    status: 'upcoming',
    statusLabel: `${germanTime} (in ${h}h ${String(m).padStart(2, '0')}m)`,
    msUntilMidnight: diffMs,
    midnightUtcMs,
    germanTime,
    isLiveWindow: false
  };
}

function buildAutoTvState(shows, topStreams, now = new Date()) {
  // 1. Cities currently inside the live midnight window (-5m .. +20m)
  const liveNowCandidates = [];
  for (const show of shows) {
    if (show.id === 'global') continue;
    if (show.midnight && show.midnight.isLiveWindow && show.streams.length > 0) {
      const liveStreams = show.streams.filter((s) => s.isLive);
      const chosen = liveStreams.length > 0 ? liveStreams : show.streams;
      for (const st of chosen) {
        liveNowCandidates.push({
          ...st,
          cityId: show.id,
          city: show.city,
          flag: show.flag,
          venue: show.venue,
          scaleInfo: show.scaleInfo
        });
      }
    }
  }
  liveNowCandidates.sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0));

  // If a city is currently at midnight right now, even if no city-specific stream matched,
  // fall back to the top Global Multi-Cam LIVE stream!
  const anyCityAtMidnight = shows.some(
    (s) => s.id !== 'global' && s.midnight && s.midnight.isLiveWindow
  );
  if (liveNowCandidates.length === 0 && anyCityAtMidnight) {
    const globalShow = shows.find((s) => s.id === 'global');
    const globalLive = (globalShow ? globalShow.streams : []).filter((s) => s.isLive);
    for (const st of globalLive) {
      liveNowCandidates.push({
        ...st,
        cityId: 'global',
        city: 'Weltweit (Multi-Cam)',
        flag: '🌍',
        venue: 'Live-Mitternachts-Konferenz',
        scaleInfo: 'Aktuelles Live-Feuerwerk'
      });
    }
  }

  // 2. Replays & shows that already ran this year (celebrated cities + recorded full shows of targetYear)
  const replayMap = new Map();
  for (const show of shows) {
    if (show.id === 'global') continue;
    const isCelebrated = show.midnight && show.midnight.status === 'celebrated';
    for (const st of show.streams) {
      if (isCelebrated || !st.isLive) {
        if (!replayMap.has(st.videoId)) {
          replayMap.set(st.videoId, {
            ...st,
            cityId: show.id,
            city: show.city,
            flag: show.flag,
            venue: show.venue,
            scaleInfo: show.scaleInfo
          });
        }
      }
    }
  }

  // Also include any non-live replays from topStreams (so pool is never empty even before first midnight)
  for (const st of topStreams || []) {
    if (!st.isLive && !replayMap.has(st.videoId)) {
      replayMap.set(st.videoId, {
        ...st,
        cityId: 'global',
        city: st.locationLabel || 'Weltweit',
        flag: '🎆',
        venue: st.channel || 'Silvester-Show',
        scaleInfo: st.viewsLabel
      });
    }
  }

  // Final safety fallback: if no celebrated/non-live replays exist yet, include live streams
  if (replayMap.size === 0) {
    for (const st of topStreams || []) {
      if (!replayMap.has(st.videoId)) {
        replayMap.set(st.videoId, {
          ...st,
          cityId: 'global',
          city: st.locationLabel || 'Weltweit',
          flag: '🌍',
          venue: st.channel || 'Live-Show',
          scaleInfo: st.viewsLabel
        });
      }
    }
  }

  // 3. Next upcoming city midnight
  const upcomingCities = shows
    .filter((s) => s.id !== 'global' && s.midnight && s.midnight.status === 'upcoming')
    .sort((a, b) => a.midnight.msUntilMidnight - b.midnight.msUntilMidnight);
  const nextCity = upcomingCities[0] || null;

  return {
    mode: liveNowCandidates.length > 0 ? 'live_midnight' : 'replay_random',
    activeMidnightCities: shows
      .filter((s) => s.id !== 'global' && s.midnight && s.midnight.isLiveWindow)
      .map((s) => `${s.flag} ${s.city}`),
    liveNow: liveNowCandidates.slice(0, 6),
    replaysThisYear: Array.from(replayMap.values()),
    nextLiveCity: nextCity
      ? {
          id: nextCity.id,
          flag: nextCity.flag,
          city: nextCity.city,
          venue: nextCity.venue,
          msUntilMidnight: nextCity.midnight.msUntilMidnight,
          germanTime: nextCity.midnight.germanTime,
          statusLabel: nextCity.midnight.statusLabel
        }
      : null,
    checkedAt: now.toISOString()
  };
}

function createShowsService({ fetchImpl = fetch } = {}) {
  let cache = null;
  let lastFetchAt = 0;
  let inFlight = null;

  async function refreshShows() {
    const now = new Date();
    const targetYear = getTargetYearForNye(now);

    // Parallel focused queries: active live streams + top fireworks shows & replays of this year
    const queries = [
      { q: `New Year ${targetYear} fireworks live Sydney Dubai London Times Square`, liveOnly: true },
      { q: `New Year ${targetYear} fireworks Berlin Paris London Dubai live`, liveOnly: true },
      { q: `New Year ${targetYear} fireworks Tokyo Hong Kong Singapore Taipei Rio live`, liveOnly: true },
      { q: `New Year ${targetYear} fireworks full show Sydney Auckland Tokyo Hong Kong Taipei`, liveOnly: false },
      { q: `New Year ${targetYear} fireworks full show Dubai London Berlin Paris`, liveOnly: false }
    ];

    const batches = await Promise.all(
      queries.map(({ q, liveOnly }) => fetchYoutubeSearch(q, { liveOnly, fetchImpl }))
    );

    // Deduplicate videos by videoId, preferring live & higher views
    const byId = new Map();
    for (const list of batches) {
      for (const vid of list) {
        if (!vid || !vid.videoId) continue;
        const prev = byId.get(vid.videoId);
        if (!prev || (vid.isLive && !prev.isLive) || vid.viewsCount > prev.viewsCount) {
          byId.set(vid.videoId, vid);
        }
      }
    }

    const allVideos = Array.from(byId.values()).sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      return b.viewsCount - a.viewsCount;
    });

    // Group into catalog cities
    const streamsByCity = new Map();
    for (const show of GLOBAL_SHOWS_CATALOG) {
      streamsByCity.set(show.id, []);
    }

    for (const vid of allVideos) {
      const cityId = matchVideoToCityId(vid);
      const bucket = streamsByCity.get(cityId);
      if (bucket && bucket.length < 4) {
        bucket.push(vid);
      }
    }

    const shows = GLOBAL_SHOWS_CATALOG.map((meta) => {
      const rawStreams = streamsByCity.get(meta.id) || [];
      const fallbackLoc = `${meta.flag} ${meta.city}`;
      const streams = rawStreams.map((s) => ({
        ...s,
        locationLabel: detectStreamLocationLabel(s, fallbackLoc)
      }));
      const primary = streams[0] || null;
      const liveStreamsCount = streams.filter((s) => s.isLive).length;
      const totalViews = streams.reduce((sum, s) => sum + (s.viewsCount || 0), 0);
      const topViews = primary ? primary.viewsCount : 0;
      const midnight = computeCityMidnightInfo(meta.utcOffsetHours, now);

      return {
        id: meta.id,
        city: meta.city,
        country: meta.country,
        flag: meta.flag,
        venue: meta.venue,
        region: meta.region,
        utcOffsetHours: meta.utcOffsetHours,
        scaleScore: meta.scaleScore,
        scaleTier: meta.scaleTier,
        scaleInfo: meta.scaleInfo,
        midnight,
        hasLive: liveStreamsCount > 0,
        liveStreamsCount,
        topViews,
        totalViews,
        topViewsLabel: primary ? primary.viewsLabel : 'YouTube-Suche verfügbar',
        primaryStream: primary,
        streams,
        youtubeSearchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(
          `${meta.fallbackQuery} ${targetYear}`
        )}`
      };
    });

    const topStreams = allVideos.slice(0, 12).map((s) => ({
      ...s,
      locationLabel: detectStreamLocationLabel(s, '🌍 Weltweit')
    }));

    const payload = {
      targetYear,
      fetchedAt: now.toISOString(),
      totalDiscoveredStreams: allVideos.length,
      liveTotal: allVideos.filter((v) => v.isLive).length,
      regions: ['Alle', 'Gerade LIVE', 'Europa', 'Naher Osten', 'Asien & Ozeanien', 'Amerika', 'Weltweit'],
      shows,
      topStreams,
      autoTv: buildAutoTvState(shows, topStreams, now)
    };

    cache = payload;
    lastFetchAt = Date.now();
    return payload;
  }

  async function getShows({ forceRefresh = false } = {}) {
    const nowMs = Date.now();
    const isFresh = cache && nowMs - lastFetchAt < CACHE_TTL_MS;
    const inCooldown = cache && nowMs - lastFetchAt < REFRESH_COOLDOWN_MS;

    if (isFresh && (!forceRefresh || inCooldown)) {
      // Update live countdown labels & Auto-TV midnight window without re-fetching YouTube
      const now = new Date();
      const updatedShows = cache.shows.map((show) => ({
        ...show,
        midnight: computeCityMidnightInfo(show.utcOffsetHours, now)
      }));
      return {
        ...cache,
        cached: true,
        shows: updatedShows,
        autoTv: buildAutoTvState(updatedShows, cache.topStreams, now)
      };
    }

    if (!inFlight) {
      inFlight = refreshShows().finally(() => {
        inFlight = null;
      });
    }

    const fresh = await inFlight;
    return { ...fresh, cached: false };
  }

  return { getShows };
}

module.exports = {
  GLOBAL_SHOWS_CATALOG,
  parseCountText,
  formatGermanViews,
  extractVideosFromYoutubeHtml,
  detectStreamLocationLabel,
  matchVideoToCityId,
  computeCityMidnightInfo,
  buildAutoTvState,
  createShowsService
};
