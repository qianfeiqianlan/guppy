/**
 * 爬虫基础配置和抽象类
 * 提供统一的爬虫行为控制和延迟/重试机制
 */
import { setTimeout } from 'node:timers/promises';
import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import shell from 'shelljs';
import { info, debug, warn, error, createLogger } from '@toolkit/core';
import type { Result } from '@toolkit/core';

/**
 * 爬虫基础配置
 */
export interface CrawlerConfig {
  /** 请求间隔（毫秒），默认 1000 */
  requestInterval: number;
  /** 请求超时（毫秒），默认 30000 */
  requestTimeout: number;
  /** 最大重试次数，默认 3 */
  maxRetries: number;
  /** 重试延迟（毫秒），默认 2000 */
  retryDelay: number;
  /** 并发请求数，默认 1（串行） */
  concurrency: number;
  /** 是否遵守 robots.txt */
  respectRobots: boolean;
  /** User-Agent */
  userAgent: string;
  /** 日志级别 */
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  /** 请求失败时的回调 */
  onError?: (error: Error, context: unknown) => void;
  /** 每次请求前的延迟回调（可动态调整） */
  beforeRequest?: (url: string, attempt: number) => number | Promise<number>;
}

/**
 * 默认爬虫配置
 */
export const defaultCrawlerConfig: CrawlerConfig = {
  requestInterval: 1000,
  requestTimeout: 30000,
  maxRetries: 3,
  retryDelay: 2000,
  concurrency: 1,
  respectRobots: true,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  logLevel: 'info',
};

/**
 * 请求上下文
 */
export interface RequestContext {
  url: string;
  attempt: number;
  startTime: number;
}

/**
 * 爬虫事件处理器
 */
export interface CrawlerEvents<TItem> {
  onStart?: () => void;
  onItemStart?: (item: TItem, index: number) => void;
  onItemComplete?: (item: TItem, index: number, result: unknown) => void;
  onItemError?: (item: TItem, index: number, error: Error) => void;
  onComplete?: (stats: CrawlStats) => void;
  onError?: (error: Error) => void;
}

/**
 * 爬取统计
 */
export interface CrawlStats {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  startTime: Date;
  endTime?: Date;
  duration?: number;
}

/**
 * 延迟控制器 - 支持固定延迟和随机延迟
 */
export class DelayController {
  private lastRequestTime: number = 0;

  constructor(private config: CrawlerConfig) {}

  /**
   * 获取当前应等待的延迟时间
   */
  async getDelay(url: string, attempt: number): Promise<number> {
    // 优先使用自定义回调
    if (this.config.beforeRequest) {
      const customDelay = await this.config.beforeRequest(url, attempt);
      return customDelay;
    }

    // 默认固定间隔
    return this.config.requestInterval;
  }

  /**
   * 执行延迟
   */
  async delay(ms: number): Promise<void> {
    if (ms <= 0) return;

    debug(`等待 ${ms}ms...`);
    await setTimeout(ms);
  }

  /**
   * 在请求前执行间隔控制
   */
  async beforeRequest(url: string, attempt: number): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    const targetDelay = await this.getDelay(url, attempt);

    // 如果距离上次请求的时间不足目标延迟，补足剩余时间
    const remainingDelay = Math.max(0, targetDelay - timeSinceLastRequest);
    if (remainingDelay > 0) {
      await this.delay(remainingDelay);
    }

    this.lastRequestTime = Date.now();
  }
}

/**
 * 重试控制器
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: Pick<CrawlerConfig, 'maxRetries' | 'retryDelay'>,
  context: RequestContext
): Promise<Result<T, Error>> {
  const { maxRetries, retryDelay } = config;
  let lastError: Error;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      debug(`[${context.url}] 尝试 ${attempt}/${maxRetries + 1}`);
      const result = await fn();
      return { success: true, data: result };
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));

      if (attempt <= maxRetries) {
        warn(`[${context.url}] 失败，${retryDelay}ms 后重试 (${attempt}/${maxRetries}): ${lastError.message}`);
        await setTimeout(retryDelay * attempt); // 指数退避
      } else {
        error(`[${context.url}] 最终失败: ${lastError.message}`);
      }
    }
  }

  return { success: false, error: lastError! };
}

/**
 * 爬虫抽象基类
 */
export abstract class BaseCrawler<TItem, TResult> {
  protected config: CrawlerConfig;
  protected delayController: DelayController;
  protected stats: CrawlStats;
  protected events: CrawlerEvents<TItem>;
  protected logger: ReturnType<typeof createLogger>;

  constructor(
    config: Partial<CrawlerConfig> = {},
    events: CrawlerEvents<TItem> = {}
  ) {
    this.config = { ...defaultCrawlerConfig, ...config };
    this.delayController = new DelayController(this.config);
    this.events = events;
    this.logger = createLogger(this.constructor.name);
    this.stats = {
      total: 0,
      success: 0,
      failed: 0,
      skipped: 0,
      startTime: new Date(),
    };
  }

  /**
   * 爬取单个项目的抽象方法（子类必须实现）
   */
  protected abstract crawlItem(item: TItem, index: number): Promise<TResult>;

  /**
   * 获取要爬取的项目列表（子类可以实现）
   */
  protected abstract getItems(): Promise<TItem[]>;

  /**
   * 执行爬取
   */
  async crawl(): Promise<CrawlStats> {
    this.logger.info('开始爬取');
    this.events.onStart?.();

    try {
      const items = await this.getItems();
      this.stats.total = items.length;
      this.logger.info(`共 ${items.length} 个项目待处理`);

      for (let i = 0; i < items.length; i++) {
        const item = items[i]!; // 非空断言，因为 i 在 items.length 范围内

        this.events.onItemStart?.(item, i);
        this.logger.info(`[${i + 1}/${items.length}] 处理中...`);

        const result = await this.processItem(item, i);

        if (result.success) {
          this.stats.success++;
          this.events.onItemComplete?.(item, i, result.data);
        } else {
          this.stats.failed++;
          this.events.onItemError?.(item, i, result.error);
        }

        // 请求间隔控制
        if (i < items.length - 1) {
          await this.delayController.beforeRequest(String(item), 1);
        }
      }
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      this.logger.error(`爬取失败: ${error.message}`);
      this.events.onError?.(error);
    }

    this.stats.endTime = new Date();
    this.stats.duration = this.stats.endTime.getTime() - this.stats.startTime.getTime();

    this.logger.info(
      `爬取完成: 成功 ${this.stats.success}/${this.stats.total}, ` +
      `失败 ${this.stats.failed}, 耗时 ${this.stats.duration}ms`
    );
    this.events.onComplete?.(this.stats);

    return this.stats;
  }

  /**
   * 处理单个项目（带重试）
   */
  protected async processItem(
    item: TItem,
    index: number
  ): Promise<Result<TResult, Error>> {
    const context: RequestContext = {
      url: String(item),
      attempt: 1,
      startTime: Date.now(),
    };

    return withRetry(
      () => this.crawlItem(item, index),
      this.config,
      context
    );
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<CrawlerConfig>): void {
    this.config = { ...this.config, ...config };
    this.delayController = new DelayController(this.config);
  }

  /**
   * 获取当前统计
   */
  getStats(): CrawlStats {
    return { ...this.stats };
  }
}

/**
 * 浏览器爬虫基类（基于 agent-browser）
 */
export abstract class BrowserCrawler<TItem, TResult> extends BaseCrawler<TItem, TResult> {
  protected cdpPort: number;

  constructor(
    cdpPort: number = 9222,
    config: Partial<CrawlerConfig> = {},
    events: CrawlerEvents<TItem> = {}
  ) {
    super(
      {
        ...defaultCrawlerConfig,
        // 浏览器爬虫默认间隔更长，避免被封
        requestInterval: 2000,
        ...config,
      },
      events
    );
    this.cdpPort = cdpPort;
  }

  /**
   * 构建 agent-browser 命令
   */
  protected buildCommand(...args: string[]): string {
    // 对包含特殊字符的参数加引号
    const escapedArgs = args.map(arg => {
      if (arg.includes('&') || arg.includes(' ') || arg.includes('|') || arg.includes(';')) {
        return `"${arg}"`;
      }
      return arg;
    });
    return `agent-browser --cdp ${this.cdpPort} ${escapedArgs.join(' ')}`;
  }

  /**
   * 执行 agent-browser 命令（使用 shelljs）
   */
  protected async execCommand(...args: string[]): Promise<{ stdout: string; stderr: string }> {
    // Windows shell 中 & 是特殊字符，需要转义
    // const escapedArgs = args.map(arg => {
    //   if (arg.includes('&')) {
    //     return `"${arg.replace(/&/g, '"&"')}"`;
    //   }
    //   return arg;
    // });

    const cmd = `agent-browser --cdp ${this.cdpPort} ${args.join(' ')}`;
    console.log(cmd);
    
    debug(`执行: ${cmd}`);

    const result = shell.exec(cmd, {
      silent: true,
      timeout: this.config.requestTimeout,
    });

    if (result.code !== 0 && result.code !== null) {
      throw new Error(`命令失败 (exit ${result.code}): ${result.stderr || result.stdout}`);
    }

    return {
      stdout: result.stdout.trim(),
      stderr: result.stderr.trim(),
    };
  }

  /**
   * 打开 URL
   */
  protected async openUrl(url: string): Promise<void> {
    await this.execCommand('open', `"${url}"`);
  }

  /**
   * 获取页面快照
   */
  protected async getSnapshot(interactiveOnly: boolean = true): Promise<string> {
    const flag = interactiveOnly ? '-i' : '';
    const { stdout } = await this.execCommand('snapshot', flag);
    return stdout;
  }

  /**
   * 执行 JavaScript（使用临时文件传递脚本，避免 shell 转义问题）
   */
  protected async evalScript(script: string): Promise<string> {
    // 创建临时文件
    const tempFile = join(tmpdir(), `agent-browser-script-${Date.now()}.js`);
    writeFileSync(tempFile, script, 'utf-8');

    try {
      const cmd = `agent-browser --cdp ${this.cdpPort} eval --stdin < "${tempFile}"`;
      debug(`执行 eval --stdin from ${tempFile}`);

      const result = shell.exec(cmd, {
        silent: true,
        timeout: this.config.requestTimeout,
      });

      // 清理临时文件
      try {
        unlinkSync(tempFile);
      } catch {
        // ignore cleanup errors
      }

      if (result.code !== 0 && result.code !== null) {
        throw new Error(`eval 失败 (exit ${result.code}): ${result.stderr || result.stdout}`);
      }

      // 过滤出 JSON 结果（最后一个大括号块）
      const output = result.stdout.trim();
      const jsonMatch = output.match(/\{[\s\S]*\}$/);
      if (jsonMatch) {
        return jsonMatch[0];
      }

      return output;
    } catch (e) {
      // 确保清理临时文件
      try {
        unlinkSync(tempFile);
      } catch {
        // ignore
      }
      throw e;
    }
  }

  /**
   * 点击元素
   */
  protected async click(ref: string): Promise<void> {
    await this.execCommand('click', ref);
  }

  /**
   * 等待页面加载
   */
  protected async waitLoad(state: 'networkidle' | 'domcontentloaded' = 'networkidle'): Promise<void> {
    await this.execCommand('wait', '--load', state);
  }

  /**
   * 等待元素出现
   */
  protected async waitElement(ref: string, timeout?: number): Promise<void> {
    const timeoutArg = timeout ? String(timeout) : '';
    await this.execCommand('wait', ref, timeoutArg);
  }
}

/**
 * 创建带随机延迟的配置
 * 适用于需要模拟人类行为的爬虫
 */
export function createRandomDelayConfig(
  minDelay: number,
  maxDelay: number,
  baseConfig: Partial<CrawlerConfig> = {}
): Partial<CrawlerConfig> {
  return {
    ...baseConfig,
    beforeRequest: async () => {
      const delay = Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay;
      debug(`随机延迟: ${delay}ms`);
      return delay;
    },
  };
}

/**
 * 创建指数退避配置
 * 适用于需要更激进重试策略的场景
 */
export function createExponentialBackoffConfig(
  baseConfig: Partial<CrawlerConfig> = {}
): Partial<CrawlerConfig> {
  return {
    ...baseConfig,
    maxRetries: 5,
    retryDelay: 1000,
    beforeRequest: async (url, attempt) => {
      // 指数退避: 1000, 2000, 4000, 8000, 16000
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 30000);
      debug(`指数退避延迟: ${delay}ms (尝试 ${attempt})`);
      return delay;
    },
  };
}
