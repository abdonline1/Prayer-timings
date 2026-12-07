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

// Sichere URL-Zusammensetzung
const API_DOMAIN = "api" + "." + "aladhan" + ".com";
const AUDIO_DOMAIN = "www" + "." + "islamcan" + ".com";

// Mekka Azan Audio setzen
azanAudio.src = "https://" + AUDIO_DOMAIN + "/audio/adhan/azan1.mp3";

let prayerTimes = {};
let allTimings = {};
let triggeredToday = {}; // Merkt sich, welche Gebete heute schon gespielt wurden
let warnedPrayers = {};
let audioUnlocked = false;

// Audio bei JEDEM beliebigen Klick auf die Seite entsperren (wichtig nach Neuladen!)
document.addEventListener('click', () => {
  if (!audioUnlocked && localStorage.getItem('azanEnabled') === 'true') {
    azanAudio.volume = 0;
    azanAudio.play().then(() => {
      azanAudio.pause();
      azanAudio.currentTime = 0;
      azanAudio.volume = 1;
      audioUnlocked = true;
    }).catch(() => {});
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
  if ("Notification" in window) {
    await Notification.requestPermission();
  }

  localStorage.setItem('userChoice', 'accepted');
  localStorage.setItem('azanEnabled', 'true');

  // Audio beim Browser entsperren
  azanAudio.volume = 0;
  azanAudio.play().then(() => {
    azanAudio.pause();
    azanAudio.currentTime = 0;
    azanAudio.volume = 1;
    audioUnlocked = true;
  }).catch(() => {});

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

// 9. Zuverlässige Prüfung (verpasst keine Sekunde mehr!)
setInterval(() => {
  if (!allTimings.Fajr) return;

  const now = new Date();
  const todayKey = getTodayDateString();
  const currentTime = now.toTimeString().slice(0, 5); // "HH:MM"
  const currentMins = now.getHours() * 60 + now.getMinutes();

  // A) Gebetsbeginn -> Mekka Azan + Handy-Nachricht (egal bei welcher Sekunde der Minute!)
  for (const [prayer, time] of Object.entries(prayerTimes)) {
    const uniqueKey = `${todayKey}_${prayer}`;
    if (currentTime === time && !triggeredToday[uniqueKey]) {
      triggeredToday[uniqueKey] = true;
      triggerPrayerAlert(prayer);
    }
  }

  // B) 20 Minuten vor Ende der Gebetszeit -> Handy-Nachricht
  const endTimes = [
    { name: "Fajr", end: timeToMinutes(allTimings.Sunrise) },
    { name: "Dhuhr", end: timeToMinutes(allTimings.Asr) },
    { name: "Asr", end: timeToMinutes(allTimings.Maghrib) },
    { name: "Maghrib", end: timeToMinutes(allTimings.Isha) },
    { name: "Isha", end: 24 * 60 }
  ];

  for (const item of endTimes) {
    const diff = item.end - currentMins;
    const warnKey = `${todayKey}_warn_${item.name}`;
    if (diff === 20 && !warnedPrayers[warnKey]) {
      warnedPrayers[warnKey] = true;
      trigger20MinWarning(item.name);
    }
  }
}, 2000);

// Handy-Benachrichtigung & Mekka Azan bei Gebetsbeginn
function triggerPrayerAlert(prayerName) {
  sendMobileNotification(
    `Gebetszeit: ${prayerName}`,
    `Es ist jetzt Zeit für das ${prayerName}-Gebet.`
  );

  if (localStorage.getItem('azanEnabled') === 'true') {
    azanAudio.volume = 1;
    azanAudio.currentTime = 0;
    azanAudio.play()
      .then(() => { stopAzanBtn.style.display = 'inline-block'; })
      .catch(() => {
        console.log("Autoplay vom Browser blockiert – einmal auf die Seite klicken.");
      });
  }
}

// Handy-Benachrichtigung 20 Minuten vor Ende
function trigger20MinWarning(prayerName) {
  sendMobileNotification(
    "Nur noch 20 Minuten!",
    `Hey, nur noch 20 Minuten für ${prayerName} – mach schnell noch!`
  );
}

// Zentrale Funktion für Handy- & System-Benachrichtigungen
function sendMobileNotification(title, bodyText) {
  if (!("Notification" in window)) return;

  if (Notification.permission === "granted") {
    new Notification(title, {
      body: bodyText,
      vibrate: [200, 100, 200]
    });
  } else if (Notification.permission !== "denied") {
    Notification.requestPermission().then(permission => {
      if (permission === "granted") {
        new Notification(title, { body: bodyText, vibrate: [200, 100, 200] });
      }
    });
  }
}

// 10. Test-Button: Öffnet Pop-up IMMER wieder, solange noch nicht akzeptiert wurde!
testBtn.addEventListener('click', () => {
  const isAccepted = localStorage.getItem('userChoice') === 'accepted';
  const isAzanOn = localStorage.getItem('azanEnabled') === 'true';

  if (!isAccepted || !isAzanOn) {
    setupModal.style.display = 'flex';
    return;
  }

  triggerPrayerAlert("Test-Gebet");
  trigger20MinWarning("Test-Gebet");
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
