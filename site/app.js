import { formatObservationAge, observationAge, observationIsFresh, observationTimestamp } from './freshness.js';

const cardsEl = document.getElementById('cards');
const statsEl = document.getElementById('stats');
const sourceLinkEl = document.getElementById('sourceLink');
const mapStripEl = document.getElementById('mapStrip');
const bestBeachEl = document.getElementById('bestBeach');
const bestConnectorEl = document.getElementById('bestConnector');
const template = document.getElementById('card-template');
const beachLinksTemplate = document.getElementById('beach-links-template');
const weatherTemplate = document.getElementById('weather-template');
const filters = [...document.querySelectorAll('.filter')];

let currentFilter = 'all';
let payload;

const beachVisuals = {
  'stockton-beach': { position: 8, short: 'STO', lat: -32.9095, lon: 151.7888 },
  'nobbys-beach': { position: 23, short: 'NOB', lat: -32.92406128826557, lon: 151.793648103071 },
  'newcastle-beach': { position: 42, short: 'NEW', lat: -32.93129415281589, lon: 151.78699887287783 },
  'bar-beach': { position: 64, short: 'BAR', lat: -32.943203455484685, lon: 151.7676184658081 },
  'dixon-park-beach': { position: 74, short: 'DIX', lat: -32.947165607802646, lon: 151.76081316948907 },
  'merewether-beach': { position: 83, short: 'MER', lat: -32.9489, lon: 151.758 }
};

const beachCamLinks = {
  'nobbys-beach': 'https://www.surfline.com/surf-report/nobbys-beach/584204204e65fad6a7709393',
  'newcastle-beach': 'https://www.surfline.com/surf-report/newcastle-beach/584204204e65fad6a770939e',
  'bar-beach': 'https://www.surfline.com/surf-report/bar-beach/584204204e65fad6a770939f',
  'dixon-park-beach': 'https://www.surfline.com/surf-report/dixon-park/584204204e65fad6a77093a3',
  'merewether-beach': 'https://www.surfline.com/surf-report/merewether/584204204e65fad6a77093a2',
  'stockton-beach': ''
};

function camProviderLabel(url) {
  if (!url) return null;
  if (url.includes('surfline.com')) return 'Surfline';
  if (url.includes('swellnet.com')) return 'Swellnet';
  return 'Provider';
}

function camRequiresPaidAccess(beach) {
  return ['nobbys-beach', 'dixon-park-beach'].includes(beach.slug);
}

function scoreLabel(score) {
  if (score == null) return 'Unknown';
  if (score <= 2) return 'Poor';
  if (score <= 4) return 'Fair';
  if (score <= 6) return 'Good';
  return 'Excellent';
}

function isStrongOption(beach) {
  const swim = beach.swimmingScore ?? 0;
  const surf = beach.surfingScore ?? 0;

  return !beach.closureUnconfirmed && !beach.isClosedForSwimming && swim >= 5 && surf >= 4;
}

function statusText(beach) {
  if (beach.closureUnconfirmed) return 'Closure status unconfirmed';
  if (beach.isSeasonalClosure) return 'Closed for winter';
  if (beach.isClosedForSwimming) return 'Closed';
  if (isStrongOption(beach)) return 'Strong option';
  return 'Open';
}

function statusStripForBeach(beach) {
  if (beach.closureUnconfirmed) return { tone: 'seasonal', text: 'CLOSURE STATUS UNCONFIRMED' };
  if (beach.isSeasonalClosure) {
    const returnText = beach.seasonalReturnText ? ` - RETURNS ${beach.seasonalReturnText.toUpperCase()}` : '';
    return { tone: 'seasonal', text: `CLOSED FOR WINTER${returnText}` };
  }
  if (beach.isClosedForSwimming) {
    return { tone: 'closed', text: 'CLOSED FOR SWIMMING' };
  }
  if (isStrongOption(beach)) {
    return { tone: 'strong', text: 'STRONG OPTION' };
  }
  return { tone: 'open', text: 'OPEN' };
}

function formatTemp(value) {
  if (!Number.isFinite(value)) return '—';
  return `${Math.round(value)}°C`;
}

function formatWindSpeed(value) {
  if (!Number.isFinite(value)) return '—';
  return `${Math.round(value)} km/h`;
}

function windCompass(degrees) {
  if (!Number.isFinite(degrees)) return null;
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % directions.length;
  return directions[index];
}

function windFlowDegrees(windFromDegrees) {
  if (!Number.isFinite(windFromDegrees)) return null;
  return (windFromDegrees + 180) % 360;
}

function formatWind(beach) {
  const speed = formatWindSpeed(beach.windSpeedKmh);
  const compass = windCompass(beach.windDirectionDeg);
  if (compass) return `${compass} ${speed}`;
  return speed;
}

function beachCoords(beach) {
  const visual = beachVisuals[beach.slug];
  const lat = Number.isFinite(beach.lat) ? beach.lat : visual?.lat;
  const lon = Number.isFinite(beach.lon) ? beach.lon : visual?.lon;
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}

function formatCoord(value, digits = 3) {
  return Number(value).toFixed(digits);
}

function openMeteoDocsUrl(beach, airVariable) {
  const coords = beachCoords(beach);
  const params = new URLSearchParams({
    current: `${airVariable},wind_speed_10m`,
    hourly: `${airVariable},soil_temperature_54cm,wind_speed_10m`,
    forecast_days: '1',
    timezone: 'Australia/Sydney'
  });

  if (coords) {
    params.set('latitude', formatCoord(coords.lat, 5));
    params.set('longitude', formatCoord(coords.lon, 5));
  }

  return `https://open-meteo.com/en/docs?${params.toString()}#api_response`;
}

function nullschoolWindUrl(beach) {
  const coords = beachCoords(beach);
  if (!coords) return 'https://earth.nullschool.net/#current/wind/surface/level/orthographic=151.76,-32.94,9533';

  const lon = formatCoord(coords.lon);
  const lat = formatCoord(coords.lat);
  return `https://earth.nullschool.net/#current/wind/surface/level/orthographic=${lon},${lat},9533/loc=${lon},${lat}`;
}

const observationDateFormat = new Intl.DateTimeFormat('en-AU', {
  timeZone: 'Australia/Sydney',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric'
});

function councilObservation(beach) {
  return beach.lastUpdatedText?.replace(/^.*?\bago\s*(?:[·-]\s*)?/i, '') ?? '';
}

function rankedSwimmingBeaches(beaches, now = new Date()) {
  const today = observationDateFormat.format(now);
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  return beaches.filter((beach) => {
    if (beach.closureUnconfirmed || !observationIsFresh(beach, now.getTime())) return false;
    const date = councilObservation(beach).match(/\b(\d{1,2})\s+([a-z]{3,})\s+(\d{4})$/i);
    if (!date || beach.isClosedForSwimming || beach.isSeasonalClosure || !Number.isFinite(beach.swimmingScore)) {
      return false;
    }
    const month = months.indexOf(date[2].slice(0, 3).toLowerCase()) + 1;
    return `${date[1].padStart(2, '0')}/${String(month).padStart(2, '0')}/${date[3]}` === today;
  }).sort((a, b) => b.swimmingScore - a.swimmingScore || (b.surfingScore ?? -1) - (a.surfingScore ?? -1));
}

function renderStats(beaches) {
  const total = beaches.length;
  const closed = beaches.filter((b) => b.isClosedForSwimming).length;
  const strong = beaches.filter(isStrongOption).length;

  statsEl.innerHTML = `
    <div class="stat stat-danger">
      <span>Swimming closed</span>
      <strong>${closed}<small class="stat-total"> of ${total}</small></strong>
    </div>
    <div class="stat stat-good">
      <span>Strong options</span>
      <strong>${strong}<small class="stat-total"> of ${total}</small></strong>
    </div>
  `;
}

function filteredBeaches(beaches) {
  if (currentFilter === 'closed') return beaches.filter((b) => b.isClosedForSwimming);
  if (currentFilter === 'best') {
    return rankedSwimmingBeaches(beaches);
  }
  return beaches;
}

function renderMap(beaches, best) {
  mapStripEl.innerHTML = '';
  const track = document.createElement('div');
  track.className = 'map-track';
  track.innerHTML = `
    <div class="map-coast"></div>
    <div class="map-label north">North</div>
    <div class="map-label south">South</div>
  `;

  let bestDot;
  beaches.forEach((beach) => {
    const visual = beachVisuals[beach.slug] || { position: 50, short: beach.name.slice(0, 3).toUpperCase() };
    const pin = document.createElement('a');
    pin.href = beach.url;
    pin.target = '_blank';
    pin.rel = 'noreferrer';
    const { tone, text } = statusStripForBeach(beach);
    pin.className = 'map-pin';
    pin.dataset.status = tone;
    pin.setAttribute('aria-label', `${beach.name}, ${text.toLowerCase()}${beach === best ? ', top swim in today’s reports' : ''}`);
    pin.style.left = `${visual.position}%`;
    pin.innerHTML = `
      <span class="status-square" aria-hidden="true"></span>
      <span class="map-mini">${visual.short}</span>
    `;
    if (beach === best) {
      pin.classList.add('map-pin-best');
      bestDot = pin.querySelector('.status-square');
    }
    track.appendChild(pin);
  });

  mapStripEl.appendChild(track);
  return bestDot;
}

function connectBestBeach(dot) {
  if (!dot) return;
  const overview = bestConnectorEl.parentElement;
  const path = bestConnectorEl.querySelector('path');
  const mapPin = dot.closest('.map-pin');
  const updateConnector = () => {
    const bounds = overview.getBoundingClientRect();
    const dotBounds = dot.getBoundingClientRect();
    const card = bestBeachEl.getBoundingClientRect();
    const top = bounds.top + overview.clientTop;
    const startX = dotBounds.left + dotBounds.width / 2 - bounds.left;
    if (card.left > dotBounds.right) {
      const startY = dotBounds.top - top;
      path.setAttribute('d', `M ${startX} ${startY} v -20 H ${card.left - bounds.left}`);
      return;
    }

    const startY = mapPin.getBoundingClientRect().bottom - top;
    const gapY = (mapStripEl.getBoundingClientRect().bottom + bestBeachEl.parentElement.getBoundingClientRect().top) / 2 - top;
    const endX = card.right - bounds.left - 16;
    path.setAttribute('d', `M ${startX} ${startY} V ${gapY} H ${endX} V ${card.top - top}`);
  };

  updateConnector();
  bestConnectorEl.removeAttribute('hidden');
  const observer = new ResizeObserver(updateConnector);
  observer.observe(overview);
  observer.observe(mapStripEl);
  observer.observe(bestBeachEl);
}

function createWeatherLozenges(beach) {
  const weatherEl = weatherTemplate.content.firstElementChild.cloneNode(true);
  const airTempEl = weatherEl.querySelector('.temp-item-air');
  const waterTempEl = weatherEl.querySelector('.temp-item-water');
  const windEl = weatherEl.querySelector('.wind-item');

  const feelsLike = beach.temperatureSource === 'Open-Meteo apparent_temperature';
  const airVariable = feelsLike ? 'apparent_temperature' : 'temperature_2m';
  const temperatureUrl = openMeteoDocsUrl(beach, airVariable);
  airTempEl.querySelector('.air-temp-label').textContent = feelsLike ? 'Feels like' : 'Air';
  airTempEl.href = temperatureUrl;
  airTempEl.setAttribute('aria-label', `Open Open-Meteo ${feelsLike ? 'feels-like' : 'air'} temperature chart for ${beach.name}`);
  waterTempEl.href = temperatureUrl;
  waterTempEl.setAttribute('aria-label', `Open Open-Meteo water temperature source chart for ${beach.name}`);
  windEl.href = nullschoolWindUrl(beach);
  windEl.setAttribute('aria-label', `Open local wind map for ${beach.name}`);

  weatherEl.querySelector('.air-temp-value').textContent = formatTemp(beach.airTemperatureC);
  weatherEl.querySelector('.water-temp-value').textContent = formatTemp(beach.waterTemperatureC);
  weatherEl.querySelector('.wind-value').textContent = formatWind(beach);

  const windArrowEl = weatherEl.querySelector('.wind-arrow');
  const flowDegrees = windFlowDegrees(beach.windDirectionDeg);
  if (Number.isFinite(flowDegrees)) {
    windArrowEl.style.transform = `rotate(${flowDegrees}deg)`;
  } else {
    windArrowEl.hidden = true;
  }

  return weatherEl;
}

function createBeachLinks(beach) {
  const footer = beachLinksTemplate.content.firstElementChild.cloneNode(true);
  footer.querySelector('.card-report-link').href = beach.url;
  const camLinkEl = footer.querySelector('.card-cam-link');
  const camUrl = beachCamLinks[beach.slug];
  if (camUrl) {
    const provider = camProviderLabel(camUrl);
    const paidIndicator = camRequiresPaidAccess(beach) ? ' $' : '';
    camLinkEl.href = camUrl;
    camLinkEl.textContent = `Live cam (${provider}${paidIndicator})`;
    if (paidIndicator) {
      camLinkEl.title = 'May require paid Surfline access';
      camLinkEl.setAttribute('aria-label', `Live cam from ${provider}, may require paid access`);
    }
  } else {
    camLinkEl.removeAttribute('href');
    camLinkEl.removeAttribute('target');
    camLinkEl.removeAttribute('rel');
    camLinkEl.textContent = 'Live cam unavailable';
    camLinkEl.classList.add('card-link-disabled');
  }

  return footer;
}

function renderBestBeach(best) {
  if (!best) {
    delete bestBeachEl.dataset.status;
    bestBeachEl.innerHTML = `
      <p class="best-copy">No open beach has a swimming score in today’s council reports.</p>
    `;
    return;
  }

  const status = best.isSeasonalClosure ? best.seasonalClosureText || statusText(best) : statusText(best);
  bestBeachEl.dataset.status = statusStripForBeach(best).tone;

  bestBeachEl.innerHTML = `
    <h3 class="best-name">${best.name}</h3>
    <p class="best-copy">${status}</p>
    <div class="best-metrics">
      <span>Swim ${best.swimmingScore ?? '—'}/10 · ${scoreLabel(best.swimmingScore)}</span>
      <span>Surf ${best.surfingScore ?? '—'}/10 · ${scoreLabel(best.surfingScore)}</span>
    </div>
  `;
  const observation = document.createElement('p');
  observation.className = 'best-copy';
  observation.textContent = `Council observation: ${councilObservation(best)}`;
  bestBeachEl.append(observation);
  bestBeachEl.append(createWeatherLozenges(best), createBeachLinks(best));
}

function renderCards(beaches) {
  cardsEl.innerHTML = '';

  for (const beach of filteredBeaches(beaches)) {
    const node = template.content.firstElementChild.cloneNode(true);
    node.querySelector('.card-title').textContent = beach.name;

    const updatedEl = node.querySelector('.card-updated');
    const age = observationAge(beach);
    const timestamp = beach.observedAt || observationTimestamp(beach.lastUpdatedText);
    const date = timestamp && age !== null ? new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', year: 'numeric'
    }).format(new Date(timestamp)) : null;
    const time = date ? new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit', hour12: true
    }).format(new Date(timestamp)) : null;
    updatedEl.textContent = date ? `Last updated: ${date} at ${time} ${formatObservationAge(age)}`
      : beach.isSeasonalClosure ? beach.seasonalClosureText : 'City observation time unavailable';
    if (!beach.isSeasonalClosure && !observationIsFresh(beach)) {
      updatedEl.classList.add('stale-indicator');
      updatedEl.append(' · ');
      const help = document.createElement('span');
      help.className = 'stale-help';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'stale-help-button';
      button.textContent = 'Stale report';
      button.setAttribute('aria-expanded', 'false');
      const tip = document.createElement('span');
      tip.className = 'stale-help-tip';
      tip.id = `stale-tip-${beach.slug}`;
      tip.setAttribute('role', 'tooltip');
      tip.textContent = "City staff haven't updated this beach's data in quite a while ¯\\_(ツ)_/¯";
      button.setAttribute('aria-describedby', tip.id);
      button.addEventListener('click', () => {
        button.removeAttribute('data-dismissed');
        button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
      });
      button.addEventListener('focus', () => button.removeAttribute('data-dismissed'));
      help.addEventListener('pointerenter', () => button.removeAttribute('data-dismissed'));
      button.addEventListener('blur', () => button.setAttribute('aria-expanded', 'false'));
      button.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          button.setAttribute('aria-expanded', 'false');
          button.setAttribute('data-dismissed', 'true');
        }
      });
      help.append(button, tip);
      updatedEl.append(help);
    }

    const statusEl = node.querySelector('.card-status');
    const strip = statusStripForBeach(beach);
    if (!beach.closureUnconfirmed && !beach.isSeasonalClosure && !observationIsFresh(beach)) {
      strip.tone = 'open';
      strip.text = 'LAST REPORTED STATUS · ' + strip.text;
    }
    statusEl.dataset.status = strip.tone;
    statusEl.querySelector('.card-status-text').textContent = strip.text;

    node.querySelector('.swim-value').textContent = beach.swimmingScore ?? '—';
    node.querySelector('.surf-value').textContent = beach.surfingScore ?? '—';
    node.querySelector('.crowd-value').textContent = beach.crowdLevel ?? 'Unknown';
    node.querySelector('.card-body').append(createWeatherLozenges(beach), createBeachLinks(beach));

    cardsEl.appendChild(node);
  }

  if (!cardsEl.children.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = currentFilter === 'best'
      ? 'No open beach has a swimming score in today’s council reports.'
      : 'No beaches match this filter right now.';
    cardsEl.append(empty);
  }
}

function renderReport() {
  const fresh = payload.beaches.filter(beach => observationIsFresh(beach)).length;
  const warning = document.getElementById('freshnessWarning');
  const unconfirmed = payload.beaches.filter(beach => beach.closureUnconfirmed).length;
  const stale = payload.beaches.length - fresh;
  warning.hidden = stale <= payload.beaches.length / 2;
  warning.textContent = fresh === 0
    ? 'No recent City observations. Beach conditions and closures are unconfirmed. Check with a lifeguard.'
    : `${fresh} of ${payload.beaches.length} beaches have recent City observations. Other reports may be stale.`;
  if (payload.councilRefreshStatus === 'failed') warning.textContent += ' The latest City refresh failed.';
  if (unconfirmed) warning.textContent += ` Closure status is unconfirmed for ${unconfirmed} beach(es). Check with a lifeguard.`;
  const [best] = rankedSwimmingBeaches(payload.beaches);
  renderStats(payload.beaches);
  const bestDot = renderMap(payload.beaches, best);
  renderBestBeach(best);
  connectBestBeach(bestDot);
  renderCards(payload.beaches);
}

async function load() {
  const basePath = window.location.pathname.includes('/Newcastle-Beach-Report/')
    ? '/Newcastle-Beach-Report'
    : '';

  let res;
  try {
    res = await fetch('https://newcastle-beach-report.sendthenote.workers.dev/report', { cache: 'no-store' });
    if (!res.ok) throw new Error(`Worker returned ${res.status}`);
    const report = await res.json();
    if (!Array.isArray(report.beaches) || !report.beaches.length) throw new Error('Invalid Worker report');
    payload = report;
  } catch (error) {
    console.warn('Worker report unavailable, loading the saved report.', error);
    res = await fetch(`${basePath}/data/beaches.json`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Saved report returned ${res.status}`);
    payload = await res.json();
    payload.councilRefreshStatus = 'failed';
  }

  renderReport();

  sourceLinkEl.href = payload.source || 'https://newcastle.nsw.gov.au/explore/beaches';
}

filters.forEach((button) => {
  button.addEventListener('click', () => {
    filters.forEach((b) => b.classList.remove('is-active'));
    button.classList.add('is-active');
    currentFilter = button.dataset.filter;
    renderCards(payload.beaches);
  });
});

load().catch((error) => {
  cardsEl.textContent = 'Beach conditions could not be loaded.';
  console.error(error);
});


setInterval(() => {
  if (payload) renderReport();
}, 60000);
setInterval(() => load().catch(console.error), 20 * 60000);
