<div align="center">

<img src="design/icon-rounded.svg" width="96" alt="Marq 아이콘">

# Marq

**Markdown을 아름답게.**

Mac과 Windows에서 쓰는 차분하고 군더더기 없는 Markdown 편집기.<br>
쓰는 동시에 서식이 적용된 모습을 봅니다. 분할 미리보기도, 복잡한 화면도 없습니다.

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · **한국어**

[**브라우저에서 써 보기**](https://marq.lol) · [**Mac용 다운로드**](https://github.com/aerialcombat/marq/releases/latest) · [**Windows용 다운로드**](https://github.com/aerialcombat/marq/releases/latest)

<img src="docs/media/typing.gif" width="820" alt="Marq에서 Markdown을 입력하면 제목, 굵게, 기울임, 체크리스트, 인용문이 입력하는 즉시 서식으로 바뀌는 모습">

</div>

## 왜 Marq인가요?

대부분의 Markdown 편집기는 원문 창과 미리보기 창을 오가게 만듭니다. Marq는 한 페이지뿐입니다. Markdown을 입력하면 바로 완성된 문서처럼 보입니다.

그리고 Marq는 **파일을 몰래 고쳐 쓰지 않습니다**. 많은 편집기가 저장할 때 파일 전체를 “정리”합니다. `*`를 `-`로 바꾸고, 줄바꿈 위치를 바꾸고, 빈 줄을 손봅니다. Marq는 실제로 편집한 줄만 바꾸고 나머지는 그대로 저장합니다. 그래서 Git, Obsidian, GitHub 등 어디에 노트를 두든 깔끔하게 유지됩니다.

## 이런 걸 할 수 있어요

- ✍️ **쓰는 대로 바로 보입니다.** 제목, **굵게**, *기울임*, 목록, 인용문이 입력하는 순간 서식으로 바뀝니다.
- 👀 **필요할 때는 Markdown 원문을 확인하세요.** 서식 안을 클릭하면 `**기호**`가 보이고, <kbd>⌘</kbd> <kbd>/</kbd>(Windows에서는 <kbd>Ctrl</kbd> <kbd>/</kbd>)를 누르면 일반 텍스트로 전환됩니다.
- ✅ **체크리스트, 표, 콜아웃.** 할 일을 체크하고, 표를 만들고, 팁·참고·경고 상자를 넣을 수 있습니다.
- ➗ **수식, 코드, 다이어그램.** 수식, 구문 강조된 코드, 쓰는 대로 그려지는 Mermaid 다이어그램을 지원합니다.
- 🖼️ **이미지도 간편하게.** 이미지를 붙여 넣거나 끌어다 놓으면 문서 옆 `assets` 폴더에 저장됩니다.
- 🌗 **라이트와 다크.** 시스템 테마를 따르거나 원하는 테마를 고를 수 있습니다.
- 📄 **파일은 언제나 일반 텍스트.** 계정도, 클라우드도, 종속도 없습니다. Marq가 여는 건 평범한 `.md` 파일이라 다른 앱에서도 그대로 열 수 있습니다.

## 둘러보기

<p align="center"><img src="docs/media/mac-app.png" width="560" alt="Mac에서 다크 테마로 환영 문서를 보여 주는 Marq 앱"><br><sub>Mac 앱</sub></p>

<table>
  <tr>
    <td width="50%"><img src="docs/media/editor-light.png" alt="제목, 팁 상자, 체크리스트, 표가 있는 Marq 라이트 테마 문서"></td>
    <td width="50%"><img src="docs/media/editor-dark.png" alt="같은 문서의 다크 테마"></td>
  </tr>
  <tr>
    <td align="center">라이트</td>
    <td align="center">다크</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/editor-lower-light.png" alt="Marq에서 표시된 수식, 구문 강조 코드, Mermaid 다이어그램"></td>
    <td width="50%"><img src="docs/media/source-light.png" alt="문서의 Markdown 원문을 보여 주는 소스 모드"></td>
  </tr>
  <tr>
    <td align="center">수식, 코드, 다이어그램</td>
    <td align="center">일반 텍스트 보기(<kbd>⌘</kbd> <kbd>/</kbd>)</td>
  </tr>
</table>

<div align="center">
<img src="docs/media/source-and-theme.gif" width="820" alt="굵은 글씨를 클릭하면 기호가 보이고, ⌘/로 일반 텍스트와 전환한 뒤 테마를 다크로 바꾸는 모습">
<br>
<sub>서식을 클릭해 기호를 보고, 일반 텍스트 보기로 전환했다가 돌아온 뒤 테마를 바꿉니다. <a href="docs/media/tour.mp4">전체 영상 보기(MP4)</a>.</sub>
</div>

## 온라인에서 써 보기

[**marq.lol**](https://marq.lol)을 열면 설치 없이 브라우저에서 Marq를 쓸 수 있습니다. `.md` 파일을 끌어다 놓거나, Markdown을 붙여 넣거나, GitHub에 있는 파일 링크를 붙여 넣으세요. 파일은 내 컴퓨터에만 머물고 업로드되지 않습니다. Chrome과 Edge에서는 연 파일에 바로 저장되고, 다른 브라우저에서는 사본이 다운로드됩니다.

## 다운로드

최신 버전은 [**Releases 페이지**](https://github.com/aerialcombat/marq/releases/latest)에서 받을 수 있습니다.

| | 파일 | 안내 |
|---|---|---|
| **Mac**(Apple 실리콘: M1 이상) | `Marq_…_aarch64.dmg` | `.dmg`를 열고 Marq를 응용 프로그램 폴더로 끌어다 놓으세요. |
| **Windows 10 / 11** | `Marq_…_x64-setup.exe` | 설치 프로그램을 실행하세요. 관리자 권한은 필요 없습니다. |

> [!NOTE]
> Marq는 아직 초기 버전이라 설치 파일에 Apple이나 Microsoft의 서명이 없습니다. 그래서 처음 열 때 경고가 표시됩니다.
>
> - **Mac:** Marq를 열 수 없다는 메시지가 나오면 **시스템 설정 → 개인정보 보호 및 보안**으로 가서 아래로 스크롤한 뒤 **그래도 열기**를 클릭하세요.
> - **Windows:** SmartScreen이 나타나면 **추가 정보 → 실행**을 클릭하세요.

설치한 뒤에는 Finder나 파일 탐색기에서 `.md` 파일을 바로 Marq로 열 수 있습니다.

## 키보드 단축키

| 동작 | Mac | Windows |
|---|---|---|
| 굵게 / 기울임 | <kbd>⌘</kbd> <kbd>B</kbd> / <kbd>⌘</kbd> <kbd>I</kbd> | <kbd>Ctrl</kbd> <kbd>B</kbd> / <kbd>Ctrl</kbd> <kbd>I</kbd> |
| 블록 넣기(제목, 표, 콜아웃 등) | 빈 줄에서 <kbd>/</kbd> 입력 | 빈 줄에서 <kbd>/</kbd> 입력 |
| 일반 텍스트 보기 | <kbd>⌘</kbd> <kbd>/</kbd> | <kbd>Ctrl</kbd> <kbd>/</kbd> |
| 열기 | <kbd>⌘</kbd> <kbd>O</kbd> | <kbd>Ctrl</kbd> <kbd>O</kbd> |
| 저장 / 다른 이름으로 저장 | <kbd>⌘</kbd> <kbd>S</kbd> / <kbd>⇧</kbd> <kbd>⌘</kbd> <kbd>S</kbd> | <kbd>Ctrl</kbd> <kbd>S</kbd> / <kbd>Shift</kbd> <kbd>Ctrl</kbd> <kbd>S</kbd> |

## 개발자용 정보

Marq는 [Tauri](https://tauri.app)와 [Milkdown](https://milkdown.dev)으로 만들었습니다. 정적 사이트로 동작하는 브라우저 버전도 있습니다. 빌드 방법, 테스트, 아키텍처 설명은 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)(영어)를 참고하세요.

버그를 찾았거나 아이디어가 있나요? [이슈를 남겨 주세요](https://github.com/aerialcombat/marq/issues).
