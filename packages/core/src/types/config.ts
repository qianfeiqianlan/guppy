/**
 * CLI 工具通用配置接口
 */
export interface CliConfig {
  verbose: boolean;
  output?: string;
  debug?: boolean;
  quiet?: boolean;
}

/**
 * 文件处理配置
 */
export interface FileConfig {
  input: string;
  output: string;
  overwrite?: boolean;
}

/**
 * 爬虫配置
 */
export interface CrawlerConfig {
  url: string;
  timeout?: number;
  retries?: number;
  userAgent?: string;
  proxy?: string;
}