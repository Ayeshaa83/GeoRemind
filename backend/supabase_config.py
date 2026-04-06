import os
from supabase import create_client, Client

url: str = os.getenv("SUPABASE_URL", "")
# Use the service_role key for backend operations to bypass RLS, fallback to anon key
key: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_KEY", "")

supabase: Client = None

if url and key:
    supabase = create_client(url, key)
else:
    print("⚠️ Supabase credentials not found in environment. Database connection will be unavailable.")
