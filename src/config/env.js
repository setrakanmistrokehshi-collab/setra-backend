import 'dotenv/config';

const REQUIRED = [
  'NODE_ENV', 'MONGO_URI', 'CLERK_SECRET_KEY',
  'ENCRYPTION_MASTER_KEY', 'REDIS_URL',
];

export function validateEnv() {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error('\n❌ Missing required environment variables:');
    missing.forEach((k) => console.error(`   - ${k}`));
    console.error('\nCopy .env.example → .env and fill in the values.\n');
    process.exit(1);
  }
  if (process.env.ENCRYPTION_MASTER_KEY.length < 64) {
    console.error('❌ ENCRYPTION_MASTER_KEY must be at least 64 hex characters (32 bytes)');
    console.error('   Generate: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
    process.exit(1);
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port:    parseInt(process.env.PORT || '5000', 10),
  isDev:   process.env.NODE_ENV === 'development',
  isProd:  process.env.NODE_ENV === 'production',

  mongoUri: process.env.MONGO_URI,
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',

  clerkSecretKey: process.env.CLERK_SECRET_KEY,

  clientUrls: (process.env.CLIENT_URLS || 'http://localhost:5173')
    .split(',').map((u) => u.trim()),

  workerEnabled: process.env.WORKER_ENABLED === 'true',
};
