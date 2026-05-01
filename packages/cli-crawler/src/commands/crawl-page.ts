#!/usr/bin/env node
import { program } from 'commander';
import { info, setLogLevel } from '@toolkit/core';

program
  .name('crawl-page')
  .description('通用页面爬取')
  .version('1.0.0')
  .argument('<url>', '目标 URL')
  .option('-o, --output <path>', '输出文件路径')
  .option('-v, --verbose', '详细输出', false)
  .option('--debug', '调试模式', false)
  .option('--browser', '使用浏览器渲染', false)
  .action(async (url: string, options: { output?: string; verbose: boolean; debug: boolean; browser: boolean }) => {
    if (options.debug) {
      setLogLevel('debug');
    }

    info(`开始爬取页面: ${url}`);
    info(`渲染模式: ${options.browser ? '浏览器' : 'HTTP'}`);

    if (options.output) {
      info(`输出将保存到: ${options.output}`);
    }

    info('爬取完成（示例命令，待实现）');
  });

program.parse();