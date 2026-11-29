<div align="center">

<img src="design/icon-rounded.svg" width="96" alt="Marq のアイコン">

# Marq

**Markdown を、美しく。**

Mac と Windows で使える、静かで集中できる Markdown エディタ。<br>
書きながら仕上がりが見えます。分割プレビューも、余計なものもありません。

[English](README.md) · [简体中文](README.zh-CN.md) · **日本語** · [한국어](README.ko.md)

[**ブラウザで試す**](https://marq.lol) · [**Mac 版をダウンロード**](https://github.com/aerialcombat/marq/releases/latest) · [**Windows 版をダウンロード**](https://github.com/aerialcombat/marq/releases/latest)

<img src="docs/media/typing.gif" width="820" alt="Marq で Markdown を入力すると、見出し・太字・斜体・チェックリスト・引用が入力したそばから整形される様子">

</div>

## なぜ Marq？

多くの Markdown エディタでは、テキスト画面とプレビュー画面を行き来する必要があります。Marq は 1 枚のページだけ。Markdown を入力すると、すぐに整った文書として表示されます。

さらに Marq は、**あなたのファイルを勝手に書き換えません**。保存のたびにファイル全体を「整形」してしまうエディタは少なくありません（`*` を `-` に置き換えたり、改行位置や空行を変えたり）。Marq が変更するのは、実際に編集した行だけ。それ以外はそのまま保存されるので、Git、Obsidian、GitHub など、どこでノートを管理していてもきれいなままです。

## できること

- ✍️ **書いたそばから仕上がりが見える。** 見出し、**太字**、*斜体*、リスト、引用が、入力した瞬間に整形されます。
- 👀 **必要なときは Markdown をそのまま確認。** 書式の中をクリックすると `**記号**` が表示されます。<kbd>⌘</kbd> <kbd>/</kbd>（Windows では <kbd>Ctrl</kbd> <kbd>/</kbd>）でプレーンテキスト表示に切り替えられます。
- ✅ **チェックリスト、表、コールアウト。** タスクにチェックを入れたり、表を作ったり、ヒント・注意・警告のボックスを追加できます。
- ➗ **数式、コード、図。** 数式やシンタックスハイライト付きのコード、書きながら描画される Mermaid 図に対応。
- 🖼️ **画像もかんたん。** 貼り付けやドラッグで画像を追加すると、文書の隣の `assets` フォルダに保存されます。
- 🌗 **ライトとダーク。** システムの設定に合わせるか、好きなテーマを選べます。
- 📄 **ファイルはずっとプレーンテキスト。** アカウントもクラウドも不要で、囲い込みもありません。Marq が開くのは普通の `.md` ファイルなので、ほかのアプリでも開けます。

## スクリーンショット

<p align="center"><img src="docs/media/mac-app.png" width="560" alt="Mac 版 Marq アプリ（ダークテーマ）でウェルカム文書を表示している様子"><br><sub>Mac アプリ</sub></p>

<table>
  <tr>
    <td width="50%"><img src="docs/media/editor-light.png" alt="ライトテーマの Marq。見出し、ヒントボックス、チェックリスト、表を含む文書"></td>
    <td width="50%"><img src="docs/media/editor-dark.png" alt="同じ文書のダークテーマ"></td>
  </tr>
  <tr>
    <td align="center">ライト</td>
    <td align="center">ダーク</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/editor-lower-light.png" alt="Marq で表示された数式、ハイライトされたコード、Mermaid 図"></td>
    <td width="50%"><img src="docs/media/source-light.png" alt="文書の元になっている Markdown を表示するソースモード"></td>
  </tr>
  <tr>
    <td align="center">数式・コード・図</td>
    <td align="center">プレーンテキスト表示（<kbd>⌘</kbd> <kbd>/</kbd>）</td>
  </tr>
</table>

<div align="center">
<img src="docs/media/source-and-theme.gif" width="820" alt="太字をクリックすると記号が表示され、⌘/ でプレーンテキストと切り替え、テーマをダークに変更する様子">
<br>
<sub>書式をクリックして記号を表示し、プレーンテキスト表示に切り替えてから、テーマを変更します。<a href="docs/media/tour.mp4">動画（MP4）で見る</a>。</sub>
</div>

## オンラインで試す

[**marq.lol**](https://marq.lol) を開けば、インストールなしでブラウザから Marq を使えます。`.md` ファイルをドロップするか、Markdown を貼り付けるか、GitHub 上のファイルへのリンクを貼り付けてください。ファイルはお使いのコンピュータの中だけで扱われ、アップロードされることはありません。Chrome と Edge では開いたファイルに直接保存され、その他のブラウザではコピーがダウンロードされます。

## ダウンロード

最新版は [**Releases ページ**](https://github.com/aerialcombat/marq/releases/latest) から入手できます。

| | ファイル | 補足 |
|---|---|---|
| **Mac**（Apple シリコン：M1 以降） | `Marq_…_aarch64.dmg` | `.dmg` を開き、Marq を「アプリケーション」フォルダにドラッグします。 |
| **Windows 10 / 11** | `Marq_…_x64-setup.exe` | インストーラを実行します。管理者権限は不要です。 |

> [!NOTE]
> Marq はまだ初期リリースで、Apple や Microsoft による署名がありません。そのため、初回起動時に警告が表示されます。
>
> - **Mac：** 「Marq を開けません」と表示された場合は、**システム設定 → プライバシーとセキュリティ** を開き、下にスクロールして **このまま開く** をクリックしてください。
> - **Windows：** SmartScreen が表示された場合は、**詳細情報 → 実行** をクリックしてください。

インストール後は、Finder やエクスプローラーから `.md` ファイルを直接 Marq で開けます。

## キーボードショートカット

| 操作 | Mac | Windows |
|---|---|---|
| 太字 / 斜体 | <kbd>⌘</kbd> <kbd>B</kbd> / <kbd>⌘</kbd> <kbd>I</kbd> | <kbd>Ctrl</kbd> <kbd>B</kbd> / <kbd>Ctrl</kbd> <kbd>I</kbd> |
| ブロックを挿入（見出し・表・コールアウトなど） | 空の行で <kbd>/</kbd> を入力 | 空の行で <kbd>/</kbd> を入力 |
| プレーンテキスト表示 | <kbd>⌘</kbd> <kbd>/</kbd> | <kbd>Ctrl</kbd> <kbd>/</kbd> |
| 開く | <kbd>⌘</kbd> <kbd>O</kbd> | <kbd>Ctrl</kbd> <kbd>O</kbd> |
| 保存 / 名前を付けて保存 | <kbd>⌘</kbd> <kbd>S</kbd> / <kbd>⇧</kbd> <kbd>⌘</kbd> <kbd>S</kbd> | <kbd>Ctrl</kbd> <kbd>S</kbd> / <kbd>Shift</kbd> <kbd>Ctrl</kbd> <kbd>S</kbd> |

## 開発者向け

Marq は [Tauri](https://tauri.app) と [Milkdown](https://milkdown.dev) で作られています。静的サイトとして動くブラウザ版もあります。ビルド手順、テスト、アーキテクチャについては [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)（英語）をご覧ください。

不具合の報告やアイデアは [Issue](https://github.com/aerialcombat/marq/issues) からどうぞ。
