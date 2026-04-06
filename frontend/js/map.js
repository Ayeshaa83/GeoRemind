/**
 * map.js — Google Maps integration module
 * Handles Places Autocomplete and map preview with marker.
 */

const MapManager = (() => {
    let map = null;
    let marker = null;
    let autocomplete = null;
    let selectedPlace = null;
    let isLoaded = false;

    /**
     * Initialize the map and autocomplete.
     * Called after the Google Maps script has loaded.
     */
    function init() {
        // Initialize the map preview
        const mapEl = document.getElementById("map");
        if (!mapEl) return;

        map = new google.maps.Map(mapEl, {
            center: { lat: 20.5937, lng: 78.9629 }, // Default: India center
            zoom: 4,
            disableDefaultUI: true,
            zoomControl: true,
            mapTypeControl: false,
            streetViewControl: false,
            styles: getMapStyles(),
        });

        // Initialize Places Autocomplete
        const locationInput = document.getElementById("location-input");
        if (!locationInput) return;

        autocomplete = new google.maps.places.Autocomplete(locationInput, {
            fields: ["formatted_address", "geometry", "name"],
        });

        autocomplete.addListener("place_changed", () => {
            const place = autocomplete.getPlace();

            if (!place.geometry || !place.geometry.location) {
                selectedPlace = null;
                return;
            }

            selectedPlace = {
                name: place.name || place.formatted_address,
                address: place.formatted_address,
                latitude: place.geometry.location.lat(),
                longitude: place.geometry.location.lng(),
            };

            // Update map
            const latLng = place.geometry.location;
            map.setCenter(latLng);
            map.setZoom(15);

            // Update marker
            if (marker) marker.setMap(null);
            marker = new google.maps.Marker({
                position: latLng,
                map: map,
                animation: google.maps.Animation.DROP,
                icon: {
                    path: google.maps.SymbolPath.CIRCLE,
                    scale: 10,
                    fillColor: "#6c63ff",
                    fillOpacity: 1,
                    strokeColor: "#ffffff",
                    strokeWeight: 3,
                },
            });

            // Dispatch custom event so app.js knows a place was selected
            document.dispatchEvent(
                new CustomEvent("placeSelected", { detail: selectedPlace })
            );

            // Show map, hide placeholder
            document.getElementById("map-placeholder")?.classList.add("hidden");
            mapEl.classList.remove("hidden");
        });

        isLoaded = true;
    }

    /** Get currently selected place data */
    function getSelectedPlace() {
        return selectedPlace;
    }

    /** Clear the selection */
    function clearSelection() {
        selectedPlace = null;
        if (marker) {
            marker.setMap(null);
            marker = null;
        }
        const locationInput = document.getElementById("location-input");
        if (locationInput) locationInput.value = "";
        document.getElementById("map-placeholder")?.classList.remove("hidden");
        document.getElementById("map")?.classList.add("hidden");
        if (map) {
            map.setCenter({ lat: 20.5937, lng: 78.9629 });
            map.setZoom(4);
        }
    }

    /** Return dark-themed map styles */
    function getMapStyles() {
        return [
            { elementType: "geometry", stylers: [{ color: "#1d1d3a" }] },
            { elementType: "labels.text.stroke", stylers: [{ color: "#1d1d3a" }] },
            { elementType: "labels.text.fill", stylers: [{ color: "#746ca8" }] },
            {
                featureType: "administrative.locality",
                elementType: "labels.text.fill",
                stylers: [{ color: "#a8a8c8" }],
            },
            {
                featureType: "poi",
                elementType: "labels.text.fill",
                stylers: [{ color: "#746ca8" }],
            },
            {
                featureType: "poi.park",
                elementType: "geometry",
                stylers: [{ color: "#1a2e1a" }],
            },
            {
                featureType: "road",
                elementType: "geometry",
                stylers: [{ color: "#2a2a50" }],
            },
            {
                featureType: "road",
                elementType: "geometry.stroke",
                stylers: [{ color: "#1d1d3a" }],
            },
            {
                featureType: "road.highway",
                elementType: "geometry",
                stylers: [{ color: "#3a3a60" }],
            },
            {
                featureType: "transit",
                elementType: "geometry",
                stylers: [{ color: "#2a2a50" }],
            },
            {
                featureType: "water",
                elementType: "geometry",
                stylers: [{ color: "#0e0e2a" }],
            },
            {
                featureType: "water",
                elementType: "labels.text.fill",
                stylers: [{ color: "#4a4a7a" }],
            },
        ];
    }

    return { init, getSelectedPlace, clearSelection };
})();

/** Global callback for Google Maps script */
function initMap() {
    MapManager.init();
}
