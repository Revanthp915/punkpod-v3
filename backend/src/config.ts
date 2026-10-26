export const config = {
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 8787),
  databaseFile: process.env.DATABASE_FILE ?? './data/punkpod.db',
  premiumEnabled: process.env.PREMIUM_ENABLED === 'true',
  production: process.env.NODE_ENV === 'production',
  // Demo identity is intentionally available only in non-production local
  // runs. Requests still need X-Demo-Auth: true; production always rejects it.
  allowDemoAuth: process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEMO_AUTH !== 'false',
  publicOrigin: process.env.PUBLIC_ORIGIN ?? '',
  mediaDirectory: process.env.MEDIA_DIRECTORY ?? './data/media',
};
