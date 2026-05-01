import { Result, ok, err } from '../types/result.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * 读取文件内容
 */
export async function readTextFile(path: string): Promise<Result<string>> {
  try {
    const content = await readFile(path, 'utf-8');
    return ok(content);
  } catch (e) {
    return err(e as Error);
  }
}

/**
 * 写入文件内容，自动创建目录
 */
export async function writeTextFile(path: string, content: string): Promise<Result<void>> {
  try {
    const dir = dirname(path);
    await mkdir(dir, { recursive: true });
    await writeFile(path, content, 'utf-8');
    return ok(undefined);
  } catch (e) {
    return err(e as Error);
  }
}

/**
 * 读取 JSON 文件
 */
export async function readJsonFile<T>(path: string): Promise<Result<T>> {
  const content = await readTextFile(path);
  if (!content.success) {
    return content as Result<T>;
  }
  try {
    const data = JSON.parse(content.data) as T;
    return ok(data);
  } catch (e) {
    return err(e as Error);
  }
}

/**
 * 写入 JSON 文件
 */
export async function writeJsonFile<T>(path: string, data: T): Promise<Result<void>> {
  const content = JSON.stringify(data, null, 2);
  return writeTextFile(path, content);
}