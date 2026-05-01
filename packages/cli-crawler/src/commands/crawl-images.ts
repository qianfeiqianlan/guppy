#!/usr/bin/env node
import { program } from 'commander';
import { info, setLogLevel } from '@toolkit/core';

program
  .name('crawl-images')
  .description('爬取图片')
  .version('1.0.0')
  .argument('<url>', '目标 URL')
  .option('-o, --output <dir>', '输出目录')
  .option('-v, --verbose', '详细输出', false)
  .option('--debug', '调试模式', false)
  .action(async (url: string, options: { output?: string; verbose: boolean; debug: boolean }) => {
    if (options.debug) {
      setLogLevel('debug');
    }

    info(`开始爬取图片: ${url}`);

    if (options.output) {
      info(`输出目录: ${options.output}`);
    }

    info('爬取完成（示例命令，待实现）');
  });

program.parse();