#!/usr/bin/env node
import { program } from 'commander';
import { info, setLogLevel, getAbsolutePath } from '@toolkit/core';

program
  .name('video-subtitle')
  .description('为视频添加字幕')
  .version('1.0.0')
  .argument('<video>', '视频文件')
  .argument('<subtitle>', '字幕文件（ASS/SRT）')
  .option('-o, --output <path>', '输出文件路径')
  .option('-v, --verbose', '详细输出', false)
  .action(async (video: string, subtitle: string, options: { output?: string; verbose: boolean }) => {
    if (options.verbose) {
      setLogLevel('info');
    }

    info(`视频: ${getAbsolutePath(video)}`);
    info(`字幕: ${getAbsolutePath(subtitle)}`);

    if (options.output) {
      info(`输出: ${getAbsolutePath(options.output)}`);
    }

    // TODO: 实现实际添加字幕逻辑（使用 FFmpeg）
    info('字幕添加完成（示例命令，待实现 FFmpeg 调用）');
  });

program.parse();