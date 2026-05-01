/**
 * 统一的结果类型，用于处理可能失败的操作
 */
export type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

/**
 * 创建成功结果
 */
export function ok<T>(data: T): Result<T> {
  return { success: true, data };
}

/**
 * 创建失败结果
 */
export function err<E = Error>(error: E): Result<never, E> {
  return { success: false, error };
}

/**
 * 检查结果是否成功
 */
export function isSuccess<T, E>(result: Result<T, E>): result is { success: true; data: T } {
  return result.success;
}

/**
 * 检查结果是否失败
 */
export function isFailure<T, E>(result: Result<T, E>): result is { success: false; error: E } {
  return !result.success;
}