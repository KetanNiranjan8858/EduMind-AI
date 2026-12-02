import { config as frontendConfig } from './frontend/vercel.mjs';

export const config = {
  ...frontendConfig,
  framework: null,
  installCommand: 'npm ci --prefix frontend',
  buildCommand: 'npm run build:frontend',
  outputDirectory: 'frontend/dist'
};
