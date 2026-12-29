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

// Sichere URL-Zusammensetzung
const API_DOMAIN = "api" + "." + "aladhan" + ".com";
const AUDIO_DOMAIN = "www" + "." + "islamcan" + ".com";

// Mekka Azan Audio setzen
azanAudio.src = "https://" + AUDIO_DOMAIN + "/audio/adhan/azan1.mp3";

let prayerTimes = {};
let allTimings = {};
let audioUnlocked = false;
let notificationRegistrationPromise;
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

// Heutiges Datum als DD-MM-YYYY
function getTodayDateString() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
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
  try {
    const dateStr = getTodayDateString();
    const apiUrl = `https://${API_DOMAIN}/v1/timings/${dateStr}?latitude=${lat}&longitude=${lon}&method=3`;
    const res = await fetch(apiUrl);
    const data = await res.json();
    if (data.code === 200) {
      displayTimes(data.data.timings);
    } else {
      timesDiv.innerHTML = "<p class='loading'>Zeiten konnten nicht geladen werden.</p>";
    }
  } catch (error) {
    timesDiv.innerHTML = "<p class='loading'>Netzwerkfehler beim Laden der Zeiten.</p>";
  }
}

// 6. Gebetszeiten über beliebige Stadt weltweit abrufen
async function fetchTimesByCity(city) {
  try {
    timesDiv.innerHTML = "<p class='loading'>Suche Stadt...</p>";
    const dateStr = getTodayDateString();
    const apiUrl = `https://${API_DOMAIN}/v1/timingsByAddress/${dateStr}?address=${encodeURIComponent(city)}&method=3`;
    const res = await fetch(apiUrl);
    const data = await res.json();

    if (data.code === 200) {
      locationStatus.innerText = "Standort: " + city;
      displayTimes(data.data.timings);
    } else {
      timesDiv.innerHTML = "<p class='loading'>Stadt nicht gefunden. Bitte Schreibweise prüfen.</p>";
    }
  } catch (error) {
    timesDiv.innerHTML = "<p class='loading'>Fehler beim Laden der Stadt. Bitte Internet prüfen.</p>";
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

function timeToMinutes(timeStr) {
  if (!timeStr) return -1;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function isWithinScheduledMinute(now, time, minutesBefore = 0) {
  const scheduled = new Date(now);
  if (typeof time === 'number') {
    if (!Number.isFinite(time)) return false;
    scheduled.setHours(0, time - minutesBefore, 0, 0);
  } else {
    const [hours, minutes] = String(time).split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return false;
    scheduled.setHours(hours, minutes - minutesBefore, 0, 0);
  }
  const elapsed = now.getTime() - scheduled.getTime();
  return elapsed >= 0 && elapsed < 60_000;
}

// 9. Minutenfenster prüfen, damit kurze Timer-Verzögerungen keinen Alarm überspringen.
setInterval(() => {
  if (!allTimings.Fajr) return;

  const now = new Date();
  const todayKey = getTodayDateString();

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
