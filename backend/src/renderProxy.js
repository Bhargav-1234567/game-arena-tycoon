import { BlockList, isIP } from 'node:net';

function networks(ranges) {
  const list = new BlockList();
  for (const range of ranges) {
    const [ip, bits] = range.split('/');
    list.addSubnet(ip, Number(bits), isIP(ip) === 6 ? 'ipv6' : 'ipv4');
  }
  return list;
}

const internal = networks(['127.0.0.0/8', '::1/128', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', 'fc00::/7']);
// Public ingress ranges from https://www.cloudflare.com/ips-v4 and /ips-v6.
const edge = networks([
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22', '2400:cb00::/32',
  '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
  '2a06:98c0::/29', '2c0f:f248::/32'
]);

export function configureRenderProxy(app, log) {
  // Walk from the socket inward. Never infer trust from the length of a client-supplied list.
  app.set('trust proxy', (ip, hop) => {
    if (hop > 1 || !isIP(ip)) return false;
    const family = isIP(ip) === 6 ? 'ipv6' : 'ipv4';
    return (hop === 0 && internal.check(ip, family)) || edge.check(ip, family);
  });
  const seen = new Set();
  app.use((req, res, next) => {
    // Corroborate the selected hop on ingress without logging addresses or trusting CF headers for identity.
    const client = req.get('cf-connecting-ip');
    if (client && req.get('x-forwarded-for')) {
      const hops = req.ips.length;
      const matchesEdge = req.ip === client;
      const key = hops + ':' + matchesEdge;
      if (!seen.has(key)) {
        seen.add(key);
        log.info({ hops, matchesEdge }, 'Render proxy path observed');
      }
    }
    next();
  });
}
