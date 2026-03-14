# SillyTavern-Auto-Continue

自动续写扩展 —— 自动向 LLM 连续发送固定消息以推进故事/对话。

## 功能

- 设置要自动发送的消息内容（默认"继续"）
- 设置发送次数
- 设置每轮 AI 回复后的等待间隔（毫秒）
- 开始/停止控制 + 进度条显示
- 每次发送自动等待 AI 回复完成后再进行下一轮

## 安装

### 方式一：SillyTavern 内安装（推荐）

1. 打开 SillyTavern
2. 点击顶部导航栏的 **扩展** 图标（🧊）
3. 点击 **安装扩展**
4. 输入本仓库 URL：`https://github.com/He2emei/SillyTavern-Auto-Continue`
5. 点击安装

### 方式二：手动安装

将本仓库克隆到 SillyTavern 的第三方扩展目录：

```bash
cd SillyTavern/data/<你的用户目录>/extensions/third-party/
git clone https://github.com/He2emei/SillyTavern-Auto-Continue auto-continue
```

重启 SillyTavern 或刷新页面。

## 使用

1. 打开 **扩展** 面板（🧊）
2. 找到 **Auto Continue** 区域
3. 设置消息内容、发送次数和间隔
4. 点击 **▶ 开始** 启动自动发送
5. 点击 **■ 停止** 随时中断

## 要求

- SillyTavern 1.12.0+

## 许可

MIT
