# Toolkit Monorepo 架构设计

## Context

用户需要一个个人工具项目，用于：
- 爬取网页数据（书籍、图片等）
- 本地文件转换（xml 转 ass）
- 视频剪辑处理
- 其他一次性脚本工具

项目特点：
- 个人使用，不需要团队协作
- 大部分工具以 CLI 方式运行
- 很多功能是一次性的，需要快速创建和删除
- 使用 TypeScript 开发

---

## Architecture

### 项目结构

```
toolkit/
├── packages/
│   ├── core/                    # 共享核心包
│   │   ├── src/
│   │   │   ├── utils/           # 通用工具函数
│   │   │   ├── types/           # 共享类型定义
│   │   │   ├── config/          # 配置管理
│   │   │   └── logger/          # 日志工具
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── cli-crawler/             # 爬虫工具集合
│   │   ├── src/
│   │   │   ├── commands/        # 各爬虫命令
│   │   │   ├── browser/         # 浏览器自动化
│   │   │   ├── http/            # HTTP 请求封装
│   │   │   └── index.ts         # CLI 入口
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── cli-convert/             # 文件转换工具
│   │   ├── src/
│   │   │   ├── commands/        # xml-to-ass 等
│   │   │   ├── parsers/         # 解析器
│   │   │   ├── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── cli-video/               # 视频处理工具
│   │   ├── src/
│   │   │   ├── commands/        # clip, merge 等
│   │   │   ├── ffmpeg/          # FFmpeg 封装
│   │   │   ├── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── scripts/                 # 一次性脚本
│       ├── src/
│       │   ├── adhoc/           # 临时脚本存放
│       │   └── index.ts
│       ├── package.json
│       └── tsconfig.json
│
├── docs/                        # 文档
│   └── superpowers/             # 设计文档
│       └── specs/
│
├── .claude/                     # Claude Code 配置
│   ├── settings.json
│   ├── settings.local.json
│   └── keybindings.json
│
├── CLAUDE.md                    # 项目说明
├── turbo.json                   # Turborepo 配置
├── pnpm-workspace.yaml          # pnpm 工作区
├── package.json                 # 根 package.json
├── .nvmrc                       # Node 版本锁定
├── .gitignore
└── eslint.config.mjs            # ESLint flat config
```

---

## Core Package Design

核心包提供所有工具共享的基础设施：

| 模块 | 功能 | 关键内容 |
|------|------|----------|
| `utils` | 通用工具函数 | 文件读写、路径处理、日期格式化、字符串处理 |
| `types` | 共享类型定义 | Result 类型、配置接口、错误类型 |
| `config` | 配置管理 | 加载 JSON/YAML 配置、环境变量、默认值 |
| `logger` | 日志工具 | 控制台输出、日志级别、彩色输出 |

### 核心类型

```typescript
// types/result.ts - 统一的结果类型
export type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

// types/config.ts - CLI 配置接口
export interface CliConfig {
  verbose: boolean;
  output?: string;
  debug?: boolean;
}
```

---

## CLI Tools Design

### 爬虫工具包 (cli-crawler)

**命令**：
- `crawl-books <url>` - 爬取书籍数据
- `crawl-images <url>` - 爬取图片
- `crawl-page <url>` - 通用页面爬取

**技术栈**：
| 场景 | 工具 | 说明 |
|------|------|------|
| 基础 HTTP | `ofetch` | 轻量级 fetch 封装，自动重试 |
| 浏览器渲染 | `Playwright` | 支持多浏览器，比 Puppeteer 更稳定 |
| 登录态 | `cookiePersister` | 自定义 Cookie 存储/加载模块 |
| 反爬虫 | `rateLimiter` + `proxyPool` | 限速器 + 代理池管理 |

### 文件转换工具包 (cli-convert)

**命令**：
- `xml-to-ass <input> <output>` - XML 字幕转 ASS
- `json-to-csv <input> <output>` - JSON 转 CSV（扩展）

**设计**：解析器模式，每种格式一个 Parser + Writer

### 视频处理工具包 (cli-video)

**命令**：
- `video-clip <input> --start 00:10 --end 00:30` - 裁剪视频
- `video-merge <files...>` - 合并视频
- `video-subtitle <video> <subtitle>` - 添加字幕
- `video-batch <pattern>` - 批量处理

**FFmpeg 封装**：

```typescript
// ffmpeg/exec.ts
export async function ffmpegRaw(args: string[]): Promise<Result<void>>;
export async function clip(input: string, output: string, start: string, end: string): Promise<Result<void>>;
```

### 一次性脚本包 (scripts)

- 脚本存放在 `src/adhoc/` 目录
- 每个脚本一个文件，命名如 `cleanup-old-files.ts`
- 定期清理不再需要的脚本

---

## Engineering Configuration

### Turborepo

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "dependsOn": ["^build"],
      "persistent": true
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "clean": {
      "cache": false
    }
  }
}
```

### Lefthook

```yaml
pre-commit:
  parallel: true
  jobs:
    - run: pnpm lint
      glob: "*.{js,ts,tsx}"

commit-msg:
  jobs:
    - run: echo "Commit validation skipped for personal project"
```

### ESLint (Flat Config)

```javascript
import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-console': 'off'
    }
  }
];
```

### pnpm Workspace

```yaml
packages:
  - 'packages/*'
```

### Package Naming

| 包类型 | 命名格式 | 示例 |
|--------|----------|------|
| 核心包 | `@toolkit/core` | 核心库 |
| CLI 包 | `@toolkit/cli-*` | `@toolkit/cli-crawler` |
| 脚本包 | `@toolkit/scripts` | 一次性脚本 |

### Node Version

```
# .nvmrc
20
```

---

## Verification

完成后验证：
1. `pnpm install` - 安装依赖成功
2. `pnpm build` - 构建所有包成功
3. `pnpm lint` - lint 检查通过
4. 各 CLI 包可全局运行（如 `crawl-books --help`）

---

## CLAUDE.md Summary

CLAUDE.md 包含：
- 项目结构说明
- 开发命令列表
- CLI 包开发规范
- 新工具添加流程
- 一次性脚本管理方式
- 依赖管理说明
- 技术栈说明（爬虫、视频处理）
- 注意事项（个人项目、TypeScript、构建输出）