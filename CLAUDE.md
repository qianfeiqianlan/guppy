# Toolkit - 个人工具集

这是一个 monorepo 工具项目，包含爬虫、文件转换、视频处理等 CLI 工具。

## 项目结构

```
packages/
├── core/           # 共享核心包 - 类型、工具函数、配置、日志
├── cli-crawler/    # 爬虫工具 - Playwright + ofetch
├── cli-convert/    # 文件转换 - xml-to-ass 等
├── cli-video/      # 视频处理 - FFmpeg 封装
└── scripts/        # 一次性脚本 - 临时工具存放处
```

## 开发命令

```bash
# 安装依赖
pnpm install

# 构建所有包
pnpm build

# 开发模式（监听变更）
pnpm dev

# lint 检查
pnpm lint

# 清理构建产物
pnpm clean

# 格式化代码
pnpm format
```

## CLI 包开发规范

### 命令结构

- 使用 Commander.js
- 每个命令独立文件在 `src/commands/`
- 入口 `src/index.ts` 注册所有命令
- 使用 `#!/usr/bin/env node` 作为入口文件头

### 新工具流程

1. 确定属于哪个 CLI 包（crawler/convert/video/scripts）
2. 在对应包的 `src/commands/` 添加命令文件
3. 在 `src/index.ts` 注册命令
4. 在 `package.json` 的 `bin` 字段添加命令名
5. 构建后可全局运行

### 一次性脚本

- 放在 `packages/scripts/src/adhoc/`
- 完成后可删除，不影响其他包
- 定期清理不再需要的脚本

## 依赖管理

- 包管理器：pnpm
- Node 版本：20 LTS（见 .nvmrc）
- 内部依赖：`@toolkit/core` 提供共享基础设施
- 添加内部依赖：`pnpm add @toolkit/core --filter <package-name>`

## 爬虫技术栈

- 基础 HTTP：ofetch（轻量 fetch 封装）
- 浏览器渲染：Playwright
- 登录态：自定义 Cookie 持久化（待实现）
- 反爬虫：限速 + 代理池（待实现）

## 视频处理

- 基于 FFmpeg 命令行
- 提供高级 API（clip, merge, subtitle）
- 可直接调用 ffmpegRaw() 执行任意命令（待实现）

## 注意事项

- 这是个人项目，不需要测试框架
- 使用 TypeScript，构建输出到 dist/
- lint 检查在 commit 前自动运行（通过 lefthook）
- 使用 `@toolkit/core` 的 Result 类型处理错误