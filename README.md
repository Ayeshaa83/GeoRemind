# GeoRemind — Location-Based Cloud Reminder App

A full-stack web app where reminders trigger based on your geographical location instead of time. Built with Flask, Supabase, and Google Maps API.

## Quick Start

### Prerequisites

- Python 3.9+
- Google Maps API Key (with **Places API** and **Maps JavaScript API** enabled)
- Supabase account with a project

### 1. Supabase Setup

1. Go to [Supabase Dashboard](https://supabase.com/dashboard/) → your project
2. Navigate to **Project Settings → API**
3. Copy your project **URL** and **anon public key**
4. Open `.env` and set:
   ```
   SUPABASE_URL=your_project_url
   SUPABASE_KEY=your_anon_key
   ```
5. Ensure you have a `reminders` table with the correct schema (see `backend/app.py` for details).

### 2. Google Maps API Key

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Enable **Maps JavaScript API** and **Places API**
3. Create an API key (or use an existing one)
4. Open `.env` and set:
   ```
   GOOGLE_MAPS_API_KEY=your_actual_key_here
   ```

### 3. Install Dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 4. Run the App

```bash
# Locally
cd backend
python app.py

# For Production (using Gunicorn)
gunicorn --bind 0.0.0.0:$PORT backend.app:app
```

Open **http://localhost:5000** in your browser.

## Architecture

```
Frontend (HTML/CSS/JS)  →  Flask Backend (REST API)  →  Supabase
       ↕                          ↕
 Browser Geolocation       Haversine Distance Calc
 Google Maps Places        Trigger Notifications
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/add_reminder` | Create a new location-based reminder |
| `POST` | `/check_location` | Check if user is near any active reminders |
| `GET`  | `/reminders` | List all reminders |
| `DELETE` | `/reminder/<id>` | Delete a specific reminder |
| `GET`  | `/api/config` | Get frontend configuration |
| `GET`  | `/api/supabase-config` | Get Supabase configuration |

## Features

- 📍 **Location-based triggers** using Haversine formula
- 🗺️ **Google Maps** autocomplete & dark-themed map preview
- ☁️ **Supabase** real-time storage & authentication
- 🔔 **Browser notifications** on trigger
- ✨ **Modern UI** — glass morphism, animations, dark theme
- 📱 **Responsive** design

## Deployment

This app is ready for deployment on **Render** or **Railway**.
1. Connect your GitHub repository.
2. Set the build command to `pip install -r backend/requirements.txt`.
3. Set the start command to `gunicorn backend.app:app`.
4. Add all environment variables from `.env` to the service settings.
