#!/usr/bin/env node
/**
 * CLI Crawler 入口
 * 注册所有爬虫命令
 */
import { program } from 'commander';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 读取 package.json
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf-8')
);

program
  .name('crawler')
  .description('爬虫工具集合')
  .version(pkg.version);

// 根据执行的命令名路由到对应的子命令
const commandName = process.argv[1]?.split('/').pop()?.split('\\').pop() || '';

// 豆瓣照片爬虫
if (commandName === 'crawl-douban-photos') {
  // 动态导入子命令
  await import('./commands/douban/photos.js');
} else {
  // 主命令，添加子命令
  program
    .command('douban-photos', '爬取豆瓣电影照片', {
      executableFile: './commands/douban/photos.js',
    });
}

program.parse();
