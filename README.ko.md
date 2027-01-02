# VHS Studio

[简体中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | **한국어**

브라우저에서 바로 실행되는 73종의 아날로그 동영상·사진 필터와 실시간 스튜디오입니다. 낡은 VHS 테이프, 브라운관(CRT), 비디오 신시사이저, 블랙 프로미스트 및 적색 할레이션, 기본 컬러 그레이딩, WebGL 2 3D LUT(`.cube`), 시네마 레터박스·핸드헬드 흔들림, 렌즈·필름 결함 및 전환 효과를 실제 하드웨어의 광학·신호 모델로 구현했습니다.

**온라인 체험: [observer-l.github.io/vhs-studio](https://observer-l.github.io/vhs-studio/)**. 로컬 동영상 및 사진(JPG/PNG/WebP) 업로드, 실시간 전/후 분할 비교, 엄선·사용자 프리셋, 원클릭 고화질 PNG/JPG 저장 및 MP4 내보내기까지 모두 브라우저 로컬에서 처리됩니다.

- **작성자**: [@Observer-L](https://github.com/Observer-L)
- **기반 및 영감 출처**: [@dmitrykurash](https://x.com/dmitrykurash)의 오픈소스 프로젝트 [vhs-productions](https://github.com/dmitrykurash/vhs-productions)를 기반으로 개조·최적화했으며, [Iris (iris.crisalida.pictures)](https://iris.crisalida.pictures/)의 인터랙션과 필름 그레이딩에서 영감을 받았습니다.

![에디터 화면: 왼쪽에 적용된 필터 레이어, 추천 및 사용자 프리셋 패널과 전체 73개 필터 목록, 가운데에 실시간 미리보기 화면, 오른쪽에 샘플 영상과 세부 설정](docs/images/editor.jpg)

## 이 포크에서 추가 및 개선된 점

원본의 69개 필터와 WebGL 2 / Remotion 렌더링 엔진을 유지하면서 **총 73개 필터**로 확장하고 아래 기능을 추가·최적화했습니다:

- **신규 시네마 광학 & 그레이딩 WebGL 2 필터 4종**:
  - **C12 블랙 프로미스트 & 적색 할레이션**: 선형 HDR 광 공간 기반의 실키한 프로미스트 확산, 35mm 필름 베이스 적색·주황 할레이션, 암부 헤이즈 및 미세 광학 소프트니스.
  - **B18 기본 컬러 그레이딩**: 노출(EV), 대비, 하이라이트/섀도, 색온도, 틴트, 채도, 매트 블랙 리프트 1차 색보정.
  - **B19 3D LUT 컬러 테이블(`.cube` 지원)**: WebGL 2 `TEXTURE_3D` 하드웨어 가속으로 **Kodak 2383 / Fuji 3513DI / Bleach Bypass / Teal & Orange / 1970s Warm Print** 5종을 내장하고 로컬 `.cube` 파일 불러오기를 지원.
  - **C13 시네마 레터박스 & 핸드헬드 흔들림**: 비파괴 영화 화면비 마스크(`4:3`, `1.66`, `1.85`, `2.00`, `2.39 Scope`)와 자연스러운 핸드헬드 호흡감·미세 롤·가장자리 자동 줌 보정.
- **편집·비교 워크플로 대폭 개선**:
  - **실시간 전/후 비교(Wipe 분할 + `B` 단축키)**: 전체 73개 필터에서 지연 없는 GPU 분할 커튼(`원본 / 효과`)과 `B` 키 즉시 원본 비교를 지원.
  - **비파괴 편집(레이어 눈 아이콘 숨김 · 실행 취소/다시 실행 · 단일 파라미터 초기화)**: 파라미터를 유지한 채 개별 레이어를 임시 숨김/표시하고 `⌘Z / Ctrl+Z`, `⌘⇧Z / Ctrl+Y` 50단계 이력과 수정된 파라미터 원클릭 초기화 지원.
  - **사진 업로드 & 원클릭 고화질 정지 이미지 저장**: `JPG / PNG / WebP` 사진 업로드 후 실시간 그레이딩, 원클릭 PNG/JPG 고화질 저장 및 5초 애니메이션 VHS MP4 변환 지원.
  - **미니멀 탐색 막대 & 프레임 단위 이동**: 하단 슬림 스크러버와 `‹ / ›` 버튼 및 `[ / ]` 단축키로 1프레임씩 정밀 탐색.
- **미리보기 오디오 · 5종 테이프 환경음 & 로컬 배경음악 믹싱**:
  - **원클릭 소리 켜기/음소거(`M` 키)**: 기본으로 소리가 켜져 있어 오디오가 있는 영상을 올리면 즉시 원음과 함께 재생되며, 스피커 버튼 또는 `M` 키로 빠르게 음소거할 수 있습니다(브라우저 자동 재생 제한 시 첫 조작에 자동 해제).
  - **5종 Web Audio 실시간 합성 아날로그 환경음**: 외부 오디오 파일 없이 매끄럽게 루프되는 스테레오 환경음 — **📼 VHS 테이프 히스**, **📺 CRT 브라운관**, **🎞️ Super 8 영사기**, **🌧️ 바이닐 · 심야 비**, **📹 DV 캠코더**.
  - **로컬 음악 불러오기 & 내보내기 멀티트랙 믹싱**: 로컬 `MP3 / WAV / M4A / OGG / FLAC` 배경음악 동기 재생 및 동영상 내보내기 시 `OfflineAudioContext`로 원본 소리·테이프 환경음·배경음악을 자동 믹싱해 MP4/WebM으로 패키징.
- **Electron 데스크톱 앱 + MCP 에이전트 제어 (15개 도구)**:
  - `desktop/`에 독립 구성된 Electron 데스크톱 클라이언트(macOS `.dmg` / Windows `.exe` 패키징 및 자동 릴리스 지원)와 무의존성 `stdio` MCP 서버([`desktop/mcp-server.mjs`](desktop/mcp-server.mjs))를 포함해, AI 에이전트가 실행 중인 앱의 필터·프리셋·로컬 파일·테이프 환경음·캡처·영상 내보내기를 실시간 제어할 수 있습니다(안내: [docs/desktop-mcp.md](docs/desktop-mcp.md)).
- **엄선 추천 프리셋 10종 + 사용자 지정 프리셋 관리**:
  - 프리셋 패널에 **「추천 (10)」** 과 **「내 프리셋」** 탭을 제공해 *1994 홈 VHS*, *코닥 2383 할레이션*, *홍콩 네온 1995*, *역광 드림 미스트* 등 10종을 원클릭 적용하고, 사용자 프리셋은 `localStorage` 저장 및 JSON 백업/복원 지원.
- **4개 국어 완전 다국어 지원 (중 / 영 / 일 / 한)**:
  - 상단 바에서 **简体中文 · English · 日本語 · 한국어**를 즉시 전환하며 전체 73개 필터·추천 프리셋·파라미터·검색을 100% 현지화.
- **GitHub Pages 자동 배포 및 정적 호스팅 최적화**:
  - GitHub Actions 워크플로([`.github/workflows/pages.yml`](.github/workflows/pages.yml))를 추가해 `main` 푸시 시 `npm run typecheck`, `app/.media` 캐싱 빌드, GitHub Pages 배포를 자동 수행합니다.
  - 파비콘과 정적 리소스를 상대 경로로 정리하고 `SITE_URL` 환경 변수를 지원하여 서브 경로(`/vhs-studio/`)에서도 다른 Pages 사이트를 덮어쓰지 않고 깔끔하게 배포됩니다.
  - `app/media.mjs`에서 필름 그레인 텍스처(`grain-1~4.png`)가 실제 PNG 포맷으로 출력되도록 보완하고 `.nojekyll`을 자동 생성해 정적 호스팅 호환성을 높였습니다.
- **장시간 사용 시 성능 및 GPU/메모리 최적화**:
  - **WebGL 지연 할당 및 텍스처 재사용**: `focus` / `warp` / `room` / `bloom` / `pickup` 등 무거운 HDR 버퍼를 최초 사용 시에만 생성하고, 동일 해상도 프레임은 `texSubImage2D`로 재사용하며 정지·중복 프레임과 빈 벡터 업로드를 생략했습니다. 불필요한 풀사이즈 float mipmap과 블룸 0일 때의 13패스를 건너뛰며 삭제된 GPU 핸들 추적을 정리했습니다.
  - **유휴 시 완전 정지 및 자동 캐시 회수**: 일시정지·백그라운드 탭에서 `requestAnimationFrame`과 Remotion `<Player>`를 완전히 멈추고, 2ms `setTimeout` 펜스 폴링을 RAF 동기 확인으로 교체했습니다. 미사용 영상/시퀀스 캐시는 30초 후 자동 해제하고 Remotion 해제 시 오프스크린 2D Canvas도 즉시 반환합니다.
  - **DOM / React 리렌더링 격리**: Remotion의 `MutationObserver`를 `<feImage>` 사용 필터에만 적용해 `C08`의 300개 이상 SVG 먼지 노드 감시를 제거하고, 사이드 패널에 `React.memo`를 적용해 슬라이더 드래그 시 전체 목록 리렌더링을 차단했습니다.

## 효과 미리보기

저장소에 포함된 샘플 영상의 단일 프레임 결과물입니다. 이미지를 클릭하면 해당 필터 조합이 바로 에디터에서 열립니다:

| [![휘어진 주사선 부조와 글로우가 감도는 손](docs/images/look-b12-hand.jpg)](https://observer-l.github.io/vhs-studio/#B12+C05?B12.copies=2&B12.haze=1&C05.bloom=1.3&C05.radius=40) | [![수직 주사선 굴곡으로 그려낸 옆얼굴](docs/images/look-b12-profile.jpg)](https://observer-l.github.io/vhs-studio/#B12?footage=m-profile) | [![과구동 핑크·블루 실루엣과 주사선 스트릭](docs/images/look-b14.jpg)](https://observer-l.github.io/vhs-studio/#B14?state=pinklit) |
|:---:|:---:|:---:|
| **B12** 아날로그 스캔 프로세서 + **C05** 블룸 | **B12** 아날로그 스캔 프로세서 | **B14** 과구동 스튜디오 체인 |
| [![부드러운 번짐·색차 지연·트래킹 노이즈 띠가 있는 VHS 화면](docs/images/look-vhs-tape.jpg)](https://observer-l.github.io/vhs-studio/#A01+A02+A13+C05?A01.soft=1.5&A13.tape=0.6&A13.track=0.25&C05.radius=32&footage=socket) | [![심하게 마모된 테이프와 넓은 노이즈 대역](docs/images/look-worn-tape.jpg)](https://observer-l.github.io/vhs-studio/#A02+A13?A02.chroma=12&A13.tape=1&A13.track=1&footage=visor) | [![애퍼처 그릴 브라운관 위의 VHS 영상](docs/images/look-tape-on-a-grille.jpg)](https://observer-l.github.io/vhs-studio/#A13+E02+C05?A13.tape=0.5&A13.track=0.25&E02.closer=0.03&E02.scale=1.5&E02.depth=1.3&C05.bloom=1&C05.radius=30&footage=wait) |
| **A01** 대역폭 번짐 + **A02** 색차 지연 + **A13** VHS 테이프 + **C05** 블룸 | **A02** 색차 지연 + **A13** 마모된 VHS 테이프 | **A13** VHS 테이프 + **E02** 애퍼처 그릴 + **C05** 블룸 |
| [![앰버 단색 모니터 위의 하프톤 망점](docs/images/look-amber-halftone.jpg)](https://observer-l.github.io/vhs-studio/#B07+E05+C05?B07.cell=6&B07.gain=1.5&E05.colour=amber&E05.closer=0&E05.scale=1.5&C05.radius=30&footage=chin) | [![깊은 주사선 위의 열화상 불꽃 화면](docs/images/look-thermal.jpg)](https://observer-l.github.io/vhs-studio/#B09+E04+C05?B09.gain=0.9&E04.closer=0&E04.scale=1.5&E04.depth=1.3&footage=burst) | [![그린 단색 모니터 위에서 맞닿으려는 두 손](docs/images/look-green-monitor.jpg)](https://observer-l.github.io/vhs-studio/#E05+C05?E05.closer=0&C05.bloom=1.2&C05.radius=36&footage=m-hands) |
| **B07** 브라운관 망점 + **E05** 단색 모니터 + **C05** 블룸 | **B09** 열화상 카메라 + **E04** 깊은 주사선 + **C05** 블룸 | **E05** 단색 모니터 + **C05** 블룸 |

## 포함된 필터 구성

| 그룹 | 주요 구성 | 개수 |
|---|---|---|
| **A** | 신호 및 테이프 결함: 대역폭 번짐, 색차 지연, 라인 지터, 찢김, 수직 롤, 무신호 잡음, 고스팅, 소자, VHS 테이프, 전원 켜짐, 디더링, 디지털 글리치 | 18 |
| **B** | 영상 스타일 및 신스 장비: 망점, 초고대비 흑백, 거친 입자, 열화상, 모자이크, 스캔 프로세서, 컬러리저, 과구동 스튜디오 체인, 점묘 노이즈, 색동기 이탈 띠, **B18 기본 컬러 그레이딩**, **B19 3D LUT(`.cube`)** | 19 |
| **C** | 렌즈·카메라·필름 인화: RGB 분할, 다중 스펙트럼 색수차, 피사계 심도·보케, 블룸, 입자·먼지·헤이즈, 인화 마모, 빛 샘, **C12 블랙 프로미스트 & 적색 할레이션**, **C13 시네마 레터박스 & 핸드헬드** | 13 |
| **D** | 전환 효과: 관통 줌, 휩 패닝, 페인트 드래그, 글리치, 롤, 순차 주사, 전원 개폐, 굴절 링 파동, 채널 잡음 컷, 테이프 컷 | 10 |
| **E** | 브라운관 및 스크린: 슬롯 마스크, 애퍼처 그릴, 휴대용 TV, 깊은 주사선, 단색 모니터, 고속 셔터 빔, 실사 모니터 월, TV 테이프 부팅 | 8 |
| **F** | 특수 실험 효과: 열화상 세로 막대, 다층 심도 카메라, 시간 색분산, 잔상 에코, 롤링 셔터 왜곡 | 5 |

모든 필터의 상세 동작, 파라미터, 범위는 **[docs/filters.md](docs/filters.md)** (데이터 파일: [docs/filters.json](docs/filters.json))에서 확인할 수 있습니다.

필터는 두 가지 방식으로 구현되어 있습니다:

- **53개 셰이더 필터**: 단일 WebGL 2 엔진(`engine/`) 위에서 신호·테이프·브라운관·렌즈·할레이션·기본 색보정·3D LUT·카메라 GLSL 패스로 렌더링됩니다.
- **20개 브라우저 필터**: SVG와 CSS 필터로 구성된 React 컴포넌트(`app/src/reel/`)이며 [Remotion](https://www.remotion.dev)으로 재생됩니다.

## 로컬에서 실행하기

Node.js 22 이상이 필요합니다.

```bash
git clone https://github.com/Observer-L/vhs-studio.git
cd vhs-studio
npm install
npm start
```

http://127.0.0.1:5174 를 엽니다. 최초 실행 시 `app/.media`에 경량 샘플 영상과 썸네일을 생성하느라 약 1분 정도 소요되며, 이후에는 몇 초 만에 실행됩니다.

`npm run build`를 실행하면 정적 사이트 전체가 `app/dist`에 빌드되어 일반 정적 호스팅이나 GitHub Pages에 바로 배포할 수 있습니다.

## 한 줄 URL로 룩 공유하기

적용된 필터 스택과 변경된 모든 파라미터가 페이지 URL 해시에 그대로 인코딩되므로, 북마크·공유하거나 AI 에이전트에게 넘기기 편리합니다:

```
#A13                                   기본 VHS 테이프
#A13?track=0.6                         파라미터 1개 조정
#A13+E03+C08?A13.track=0.6             VHS 테이프 + 휴대용 TV + 필름 입자
```

사이트 주소 뒤에 그대로 붙여 열면 됩니다: [observer-l.github.io/vhs-studio/#A13+E03+C08](https://observer-l.github.io/vhs-studio/#A13+E03+C08). 왼쪽 **프리셋** 패널에서 로컬 저장 및 JSON 백업도 가능합니다. 문법과 스택 규칙은 [docs/filters.md](docs/filters.md) 상단에 정리되어 있습니다.

## AI 코딩 에이전트와 함께 쓰기

Claude Code, Codex, Cursor, Antigravity 같은 코딩 에이전트와 함께 쓰기 좋게 문서화되어 있습니다. 저장소를 클론한 뒤 `AGENTS.md`를 읽게 하세요:

> AGENTS.md를 읽어줘. 작은 휴대용 TV에서 재생되는 낡은 VHS 느낌을 원해. 에디터를 띄우고 바로 써볼 수 있는 URL 조합 2~3개 추천해 줘.

> AGENTS.md를 읽어줘. `../my-film`의 Remotion 영상 3번 장면에 트래킹 오차 0.6인 A13 필터를 적용해 줘.

> AGENTS.md를 읽어줘. 홀짝 필드를 건너뛰는 새 신호 결함 필터를 빈도 슬라이더와 함께 추가해 줘.

코드 구조, 필터 정의 규칙, 프레임 직접 렌더링 방법은 [AGENTS.md](AGENTS.md)에, 요약 인덱스는 [llms.txt](llms.txt)에 정리되어 있습니다.

## 디렉터리 구조

```
engine/             WebGL 2 엔진: GLSL 셰이더 및 파라미터 정의
  crt/                신호 및 브라운관 파이프라인
  machina/            비디오 장비, 테이프 데크, 전환 효과, 실사 스크린
app/                에디터 본체
  src/engine/         53개 셰이더 필터 등록 및 스택 구동
  src/reel/           20개 브라우저 필터 (Remotion)
  src/export/         브라우저 내 영상 입출력 및 MP4 내보내기
  src/i18n/           4개 국어 사전 및 런타임 (en / zh / ja / ko)
  src/presets.ts      사용자 지정 프리셋 영구 저장 및 JSON 입출력 로직
  src/shell/          에디터 UI 컴포넌트 (presets.tsx 포함)
  tools/              자동 검증 스크립트
.github/workflows/  GitHub Pages 자동 빌드 및 배포 워크플로
public/             샘플 영상, 시퀀스 프레임 및 실사 이미지
docs/               자동 생성 필터 카탈로그 및 문서 이미지
scripts/            보조 스크립트
```

## 검증 명령어

```bash
npm run check          # 타입 검사, 카탈로그 정합성, 스택 규칙, 엔진 파라미터 검증 (브라우저 불필요)
npm run check:page     # 가상 DOM 환경에서 에디터 E2E 테스트
npm run check:reel     # 가상 DOM 환경에서 브라우저 필터 검증
npm run check:engine   # 헤드리스 Chrome에서 WebGL 호출 검증
```

## 참고 사항

- **브라우저 지원**: 필터 실행에는 WebGL 2, 영상 내보내기에는 WebCodecs(최신 Chrome / Edge 또는 Safari 16.4+)가 필요합니다. 브라우저 필터가 포함된 조합의 내보내기는 현재 Safari에서 지원되지 않습니다.
- **내보내기 사양**: 30 fps, 긴 변 최대 1920 px, 파일당 최대 120초.
- **Remotion 라이선스**: 브라우저 필터와 플레이어는 Remotion을 사용합니다(개인 및 소규모 팀 무료, 대기업은 별도 상용 라이선스 필요). 자세한 내용은 [CREDITS.md](CREDITS.md)를 참고하세요.
- **자체 호스팅**: `npm run build` 산출물을 모든 정적 호스트에 올릴 수 있으며, 커스텀 도메인이나 서브 경로 사용 시 `SITE_URL` 환경 변수를 지정하세요(`app/deploy.mjs`로 Vercel 배포도 지원).

## 라이선스 및 크레딧

- **작성자**: [@Observer-L](https://github.com/Observer-L) · [observer-l.github.io](https://observer-l.github.io).
- 이 프로젝트는 [@dmitrykurash](https://x.com/dmitrykurash)의 [vhs-productions](https://github.com/dmitrykurash/vhs-productions)를 기반으로 개조·최적화했으며, [Iris](https://iris.crisalida.pictures/)(`https://iris.crisalida.pictures/`)의 워크플로와 필름 색보정에서 영감을 받았습니다.
- 라이선스: [MIT](LICENSE) (원본 저작권 © 2026 Dmitry Kurash, 서드파티 고지는 [CREDITS.md](CREDITS.md) 참고).
