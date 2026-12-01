import { clientIp } from '../src/lib/client-ip.ts';

const samples = [
  [
    'vercel-edge-hop',
    '1',
    '10.0.0.8',
    undefined,
    {
      'x-forwarded-for': '203.0.113.9',
      'x-vercel-forwarded-for': '203.0.113.9, 198.51.100.20',
      'x-real-ip': '203.0.113.50',
    },
    '10.0.0.8',
    '198.51.100.20',
  ],
  [
    'vercel-real-ip',
    '1',
    undefined,
    undefined,
    { 'x-forwarded-for': '203.0.113.9', 'x-real-ip': '198.51.100.7' },
    '10.0.0.8',
    '198.51.100.7',
  ],
  [
    'trusted-proxy',
    undefined,
    '10.0.0.8',
    undefined,
    { 'x-forwarded-for': '198.51.100.4', 'x-real-ip': '203.0.113.9' },
    '::ffff:10.0.0.8',
    '203.0.113.9',
  ],
  [
    'trusted-proxy-forwarded-for',
    undefined,
    '10.0.0.8',
    'x-forwarded-for',
    { 'x-forwarded-for': '203.0.113.10', 'x-real-ip': '198.51.100.7' },
    '10.0.0.8',
    '203.0.113.10',
  ],
  [
    'untrusted-peer',
    undefined,
    '192.0.2.10',
    undefined,
    { 'x-forwarded-for': '203.0.113.9', 'x-real-ip': '203.0.113.50' },
    '10.0.0.8',
    '10.0.0.8',
  ],
  [
    'unset-pages',
    undefined,
    undefined,
    undefined,
    { 'x-real-ip': '203.0.113.50' },
    '127.0.0.1',
    '127.0.0.1',
  ],
  [
    'unset-app',
    undefined,
    undefined,
    undefined,
    { 'x-real-ip': '203.0.113.50' },
    undefined,
    'unknown',
  ],
  [
    'app-router-trusted',
    undefined,
    '127.0.0.1',
    undefined,
    {
      'x-forwarded-for': '198.51.100.4, 203.0.113.9',
      'x-real-ip': '203.0.113.9',
    },
    undefined,
    '203.0.113.9',
  ],
];

function applyEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}

let failures = 0;
for (const [
  name,
  vercel,
  trustedIps,
  trustedHeader,
  headers,
  socketAddress,
  expected,
] of samples) {
  applyEnv('VERCEL', vercel);
  applyEnv('TRUSTED_PROXY_IPS', trustedIps);
  applyEnv('TRUSTED_PROXY_HEADER', trustedHeader);
  const actual = clientIp({ headers, socketAddress });
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(
    `${ok ? 'ok' : 'FAIL'}\t${name}\tactual=${actual}\texpected=${expected}`,
  );
}

process.exit(failures === 0 ? 0 : 1);
