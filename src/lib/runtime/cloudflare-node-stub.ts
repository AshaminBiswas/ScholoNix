/**
 * Lightweight Cloudflare Workers stub for Node-only TCP packages
 * (`ioredis`, `bullmq`, `nodemailer`) that are guarded behind runtime checks
 * in serverless environments where Upstash HTTP Redis and Resend HTTP APIs are used.
 */

class StubClient {
  status = "end";
  on() {
    return this;
  }
  once() {
    return this;
  }
  off() {
    return this;
  }
  async ping(): Promise<string> {
    throw new Error("TCP client is unavailable in Cloudflare Workers runtime.");
  }
  async get(): Promise<null> {
    return null;
  }
  async set(): Promise<string> {
    return "OK";
  }
  async del(): Promise<number> {
    return 0;
  }
  async incr(): Promise<number> {
    return 1;
  }
  async pexpire(): Promise<number> {
    return 1;
  }
  async pttl(): Promise<number> {
    return -1;
  }
  async expire(): Promise<number> {
    return 1;
  }
  async quit(): Promise<string> {
    return "OK";
  }
  async close(): Promise<void> {}
  async add(): Promise<Record<string, unknown>> {
    throw new Error("BullMQ queue is unavailable in Cloudflare Workers runtime.");
  }
}

export class Queue extends StubClient {}
export class Worker extends StubClient {}

export function createTransport() {
  return {
    async sendMail(): Promise<never> {
      throw new Error("SMTP Nodemailer is unavailable in Cloudflare Workers; configure RESEND_API_KEY.");
    },
  };
}

const defaultExport = Object.assign(StubClient, { createTransport });
export default defaultExport;
