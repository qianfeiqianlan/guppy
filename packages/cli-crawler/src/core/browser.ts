/**
 * 浏览器连接管理
 * 支持连接已存在的 Chrome 浏览器（复用登录态）
 */
import { spawn, exec } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout } from 'node:timers/promises';
import { info, error, debug } from '@toolkit/core';

const execAsync = promisify(exec);

export interface BrowserConnectionOptions {
  /** Chrome 远程调试端口，默认 9222 */
  cdpPort?: number;
  /** 是否自动连接已存在的 Chrome */
  autoConnect?: boolean;
  /** 启动 Chrome 的可执行文件路径 */
  chromePath?: string;
  /** 额外的 Chrome 启动参数 */
  extraArgs?: string[];
  /** 连接超时时间（毫秒） */
  timeout?: number;
}

export interface BrowserSession {
  cdpPort: number;
  wsUrl: string | null;
  isConnected: boolean;
  isUserBrowser: boolean;
}

const DEFAULT_CHROME_PATHS: Record<string, string[]> = {
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe',
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ],
  linux: [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ],
};

/**
 * 检测 Chrome 是否在远程调试模式运行
 */
export async function isChromeRunningWithCdp(port: number = 9222): Promise<boolean> {
  try {
    const response = await fetch(`http://localhost:${port}/json/version`);
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * 获取 Chrome WebSocket URL
 */
export async function getChromeWsUrl(port: number = 9222): Promise<string | null> {
  try {
    const response = await fetch(`http://localhost:${port}/json/version`);
    if (!response.ok) return null;
    const data = await response.json() as { webSocketDebuggerUrl?: string };
    return data.webSocketDebuggerUrl || null;
  } catch {
    return null;
  }
}

/**
 * 查找 Chrome 可执行文件路径
 */
export async function findChromePath(): Promise<string | null> {
  const paths = DEFAULT_CHROME_PATHS[process.platform] || [];

  for (const path of paths) {
    try {
      await execAsync(`"${path}" --version`);
      return path;
    } catch {
      continue;
    }
  }

  // 尝试从环境变量查找
  try {
    const { stdout } = await execAsync(
      process.platform === 'win32' ? 'where chrome' : 'which google-chrome chromium chrome'
    );
    const found = stdout.trim().split('\n')[0];
    if (found) return found;
  } catch {
    // ignore
  }

  return null;
}

/**
 * 启动 Chrome 并启用远程调试
 */
export async function launchChromeWithCdp(
  options: BrowserConnectionOptions = {}
): Promise<BrowserSession> {
  const port = options.cdpPort || 9222;
  const timeout = options.timeout || 30000;

  // 检查是否已有 Chrome 在调试模式运行
  if (await isChromeRunningWithCdp(port)) {
    info(`检测到 Chrome 已在调试模式运行（端口 ${port}）`);
    const wsUrl = await getChromeWsUrl(port);
    return {
      cdpPort: port,
      wsUrl,
      isConnected: true,
      isUserBrowser: true,
    };
  }

  if (options.autoConnect) {
    info('未检测到调试模式的 Chrome，跳过自动启动');
    return {
      cdpPort: port,
      wsUrl: null,
      isConnected: false,
      isUserBrowser: false,
    };
  }

  // 查找 Chrome 路径
  const chromePath = options.chromePath || await findChromePath();
  if (!chromePath) {
    throw new Error('未找到 Chrome 可执行文件，请手动指定 chromePath');
  }

  info(`正在启动 Chrome（端口 ${port}）...`);

  const args = [
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-blink-features=AutomationControlled',
    ...(options.extraArgs || []),
  ];

  debug(`Chrome 启动参数: ${args.join(' ')}`);

  const chromeProcess = spawn(chromePath, args, {
    detached: true,
    stdio: 'ignore',
  });

  // 等待 Chrome 启动并响应
  const startTime = Date.now();
  while (Date.now() - startTime < timeout) {
    if (await isChromeRunningWithCdp(port)) {
      info('Chrome 启动成功');
      const wsUrl = await getChromeWsUrl(port);
      return {
        cdpPort: port,
        wsUrl,
        isConnected: true,
        isUserBrowser: false,
      };
    }
    await setTimeout(500);
  }

  throw new Error(`Chrome 启动超时（${timeout}ms）`);
}

/**
 * 连接浏览器（优先使用用户已打开的 Chrome）
 *
 * 使用说明：
 * 1. 用户需要先手动启动 Chrome 并添加 --remote-debugging-port=9222 参数
 * 2. Windows: "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
 * 3. Mac: /Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --remote-debugging-port=9222
 * 4. Linux: google-chrome --remote-debugging-port=9222
 *
 * 如果不指定 --user-data-dir，将使用默认用户数据，复用登录态
 */
export async function connectBrowser(
  options: BrowserConnectionOptions = {}
): Promise<BrowserSession> {
  const port = options.cdpPort || 9222;

  // 首先尝试连接已存在的 Chrome
  if (await isChromeRunningWithCdp(port)) {
    info(`已连接到用户的 Chrome（端口 ${port}），复用登录态`);
    const wsUrl = await getChromeWsUrl(port);
    return {
      cdpPort: port,
      wsUrl,
      isConnected: true,
      isUserBrowser: true,
    };
  }

  // 如果没有自动连接选项，抛出错误提示用户如何启动
  if (options.autoConnect) {
    throw new Error(
      '未检测到调试模式的 Chrome。\n' +
      '请先启动 Chrome 并添加远程调试参数：\n' +
      'Windows: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222\n' +
      'Mac: /Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222\n' +
      'Linux: google-chrome --remote-debugging-port=9222\n\n' +
      '如果要使用独立浏览器（不保留登录态），请设置 autoConnect: false'
    );
  }

  // 否则启动新的 Chrome
  return launchChromeWithCdp(options);
}

/**
 * 生成 agent-browser CLI 的连接参数
 */
export function getAgentBrowserArgs(session: BrowserSession): string[] {
  if (!session.isConnected) {
    return [];
  }
  return ['--cdp', String(session.cdpPort)];
}

/**
 * 构建 agent-browser 命令
 */
export function buildAgentBrowserCommand(
  session: BrowserSession,
  ...args: string[]
): string {
  const cdpArgs = getAgentBrowserArgs(session);
  return `agent-browser ${cdpArgs.join(' ')} ${args.join(' ')}`;
}
