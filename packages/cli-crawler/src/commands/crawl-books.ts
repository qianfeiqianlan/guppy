#!/usr/bin/env node
import { program } from 'commander';
import { info, setLogLevel } from '@toolkit/core';
import { getAbsolutePath } from '@toolkit/core';

program
  .name('crawl-books')
  .description('爬取书籍数据')
  .version('1.0.0')
  .argument('<url>', '目标 URL')
  .option('-o, --output <path>', '输出文件路径')
  .option('-v, --verbose', '详细输出', false)
  .option('--debug', '调试模式', false)
  .option('--timeout <ms>', '请求超时时间', '30000')
  .option('--proxy <url>', '代理服务器地址')
  .action(async (url: string, options: { output?: string; verbose: boolean; debug: boolean; timeout: string; proxy?: string }) => {
    if (options.debug) {
      setLogLevel('debug');
    } else if (options.verbose) {
      setLogLevel('info');
    }

    info(`开始爬取书籍数据: ${url}`);
    info(`超时: ${options.timeout}ms`);

    if (options.proxy) {
      info(`使用代理: ${options.proxy}`);
    }

    // TODO: 实现实际爬取逻辑
    if (options.output) {
      const outputPath = getAbsolutePath(options.output);
      info(`输出将保存到: ${outputPath}`);
    }

    info('爬取完成（示例命令，待实现）');
  });

program.parse();