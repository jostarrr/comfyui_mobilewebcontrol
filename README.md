# ComfyUI Mobile Hub (iPhone 远程控制中心)

专为 iPhone 竖屏打造的本地 ComfyUI 工作流控制与 Windows 全盘文件管理 PWA 应用。

## 核心功能

1. **工作台（Run）**
   - 自动扫描 `config.json` 中配置的本机 ComfyUI 工作流目录，**同时原生支持 UI 节点图 JSON 与 API JSON 自动转换**。
   - 常用参数自动置顶（提示词、随机种子、画幅尺寸、步数/CFG、开关、图片/视频输入等），支持切换「全部节点」精细调节、保存手机端预设、批量生成（1~8 批）。
   - 图片/视频输入节点支持 **从 iPhone 相册上传** 或 **直接从电脑 C/D/E 盘选图**（自动拷贝至 ComfyUI `input` 目录并填入节点）。
   - WebSocket 实时推送执行节点、步数进度条、潜空间预览图，支持随时中断任务。

2. **出图画廊（Gallery）**
   - 查看本机输出目录（`config.json` 中配置的 `comfyOutputDir` 与 `extraOutputDirs`）和 ComfyUI 实时历史记录，支持高清 WebP 秒开预览、按需查看/下载无损原图、一键发往 `input` 目录做图生图或视频后处理。

3. **电脑本地文件（Files — 全盘访问）**
   - 浏览电脑 `C:\`、`D:\`、`E:\` 任意目录与常用快捷书签。
   - 支持从 iPhone 多选照片/视频/文件带进度条直传到电脑任意目录（支持大文件流式上传，中文文件名不乱码）。
   - 支持图片/视频（含拖动播放）/音频预览、文本/JSON/代码在线查看与编辑保存、新建文件夹、重命名、删除（内置系统盘根目录保护）。
   - 联动 ComfyUI：任意磁盘的图片/视频可一键「发送到 ComfyUI Input」；任意 `.json` 工作流可一键「在工作流面板打开运行」。

4. **系统控制（Control）**
   - 实时查看 GPU 显存、系统内存与任务队列；支持一键远程启动本机 `Comfy Desktop.exe`、释放显存 VRAM、中断当前任务、清空队列、修改登录密码。

## 启动方式

- **直接运行**：双击 `启动手机控制中心.bat`
- **后台无窗口运行**：双击 `后台静默启动.vbs`（可放进 `shell:startup` 实现开机自启）
- **首次局域网访问**：右键以管理员身份运行 `放行防火墙端口8788(右键管理员运行).bat`

## 随时随地远程控制（出门 5G / 外网）

推荐使用 **Tailscale**（免费个人版、点对点加密、无需公网 IP、不暴露到公网）：

1. **电脑端安装 Tailscale**：
   打开 PowerShell 运行：
   ```powershell
   winget install Tailscale.Tailscale
   ```
   安装后登录你的账号（支持 Google / Apple / GitHub / Microsoft 登录）。
2. **iPhone 端安装 Tailscale**：
   在 App Store 搜索安装 **Tailscale**，用同一个账号登录并开启连接。
3. **手机访问**：
   在电脑 Tailscale 图标或本应用「控制 -> 访问地址」里查看电脑的 `100.x.x.x` 地址，iPhone Safari 打开：
   `http://<电脑Tailscale IP>:8788`
4. **添加到 iPhone 主屏幕像 App 一样使用**：
   在 Safari 中打开后，点击底部「分享按钮」→「添加到主屏幕」，以后直接从桌面图标全屏启动！
