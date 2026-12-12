const cardsEl = document.getElementById('cards');
const statsEl = document.getElementById('stats');
const weatherUpdatedAtEl = document.getElementById('weatherUpdatedAt');
const councilUpdatedAtEl = document.getElementById('councilUpdatedAt');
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
  'stockton-beach': { gradient: 'gradient-stockton', position: 8, short: 'STO', lat: -32.9095, lon: 151.7888 },
  'nobbys-beach': { gradient: 'gradient-nobbys', position: 22, short: 'NOB', lat: -32.92406128826557, lon: 151.793648103071 },
  'newcastle-beach': { gradient: 'gradient-newcastle', position: 42, short: 'NEW', lat: -32.93129415281589, lon: 151.78699887287783 },
  'bar-beach': { gradient: 'gradient-bar', position: 64, short: 'BAR', lat: -32.943203455484685, lon: 151.7676184658081 },
  'dixon-park-beach': { gradient: 'gradient-dixon', position: 74, short: 'DIX', lat: -32.947165607802646, lon: 151.76081316948907 },
  'merewether-beach': { gradient: 'gradient-merewether', position: 83, short: 'MER', lat: -32.9489, lon: 151.758 }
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

  return !beach.isClosedForSwimming && swim >= 5 && surf >= 4;
}

function statusText(beach) {
  if (beach.isSeasonalClosure) return 'Closed for winter';
  if (beach.isClosedForSwimming) return 'Closed';
  if (isStrongOption(beach)) return 'Strong option';
  return 'Open';
}

function statusStripForBeach(beach) {
  if (beach.isSeasonalClosure) {
    const returnText = beach.seasonalReturnText ? ` - RETURNS ${beach.seasonalReturnText.toUpperCase()}` : '';
    return { tone: 'seasonal', text: `CLOSED FOR WINTER${returnText}` };
  }
  if (beach.isClosedForSwimming) {
    return { tone: 'closed', text: '⚠️ CLOSED FOR SWIMMING' };
  }
  if (isStrongOption(beach)) {
    return { tone: 'strong', text: '✓ STRONG OPTION' };
  }
  return { tone: 'open', text: '○ OPEN' };
}

function minutesSinceUpdate(lastUpdatedText) {
  if (!lastUpdatedText) return null;
  const match = lastUpdatedText.match(/(\d+)\s*(min|mins|minutes|hour|hours|day|days)\b/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const unit = match[2].toLowerCase();
  if (unit.startsWith('day')) return value * 24 * 60;
  if (unit.startsWith('hour')) return value * 60;
  return value;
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

function openMeteoDocsUrl(beach) {
  const coords = beachCoords(beach);
  const params = new URLSearchParams({
    current: 'temperature_2m,wind_speed_10m',
    hourly: 'temperature_2m,soil_temperature_54cm,wind_speed_10m',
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

function bestBeach(beaches) {
  const openBeaches = beaches.filter((beach) => !beach.isClosedForSwimming);
  if (!openBeaches.length) return null;

  return [...openBeaches].sort((a, b) => {
    return (b.swimmingScore ?? -1) - (a.swimmingScore ?? -1) || (b.surfingScore ?? -1) - (a.surfingScore ?? -1);
  })[0];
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
    return [...beaches]
      .filter((b) => !b.isClosedForSwimming)
      .sort((a, b) => (b.swimmingScore ?? -1) - (a.swimmingScore ?? -1) || (b.surfingScore ?? -1) - (a.surfingScore ?? -1));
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
    const visual = beachVisuals[beach.slug] || { gradient: 'gradient-newcastle', position: 50, short: beach.name.slice(0, 3).toUpperCase() };
    const pin = document.createElement('a');
    pin.href = beach.url;
    pin.target = '_blank';
    pin.rel = 'noreferrer';
    const pinStatus = beach.isSeasonalClosure ? 'map-pin-seasonal' : (beach.isClosedForSwimming ? 'map-pin-closed' : 'map-pin-open');
    pin.className = `map-pin ${pinStatus}`;
    pin.style.left = `${visual.position}%`;
    pin.innerHTML = `
      <span class="map-dot"></span>
      <span class="map-mini ${visual.gradient}">${visual.short}</span>
    `;
    if (beach === best) {
      pin.classList.add('map-pin-best');
      pin.setAttribute('aria-label', `${beach.name}, best swimming now`);
      bestDot = pin.querySelector('.map-dot');
    }
    track.appendChild(pin);
  });

  mapStripEl.appendChild(track);
  return bestDot;
}

function connectBestBeach(dot) {
  if (!dot) return;
  const overview = bestConnectorEl.parentElement;
  const updateConnector = () => {
    const bounds = overview.getBoundingClientRect();
    const pin = dot.getBoundingClientRect();
    const card = bestBeachEl.getBoundingClientRect();
    const startX = pin.left + pin.width / 2;
    const endY = pin.top - 20;
    bestConnectorEl.style.left = `${startX - bounds.left}px`;
    bestConnectorEl.style.top = `${endY - bounds.top - overview.clientTop}px`;
    bestConnectorEl.style.width = `${card.left - startX}px`;
    bestConnectorEl.style.height = '20px';
  };

  updateConnector();
  bestConnectorEl.hidden = false;
  const observer = new ResizeObserver(updateConnector);
  observer.observe(overview);
  observer.observe(bestBeachEl);
}

function createWeatherLozenges(beach) {
  const weatherEl = weatherTemplate.content.firstElementChild.cloneNode(true);
  const airTempEl = weatherEl.querySelector('.temp-item-air');
  const waterTempEl = weatherEl.querySelector('.temp-item-water');
  const windEl = weatherEl.querySelector('.wind-item');

  const temperatureUrl = openMeteoDocsUrl(beach);
  airTempEl.href = temperatureUrl;
  airTempEl.setAttribute('aria-label', `Open Open-Meteo air temperature chart for ${beach.name}`);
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
      <p class="best-copy">All tracked beaches are currently closed for swimming.</p>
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
  bestBeachEl.append(createWeatherLozenges(best), createBeachLinks(best));
}

function renderCards(beaches) {
  cardsEl.innerHTML = '';

  for (const beach of filteredBeaches(beaches)) {
    const node = template.content.firstElementChild.cloneNode(true);
    node.querySelector('.card-title').textContent = beach.name;

    const updatedEl = node.querySelector('.card-updated');
    updatedEl.textContent = beach.isSeasonalClosure
      ? beach.seasonalClosureText
      : (beach.lastUpdatedText ? `Updated ${beach.lastUpdatedText}` : 'Update time unavailable');

    const ageMinutes = minutesSinceUpdate(beach.lastUpdatedText);
    if (!beach.isSeasonalClosure && (!beach.lastUpdatedText || (ageMinutes != null && ageMinutes >= 300))) {
      const staleIndicator = document.createElement('span');
      staleIndicator.className = 'stale-indicator';
      staleIndicator.textContent = '⚠️';
      staleIndicator.dataset.tooltip = "This report hasn't been updated by City staff in quite a while ¯\\_(ツ)_/¯";
      staleIndicator.tabIndex = 0;
      updatedEl.append(' ');
      updatedEl.appendChild(staleIndicator);
    }

    const statusEl = node.querySelector('.card-status');
    const strip = statusStripForBeach(beach);
    statusEl.dataset.status = strip.tone;
    statusEl.textContent = strip.text;

    node.querySelector('.swim-value').textContent = beach.swimmingScore ?? '—';
    node.querySelector('.surf-value').textContent = beach.surfingScore ?? '—';
    node.querySelector('.crowd-value').textContent = beach.crowdLevel ?? 'Unknown';
    node.querySelector('.card-body').append(createWeatherLozenges(beach), createBeachLinks(beach));

    cardsEl.appendChild(node);
  }

  if (!cardsEl.children.length) {
    cardsEl.innerHTML = '<div class="empty-state">No beaches match this filter right now.</div>';
  }
}

async function load() {
  const basePath = window.location.pathname.includes('/Newcastle-Beach-Report/')
    ? '/Newcastle-Beach-Report'
    : '';

  const res = await fetch(`${basePath}/data/beaches.json`, { cache: 'no-store' });
  payload = await res.json();

  const best = bestBeach(payload.beaches);
  renderStats(payload.beaches);
  const bestDot = renderMap(payload.beaches, best);
  renderBestBeach(best);
  connectBestBeach(bestDot);
  renderCards(payload.beaches);

  const dateFormat = new Intl.DateTimeFormat('en-AU', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Australia/Sydney'
  });
  const weatherUpdatedAt = Date.parse(Object.hasOwn(payload, 'weatherUpdatedAt')
    ? payload.weatherUpdatedAt : payload.generatedAt);
  const councilUpdatedAt = Date.parse(payload.councilUpdatedAt ?? payload.generatedAt);
  weatherUpdatedAtEl.textContent = Number.isFinite(weatherUpdatedAt)
    ? `Weather updated ${dateFormat.format(weatherUpdatedAt)}` : 'Weather update unavailable';
  councilUpdatedAtEl.textContent = Number.isFinite(councilUpdatedAt)
    ? `Council data updated ${dateFormat.format(councilUpdatedAt)}` : 'Council update unavailable';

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
  weatherUpdatedAtEl.textContent = 'Weather update unavailable';
  councilUpdatedAtEl.textContent = 'Council update unavailable';
  console.error(error);
});
