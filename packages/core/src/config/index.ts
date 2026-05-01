import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { cwd } from 'node:process';
import { readJsonFile } from '../utils/file.js';
import { getAbsolutePath } from '../utils/path.js';
import { Result, ok } from '../types/result.js';

interface ConfigLoaderOptions {
  configPath?: string;
  envPrefix?: string;
}

const DEFAULT_CONFIG_FILES = ['.toolkit.json', '.toolkitrc', '.toolkitrc.json'];

/**
 * 加载配置文件
 */
export async function loadConfig<T>(options?: ConfigLoaderOptions): Promise<Result<T | undefined>> {
  const configPath = options?.configPath
    ? getAbsolutePath(options.configPath)
    : findConfigFile();

  if (!configPath) {
    return ok(undefined);
  }

  return readJsonFile<T>(configPath);
}

/**
 * 查找配置文件
 */
function findConfigFile(): string | undefined {
  const dir = cwd();
  for (const file of DEFAULT_CONFIG_FILES) {
    const path = join(dir, file);
    if (existsSync(path)) {
      return path;
    }
  }
  return undefined;
}

/**
 * 获取环境变量配置
 */
export function getEnvConfig(prefix: string = 'TOOLKIT_'): Record<string, string> {
  const config: Record<string, string> = {};
  const env = process.env;

  for (const [key, value] of Object.entries(env)) {
    if (key.startsWith(prefix) && value) {
      const configKey = key.slice(prefix.length).toLowerCase();
      config[configKey] = value;
    }
  }

  return config;
}