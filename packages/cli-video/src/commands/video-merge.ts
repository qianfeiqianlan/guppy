#!/usr/bin/env node
import { program } from 'commander';
import { info, setLogLevel, getAbsolutePath } from '@toolkit/core';

program
  .name('video-merge')
  .description('合并多个视频文件')
  .version('1.0.0')
  .argument('<files...>', '要合并的视频文件')
  .option('-o, --output <path>', '输出文件路径')
  .option('-v, --verbose', '详细输出', false)
  .action(async (files: string[], options: { output?: string; verbose: boolean }) => {
    if (options.verbose) {
      setLogLevel('info');
    }

    info(`合并 ${files.length} 个文件`);
    files.forEach((f, i) => info(`  ${i + 1}. ${getAbsolutePath(f)}`));

    if (options.output) {
      info(`输出: ${getAbsolutePath(options.output)}`);
    }

    // TODO: 实现实际合并逻辑（使用 FFmpeg）
    info('合并完成（示例命令，待实现 FFmpeg 调用）');
  });

program.parse();