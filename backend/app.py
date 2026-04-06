"""
Flask REST API for Location-Based Cloud Reminder App.
Includes Supabase Authentication middleware and per-user reminders.
"""

import os
from datetime import datetime, timezone
from functools import wraps

import os
from datetime import datetime, timezone
from functools import wraps

from dotenv import load_dotenv
# Load environment variables FIRST before importing supabase_config
load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"), override=True)

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from supabase_config import supabase
from haversine import haversine

app = Flask(
    __name__,
    static_folder=os.path.join(os.path.dirname(__file__), "..", "frontend"),
    static_url_path="",
)
CORS(app)


# ── Helpers ─────────────────────────────────────────────────────────────────

def require_db():
    """Return an error response if Supabase is not configured."""
    if supabase is None:
        return jsonify({
            "error": "Supabase not configured. Check your .env file and restart."
        }), 503
    return None


def require_auth(f):
    """Decorator that verifies the Supabase JWT token from the Authorization header."""
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing or invalid Authorization header"}), 401

        token = auth_header.split("Bearer ")[1]
        try:
            # Get the user using the provided access token
            user_response = supabase.auth.get_user(token)
            if not user_response.user:
                return jsonify({"error": "Invalid or expired token"}), 401
            
            # Attach user ID to the request
            request.uid = user_response.user.id
        except Exception as e:
            return jsonify({"error": f"Invalid token: {str(e)}"}), 401

        return f(*args, **kwargs)
    return decorated


# ── Serve Frontend ──────────────────────────────────────────────────────────

@app.route("/")
def serve_index():
    """Serve the main app page."""
    return send_from_directory(app.static_folder, "index.html")


@app.route("/login")
def serve_login():
    """Serve the login page."""
    return send_from_directory(app.static_folder, "login.html")


# ── API Config ──────────────────────────────────────────────────────────────

@app.route("/api/config", methods=["GET"])
def get_config():
    """Return non-secret configuration to the frontend."""
    api_key = os.getenv("GOOGLE_MAPS_API_KEY", "")
    return jsonify({"googleMapsApiKey": api_key})


@app.route("/api/supabase-config", methods=["GET"])
def get_supabase_config():
    """Return Supabase client-side configuration (public keys only)."""
    config = {
        "supabaseUrl": os.getenv("SUPABASE_URL", ""),
        "supabaseKey": os.getenv("SUPABASE_KEY", ""),
    }
    return jsonify(config)


# ── Add Reminder ────────────────────────────────────────────────────────────

@app.route("/add_reminder", methods=["POST"])
@require_auth
def add_reminder():
    """Store a new reminder in Supabase, scoped to the authenticated user."""
    err = require_db()
    if err: return err

    data = request.get_json()

    if not data:
        return jsonify({"error": "Request body must be JSON"}), 400

    message = data.get("message", "").strip()
    latitude = data.get("latitude")
    longitude = data.get("longitude")
    radius = data.get("radius", 100)
    location_name = data.get("locationName", "Unknown")

    # Validation
    if not message:
        return jsonify({"error": "Reminder message is required"}), 400

    try:
        latitude = float(latitude)
        longitude = float(longitude)
        radius = float(radius)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid latitude, longitude, and radius are required"}), 400

    if not (-90 <= latitude <= 90) or not (-180 <= longitude <= 180):
        return jsonify({"error": "Latitude must be -90..90 and longitude -180..180"}), 400

    if radius <= 0:
        return jsonify({"error": "Radius must be a positive number"}), 400

    reminder = {
        "user_id": request.uid,
        "message": message,
        "latitude": latitude,
        "longitude": longitude,
        "radius": radius,
        "location_name": location_name,
        "triggered": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        response = supabase.table("reminders").insert(reminder).execute()
        return jsonify({"success": True, "reminder": response.data[0]}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Check Location ──────────────────────────────────────────────────────────

@app.route("/check_location", methods=["POST"])
@require_auth
def check_location():
    """
    Compare the user's current location against their non-triggered reminders.
    """
    err = require_db()
    if err: return err

    data = request.get_json()

    if not data:
        return jsonify({"error": "Request body must be JSON"}), 400

    try:
        user_lat = float(data.get("latitude"))
        user_lon = float(data.get("longitude"))
    except (TypeError, ValueError):
        return jsonify({"error": "Valid latitude and longitude are required"}), 400

    try:
        # Fetch only this user's non-triggered reminders
        response = supabase.table("reminders") \
            .select("*") \
            .eq("user_id", request.uid) \
            .eq("triggered", False) \
            .execute()
        
        reminders = response.data
        triggered_reminders = []

        for reminder in reminders:
            distance = haversine(user_lat, user_lon, reminder["latitude"], reminder["longitude"])

            if distance <= reminder.get("radius", 100):
                # Update as triggered
                supabase.table("reminders") \
                    .update({"triggered": True}) \
                    .eq("id", reminder["id"]) \
                    .execute()
                
                reminder["triggered"] = True
                reminder["distance"] = round(distance, 2)
                triggered_reminders.append(reminder)

        return jsonify({
            "triggered": triggered_reminders,
            "triggeredCount": len(triggered_reminders),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── List Reminders ──────────────────────────────────────────────────────────

@app.route("/reminders", methods=["GET"])
@require_auth
def list_reminders():
    """Return reminders for the authenticated user."""
    err = require_db()
    if err: return err

    try:
        response = supabase.table("reminders") \
            .select("*") \
            .eq("user_id", request.uid) \
            .order("created_at", desc=False) \
            .execute()
        
        return jsonify({"reminders": response.data})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Delete Reminder ─────────────────────────────────────────────────────────

@app.route("/reminder/<reminder_id>", methods=["DELETE"])
@require_auth
def delete_reminder(reminder_id):
    """Delete a reminder (only if it belongs to the authenticated user)."""
    err = require_db()
    if err: return err

    try:
        response = supabase.table("reminders") \
            .delete() \
            .eq("id", reminder_id) \
            .eq("user_id", request.uid) \
            .execute()

        if not response.data:
            return jsonify({"error": "Reminder not found or unauthorized"}), 404
            
        return jsonify({"success": True, "deletedId": reminder_id})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Run ─────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("🚀  Reminder API starting on http://localhost:5000")
    app.run(debug=True, host="0.0.0.0", port=5000)
