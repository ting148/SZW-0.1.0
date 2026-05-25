# Tasks

- [x] Task 1: 项目脚手架搭建
  - [x] 初始化 Electron + React + TypeScript 项目（使用 electron-vite 或手动搭建）
  - [x] 配置主进程与渲染进程的构建流水线
  - [x] 安装核心依赖：electron、react、react-dom、typescript、ffmpeg-static
  - [x] 创建基础文件结构：main/（主进程）、renderer/（渲染进程）、python/（Python 后端脚本）、resources/（静态资源）
  - [x] 配置 preload.ts 暴露安全的 IPC 接口
  - [x] 验证项目可正常启动（显示空窗口）

- [x] Task 2: Python 转写后端脚本
  - [x] 创建 python/transcribe.py，实现命令行接口（接收音频文件路径、模型路径、输出路径）
  - [x] 集成 faster-whisper，加载 medium 模型，对音频执行语音识别
  - [x] 实现说话人分割（speaker diarization），以 说话人1, 说话人2 等标识
  - [x] 实现智能分段与标点添加
  - [x] 输出结构化 JSON：包含段落数组，每段含 speaker_id, text, start_time, end_time
  - [x] 支持进度回调（通过 stdout 行输出进度百分比，主进程读取解析）
  - [x] 创建 python/requirements.txt（faster-whisper 等依赖）

- [x] Task 3: 数据目录管理系统
  - [x] 在主进程中实现 DataDirManager 模块
  - [x] 实现首次启动检测（检查 config.json 中是否已有 dataDir）
  - [x] 实现磁盘扫描与智能推荐逻辑（检测非系统盘、计算剩余空间）
  - [x] 实现设置窗口 UI（React 组件），显示当前数据目录、提供浏览和更改按钮
  - [x] 实现写入权限检测（尝试创建临时文件验证）
  - [x] 实现数据迁移逻辑（递归复制目录）与回滚机制
  - [x] 通过 IPC 暴露 dataDir 相关接口给渲染进程
  - [x] 创建 config.json 持久化数据目录路径

- [x] Task 4: 文件导入模块
  - [x] 主进程：实现文件选择对话框（dialog.showOpenDialog），支持多选与视频/音频格式过滤
  - [x] 渲染进程：左侧文件列表组件，展示已导入文件（文件名、时长、状态）
  - [x] 实现拖拽导入（监听 drop 事件，解析文件路径和文件夹内文件，过滤媒体格式）
  - [x] 实现链接导入对话框：输入框 + 确认按钮
  - [x] 主进程：集成 yt-dlp，子进程调用下载音频流，通过 stdout 解析下载进度
  - [x] 下载完成后将音频文件存入数据目录的 downloads 子目录
  - [x] 通过 IPC 暴露导入相关接口

- [x] Task 5: 核心转写流水线
  - [x] 主进程：实现 TranscriptionPipeline 模块
  - [x] 实现字幕检测（调用 ffprobe 检查文件是否包含 subtitle 流）
  - [x] 实现字幕提取（若有内嵌字幕，用 ffmpeg 提取到 txt）
  - [x] 实现音频提取（若无字幕，用 ffmpeg 将媒体文件转为 wav）
  - [x] 实现子进程管理：启动 python/transcribe.py，非阻塞读取 stdout 获取进度
  - [x] 实现转写结果 JSON 解析与存储（存入 dataDir/transcripts/ 目录）
  - [x] 通过 IPC 向渲染进程推送处理状态和进度

- [x] Task 6: 文稿展示与导出
  - [x] 渲染进程：右侧文稿展示区组件，按说话人分段显示
  - [x] 实现说话人颜色分配逻辑（预设调色板，不同说话人不同颜色）
  - [x] 实现时间戳格式化显示（HH:MM:SS）
  - [x] 实现 TXT 导出：dialog.showSaveDialog + 按格式写入纯文本文件
  - [x] 导出格式示例：
    ```
    [00:00:05 - 00:00:12] 说话人1：
    大家好，欢迎收看今天的节目。
    
    [00:00:13 - 00:00:20] 说话人2：
    今天我们要讨论的话题是人工智能在医疗领域的应用。
    ```

- [x] Task 7: GUI 集成与完善
  - [x] 实现菜单栏（文件、编辑、设置、帮助）及其操作绑定
  - [x] 实现工具栏（打开文件、链接导入、导出 TXT、设置按钮）
  - [x] 实现状态栏（显示当前状态文字和进度条）
  - [x] 实现右键上下文菜单（文件列表项：删除、重新转写）
  - [x] 实现设置窗口入口与弹窗
  - [x] 实现首次启动数据目录引导弹窗
  - [x] 整体布局：左侧文件列表面板 + 右侧文稿面板 + 底部状态栏

# Task Dependencies
- Task 2 依赖 Task 1（需要项目结构确定 Python 脚本路径）
- Task 3、Task 4 依赖 Task 1（需要 IPC 框架）
- Task 5 依赖 Task 2、Task 3、Task 4（需要 Python 后端、数据目录、文件导入）
- Task 6 依赖 Task 5（需要转写结果）
- Task 7 贯穿全程，可在 Task 3-6 过程中逐步完善
- Task 3、Task 4 可并行开发