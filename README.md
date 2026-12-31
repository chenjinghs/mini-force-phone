# M-03G 迷你特工队秘密通讯器 (Mini-Force Comm)

一款专为 5 岁半小男孩打造的《最强战士之迷你特工队》（M-03G 核心小队）手机模拟来电互动 PWA 应用。

## 核心亮点

- **M-03G 核心 4 人组**：弗特（蓝/热血队长）、赛米（红/冷静酷炫）、露西（粉/温柔暖心）、麦克斯（黄/搞笑大力），内置机甲风矢量头像，并支持家长从手机相册一键上传动画官图替换（仅保存在本机）。
- **防穿帮完整闭环**：家长设置角色 + 快捷任务（起床/刷牙/吃饭/收拾玩具/睡觉/表扬）或**自定义一句话任务** + 延迟来电（立即 / 5s / 10s / 15s / 30s）；延迟期进入低调特工待机屏，挂断后自动停留在「任务充能待机屏」，需长按右上角盾牌 1 秒并通过算术验证才能回到家长控制台。
- **0 延迟接听体验**：在延迟倒计时和响铃期间自动预生成开场语音，孩子点击「接听」瞬间队员立刻开口！
- **免按自动通话（兼容国内 Android 手机）**：浏览器端直接采集 16kHz 单声道 WAV + 静音自动检测（VAD），不依赖国内无法访问的 Google 浏览器语音识别，同时提供大按钮「我说完了 · 发送」抗环境噪音。
- **智能收尾**：达到设定轮数或孩子答应执行任务后，队员帅气告别并自动挂断，不耽误早上出门。

## 本地开发运行

```bash
npm install
# 可选：复制 .env.example 为 .env.local 并填入你的智谱开放平台通用 API Key
npm run dev
```

浏览器打开 `http://localhost:5173` 即可体验（不填 Key 也可先用「免 Key 体验模式」跑通全流程）。

## API Key 配置说明（推荐智谱开放平台一站式）

1. 登录 [智谱开放平台 (open.bigmodel.cn)](https://open.bigmodel.cn)，创建一个**标准通用 API Key**（注意：GLM/Kimi Coding Plan 额度仅限编程文本，不包含语音识别与语音合成）。
2. 一个智谱通用 Key 即可搞定全部三个环节：
   - 对话大脑：`glm-4-flash`（极快、免费或极低价）
   - 语音识别：`glm-asr-2512`
   - 角色配音：`glm-tts`（默认分配 `jam` / `luodo` / `tongtong` / `douji` 区分 4 位队员，也支持在设置页填写你复刻的动画音色 ID）
3. 也可在设置页一键切换为 **硅基流动 SiliconFlow** 或任意 **OpenAI 兼容接口**。

## 免费部署到 Cloudflare Pages（推荐，手机 HTTPS 直连可用麦克风）

> 注意：Android 手机浏览器出于安全限制，只有在 `HTTPS` 网址下才允许调用麦克风，因此强烈建议部署到 Cloudflare Pages 后用手机访问并「添加到主屏幕」。

1. 将本项目推送到你的 GitHub 仓库（或本地运行 `npm run build` 后通过 Wrangler 部署）。
2. 在 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → 连接该仓库：
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. 在 Cloudflare Pages 项目的 **Settings → Environment Variables** 中添加环境变量：
   - `ZHIPU_API_KEY` = 你的智谱标准通用 API Key（建议勾选 Encrypt 加密，密钥不会暴露给前端！）
4. 重新部署一次，用 Android 手机 Chrome 打开分配的 `https://xxx.pages.dev` 网址，点击右上角菜单 **「添加到主屏幕」**，即可像原生 App 一样全屏给孩子使用！
