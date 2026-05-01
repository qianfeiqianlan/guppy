#!/usr/bin/env node
/**
 * 豆瓣电影照片爬虫
 * 爬取指定电影的所有剧照/海报/壁纸大图
 *
 * 使用方法:
 *   crawl-douban-photos <movie-id> [options]
 *
 * 需要先启动 Chrome 调试模式:
 *   Windows: "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
 *   Mac: /Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --remote-debugging-port=9222
 */
import { program } from 'commander';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { info, error, debug, setLogLevel } from '@toolkit/core';
import { BrowserCrawler, createRandomDelayConfig } from '../../core/crawler.js';
import { connectBrowser, getAgentBrowserArgs } from '../../core/browser.js';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** 照片类型 */
type PhotoType = 'S' | 'R' | 'W'; // S=剧照, R=海报, W=壁纸

interface PhotoTypeInfo {
  code: PhotoType;
  name: string;
}

const PHOTO_TYPES: Record<PhotoType, PhotoTypeInfo> = {
  S: { code: 'S', name: '剧照' },
  R: { code: 'R', name: '海报' },
  W: { code: 'W', name: '壁纸' },
};

/** 照片信息 */
interface PhotoInfo {
  photoId: string;
  thumbUrl: string;
  largeUrl: string;
  detailUrl: string;
  type: PhotoType;
  page: number;
  index: number;
}

/** 下载结果 */
interface DownloadResult {
  photoId: string;
  success: boolean;
  filePath?: string;
  error?: string;
}

/** 豆瓣照片爬虫 */
class DoubanPhotoCrawler extends BrowserCrawler<PhotoInfo, DownloadResult> {
  private movieId: string;
  private photoType: PhotoType;
  private outputDir: string;
  private totalPhotos: number = 0;
  private photos: PhotoInfo[] = [];
  private maxPages: number;

  constructor(
    movieId: string,
    photoType: PhotoType,
    outputDir: string,
    cdpPort: number,
    maxPages: number = 0,
    config: { requestInterval?: number; maxRetries?: number; verbose?: boolean } = {}
  ) {
    super(
      cdpPort,
      {
        ...(config.verbose ? { logLevel: 'debug' } : {}),
        ...createRandomDelayConfig(
          config.requestInterval || 1500,
          config.requestInterval ? config.requestInterval * 2 : 3000
        ),
        maxRetries: config.maxRetries || 3,
      }
    );

    this.movieId = movieId;
    this.photoType = photoType;
    this.outputDir = outputDir;
    this.maxPages = maxPages;
  }

  /**
   * 获取照片列表页面 URL
   */
  private getListUrl(page: number = 0): string {
    const start = page * 30; // 每页 30 张
    return `https://movie.douban.com/subject/${this.movieId}/photos?type=${this.photoType}&start=${start}`;
  }

  /**
   * 处理安全验证页面
   */
  private async handleSecurityCheck(): Promise<boolean> {
    const url = await this.execCommand('get', 'url').then(r => r.stdout.trim());

    if (url.includes('sec.douban.com')) {
      info('检测到安全验证页面，点击继续浏览...');

      // 获取快照找到按钮
      const snapshot = await this.getSnapshot();
      const hasContinueButton = snapshot.includes('点我继续浏览');

      if (hasContinueButton) {
        // 查找按钮 ref
        const refMatch = snapshot.match(/button[^]*?点我继续浏览[^]*?\[ref=e(\d+)\]/);
        if (refMatch) {
          await this.click(`@e${refMatch[1]}`);
          await this.waitLoad('networkidle');
          return true;
        }
      }
    }

    return false;
  }

  /**
   * 获取分页信息和照片列表
   */
  protected async getItems(): Promise<PhotoInfo[]> {
    info(`开始获取 ${PHOTO_TYPES[this.photoType].name} 列表...`);

    // 打开第一页获取总数
    const firstPageUrl = this.getListUrl(0);
    info(`打开: ${firstPageUrl}`);

    await this.openUrl(firstPageUrl);
    await this.waitLoad('networkidle');

    // 处理安全验证
    await this.handleSecurityCheck();

    // 获取分页信息
    const pageInfoScript = `
      const paginator = document.querySelector('.paginator');
      const heading = document.querySelector('h1');
      const totalMatch = heading?.textContent?.match(/共(\d+)张/) ||
                         document.body.innerText.match(/共(\d+)张/);
      const totalPages = paginator?.querySelector('.thispage')?.getAttribute('data-total-page');
      ({
        totalPhotos: totalMatch ? parseInt(totalMatch[1]) : 0,
        totalPages: totalPages ? parseInt(totalPages) : 1,
        currentPage: paginator?.querySelector('.thispage')?.textContent?.trim() || '1'
      });
    `;

    const pageInfoResult = await this.evalScript(pageInfoScript);
    const pageInfo = JSON.parse(pageInfoResult);

    this.totalPhotos = pageInfo.totalPhotos;
    const actualTotalPages = this.maxPages > 0 ? Math.min(pageInfo.totalPages, this.maxPages) : pageInfo.totalPages;
    info(`共 ${this.totalPhotos} 张照片，${pageInfo.totalPages} 页（将爬取 ${actualTotalPages} 页）`);

    // 收集所有页面的照片
    const allPhotos: PhotoInfo[] = [];

    for (let page = 0; page < actualTotalPages; page++) {
      if (page > 0) {
        // 翻页
        const pageUrl = this.getListUrl(page);
        info(`翻页到: ${pageUrl}`);
        await this.openUrl(pageUrl);
        await this.waitLoad('networkidle');
        await this.handleSecurityCheck();
      }

      // 提取本页照片
      const photosScript = `
        Array.from(document.querySelectorAll('img[src*="doubanio.com"]'))
          .filter(img => img.src.includes('/m/public/') || img.src.includes('/s_ratio_poster/'))
          .map((img, idx) => {
            const link = img.closest('a');
            const photoId = img.src.match(/p(\\d+)\\.webp/)?.[1];
            return {
              photoId,
              thumbUrl: img.src,
              largeUrl: img.src.replace(/\\/m\\//, '/l/').replace(/\\/s_ratio_poster\\//, '/l/'),
              detailUrl: link?.href,
              page: ${page},
              index: idx
            };
          })
          .filter(p => p.photoId);
      `;

      const photosResult = await this.evalScript(photosScript);
      const pagePhotos: Omit<PhotoInfo, 'type'>[] = JSON.parse(photosResult);

      const typedPhotos: PhotoInfo[] = pagePhotos.map(p => ({
        ...p,
        type: this.photoType,
      }));

      allPhotos.push(...typedPhotos);
      info(`第 ${page + 1} 页获取 ${typedPhotos.length} 张照片`);

      // 请求间隔
      if (page < pageInfo.totalPages - 1) {
        const nextPageUrl = this.getListUrl(page + 1);
        await this.delayController.beforeRequest(nextPageUrl, 1);
      }
    }

    this.photos = allPhotos;
    return allPhotos;
  }

  /**
   * 爬取单个照片 - 使用 ofetch 直接下载大图
   */
  protected async crawlItem(item: PhotoInfo): Promise<DownloadResult> {
    const fileName = `${this.photoType}_${item.photoId}.webp`;
    const filePath = join(this.outputDir, fileName);

    info(`下载: ${item.largeUrl}`);

    try {
      // 使用 ofetch 下载图片
      const { ofetch } = await import('ofetch');
      const response = await ofetch(item.largeUrl, {
        responseType: 'arrayBuffer',
        timeout: this.config.requestTimeout,
        headers: {
          'Referer': 'https://movie.douban.com/',
          'User-Agent': this.config.userAgent,
        },
      });

      await writeFile(filePath, Buffer.from(response));

      return {
        photoId: item.photoId,
        success: true,
        filePath,
      };
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      error(`下载失败 ${item.photoId}: ${errMsg}`);

      return {
        photoId: item.photoId,
        success: false,
        error: errMsg,
      };
    }
  }

  /**
   * 保存爬取结果元数据
   */
  async saveMetadata(): Promise<void> {
    const metadataPath = join(this.outputDir, `metadata_${this.photoType}.json`);
    const metadata = {
      movieId: this.movieId,
      photoType: PHOTO_TYPES[this.photoType],
      totalPhotos: this.totalPhotos,
      downloaded: this.photos.length,
      photos: this.photos,
      crawledAt: new Date().toISOString(),
    };

    await writeFile(metadataPath, JSON.stringify(metadata, null, 2));
    info(`元数据已保存: ${metadataPath}`);
  }
}

// CLI 定义
program
  .name('crawl-douban-photos')
  .description('爬取豆瓣电影照片大图')
  .version('1.0.0')
  .argument('<movie-id>', '豆瓣电影 ID，如 1464448')
  .option('-t, --type <type>', '照片类型: S=剧照, R=海报, W=壁纸 (可多选逗号分隔)', 'S')
  .option('-o, --output <dir>', '输出目录', './douban-photos')
  .option('--cdp-port <port>', 'Chrome 调试端口', '9222')
  .option('-i, --interval <ms>', '请求间隔（毫秒）', '1500')
  .option('-r, --retries <n>', '最大重试次数', '3')
  .option('--max-pages <n>', '最大爬取页数（用于测试）', '0')
  .option('-v, --verbose', '详细输出', false)
  .option('--dry-run', '仅获取列表不下载', false)
  .action(async (movieId: string, options: {
    type: string;
    output: string;
    cdpPort: string;
    interval: string;
    retries: string;
    maxPages: string;
    verbose: boolean;
    dryRun: boolean;
  }) => {
    if (options.verbose) {
      setLogLevel('debug');
    }

    const cdpPort = parseInt(options.cdpPort);
    const interval = parseInt(options.interval);
    const retries = parseInt(options.retries);
    const maxPages = parseInt(options.maxPages);

    // 解析照片类型
    const types = options.type.split(',') as PhotoType[];
    const validTypes = types.filter(t => t in PHOTO_TYPES);

    if (validTypes.length === 0) {
      error(`无效的照片类型: ${options.type}，请选择 S/R/W`);
      process.exit(1);
    }

    info(`豆瓣电影 ID: ${movieId}`);
    info(`照片类型: ${validTypes.map(t => PHOTO_TYPES[t].name).join(', ')}`);
    info(`输出目录: ${options.output}`);

    // 创建输出目录
    await mkdir(options.output, { recursive: true });

    // 检查 Chrome 连接
    info(`检查 Chrome 调试连接（端口 ${cdpPort}）...`);
    try {
      const { connectBrowser } = await import('../../core/browser.js');
      const browser = await connectBrowser({ cdpPort, autoConnect: true });

      if (!browser.isConnected) {
        error('无法连接到 Chrome，请确保 Chrome 已启动并添加了 --remote-debugging-port=9222 参数');
        error('启动命令示例:');
        error('  Windows: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222');
        error('  Mac: /Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222');
        process.exit(1);
      }

      info(`已连接到 Chrome（${browser.isUserBrowser ? '用户浏览器' : '新启动'}）`);
    } catch (e) {
      error(`连接 Chrome 失败: ${e instanceof Error ? e.message : String(e)}`);
      process.exit(1);
    }

    // 爬取每种类型
    for (const type of validTypes) {
      info(`\n========== 开始爬取 ${PHOTO_TYPES[type].name} ==========`);

      const crawler = new DoubanPhotoCrawler(
        movieId,
        type,
        options.output,
        cdpPort,
        maxPages,
        {
          requestInterval: interval,
          maxRetries: retries,
          verbose: options.verbose,
        }
      );

      // 注册事件回调
      const stats = await crawler.crawl();

      // 保存元数据
      await crawler.saveMetadata();

      info(`${PHOTO_TYPES[type].name} 爬取完成: 成功 ${stats.success}/${stats.total}`);
    }

    info('\n全部完成！');
  });

program.parse();
