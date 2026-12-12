# Beatmaker 改版验收

2026-12-11，英文 Web 版。工作区继承了 `prod-deploy` 的域名和 Worker 配置，先在本机使用生产构建和独立的本地 D1 实例验证，随后按授权直接部署到 Cloudflare。

[工作室](preview/studio.png) · [完整首页](preview/full.png) · [手机](preview/mobile.png) · [分享](preview/share.png) · [手机分享](preview/mobile-share.png) · [收到节奏](preview/gift.png) · [回传改编](preview/remix.png)

## 用户体验

| Before | After | Why |
| --- | --- | --- |
| 打开旧站先面对空网格，点鼓垫后停止播放 | 从 Midnight Drift 开始，六个风格都能即点即播。播放中可拖动、长按轻击、调速并撤销 | 第一次来就有一段可以听、可以改的音乐 |
| 刷新后丢失编辑，切换作品容易覆盖草稿 | 自动保留草稿，切换作品时把有鼓点的旧稿留进 My beats，静音也可以保留 | 下次能继续做，尝试别人的作品时自己的进度还在 |
| 只有成品音频，收到的人很难接着创作 | 留言、试听和可扫码卡片共用同一份节奏快照。朋友能切换原版和改编版，再发回新链接 | 让朋友能听出彼此改了哪些地方 |
| 试听独奏可能改变五条轨道的静音状态 | Solo 只在调音台内试听，Mute 才会写入作品 | 导出和分享时不会无意丢掉五条轨道 |
| 首页承担所有搜索意图 | 六个曲风页分别展示真实预设、速度、分轨步位、轻击和听辨练习 | 从具体曲风的搜索结果进入即可尝试同一节奏 |

## 竞品对照与产品取舍

- [Musicca](https://www.musicca.com/drum-machine) 提供现成节奏、鼓组、摇摆、拍号和网址分享。本轮补了预设开局、节奏快照和可撤销的实时编辑。仍限 4/4 拍。
- [Splice Beatmaker](https://splice.com/sounds/beatmaker) 提供采样选择、快捷键和 MIDI 下载。当前实现有四套鼓组、WAV、六条对齐的分轨和 MIDI，音色数量仍少于大型采样库。
- [OneMotion](https://www.onemotion.com/drum-machine/) 提供示例和多段编排。本版保持单小节，优先保证手机编辑、收听、留言和改编回传简单易用。

## 验证记录

- `npm run typecheck` 和 `npm run build` 通过。构建后运行的脚本生成了静态资源和 CSP 清单。部署包通过 `.assetsignore` 排除 Next 开发目录，实测访问该目录下的开发清单返回 404。
- Chromium 和 WebKit 分别通过 12 项 Playwright 测试。覆盖拖画、键盘、音色、移动端触控、分享卡二维码解码、独立浏览器打开、原版保护、重载、禁用存储、静音草稿、临时独奏以及导出。下载的六轨 WAV 与混音等长，逐采样求和误差不超过 3 个 16 位量化单位。MIDI 校验文件头及轨道长度。
- 两个浏览器的工作室和分享弹窗通过 axe 的 WCAG 2.0、2.1 A/AA 自动化规则。另在 Chromium 扫描调音台、节奏库、帮助、收藏、导出、封面、收件和原版对比界面，未发现违规。自动测试不能代替完整无障碍审计。
- 320 到 1440 像素的 15 种窗口宽度下，页面和主要控制区没有横向溢出。检查了桌面、手机、收件和分享画面。移动端使用浏览器模拟，未做实体手机或实际社交平台投递测试。
- 关闭 JavaScript 后核对 9 个可索引页面的 canonical、页面标题、描述、站点地图与结构化数据，以及六种曲风预设和分享图。联系、隐私、条款为 noindex。核对 robots.txt、llms.txt 和 llms-full.txt。未测量搜索收录、生成式搜索引用、留存或分享率。
- 本地 Worker 验证了斜杠跳转 308、联系表单 201、匿名计数 204。作品与留言存放在 URL 片段内，取得完整链接的人均能读取。旧链接不会受后续编辑影响。统计以单页每种动作一次计数，不能据此识别独立用户或证明次日留存。

## 复测

开发环境用 `npm test`。生产构建可用以下命令启动隔离环境，再用另一个终端执行 `BASE_URL=http://127.0.0.1:3179 npm test`。

```sh
npm run build
npx wrangler d1 migrations apply DB --local --persist-to .cache/local-worker --env production
npx wrangler dev --local --port 3179 --ip 127.0.0.1 --local-upstream 127.0.0.1:3179 --host 127.0.0.1 --persist-to .cache/local-worker --env production
```

## 正式部署

2026-12-12 05:09 UTC，Cloudflare Workers 已将 [freebeatstudio.com](https://freebeatstudio.com/) 的全部流量切至版本 `cb60b7ed-9390-4d6b-bb50-988439484519`。原版本为 `b3429624-c018-49b8-af46-bf91cd40b455`。本次直接通过 Wrangler 发布，随后将已部署的源码同步至 GitHub。

- 远程 D1 已应用 `0002_daily_actions.sql`。保留原联系表并确认两张表的列名、主键与代码一致。
- 主域名返回 200，www 返回 308，路径及查询参数保留。首页 HTML、9 个 URL 的 sitemap.xml 和 llms-full.txt 与发布包逐字节一致。开发清单地址返回 404。
- Chrome 在正式域名载入 96 个鼓垫，打开新生成的分享链接可读到留言并启动播放。首次无脚本测试出现网络超时，两项通过本机代理重新执行后均通过。

## 2026-12-12 优化复测

08:25 UTC 上线版本 `057089c4-d2d0-4b08-b716-91cdc3bba842`。Cloudflare 已将全部流量切至该版本。正式站首页、站点地图和 llms-full.txt 与本地发布文件一致。

- 生产构建通过 Chromium 与 WebKit 共 50 项测试。正式域名另外通过 4 项发现性和节奏校验。两套浏览器都验证了清空、刷新、恢复、分享留言、换封面保持曲风、改编以及 WAV 下载。
- 清空操作会在 My beats 备份当前作品，同一快照复用原副本。浏览器拒绝写入时先询问用户。作品仍然只保存在当前浏览器，清除网站数据会丢失本地副本。
- 5 个原始分享卡样本在正式站重新下载后均通过完整 PNG 解码。此前生成的链接仍可改编。未做实体手机扫码或第三方社交平台压缩测试。
- 390 × 844 的 Chromium 首次访问，未滚动时记录的子资源编码体积从 1,103,614 字节降至约 358,000 字节，不计 HTML。屏幕像素比、窗口高度和封面可见性都会影响传输量。更新封面原图后用 `node scripts/prepare-covers.mjs` 重建缩略图和不同分辨率的主图。
- 新统计按 UTC 自然日和浏览器本地标记去重。首次访问和首次编辑以启用新统计后观察到的时间为起点。用次日的 `next_day_visit` 除以前一天的 `first_visit` 估算次日活跃率。用次日的 `next_day_edit` 除以前一天的 `first_edit` 估算次日再编辑率。`draft_loaded` 只表示打开草稿。旧版的 `return`、`reply` 已停止上报。
- `share_action` 合并成功复制链接、系统分享和下载卡片。`open` 表示打开有效链接，`reply_open` 表示打开一份改编，`remix` 与 `remix_edit` 区分进入改编和实际修改。服务端只保存日期、动作名和总量，无法判断打开者身份或追踪一位用户的完整路径。禁用存储、清除本地数据或跨设备访问会影响去重。统计请求遵守 Do Not Track。
