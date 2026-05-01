#!/usr/bin/env node
import { program } from 'commander';
import { info, setLogLevel, getAbsolutePath } from '@toolkit/core';

program
  .name('video-clip')
  .description('裁剪视频片段')
  .version('1.0.0')
  .argument('<input>', '输入视频文件')
  .argument('[output]', '输出视频文件')
  .requiredOption('-s, --start <time>', '开始时间点（如 00:10:30）')
  .requiredOption('-e, --end <time>', '结束时间点（如 00:15:00）')
  .option('-v, --verbose', '详细输出', false)
  .option('--debug', '调试模式', false)
  .action(async (input: string, output: string | undefined, options: { start: string; end: string; verbose: boolean; debug: boolean }) => {
    if (options.debug) {
      setLogLevel('debug');
    }

    const inputPath = getAbsolutePath(input);
    info(`输入: ${inputPath}`);
    info(`裁剪: ${options.start} - ${options.end}`);

    if (output) {
      info(`输出: ${getAbsolutePath(output)}`);
    }

    // TODO: 实现实际裁剪逻辑（使用 FFmpeg）
    info('裁剪完成（示例命令，待实现 FFmpeg 调用）');
  });

program.parse();