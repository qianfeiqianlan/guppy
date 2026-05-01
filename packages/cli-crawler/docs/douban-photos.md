# 豆瓣电影照片爬虫

爬取豆瓣电影的所有剧照/海报/壁纸大图。

## 快速开始

### 1. 启动 Chrome 调试模式

要复用你的登录态（避免被反爬虫拦截），需要先启动 Chrome 并启用远程调试：

**Windows:**
```powershell
"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
```

**Mac:**
```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --remote-debugging-port=9222
```

**Linux:**
```bash
google-chrome --remote-debugging-port=9222
```

**提示：** 如果 Chrome 已经在运行，需要先关闭再执行上述命令。

### 2. 爬取照片

```bash
# 爬取剧照（默认）
crawl-douban-photos 1464448

# 爬取海报
crawl-douban-photos 1464448 -t R

# 爬取壁纸
crawl-douban-photos 1464448 -t W

# 爬取所有类型（剧照+海报+壁纸）
crawl-douban-photos 1464448 -t S,R,W

# 指定输出目录
crawl-douban-photos 1464448 -o ./my-photos

# 调整请求间隔（避免被封）
crawl-douban-photos 1464448 -i 2000

# 详细输出模式
crawl-douban-photos 1464448 -v
```

## 命令参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| `<movie-id>` | 豆瓣电影 ID（URL 中的数字） | 必填 |
| `-t, --type <type>` | 照片类型：S=剧照, R=海报, W=壁纸 | S |
| `-o, --output <dir>` | 输出目录 | ./douban-photos |
| `--cdp-port <port>` | Chrome 调试端口 | 9222 |
| `-i, --interval <ms>` | 请求间隔（毫秒） | 1500 |
| `-r, --retries <n>` | 最大重试次数 | 3 |
| `-v, --verbose` | 详细输出 | false |
| `--dry-run` | 仅获取列表不下载 | false |

## 输出文件

爬取完成后，输出目录包含：

```
douban-photos/
├── S_2456350510.webp      # 剧照大图
├── S_2456360413.webp
├── R_1234567890.webp      # 海报大图
├── W_9876543210.webp      # 壁纸大图
├── metadata_S.json        # 剧照元数据
├── metadata_R.json        # 海报元数据
└── metadata_W.json        # 壁纸元数据
```

元数据格式：
```json
{
  "movieId": "1464448",
  "photoType": { "code": "S", "name": "剧照" },
  "totalPhotos": 741,
  "downloaded": 741,
  "photos": [
    {
      "photoId": "2456350510",
      "thumbUrl": "https://img1.doubanio.com/view/photo/m/public/p2456350510.webp",
      "largeUrl": "https://img1.doubanio.com/view/photo/l/public/p2456350510.webp",
      "detailUrl": "https://movie.douban.com/photos/photo/2456350510/",
      "type": "S",
      "page": 0,
      "index": 0
    }
  ],
  "crawledAt": "2025-01-15T10:30:00.000Z"
}
```

## 技术实现

### 页面分析结果

- **列表页**: `https://movie.douban.com/subject/{movieId}/photos?type=S`
- **分页**: 每页 30 张，通过 `start` 参数翻页
- **缩略图**: `https://img{d}.doubanio.com/view/photo/m/public/p{photoId}.webp`
- **大图**: `https://img{d}.doubanio.com/view/photo/l/public/p{photoId}.webp`
- **转换规则**: 将缩略图 URL 中的 `/m/` 替换为 `/l/` 即可得到大图 URL

### 反爬虫处理

1. **使用用户浏览器**: 通过 `--remote-debugging-port` 复用已登录的 Chrome
2. **随机延迟**: 默认 1500-3000ms 随机间隔，可配置
3. **安全验证**: 自动检测并点击"继续浏览"按钮
4. **重试机制**: 失败自动重试，指数退避
5. **请求头**: 携带 Referer 和 User-Agent

## 架构设计

### 基础能力层 (cli-crawler/src/core/)

#### 1. Browser 模块 (`browser.ts`)

提供浏览器连接管理能力：

```typescript
// 连接到用户已有的 Chrome（复用登录态）
const browser = await connectBrowser({ cdpPort: 9222, autoConnect: true });

// 生成 agent-browser CLI 参数
const args = getAgentBrowserArgs(browser); // ['--cdp', '9222']
```

**特性：**
- 自动检测端口 9222 是否有 Chrome 在调试模式
- 支持 Windows/Mac/Linux 自动查找 Chrome 路径
- 可启动新的 Chrome（用于测试）

#### 2. Crawler 模块 (`crawler.ts`)

提供爬虫基础能力：

```typescript
// 基础爬虫
class BaseCrawler<TItem, TResult> {
  protected crawlItem(item: TItem, index: number): Promise<TResult>;
  protected getItems(): Promise<TItem[]>;
  async crawl(): Promise<CrawlStats>;
}

// 浏览器爬虫（基于 agent-browser）
class BrowserCrawler<TItem, TResult> extends BaseCrawler<TItem, TResult> {
  protected openUrl(url: string): Promise<void>;
  protected getSnapshot(interactiveOnly?: boolean): Promise<string>;
  protected evalScript(script: string): Promise<string>;
  protected click(ref: string): Promise<void>;
  protected waitLoad(state?: 'networkidle' | 'domcontentloaded'): Promise<void>;
}

// 延迟配置
const randomDelayConfig = createRandomDelayConfig(1000, 3000);
const backoffConfig = createExponentialBackoffConfig();
```

**特性：**
- 可配置的请求间隔、超时、重试
- 随机延迟和指数退避
- 事件回调机制（onStart, onItemComplete, onError 等）
- 统计信息（成功/失败数、耗时）

### 豆瓣爬虫实现

```typescript
class DoubanPhotoCrawler extends BrowserCrawler<PhotoInfo, DownloadResult> {
  // 自动处理分页
  // 自动处理安全验证
  // 使用 ofetch 下载大图
}
```

## 扩展开发

如需爬取其他豆瓣页面或其他网站，可继承 `BrowserCrawler`：

```typescript
import { BrowserCrawler, createRandomDelayConfig } from '../core/crawler.js';

class MyCrawler extends BrowserCrawler<MyItem, MyResult> {
  protected async getItems(): Promise<MyItem[]> {
    // 1. 打开列表页
    await this.openUrl('https://example.com/list');
    // 2. 提取所有项目
    const items = await this.evalScript(`
      // JavaScript 提取逻辑
    `);
    return JSON.parse(items);
  }

  protected async crawlItem(item: MyItem): Promise<MyResult> {
    // 处理单个项目
  }
}
```

## 注意事项

1. **请先启动 Chrome 调试模式**，否则爬虫会报错
2. **间隔不要太短**，建议至少 1000ms，避免被封 IP
3. **仅用于个人学习研究**，请遵守豆瓣 robots.txt 和相关法律法规
4. **登录态有时效性**，如果过期需要重新登录 Chrome

## 故障排查

### "无法连接到 Chrome"

确认 Chrome 已启动并启用了调试端口：
```bash
# 测试连接
curl http://localhost:9222/json/version
```

### "下载失败"

- 检查网络连接
- 增加请求间隔：`-i 3000`
- 开启详细模式查看错误：`-v`

### "安全验证频繁"

- 延长请求间隔
- 确认已登录豆瓣账号（使用用户浏览器）
- 尝试更换 IP（使用代理）
