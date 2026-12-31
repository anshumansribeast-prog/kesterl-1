export const VERCEL_CONFIG_CONTENT = `{
  "version": 2,
  "builds": [
    { "src": "package.json", "use": "@vercel/node" }
  ],
  "rewrites": [
    { "source": "/api/(.*)", "url": "/api/$1" },
    { "source": "/(.*)", "url": "/index.html" }
  ]
}`;

export const NETLIFY_CONFIG_CONTENT = `[build]
  command = "npm run build"
  publish = "dist"

[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/server/:splat"
  status = 200

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
`;

export const ENV_EXAMPLE_CONTENT = `# Vesper Production Environment Variables (zero external AI API key required)
PORT=3000
SESSION_SECRET=
API_KEY_ENCRYPTION_SECRET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
`;

export function downloadDeploymentConfigs() {
  // Download vercel.json
  const vBlob = new Blob([VERCEL_CONFIG_CONTENT], { type: 'application/json;charset=utf-8' });
  const vUrl = URL.createObjectURL(vBlob);
  const va = document.createElement('a');
  va.href = vUrl;
  va.download = 'vercel.json';
  document.body.appendChild(va);
  va.click();
  va.remove();
  URL.revokeObjectURL(vUrl);

  // Download netlify.toml
  const nBlob = new Blob([NETLIFY_CONFIG_CONTENT], { type: 'text/plain;charset=utf-8' });
  const nUrl = URL.createObjectURL(nBlob);
  const na = document.createElement('a');
  na.href = nUrl;
  na.download = 'netlify.toml';
  document.body.appendChild(na);
  na.click();
  na.remove();
  URL.revokeObjectURL(nUrl);

  // Download .env.production.example
  const eBlob = new Blob([ENV_EXAMPLE_CONTENT], { type: 'text/plain;charset=utf-8' });
  const eUrl = URL.createObjectURL(eBlob);
  const ea = document.createElement('a');
  ea.href = eUrl;
  ea.download = '.env.production.example';
  document.body.appendChild(ea);
  ea.click();
  ea.remove();
  URL.revokeObjectURL(eUrl);
}
