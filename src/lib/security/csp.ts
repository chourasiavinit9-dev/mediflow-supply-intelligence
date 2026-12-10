// Builds the per-request nonce-based Content-Security-Policy applied by src/proxy.ts.
const GOOGLE_AUTH_HOSTS = 'https://apis.google.com'
const FIREBASE_CONNECT_HOSTS = [
  'https://identitytoolkit.googleapis.com',
  'https://securetoken.googleapis.com',
  'https://www.googleapis.com',
  GOOGLE_AUTH_HOSTS,
].join(' ')

/** Scripts run only with the request nonce (strict-dynamic); inline styles stay allowed for Tailwind and React style props. */
export function buildContentSecurityPolicy(nonce: string, isDevelopment: boolean): string {
  const devEval = isDevelopment ? " 'unsafe-eval'" : ''
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${FIREBASE_CONNECT_HOSTS}`,
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}
