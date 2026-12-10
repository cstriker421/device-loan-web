// Settings for this environment, read at start-up from /config.json so one build can be promoted
// from Test to Staging to Prod. None of these values is a secret.
export type AppConfig = {
  catalogueApiUrl: string;
  loanApiUrl: string;
  auth0Domain: string;
  auth0ClientId: string;
  auth0Audience: string;
};

const KEYS: (keyof AppConfig)[] = ['catalogueApiUrl', 'loanApiUrl', 'auth0Domain', 'auth0ClientId', 'auth0Audience'];

/** Checks the raw file and names every missing setting */
export function parseConfig(raw: unknown): AppConfig {
  const value = (raw ?? {}) as Record<string, unknown>;
  const missing = KEYS.filter((key) => typeof value[key] !== 'string' || (value[key] as string).trim() === '');
  if (missing.length > 0) throw new Error(`config.json is missing: ${missing.join(', ')}`);
  const config = Object.fromEntries(KEYS.map((key) => [key, (value[key] as string).trim()])) as AppConfig;
  return { ...config, catalogueApiUrl: config.catalogueApiUrl.replace(/\/+$/, ''), loanApiUrl: config.loanApiUrl.replace(/\/+$/, '') };
}

export async function loadConfig(): Promise<AppConfig> {
  const response = await fetch('/config.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`config.json could not be loaded (HTTP ${response.status})`);
  return parseConfig(await response.json());
}
