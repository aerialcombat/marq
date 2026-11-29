<div align="center">

<img src="design/icon-rounded.svg" width="96" alt="Marq 图标">

# Marq

**让 Markdown 优雅呈现。**

一款安静、专注的 Markdown 编辑器，支持 Mac 和 Windows。<br>
边写边看排版效果，没有分栏预览，也没有多余的干扰。

[English](README.md) · **简体中文** · [日本語](README.ja.md) · [한국어](README.ko.md)

[**在浏览器中试用**](https://marq.lol) · [**下载 Mac 版**](https://github.com/aerialcombat/marq/releases/latest) · [**下载 Windows 版**](https://github.com/aerialcombat/marq/releases/latest)

<img src="docs/media/typing.gif" width="820" alt="在 Marq 中输入 Markdown：标题、粗体、斜体、待办清单和引用在输入时即刻排版">

</div>

## 为什么选择 Marq？

大多数 Markdown 编辑器要你在“纯文本窗格”和“预览窗格”之间来回切换。Marq 只有一个页面：你输入 Markdown，它立刻就像一份排好版的文档。

而且 Marq **绝不会偷偷改写你的文件**。很多编辑器在保存时会“整理”整个文件：把 `*` 换成 `-`、重新折行、调整空行。Marq 只改动你真正编辑过的那几行，其余内容原样保存。无论你的笔记放在 Git、Obsidian、GitHub 还是别处，都能保持干净。

## 你可以用它做什么

- ✍️ **所见即所得。** 标题、**粗体**、*斜体*、列表和引用，输入的同时就变成排版好的样子。
- 👀 **需要时随时查看 Markdown 原文。** 点进任意格式即可看到它的 `**标记**`，或按 <kbd>⌘</kbd> <kbd>/</kbd>（Windows 上为 <kbd>Ctrl</kbd> <kbd>/</kbd>）查看纯文本。
- ✅ **待办清单、表格和提示框。** 勾选任务、制作表格，添加“提示”“注意”“警告”等提示框。
- ➗ **公式、代码和图表。** 数学公式、代码高亮，以及边写边绘制的 Mermaid 图表。
- 🖼️ **图片轻松插入。** 直接粘贴或拖入图片，Marq 会把它保存到文档旁的 `assets` 文件夹中。
- 🌗 **浅色与深色主题。** 自动跟随系统，也可以手动选择。
- 📄 **文件始终是纯文本。** 无需账号，不上云，不锁定。Marq 打开的就是普通 `.md` 文件，任何其他应用也都能打开。

## 看看效果

<p align="center"><img src="docs/media/mac-app.png" width="560" alt="Mac 上的 Marq 应用（深色主题），显示欢迎文档"><br><sub>Mac 应用</sub></p>

<table>
  <tr>
    <td width="50%"><img src="docs/media/editor-light.png" alt="浅色主题下的 Marq 文档，包含标题、提示框、待办清单和表格"></td>
    <td width="50%"><img src="docs/media/editor-dark.png" alt="同一文档的深色主题"></td>
  </tr>
  <tr>
    <td align="center">浅色主题</td>
    <td align="center">深色主题</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/editor-lower-light.png" alt="Marq 中渲染的数学公式、高亮代码块和 Mermaid 图表"></td>
    <td width="50%"><img src="docs/media/source-light.png" alt="源码模式下显示文档背后的 Markdown 纯文本"></td>
  </tr>
  <tr>
    <td align="center">公式、代码与图表</td>
    <td align="center">纯文本视图（<kbd>⌘</kbd> <kbd>/</kbd>）</td>
  </tr>
</table>

<div align="center">
<img src="docs/media/source-and-theme.gif" width="820" alt="点进粗体文字可看到标记，按 ⌘/ 切换到纯文本再切回来，然后切换到深色主题">
<br>
<sub>点进格式查看标记，切换纯文本视图，再切换主题。<a href="docs/media/tour.mp4">观看完整视频（MP4）</a>。</sub>
</div>

## 在线试用

打开 [**marq.lol**](https://marq.lol)，无需安装即可在浏览器中使用 Marq。拖入 `.md` 文件、粘贴 Markdown，或粘贴 GitHub 上的文件链接都可以。你的文件只留在你自己的电脑上，不会被上传。在 Chrome 和 Edge 中保存会直接写回原文件，其他浏览器会下载一份副本。

## 下载

前往 [**Releases 页面**](https://github.com/aerialcombat/marq/releases/latest) 获取最新版本。

| | 文件 | 说明 |
|---|---|---|
| **Mac**（Apple 芯片：M1 及更新机型） | `Marq_…_aarch64.dmg` | 打开 `.dmg`，把 Marq 拖进“应用程序”文件夹。 |
| **Windows 10 / 11** | `Marq_…_x64-setup.exe` | 运行安装程序，无需管理员权限。 |

> [!NOTE]
> Marq 目前是早期版本，安装包尚未经过 Apple 或 Microsoft 签名，因此第一次打开时会看到安全提示。
>
> - **Mac：** 如果 macOS 提示无法打开 Marq，请前往 **系统设置 → 隐私与安全性**，向下滚动并点击 **仍要打开**。
> - **Windows：** 如果出现 SmartScreen 提示，请点击 **更多信息 → 仍要运行**。

安装完成后，可以直接在“访达”或“文件资源管理器”中用 Marq 打开 `.md` 文件。

## 键盘快捷键

| 操作 | Mac | Windows |
|---|---|---|
| 粗体 / 斜体 | <kbd>⌘</kbd> <kbd>B</kbd> / <kbd>⌘</kbd> <kbd>I</kbd> | <kbd>Ctrl</kbd> <kbd>B</kbd> / <kbd>Ctrl</kbd> <kbd>I</kbd> |
| 插入块（标题、表格、提示框等） | 在空行输入 <kbd>/</kbd> | 在空行输入 <kbd>/</kbd> |
| 显示纯文本 | <kbd>⌘</kbd> <kbd>/</kbd> | <kbd>Ctrl</kbd> <kbd>/</kbd> |
| 打开 | <kbd>⌘</kbd> <kbd>O</kbd> | <kbd>Ctrl</kbd> <kbd>O</kbd> |
| 保存 / 另存为 | <kbd>⌘</kbd> <kbd>S</kbd> / <kbd>⇧</kbd> <kbd>⌘</kbd> <kbd>S</kbd> | <kbd>Ctrl</kbd> <kbd>S</kbd> / <kbd>Shift</kbd> <kbd>Ctrl</kbd> <kbd>S</kbd> |

## 开发者信息

Marq 基于 [Tauri](https://tauri.app) 和 [Milkdown](https://milkdown.dev) 构建，另有一个可作为静态网站运行的浏览器版本。构建步骤、测试和架构说明见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)（英文）。

发现问题或有新想法？欢迎 [提交 issue](https://github.com/aerialcombat/marq/issues)。
