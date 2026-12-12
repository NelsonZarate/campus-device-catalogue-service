import { createRemoteJWKSet, errors, jwtVerify } from 'jose';

let keys: ReturnType<typeof createRemoteJWKSet>;

/** Allow anonymous browsing. Only an Auth0 access token for this API grants stock visibility. */
export async function catalogueAccess(
  header: string | null
): Promise<'public' | 'verified' | 'invalid'> {
  if (header === null) return 'public';
  const bearer = /^Bearer +([^\s]+)$/i.exec(header);
  if (!bearer) return 'invalid';

  const domain = process.env.AUTH0_DOMAIN?.trim();
  const audience = process.env.AUTH0_AUDIENCE?.trim();
  if (!domain || !audience) throw new Error('Missing Auth0 API configuration');

  const issuer = 'https://' + domain + '/';
  keys ??= createRemoteJWKSet(new URL('.well-known/jwks.json', issuer));
  try {
    await jwtVerify(bearer[1], keys, {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub'],
    });
    return 'verified';
  } catch (error) {
    if (
      error instanceof errors.JWTInvalid ||
      error instanceof errors.JWSInvalid ||
      error instanceof errors.JWTClaimValidationFailed ||
      error instanceof errors.JWTExpired ||
      error instanceof errors.JOSEAlgNotAllowed ||
      error instanceof errors.JWKSNoMatchingKey ||
      error instanceof errors.JWSSignatureVerificationFailed
    )
      return 'invalid';
    throw error;
  }
}
