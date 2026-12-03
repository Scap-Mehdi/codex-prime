import { createRemoteJWKSet, jwtVerify } from 'jose';
const keys = new Map();
export async function authenticate(request, env, resolver) {
  const issuer = env.TEAM_DOMAIN;
  const aud = env.POLICY_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (typeof issuer !== 'string' || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) ||
      typeof aud !== 'string' || !aud.trim() || !token) return null;
  try {
    if (!resolver && !keys.has(issuer)) keys.set(issuer, createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs')));
    const { payload } = await jwtVerify(token, resolver || keys.get(issuer), {
      issuer, audience: aud, algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'email']
    });
    if (typeof payload.email !== 'string' || !payload.email.includes('@') || typeof payload.sub !== 'string' || !payload.sub) return null;
    return { email: payload.email, sub: payload.sub };
  } catch { return null; }
}
