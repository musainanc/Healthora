import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Railway serves the frontend with `vite preview`, so the production security headers are set here.
// The dev server is left unchanged because its hot-reload client relies on inline scripts.
const env = { ...loadEnv('production', process.cwd(), 'VITE_'), ...process.env }

function httpsOrigin(value) {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' ? url.origin : null
  } catch {
    return null
  }
}

const apiOrigin = env.VITE_API_BASE_URL ? httpsOrigin(env.VITE_API_BASE_URL) : null
const authOrigin = env.VITE_FIREBASE_AUTH_DOMAIN ? httpsOrigin(`https://${env.VITE_FIREBASE_AUTH_DOMAIN}`) : null

const securityHeaders = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    // The configured API origin and the Firebase Authentication REST endpoints.
    ['connect-src', "'self'", apiOrigin, 'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com'].filter(Boolean).join(' '),
    authOrigin && `frame-src ${authOrigin}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].filter(Boolean).join('; '),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  // Railway terminates TLS in front of `vite preview`. Browsers ignore this header on plain HTTP,
  // so local previews are unaffected.
  'Strict-Transport-Security': 'max-age=31536000',
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  preview: { headers: securityHeaders },
})
