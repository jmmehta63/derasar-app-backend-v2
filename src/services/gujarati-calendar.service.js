const DEG = Math.PI / 180;
const DAY_MS = 86400000;
const J2000 = 2451545;
const UNIX_JD = 2440587.5;
const SURAT_LATITUDE = 21.2 * DEG;
const SURAT_LONGITUDE = 72.83;
const SURAT_UTC_OFFSET_MS = 330 * 60 * 1000;

const MASA_NAMES = [
  'Chaitra',
  'Vaishakha',
  'Jyeshtha',
  'Ashadha',
  'Shravana',
  'Bhadrapada',
  'Ashwin',
  'Kartik',
  'Margashirsha',
  'Pausha',
  'Magha',
  'Phalguna'
];

const normalize = (angle) => ((angle % 360) + 360) % 360;
const julianDay = (date) => date.getTime() / DAY_MS + UNIX_JD;

const suratSunrise = (year, month, day) => {
  const utcMidnight = Date.UTC(year, month, day);
  const yearStart = Date.UTC(year, 0, 1);
  const daysInYear = (Date.UTC(year + 1, 0, 1) - yearStart) / DAY_MS;
  const dayOfYear = Math.floor((utcMidnight - yearStart) / DAY_MS) + 1;
  const gamma = (2 * Math.PI * (dayOfYear - 1)) / daysInYear;

  const equationOfTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const solarDeclination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const sunriseZenith = 90.833 * DEG;
  const cosineHourAngle =
    (Math.cos(sunriseZenith) -
      Math.sin(SURAT_LATITUDE) * Math.sin(solarDeclination)) /
    (Math.cos(SURAT_LATITUDE) * Math.cos(solarDeclination));
  const sunriseHourAngle =
    Math.acos(Math.max(-1, Math.min(1, cosineHourAngle))) / DEG;
  const sunriseUtcMinutes =
    720 - 4 * (SURAT_LONGITUDE + sunriseHourAngle) - equationOfTime;

  return new Date(utcMidnight + sunriseUtcMinutes * 60000);
};

const sunLongitude = (jd) => {
  const T = (jd - J2000) / 36525;
  const L0 = normalize(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = normalize(357.52911 + 35999.05029 * T - 0.0001537 * T * T) * DEG;
  const C =
    (1.914602 - 0.004817 * T) * Math.sin(M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * M) +
    0.000289 * Math.sin(3 * M);

  return normalize(L0 + C);
};

const moonLongitude = (jd) => {
  const T = (jd - J2000) / 36525;
  const L = normalize(218.3164477 + 481267.88123421 * T);
  const D = normalize(297.8501921 + 445267.1114034 * T) * DEG;
  const M = normalize(357.5291092 + 35999.0502909 * T) * DEG;
  const Mp = normalize(134.9633964 + 477198.8675055 * T) * DEG;
  const F = normalize(93.272095 + 483202.0175233 * T) * DEG;
  const correction =
    6.289 * Math.sin(Mp) +
    1.274 * Math.sin(2 * D - Mp) +
    0.658 * Math.sin(2 * D) +
    0.214 * Math.sin(2 * Mp) -
    0.186 * Math.sin(M) -
    0.114 * Math.sin(2 * F);

  return normalize(L + correction);
};

const ayanamsa = (jd) => {
  const T = (jd - J2000) / 36525;
  return 23.8530556 + T * 1.3969713;
};

const siderealSunLongitude = (jd) => normalize(sunLongitude(jd) - ayanamsa(jd));
const siderealMoonLongitude = (jd) => normalize(moonLongitude(jd) - ayanamsa(jd));
const phaseDifference = (jd) => normalize(moonLongitude(jd) - sunLongitude(jd));
const signedPhase = (jd) => {
  const angle = phaseDifference(jd);
  return angle > 180 ? angle - 360 : angle;
};

const findNewMoon = (startJD, endJD, findLatest = false) => {
  const step = 0.25;
  let low = 0;
  let high = 0;
  let foundBracket = false;
  let previousJD = startJD;
  let previousPhase = signedPhase(previousJD);

  for (let jd = startJD + step; jd <= endJD + 0.000001; jd += step) {
    const currentJD = Math.min(jd, endJD);
    const currentPhase = signedPhase(currentJD);
    if (previousPhase < 0 && currentPhase >= 0) {
      low = previousJD;
      high = currentJD;
      foundBracket = true;
      if (!findLatest) break;
    }
    previousJD = currentJD;
    previousPhase = currentPhase;
  }
  if (!foundBracket) throw new Error('New Moon not found in search interval');

  for (let i = 0; i < 45; i += 1) {
    const mid = (low + high) / 2;
    if (signedPhase(mid) < 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
};

const findPreviousNewMoon = (jd) => findNewMoon(jd - 35, jd, true);
const findNextNewMoon = (jd) => findNewMoon(jd, jd + 35);

const countSankrantis = (startJD, endJD) => {
  let previousSign = Math.floor(siderealSunLongitude(startJD) / 30);
  let count = 0;
  for (let jd = startJD + 0.25; jd <= endJD; jd += 0.25) {
    const sign = Math.floor(siderealSunLongitude(jd) / 30);
    if (sign !== previousSign) {
      count += 1;
      previousSign = sign;
    }
  }
  return count;
};

const getGujaratiDate = (date) => {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new Error('A valid date is required for Gujarati-calendar recurrence.');
  }

  const suratDate = new Date(date.getTime() + SURAT_UTC_OFFSET_MS);
  const sunrise = suratSunrise(
    suratDate.getUTCFullYear(),
    suratDate.getUTCMonth(),
    suratDate.getUTCDate()
  );
  const jd = julianDay(sunrise);
  const previousNewMoon = findPreviousNewMoon(jd);
  const nextNewMoon = findNextNewMoon(jd);
  const difference = normalize(siderealMoonLongitude(jd) - siderealSunLongitude(jd));
  const tithiNumber = Math.floor(difference / 12) + 1;
  const masaSign = Math.floor(siderealSunLongitude(previousNewMoon) / 30);
  const masa = MASA_NAMES[(masaSign + 1) % 12];

  return {
    masa,
    paksha: tithiNumber <= 15 ? 'Shukla Paksha' : 'Krishna Paksha',
    pakshaTithi: tithiNumber <= 15 ? tithiNumber : tithiNumber - 15
  };
};

const findOccurrence = (date, target, firstDayOffset) => {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new Error('A valid start date is required for Gujarati-calendar recurrence.');
  }
  if (
    !target ||
    !MASA_NAMES.includes(target.masa) ||
    !['Shukla Paksha', 'Krishna Paksha'].includes(target.paksha) ||
    !Number.isInteger(target.pakshaTithi) ||
    target.pakshaTithi < 1 ||
    target.pakshaTithi > 15
  ) {
    throw new Error('A valid Gujarati masa, paksha, and tithi are required.');
  }

  for (let days = firstDayOffset; days <= 800; days += 1) {
    const candidate = new Date(date.getTime() + days * DAY_MS);
    const gujaratiDate = getGujaratiDate(candidate);
    if (
      gujaratiDate.masa === target.masa &&
      gujaratiDate.paksha === target.paksha &&
      gujaratiDate.pakshaTithi === target.pakshaTithi
    ) {
      return candidate;
    }
  }
  throw new Error('The next matching Gujarati-calendar date could not be found.');
};

const getFirstOccurrence = (date, target) => findOccurrence(date, target, 0);
const getNextOccurrence = (date, target) => findOccurrence(date, target, 300);

module.exports = { getGujaratiDate, getFirstOccurrence, getNextOccurrence };
