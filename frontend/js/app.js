/**
 * app.js — Main application logic with Supabase Authentication
 * Handles auth state, reminder CRUD, location polling, and notifications.
 */

const API_BASE = window.location.origin;

let checkLocationInterval = null;
let reminders = [];
let mapsApiKey = "";
let currentUser = null;
let authToken = null;
let supabaseClient = null;

// ── Initialization ───────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
    // Load Supabase config & initialize
    await initSupabase();
});

// ── Supabase Init ────────────────────────────────────────────────────────────

async function initSupabase() {
    try {
        const res = await fetch(`${API_BASE}/api/supabase-config`);
        const config = await res.json();

        if (!config.supabaseUrl || !config.supabaseKey) {
            console.error("Supabase config is empty.");
            return;
        }

        supabaseClient = window.supabase.createClient(config.supabaseUrl, config.supabaseKey);

        // Listen for auth state changes
        supabaseClient.auth.onAuthStateChange(async (event, session) => {
            if (event === 'SIGNED_OUT' || !session) {
                // Not logged in → redirect to login
                window.location.href = "/login";
                return;
            }

            currentUser = session.user;
            authToken = session.access_token;

            // Update user profile UI
            updateUserProfile(currentUser);

            // Now initialize the app
            await loadConfig();
            requestNotificationPermission();
            await fetchReminders();

            // Start tracking only when auth is established
            if (!checkLocationInterval) {
                startTracking();
            }

            // Setup listeners once
            setupListeners();
        });

        // Trigger an initial check
        const { data } = await supabaseClient.auth.getSession();
        if (!data.session) {
            window.location.href = "/login";
        }

    } catch (err) {
        console.error("Supabase init failed:", err);
        showToast("error", "Init Error", "Failed to initialize app.");
    }
}

let listenersAttached = false;

function setupListeners() {
    if (listenersAttached) return;

    const form = document.getElementById("reminder-form");
    form.addEventListener("submit", handleAddReminder);

    const radiusSlider = document.getElementById("radius-slider");
    const radiusValue = document.getElementById("radius-value");
    radiusSlider.addEventListener("input", () => {
        radiusValue.textContent = `${radiusSlider.value}m`;
    });

    document.addEventListener("placeSelected", (e) => {
        document.getElementById("selected-location-info").textContent =
            `📍 ${e.detail.name}`;
        document
            .getElementById("selected-location-info")
            .classList.add("visible");
    });

    listenersAttached = true;
}

// ── User Profile ─────────────────────────────────────────────────────────────

function updateUserProfile(user) {
    const profileEl = document.getElementById("user-profile");
    const avatarEl = document.getElementById("user-avatar");
    const nameEl = document.getElementById("user-name");
    const emailEl = document.getElementById("user-email");

    profileEl.style.display = "flex";

    const displayName = user.user_metadata?.full_name || user.email?.split("@")[0] || "User";
    nameEl.textContent = displayName;
    emailEl.textContent = user.email || "";
    avatarEl.textContent = displayName.charAt(0).toUpperCase();
}

async function handleLogout() {
    try {
        await supabaseClient.auth.signOut();
        window.location.href = "/login";
    } catch (err) {
        showToast("error", "Logout Error", err.message);
    }
}

// Make handleLogout globally accessible
window.handleLogout = handleLogout;

// ── Authenticated Fetch Helper ───────────────────────────────────────────────

async function authFetch(url, options = {}) {
    if (!authToken) {
        throw new Error("Not authenticated");
    }
    const headers = {
        ...(options.headers || {}),
        Authorization: `Bearer ${authToken}`,
    };
    if (options.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }
    return fetch(url, { ...options, headers });
}

// ── Config ───────────────────────────────────────────────────────────────────

async function loadConfig() {
    try {
        const res = await fetch(`${API_BASE}/api/config`);
        const data = await res.json();
        mapsApiKey = data.googleMapsApiKey;

        if (mapsApiKey && !window.google) {
            const script = document.createElement("script");
            script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsApiKey}&libraries=places&callback=initMap`;
            script.async = true;
            script.defer = true;
            document.head.appendChild(script);
        } else if (!mapsApiKey) {
            showToast("warning", "No API Key", "Google Maps not configured. Location search won't work.");
        }
    } catch (err) {
        console.error("Failed to load config:", err);
    }
}

// ── Notifications ────────────────────────────────────────────────────────────

function requestNotificationPermission() {
    if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission();
    }
}

function sendBrowserNotification(title, body) {
    if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, {
            body,
            icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='0.9em' font-size='80'>📍</text></svg>",
        });
    }
}

// ── Tracking ─────────────────────────────────────────────────────────────────

function startTracking() {
    const statusEl = document.getElementById("tracking-status");
    const statusText = document.getElementById("tracking-text");

    // Only start if not already polling in location.js checking
    LocationTracker.start(
        (pos) => {
            statusEl.classList.add("active");
            statusText.textContent = "Tracking active";
            checkLocationInterval = true;
            checkLocation(pos.latitude, pos.longitude);
        },
        (errorMsg) => {
            statusEl.classList.remove("active");
            statusText.textContent = "Tracking off";
            showToast("warning", "Location Error", errorMsg);
            checkLocationInterval = false;
        }
    );
}

// ── Add Reminder ─────────────────────────────────────────────────────────────

async function handleAddReminder(e) {
    e.preventDefault();

    const messageInput = document.getElementById("reminder-message");
    const radiusSlider = document.getElementById("radius-slider");
    const submitBtn = document.getElementById("submit-btn");
    const selectedPlace = MapManager.getSelectedPlace();

    const message = messageInput.value.trim();
    if (!message) {
        showToast("warning", "Missing Message", "Please enter a reminder message.");
        messageInput.focus();
        return;
    }

    if (!selectedPlace) {
        showToast("warning", "No Location", "Please search and select a location.");
        document.getElementById("location-input").focus();
        return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span>Adding...';

    try {
        const res = await authFetch(`${API_BASE}/add_reminder`, {
            method: "POST",
            body: JSON.stringify({
                message,
                latitude: selectedPlace.latitude,
                longitude: selectedPlace.longitude,
                radius: parseInt(radiusSlider.value, 10),
                locationName: selectedPlace.name,
            }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to add reminder");

        showToast("success", "Reminder Added", `"${message}" saved successfully!`);

        messageInput.value = "";
        radiusSlider.value = 100;
        document.getElementById("radius-value").textContent = "100m";
        document.getElementById("selected-location-info").classList.remove("visible");
        MapManager.clearSelection();

        await fetchReminders();
    } catch (err) {
        showToast("error", "Error", err.message);
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = "✨ Add Reminder";
    }
}

// ── Fetch Reminders ──────────────────────────────────────────────────────────

async function fetchReminders() {
    try {
        const res = await authFetch(`${API_BASE}/reminders`);
        const data = await res.json();
        reminders = data.reminders || [];
        renderReminders();
    } catch (err) {
        console.error("Failed to fetch reminders:", err);
    }
}

// ── Render Reminders ─────────────────────────────────────────────────────────

function renderReminders() {
    const listEl = document.getElementById("reminders-list");
    const countEl = document.getElementById("reminder-count");

    countEl.textContent = `${reminders.length} reminder${reminders.length !== 1 ? "s" : ""}`;

    if (reminders.length === 0) {
        listEl.innerHTML = `
      <div class="reminder-empty">
        <div class="empty-icon">📍</div>
        <p>No reminders yet. Create one above!</p>
      </div>`;
        return;
    }

    listEl.innerHTML = reminders
        .map(
            (r) => `
    <div class="reminder-item ${r.triggered ? "triggered" : ""}" data-id="${r.id}">
      <div class="reminder-message">${escapeHtml(r.message)}</div>
      <div class="reminder-meta">
        <span class="reminder-tag">📍 ${escapeHtml(r.location_name || "Unknown")}</span>
        <span class="reminder-tag">📏 ${r.radius}m radius</span>
      </div>
      <div class="reminder-actions">
        <span class="status-badge ${r.triggered ? "triggered" : "active"}">${r.triggered ? "✅ Triggered" : "🔵 Active"
                }</span>
        <button class="btn-delete" onclick="deleteReminder('${r.id}')">
          🗑 Delete
        </button>
      </div>
    </div>`
        )
        .join("");
}

// ── Check Location ───────────────────────────────────────────────────────────

async function checkLocation(lat, lng) {
    try {
        const res = await authFetch(`${API_BASE}/check_location`, {
            method: "POST",
            body: JSON.stringify({ latitude: lat, longitude: lng }),
        });

        const data = await res.json();

        if (data.triggered && data.triggered.length > 0) {
            data.triggered.forEach((r) => {
                showToast("success", "🔔 Reminder Triggered!", `${r.message} (${r.distance}m away)`);
                sendBrowserNotification("📍 Reminder Triggered!", r.message);
                showReminderModal(r.message, Math.round(r.distance));
            });
            await fetchReminders();
        }
    } catch (err) {
        console.error("Location check failed:", err);
    }
}

// ── Delete Reminder ──────────────────────────────────────────────────────────

async function deleteReminder(id) {
    try {
        const res = await authFetch(`${API_BASE}/reminder/${id}`, {
            method: "DELETE",
        });

        if (!res.ok) {
            const data = await res.json();
            throw new Error(data.error || "Delete failed");
        }

        showToast("info", "Deleted", "Reminder removed.");
        await fetchReminders();
    } catch (err) {
        showToast("error", "Error", err.message);
    }
}

// ── Toast Notifications ──────────────────────────────────────────────────────

function showToast(type, title, message, duration = 5000) {
    const container = document.getElementById("toast-container");
    const icons = { success: "✅", info: "ℹ️", warning: "⚠️", error: "❌" };
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.innerHTML = `
    <span class="toast-icon">${icons[type] || "ℹ️"}</span>
    <div class="toast-content">
        <div class="toast-title">${escapeHtml(title)}</div>
        <div class="toast-message">${escapeHtml(message)}</div>
    </div>
    <button class="toast-close" onclick="this.parentElement.remove()">✕</button>
  `;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add("removing");
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// ── Modal ────────────────────────────────────────────────────────────────────

function showReminderModal(message, distance) {
    const modal = document.getElementById("reminder-modal");
    document.getElementById("modal-message").textContent = message;
    document.getElementById("modal-meta").textContent = `📍 ${distance}m away`;
    modal.classList.remove("hidden");
}

window.closeReminderModal = function () {
    document.getElementById("reminder-modal").classList.add("hidden");
}

// ── Utility ──────────────────────────────────────────────────────────────────

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}
