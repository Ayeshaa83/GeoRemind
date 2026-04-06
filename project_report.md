# System Architecture and Implementation Report

## 1. Introduction & Proposed System Overview

**Project Name:** GeoRemind — Location-Based Cloud Reminder App

The proposed system is a full-stack, location-based reminder application designed to trigger notifications based on geographical proximity rather than time. Unlike traditional reminder applications that alert users at a specific hour, GeoRemind utilizes continuous location tracking to notify users when they enter a predefined physical radius (e.g., "Remind me to buy groceries when I am near the supermarket").

### 1.1 Core Objectives
- Allow users to drop pins or search for locations to set spatial reminders.
- Provide a secure, authenticated environment so that personal reminders are kept private.
- Continuously monitor the user's real-world location and compute distances effectively without overwhelming the client application.
- Deliver real-time alerts or modal pop-ups when the user breaches the geofence of an active reminder.

### 1.2 High-Level Architecture
The system adopts a modern Client-Server architecture utilizing a lightweight frontend and a RESTful backend connected to a robust cloud database.

```mermaid
graph TD
    A[Frontend: HTML/CSS/JS] <-->|REST API / JSON| B(Backend: Python Flask)
    A <-->|Maps & Autocomplete| C[Google Maps API]
    A <-->|Auth Tokens| D[(Supabase Auth & PostgreSQL)]
    B <-->|CRUD & RLS Data| D
```

---

## 2. Implementation Details

### 2.1 Technology Stack
- **Frontend**: Vanilla HTML5, CSS3, JavaScript (ES6+).
- **Backend Framework**: Python with Flask.
- **Database & Identity**: Supabase (PostgreSQL & Supabase Auth). *Note: The system recently migrated from Firebase to Supabase for enhanced Row Level Security (RLS) and relational data management.*
- **Mapping & Geocoding**: Google Maps JavaScript API, Google Places API.

### 2.2 Frontend Implementation
The frontend is responsible for the user interface, mapping, and location polling.

1. **User Interface (UI/UX):**
   - Implements a modern "glassmorphism" aesthetic with responsive dark-themed design.
   - Utilizes CSS animations for smooth transitions, specifically for the triggered reminder modal popups.
2. **Mapping Integration:**
   - Embeds Google Maps using the **Maps JavaScript API**.
   - Integrates the **Places API** autocomplete feature to allow users to easily search for landmarks or addresses where they want the reminder triggered.
3. **Geolocation Tracking:**
   - Leverages the browser's native `navigator.geolocation` API to continuously track the user's latitude and longitude.
   - Periodically sends the current coordinates securely to the backend to evaluate against active reminders.

### 2.3 Backend Implementation
The backend acts as the secure intermediary, validating data, performing complex spatial calculations, and enforcing access rules.

1. **REST API (Flask):**
   - Exposes endpoints to manage reminders (`/add_reminder`, `/reminders`, `/reminder/<id>`) and evaluate locations (`/check_location`).
   - Uses `flask-cors` to manage Cross-Origin Resource Sharing.
2. **Spatial Calculation (Haversine Formula):**
   - Instead of relying on heavy GIS databases for simple proximity checks, the backend implements the **Haversine formula**. This mathematical algorithm calculates the great-circle distance between two points on a sphere given their longitudes and latitudes.
   - When the frontend sends the user's current location to `/check_location`, the backend iteratively processes the user's active reminders, using the Haversine calculation to see if `Current Distance <= Reminder Radius`.
3. **Authentication Middleware:**
   - Custom `@require_auth` decorators ensure all protected routes validate a JWT token passed in the `Authorization: Bearer <token>` header.
   - The token is verified against Supabase Auth, mapping requests to specific `user_id`s.

### 2.4 Database and Security Implementation (Supabase)
1. **Schema Details (`reminders` table):**
   - `id`: UUID (Primary Key)
   - `user_id`: UUID (Foreign Key linking to Supabase Auth users)
   - `message`: Text (The reminder content)
   - `latitude` / `longitude`: Float (Coordinates of the reminder)
   - `radius`: Float (Geofence radius in meters)
   - `location_name`: String
   - `triggered`: Boolean (State flag)
   - `created_at`: Timestamp
2. **Row Level Security (RLS):**
   - The database enforces RLS policies limiting data access.
   - Users can only `INSERT`, `SELECT`, `UPDATE`, or `DELETE` rows where `user_id` matches their authenticated `uid`. This ensures multi-tenant security offloading privacy rules directly to the database layer.

---

## 3. System Workflow: Setting and Triggering a Reminder

1. **Authentication:** The user logs in via the client. Supabase returns a JWT, which the client stores (e.g., in localStorage) and attaches to subsequent API requests.
2. **Creation:**
    - User types a location into the Google Maps autocomplete field.
    - Sets a reminder message and a radius (e.g., 500 meters).
    - Client POSTs to `/add_reminder`. Database saves the record under the user's ID.
3. **Monitoring:**
    - As the user moves, the frontend grabs the device location and POSTs it to `/check_location`.
4. **Triggering:**
    - The Flask backend fetches all `triggered=False` reminders for that user.
    - Uses the Haversine formula to check proximity.
    - If proximity is reached, it marks the reminder `triggered=True` in the database to prevent duplicate alerts.
    - The backend returns the triggered reminder object.
5. **Notification:**
    - The frontend receives the response and renders an animated modal pop-up and native browser notifications to alert the user.
