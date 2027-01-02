const setupModal = document.getElementById('setupModal');
const acceptBtn = document.getElementById('acceptBtn');
const declineBtn = document.getElementById('declineBtn');
const privacyModal = document.getElementById('privacyModal');
const timesDiv = document.getElementById('times');
const locationStatus = document.getElementById('locationStatus');
const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const testBtn = document.getElementById('testBtn');
const stopAzanBtn = document.getElementById('stopAzanBtn');
const azanAudio = document.getElementById('azanAudio');
const alertStatus = document.getElementById('alertStatus');
const hotelSearchForm = document.getElementById('hotelSearchForm');
const destinationInput = document.getElementById('destinationInput');
const tripDate = document.getElementById('tripDate');
const tripNights = document.getElementById('tripNights');
const tripGuests = document.getElementById('tripGuests');
const tripRooms = document.getElementById('tripRooms');
const tripCheckout = document.getElementById('tripCheckout');
const hotelSearchStatus = document.getElementById('hotelSearchStatus');

// Sichere URL-Zusammensetzung
const API_DOMAIN = "api" + "." + "aladhan" + ".com";
const AUDIO_DOMAIN = "www" + "." + "islamcan" + ".com";

// Mekka Azan Audio setzen
azanAudio.src = "https://" + AUDIO_DOMAIN + "/audio/adhan/azan1.mp3";

let prayerTimes = {};
let allTimings = {};
let audioUnlocked = false;
let notificationRegistrationPromise;
let prayerTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const ALERT_STATE_KEY = 'prayerAlertState';

function readAlertState() {
  try {
    const saved = JSON.parse(localStorage.getItem(ALERT_STATE_KEY) || '{}');
    return saved.date === getTodayDateString() && Array.isArray(saved.ids)
      ? saved
      : { date: getTodayDateString(), ids: [] };
  } catch {
    return { date: getTodayDateString(), ids: [] };
  }
}

let alertState = readAlertState();

function unlockAzanAudio() {
  if (audioUnlocked) return;
  azanAudio.volume = 0;
  azanAudio.play().then(() => {
    azanAudio.pause();
    azanAudio.currentTime = 0;
    azanAudio.volume = 1;
    audioUnlocked = true;
  }).catch(error => {
    azanAudio.volume = 1;
    console.warn('Azan-Audio konnte noch nicht freigeschaltet werden:', error);
  });
}

function registerNotificationWorker() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  if (!notificationRegistrationPromise) {
    notificationRegistrationPromise = navigator.serviceWorker.register('./service-worker.js')
      .catch(error => {
        console.error('Benachrichtigungsdienst konnte nicht gestartet werden:', error);
        return null;
      });
  }
  return notificationRegistrationPromise;
}

function markAlertTriggered(key) {
  if (alertState.date !== getTodayDateString()) {
    alertState = { date: getTodayDateString(), ids: [] };
  }
  if (alertState.ids.includes(key)) return false;
  alertState.ids.push(key);
  localStorage.setItem(ALERT_STATE_KEY, JSON.stringify(alertState));
  return true;
}

// Audio bei JEDEM beliebigen Klick auf die Seite entsperren (wichtig nach Neuladen!)
document.addEventListener('click', event => {
  if (event.target === testBtn) return;
  if (!audioUnlocked && localStorage.getItem('azanEnabled') === 'true') {
    unlockAzanAudio();
  }
});

function getDateParts(date, timeZone) {
  const options = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  };
  try {
    return Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { ...options, timeZone }).formatToParts(date)
        .filter(part => part.type !== 'literal')
        .map(part => [part.type, Number(part.value)])
    );
  } catch (error) {
    console.warn('Zeitzone konnte nicht gelesen werden; verwende die lokale Gerätezeit:', error);
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds()
    };
  }
}

// Heutiges Datum als DD-MM-YYYY in der Zeitzone des ausgewählten Orts.
function getTodayDateString(timeZone = prayerTimezone) {
  const { year, month, day } = getDateParts(new Date(), timeZone);
  return `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`;
}

// 1. Beim Start prüfen, ob schon mal gewählt wurde
window.addEventListener('DOMContentLoaded', () => {
  registerNotificationWorker();
  const userChoice = localStorage.getItem('userChoice');

  if (!userChoice) {
    setupModal.style.display = 'flex';
  } else if (userChoice === 'accepted') {
    loadLocationAndTimes();
  } else {
    locationStatus.innerText = "Standort: Berlin (Standard)";
    fetchTimesByCity("Berlin");
  }
});

// 2. Pop-up: AKZEPTIEREN
acceptBtn.addEventListener('click', async () => {
  unlockAzanAudio();
  let notificationPermission = 'unsupported';
  if ("Notification" in window) {
    try {
      notificationPermission = await Notification.requestPermission();
    } catch (error) {
      console.error('Benachrichtigungsberechtigung konnte nicht angefragt werden:', error);
    }
  }

  localStorage.setItem('userChoice', 'accepted');
  localStorage.setItem('azanEnabled', 'true');

  await registerNotificationWorker();
  if (notificationPermission !== 'granted') {
    alertStatus.textContent = 'Benachrichtigungen sind nicht aktiviert. Erlaube sie in den Browser-Einstellungen, damit dein Handy dich erinnern kann.';
  }

  setupModal.style.display = 'none';
  loadLocationAndTimes();
});

// 3. Pop-up: ABLEHNEN
declineBtn.addEventListener('click', () => {
  localStorage.setItem('userChoice', 'declined');
  localStorage.setItem('azanEnabled', 'false');

  setupModal.style.display = 'none';
  locationStatus.innerText = "Standort: Berlin (Standard)";
  fetchTimesByCity("Berlin");
});

// 4. Standort per GPS ermitteln
function loadLocationAndTimes() {
  if ("geolocation" in navigator) {
    navigator.geolocation.getCurrentPosition(
      pos => {
        locationStatus.innerText = "Standort: Aktuelle GPS-Position";
        fetchTimesByCoords(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        locationStatus.innerText = "Standort: Berlin (Standard)";
        fetchTimesByCity("Berlin");
      }
    );
  } else {
    locationStatus.innerText = "Standort: Berlin (Standard)";
    fetchTimesByCity("Berlin");
  }
}

// 5. Gebetszeiten über GPS-Koordinaten abrufen
async function fetchTimesByCoords(lat, lon) {
  await fetchPrayerTimes(dateStr =>
    `https://${API_DOMAIN}/v1/timings/${dateStr}?latitude=${lat}&longitude=${lon}&method=3`
  );
}

// 6. Gebetszeiten über beliebige Stadt weltweit abrufen
async function fetchTimesByCity(city) {
  timesDiv.innerHTML = "<p class='loading'>Suche Stadt...</p>";
  await fetchPrayerTimes(dateStr =>
    `https://${API_DOMAIN}/v1/timingsByAddress/${dateStr}?address=${encodeURIComponent(city)}&method=3`,
    city
  );
}

async function fetchPrayerTimes(buildUrl, city) {
  try {
    let dateString = getTodayDateString(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    let data;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch(buildUrl(dateString));
      if (!response.ok) throw new Error(`Prayer-time request failed (${response.status})`);
      data = await response.json();
      if (data.code !== 200 || !data.data?.timings) {
        throw new Error(data.status || 'Prayer-time data was unavailable');
      }

      const responseTimezone = data.data.meta?.timezone || prayerTimezone;
      const localDate = getTodayDateString(responseTimezone);
      if (localDate === dateString || attempt === 1) {
        prayerTimezone = responseTimezone;
        if (city) locationStatus.innerText = "Standort: " + city;
        displayTimes(data.data.timings);
        return;
      }
      dateString = localDate;
    }
  } catch (error) {
    console.error('Gebetszeiten konnten nicht geladen werden:', error);
    if (city) {
      timesDiv.innerHTML = "<p class='loading'>Stadt oder Zeiten konnten nicht geladen werden. Schreibweise und Internetverbindung prüfen.</p>";
    } else {
      timesDiv.innerHTML = "<p class='loading'>Gebetszeiten konnten nicht geladen werden. Bitte Internetverbindung prüfen.</p>";
    }
  }
}

// 7. Zeiten anzeigen
function displayTimes(timings) {
  const clean = (t) => t.split(' ')[0];

  allTimings = {
    Fajr: clean(timings.Fajr),
    Sunrise: clean(timings.Sunrise),
    Dhuhr: clean(timings.Dhuhr),
    Asr: clean(timings.Asr),
    Maghrib: clean(timings.Maghrib),
    Isha: clean(timings.Isha)
  };

  prayerTimes = {
    Fajr: allTimings.Fajr,
    Dhuhr: allTimings.Dhuhr,
    Asr: allTimings.Asr,
    Maghrib: allTimings.Maghrib,
    Isha: allTimings.Isha
  };

  timesDiv.innerHTML = Object.entries(prayerTimes)
    .map(([name, time]) => `<div class="prayer-row"><strong>${name}</strong><span>${time}</span></div>`)
    .join('');
}

// 8. Städtesuche per Button oder Enter-Taste
searchBtn.addEventListener('click', () => {
  const city = cityInput.value.trim();
  if (city) fetchTimesByCity(city);
});

cityInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    const city = cityInput.value.trim();
    if (city) fetchTimesByCity(city);
  }
});

hotelSearchForm.addEventListener('submit', () => {
  const arrival = new Date(`${tripDate.value}T12:00:00`);
  const departure = new Date(arrival);
  departure.setDate(departure.getDate() + Number(tripNights.value));
  tripCheckout.value = [
    departure.getFullYear(),
    String(departure.getMonth() + 1).padStart(2, '0'),
    String(departure.getDate()).padStart(2, '0')
  ].join('-');

  hotelSearchStatus.textContent =
    `Suche für ${destinationInput.value.trim()} · ${tripNights.value} Nächte · ${tripGuests.value} Erwachsene · ${tripRooms.value} Zimmer wird auf Booking.com geöffnet.`;
});

function timeToMinutes(timeStr) {
  if (!timeStr) return -1;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function isWithinScheduledMinute(now, time, minutesBefore = 0) {
  const parts = getDateParts(now, prayerTimezone);
  const zonedNow = new Date(Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  ));
  const scheduled = new Date(zonedNow);
  if (typeof time === 'number') {
    if (!Number.isFinite(time)) return false;
    scheduled.setUTCHours(0, time - minutesBefore, 0, 0);
  } else {
    const [hours, minutes] = String(time).split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return false;
    scheduled.setUTCHours(hours, minutes - minutesBefore, 0, 0);
  }
  const elapsed = zonedNow.getTime() - scheduled.getTime();
  return elapsed >= 0 && elapsed < 60_000;
}

// 9. Minutenfenster prüfen, damit kurze Timer-Verzögerungen keinen Alarm überspringen.
setInterval(() => {
  if (!allTimings.Fajr) return;

  const now = new Date();
  const todayKey = getTodayDateString(prayerTimezone);

  // A) Prayer time -> Mekka Azan + mobile notification.
  for (const [prayer, time] of Object.entries(prayerTimes)) {
    const uniqueKey = `${todayKey}_prayer_${prayer}`;
    if (isWithinScheduledMinute(now, time) && markAlertTriggered(uniqueKey)) {
      void triggerPrayerAlert(prayer);
    }
  }

  // B) Mobile notification 20 minutes before the prayer period ends.
  const endTimes = [
    { name: "Fajr", end: timeToMinutes(allTimings.Sunrise) },
    { name: "Dhuhr", end: timeToMinutes(allTimings.Asr) },
    { name: "Asr", end: timeToMinutes(allTimings.Maghrib) },
    { name: "Maghrib", end: timeToMinutes(allTimings.Isha) },
    { name: "Isha", end: 24 * 60 }
  ];

  for (const item of endTimes) {
    const warnKey = `${todayKey}_warning_${item.name}`;
    if (isWithinScheduledMinute(now, item.end, 20) && markAlertTriggered(warnKey)) {
      void trigger20MinWarning(item.name);
    }
  }
}, 2000);

// Handy-Benachrichtigung & Mekka Azan bei Gebetsbeginn
function triggerPrayerAlert(prayerName) {
  const notificationPromise = sendMobileNotification(
    `Gebetszeit: ${prayerName}`,
    `Es ist jetzt Zeit für das ${prayerName}-Gebet.`
  );

  if (localStorage.getItem('azanEnabled') === 'true') {
    azanAudio.volume = 1;
    azanAudio.currentTime = 0;
    azanAudio.play()
      .then(() => {
        audioUnlocked = true;
        stopAzanBtn.style.display = 'inline-block';
      })
      .catch(error => {
        console.error('Azan konnte nicht abgespielt werden. Tippe auf „Mekka Azan testen“:', error);
      });
  }
  return notificationPromise;
}

// Handy-Benachrichtigung 20 Minuten vor Ende
function trigger20MinWarning(prayerName) {
  return sendMobileNotification(
    "Nur noch 20 Minuten!",
    `Hey, nur noch 20 Minuten für ${prayerName} – mach schnell noch!`
  );
}

// Service-Worker-Benachrichtigungen erscheinen in der mobilen Systemoberfläche.
async function sendMobileNotification(title, bodyText) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;

  const options = {
    body: bodyText,
    vibrate: [250, 100, 250],
    tag: `prayer-${title}`,
    renotify: true
  };
  try {
    const registration = await registerNotificationWorker();
    if (registration) {
      await registration.showNotification(title, options);
    } else {
      new Notification(title, options);
    }
    return true;
  } catch (error) {
    console.error('Mobile Benachrichtigung konnte nicht angezeigt werden:', error);
    return false;
  }
}

// 10. Test-Button: fragt die Berechtigung bei einer Benutzeraktion an.
testBtn.addEventListener('click', async () => {
  const isAccepted = localStorage.getItem('userChoice') === 'accepted';
  const isAzanOn = localStorage.getItem('azanEnabled') === 'true';

  if (!isAccepted || !isAzanOn) {
    setupModal.style.display = 'flex';
    return;
  }

  unlockAzanAudio();
  if ('Notification' in window && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch (error) {
      console.error('Benachrichtigungsberechtigung konnte nicht angefragt werden:', error);
    }
  }
  if (!('Notification' in window)) {
    alertStatus.textContent = 'Dieser Browser unterstützt keine Benachrichtigungen.';
  } else if (Notification.permission !== 'granted') {
    alertStatus.textContent = 'Benachrichtigungen sind blockiert. Aktiviere sie in den Browser-Einstellungen.';
  }

  const testResults = await Promise.all([
    triggerPrayerAlert("Test-Gebet"),
    trigger20MinWarning("Test-Gebet")
  ]);
  if (testResults.every(Boolean)) {
    alertStatus.textContent = 'Test-Erinnerungen wurden gesendet.';
  } else if ('Notification' in window && Notification.permission === 'granted') {
    alertStatus.textContent = 'Test-Erinnerung fehlgeschlagen. Prüfe Browser-Benachrichtigungen und Internetverbindung.';
  }
});

stopAzanBtn.addEventListener('click', () => {
  azanAudio.pause();
  azanAudio.currentTime = 0;
  stopAzanBtn.style.display = 'none';
});

// 11. Privacy Policy & Reset Steuerung
document.getElementById('openPrivacy').addEventListener('click', (e) => {
  e.preventDefault();
  privacyModal.style.display = 'flex';
});

document.getElementById('modalPrivacyLink').addEventListener('click', (e) => {
  e.preventDefault();
  privacyModal.style.display = 'flex';
});

document.getElementById('closePrivacy').addEventListener('click', () => {
  privacyModal.style.display = 'none';
});

document.getElementById('resetSettings').addEventListener('click', (e) => {
  e.preventDefault();
  localStorage.clear();
  location.reload();
});
