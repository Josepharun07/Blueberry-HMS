import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

export interface GatewayRequest extends Request {
  clientIp?: string;
  viaGateway?: boolean;
}

const GATED = /^\/api\/v1\/(public|account)(\/|$)/i;
// The staff desk reads provider availability directly from its own host.
const UNGATED = /^\/api\/v1\/public\/auth-config\/?$/i;

function digest(value: string) {
  return createHash('sha256').update(value).digest();
}

function header(req: Request, name: string): string {
  const value = req.headers[name];
  return typeof value === 'string' ? value : '';
}

export function clientIpOf(req: GatewayRequest): string {
  return req.clientIp || req.ip || req.socket?.remoteAddress || 'unknown';
}

/**
 * The public site's server function forwards guest traffic with a shared key
 * that never reaches the browser. Only then is the forwarded visitor address trusted.
 */
export function publicGateway(options: { key: string | null; required: boolean; trustVercel: boolean }) {
  const expected = options.key ? digest(options.key) : null;
  return (req: GatewayRequest, res: Response, next: NextFunction) => {
    const supplied = header(req, 'x-site-key');
    const viaGateway = !!expected && !!supplied && timingSafeEqual(expected, digest(supplied));
    req.viaGateway = viaGateway;

    let ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (options.trustVercel) {
      const vercelIp = header(req, 'x-real-ip') || header(req, 'x-forwarded-for').split(',')[0].trim();
      if (isIP(vercelIp)) ip = vercelIp;
    }
    if (viaGateway) {
      const forwarded = header(req, 'x-site-client-ip');
      if (isIP(forwarded)) ip = forwarded;
    }
    req.clientIp = ip;
    delete req.headers['x-site-key'];
    delete req.headers['x-site-client-ip'];

    const path = req.path || req.url.split('?')[0];
    if (options.required && !viaGateway && GATED.test(path) && !UNGATED.test(path)) {
      res.status(403).json({ statusCode: 403, message: 'Use the Blueberry Hills website for this request' });
      return;
    }
    next();
  };
}
