#!/usr/bin/env node
import { program } from 'commander';
import { info, setLogLevel } from '@toolkit/core';

program
  .name('video-batch')
  .description('批量处理视频')
  .version('1.0.0')
  .argument('<pattern>', '文件匹配模式（如 *.mp4）')
  .option('-c, --command <cmd>', '要执行的操作', 'clip')
  .option('-v, --verbose', '详细输出', false)
  .action(async (pattern: string, options: { command: string; verbose: boolean }) => {
    if (options.verbose) {
      setLogLevel('info');
    }

    info(`批量处理: ${pattern}`);
    info(`操作: ${options.command}`);

    // TODO: 实现实际批量处理逻辑
    info('批量处理完成（示例命令，待实现）');
  });

program.parse();