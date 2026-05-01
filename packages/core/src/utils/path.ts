import { resolve, basename, extname, join, dirname } from 'node:path';
import { cwd } from 'node:process';

/**
 * 获取绝对路径
 */
export function getAbsolutePath(path: string): string {
  return resolve(cwd(), path);
}

/**
 * 获取不带扩展名的文件名
 */
export function getFileNameWithoutExt(path: string): string {
  const name = basename(path);
  const ext = extname(path);
  return name.slice(0, -ext.length);
}

/**
 * 更换文件扩展名
 */
export function changeExt(path: string, newExt: string): string {
  const dir = dirname(path);
  const name = getFileNameWithoutExt(path);
  return join(dir, name + newExt);
}

/**
 * 确保路径以指定扩展名结尾
 */
export function ensureExt(path: string, ext: string): string {
  const currentExt = extname(path);
  if (currentExt === ext) return path;
  return path + ext;
}