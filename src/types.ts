export interface Issue {
  type: string;
  severity: 'critical' | 'warning' | 'info';
  url: string;
  description: string;
  detail?: string;
}

export interface PageResult {
  url: string;
  statusCode: number;
  loadTimeMs: number;
  issues: Issue[];
}

export interface MonitorResult {
  baseUrl: string;
  scannedAt: string;
  pagesScanned: number;
  totalIssues: number;
  criticalCount: number;
  warningCount: number;
  healthScore: number;
  pages: PageResult[];
  issues: Issue[];
}

export interface Config {
  baseUrl: string;
  slowPageThresholdMs: number;
  redirectChainThreshold: number;
  maxPages: number;
  timeout: number;
  headed: boolean;
}
