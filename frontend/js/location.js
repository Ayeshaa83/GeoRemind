/**
 * location.js — Geolocation tracking module
 * Handles browser geolocation permissions, continuous tracking, and periodic polling.
 */

const LocationTracker = (() => {
  let watchId = null;
  let currentPosition = null;
  let pollInterval = null;
  let onPositionUpdate = null;
  let onError = null;
  let isTracking = false;

  const POLL_INTERVAL_MS = 30000; // 30 seconds

  const geoOptions = {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 5000,
  };

  /**
   * Start continuous geolocation tracking.
   * @param {Function} onUpdate  — called with {latitude, longitude, accuracy}
   * @param {Function} onErr     — called with error message string
   */
  function start(onUpdate, onErr) {
    if (!navigator.geolocation) {
      onErr && onErr("Geolocation is not supported by your browser.");
      return;
    }

    onPositionUpdate = onUpdate;
    onError = onErr;

    // Watch position continuously
    watchId = navigator.geolocation.watchPosition(
      handleSuccess,
      handleError,
      geoOptions
    );

    // Also poll at intervals to send to backend
    pollInterval = setInterval(() => {
      if (currentPosition && onPositionUpdate) {
        onPositionUpdate(currentPosition);
      }
    }, POLL_INTERVAL_MS);

    isTracking = true;
  }

  function handleSuccess(position) {
    currentPosition = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
    };

    if (onPositionUpdate) {
      onPositionUpdate(currentPosition);
    }
  }

  function handleError(error) {
    let message;
    switch (error.code) {
      case error.PERMISSION_DENIED:
        message = "Location permission denied. Please enable it in browser settings.";
        break;
      case error.POSITION_UNAVAILABLE:
        message = "Location information is unavailable.";
        break;
      case error.TIMEOUT:
        message = "Location request timed out.";
        break;
      default:
        message = "An unknown error occurred while getting location.";
    }

    if (onError) onError(message);
  }

  /** Stop tracking */
  function stop() {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
    isTracking = false;
    currentPosition = null;
  }

  /** Get the most recent position synchronously */
  function getCurrent() {
    return currentPosition;
  }

  function getIsTracking() {
    return isTracking;
  }

  return { start, stop, getCurrent, isTracking: getIsTracking };
})();
