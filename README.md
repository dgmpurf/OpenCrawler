# OpenCrawler

这是一个面向抓取的轻量脚本（`openclaw-crawler.mjs`），默认支持这几类目标：

- Bilibili 视频/动态抓取标题、正文与评论
- Reddit 帖子抓取标题与评论
- Weibo 内容页抓取评论
- 通用网页正文抓取（可用 DeepSeek 自动优化抽取骨架）

## 运行前提

1. 安装依赖

```bash
npm install
```

2. 设置环境变量（可选，建议配置）

- `DEEPSEEK_API_KEY`：用于通用抽取失败后自动推断骨架（可省略并用 `--no-deepseek`）
- `DEEPSEEK_BASE_URL`：默认 `https://api.deepseek.com/v1/chat/completions`
- `DEEPSEEK_MODEL`：默认 `deepseek-chat`
- `DUCKDUCKGO_SEARCH_BASE`：默认 `https://duckduckgo.com`
- `UNIVERSAL_MIN_SCORE`：抽取质量阈值，默认 `0.55`
- `UNIVERSAL_MAX_CONTENT_CHARS`：保存正文长度上限，默认 `12000`
- `UNIVERSAL_SKELETON_FILE`：骨架缓存文件，默认 `universal-skeletons.json`

## 使用方式

脚本入口：

```bash
node openclaw-crawler.mjs [参数]
```

支持 `-h` / `--help` 查看完整命令清单。

## 主要参数

- `--query <关键词>`：从 DuckDuckGo 搜索入口抓取（可替代 `--url`）
- `--url <URL>`：单条或多条入口 URL，多个请用英文逗号分隔
- `--url-file <path>`：从文本文件读取 URL（每行一个）
- `--max-pages <num>`：最大抓取页面数，默认 `20`
- `--max-depth <num>`：链接扩展深度，默认 `1`
- `--max-chars <num>`：正文截断上限，默认 `12000`
- `--per-page <num>`：搜索结果每页数量，默认 `5`
- `--delay-ms <num>`：抓取间隔，默认 `450`
- `--timeout-ms <num>`：请求超时（毫秒），默认 `20000`
- `--ua <ua>`：自定义 User-Agent
- `--allow <a,b>`：允许抓取的域名白名单（英文逗号分隔）
- `--include-subdomain`：允许抓取子域名
- `--out <dir>`：输出目录，默认 `crawl_output`
- `--mode <default|universal|hybrid|bilibili-comment>`：默认 `default`
  - `default/universal/hybrid`：通用正文抓取 + 评论抓取
  - `bilibili-comment`：仅抓取 bilibili 的评论（不抓正文）
- `--only-comments`：只抓评论，不抓正文
- `--no-comments`：关闭所有评论抓取
- `--no-dedupe-comments`：关闭评论去重
- `--comment-pages <num>`：每个目标最大评论页数，默认 `6`
- `--comments-per-page <num>`：每页评论数量，默认 `20`
- `--comment-sort <0|1|2>`：评论排序，`0=hot`，`1=new`，`2=top`
- `--comment-retries <num>`：评论接口重试次数，默认 `3`
- `--comment-retry-delay-ms <num>`：重试等待时间（毫秒），默认 `800`
- `--no-deepseek`：关闭 DeepSeek 自动骨架推断

## 常见用法

- 抓取 Bilibili 某个视频并重点抓评论：

```bash
node openclaw-crawler.mjs --url "https://www.bilibili.com/video/BV1..." --comment-pages 10
```

- 只抓指定 Reddit 帖子评论：

```bash
node openclaw-crawler.mjs --url "https://www.reddit.com/r/news/comments/..." --only-comments
```

- 只抓指定 Weibo 详情页评论：

```bash
node openclaw-crawler.mjs --url "https://m.weibo.cn/detail/..." --only-comments
```

- 用关键词启动抓取：

```bash
node openclaw-crawler.mjs --query "AI 新闻" --max-pages 10 --max-depth 2
```

## 输出结果

每次运行会在 `--out` 目录生成两份文件（默认 `crawl_output`）：

- `<时间戳>-<slug>-result.json`：完整结构化结果
- `<时间戳>-<slug>-result.md`：便于查看的 Markdown 摘要

如果要直接看到流程，运行结束时会打印：

```text
完成，输出文件：
<jsonPath>
<mdPath>
```

如果出现异常，控制台会输出 `运行失败: ...`。

## 说明

该脚本仍在迭代中，适合先做“评论优先抓取（尤其 Bilibili/Reddit/Weibo）”和“单站内容抓取”场景使用。
