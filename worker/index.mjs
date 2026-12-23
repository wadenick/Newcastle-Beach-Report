import { buildReport } from '../scripts/report.mjs';

export class BeachReportStore {
  constructor(ctx) {
    this.ctx = ctx;
    this.pendingRefresh = null;
  }

  async refresh() {
    if (!this.pendingRefresh) {
      this.pendingRefresh = this.updateReport().finally(() => {
        this.pendingRefresh = null;
      });
    }
    return this.pendingRefresh;
  }

  async updateReport() {
    const previous = await this.ctx.storage.get('report');
    const report = await buildReport(previous);
    await this.ctx.storage.put('report', report);
    return report;
  }

  async fetch(request) {
    if (new URL(request.url).pathname === '/refresh' && request.method === 'POST') {
      const report = await this.refresh();
      return Response.json({ status: report.councilRefreshStatus, checkedAt: report.councilCheckedAt });
    }
    let report = await this.ctx.storage.get('report');
    if (!report) {
      report = await this.ctx.blockConcurrencyWhile(() => this.refresh());
    } else {
      const retryAfter = report.councilRefreshStatus !== 'success' ? 5 * 60000 : 20 * 60000;
      const lastCheck = Date.parse(report.councilCheckedAt);
      if (!Number.isFinite(lastCheck) || Date.now() - lastCheck >= retryAfter) {
        report = await this.refresh();
      }
    }
    return Response.json(report);
  }
}

export default {
  async scheduled(controller, env) {
    const store = env.REPORTS.get(env.REPORTS.idFromName('newcastle'));
    const response = await store.fetch('https://store/refresh', { method: 'POST' });
    const result = await response.json();
    console.log('Beach refresh', result);
    if (!response.ok || result.status !== 'success') {
      throw new Error('City refresh failed');
    }
  },

  async fetch(request, env) {
    if (request.method !== 'GET' || new URL(request.url).pathname !== '/report') {
      return new Response('Not found', { status: 404 });
    }
    const store = env.REPORTS.get(env.REPORTS.idFromName('newcastle'));
    const response = await store.fetch('https://store/report');
    return new Response(response.body, {
      status: response.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
};
