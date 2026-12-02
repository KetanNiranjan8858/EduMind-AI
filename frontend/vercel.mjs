const apiUrl = process.env.EDUMIND_API_ORIGIN?.trim();
const rewrites = [];

if (apiUrl) {
  const backend = new URL(apiUrl);
  if (backend.protocol !== 'https:' || backend.username || backend.password ||
      backend.pathname !== '/' || backend.search || backend.hash) {
    throw new Error('EDUMIND_API_ORIGIN must be the backend HTTPS origin, with no path or credentials.');
  }
  rewrites.push({ source: '/api/:path*', destination: `${backend.origin}/api/:path*` });
}

for (const page of ['admin', 'exam', 'practice-session', 'profile', 'results', 'studio']) {
  rewrites.push({ source: `/${page}`, destination: '/index.html' });
}
rewrites.push({ source: '/examprep/:path*', destination: '/index.html' });

export const config = { framework: 'vite', rewrites };
