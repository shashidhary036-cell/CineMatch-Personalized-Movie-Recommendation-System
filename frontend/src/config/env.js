const rawApiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");

if (!rawApiBaseUrl && import.meta.env.PROD) {
  console.error(
    "[CineMatch] VITE_API_BASE_URL is not configured for production. Set it in your Vercel project environment variables."
  );
}

export const env = {
  apiBaseUrl: rawApiBaseUrl || (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "/api/v1"),
  appName: (import.meta.env.VITE_APP_NAME || "CineMatch").trim(),
};
