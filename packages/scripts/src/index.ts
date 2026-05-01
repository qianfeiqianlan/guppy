#!/usr/bin/env node
import { program } from 'commander';
import { info } from '@toolkit/core';

program
  .name('toolkit-scripts')
  .description('一次性脚本入口')
  .version('1.0.0')
  .command('list')
  .description('列出所有可用的临时脚本')
  .action(() => {
    info('可用的临时脚本：');
    info('  （暂无）');
    info('将脚本放在 src/adhoc/ 目录下');
  });

program.parse();