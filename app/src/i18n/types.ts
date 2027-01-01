export type Lang = "en" | "zh" | "ja" | "ko";

export const LANGS: readonly { id: Lang; label: string; short: string }[] = [
  { id: "en", label: "English", short: "EN" },
  { id: "zh", label: "简体中文", short: "中文" },
  { id: "ja", label: "日本語", short: "日本語" },
  { id: "ko", label: "한국어", short: "한국어" },
];

export type FilterLocale = {
  name: string;
  about: string;
  note?: string;
};

export type UiStrings = {
  // document
  pageTitle: string;

  // top bar
  language: string;
  languageTitle: string;
  quality: string;
  qualityTitle: string;
  qualityCustom: (raw: string) => string;
  upload: string;
  uploadLabel: string;
  uploadTitle: string;
  export: string;
  undo: string;
  undoTitle: string;
  redo: string;
  redoTitle: string;

  // quality names
  qualityNames: Record<"fast" | "light" | "standard" | "sharp", string>;

  // tabs (phone)
  panelsLabel: string;
  tabs: Record<"footage" | "filters" | "settings", string>;

  // credit
  createdBy: string;

  // layers panel
  layersAria: string;
  layers: string;
  reset: string;
  resetTitle: string;
  clear: string;
  clearTitle: string;
  layerIdleSuffix: string;
  layerMutedSuffix: string;
  muteLayerAria: (name: string, muted: boolean) => string;
  removeLayerAria: (name: string) => string;
  remove: string;
  dropMoreHint: string;
  dropHint: string;
  tapMoreHint: string;
  tapHint: string;
  alreadyAppliedDrop: (name: string) => string;

  // saved presets panel
  presetsAria: string;
  presets: string;
  presetsTabCurated: string;
  presetsTabSaved: string;
  presetToggleAria: string;
  presetSave: string;
  presetSaveTitle: string;
  presetSaveEmptyTitle: string;
  presetOverwriteShort: string;
  presetOverwriteTitle: (name: string) => string;
  presetCancel: string;
  presetNamePlaceholder: string;
  presetNameAria: string;
  presetImportTitle: string;
  presetExportTitle: string;
  presetDeleteAria: (name: string) => string;
  presetConfirmDelete: string;
  presetConfirmDeleteAria: (name: string) => string;
  presetsEmpty: string;
  presetSavedHead: (name: string) => string;
  presetUpdatedHead: (name: string) => string;
  presetAppliedHead: (name: string) => string;
  presetDeletedHead: (name: string) => string;
  presetExportedHead: (count: number) => string;
  presetImportedHead: (added: number, updated: number) => string;
  presetImportFailedHead: string;
  presetImportInvalidJson: string;
  presetImportEmpty: string;
  presetStorageFailedHead: string;
  presetStorageFailedText: string;

  // filter library
  filters: string;
  filterCountMatch: (shown: number, all: number) => string;
  searchPlaceholder: string;
  searchAria: string;
  addToLayersAria: (name: string) => string;
  appliedSelectTitle: string;
  addToLayersTitle: string;
  listNoneMatch: string;
  listNoneBuilt: string;

  // settings panel
  applyEarlierAria: string;
  applyEarlierTitle: string;
  applyLaterAria: string;
  applyLaterTitle: string;
  nothingToSet: string;
  noFiltersTitle: string;
  noFiltersTouch: string;
  noFiltersDesktop: string;
  sliderValueAria: (label: string) => string;
  stretchStartAria: (label: string) => string;
  stretchEndAria: (label: string) => string;
  resetParamAria: (label: string) => string;
  resetParamTitle: string;
  lutLoadButton: string;
  lutClearButton: string;
  lutLoadedHead: (title: string, size: number) => string;
  lutLoadFailedHead: string;
  lutClearedHead: string;
  lutCustomEmpty: string;
  lutPrivacyNote: string;

  // footage panel
  footage: string;
  allCount: (n: number) => string;
  fewer: string;
  readingVideoAria: string;
  readingEllipsis: string;
  removeVideoAria: string;
  footagePrivacy: string;
  footageDisabledTitle: string;
  noFootageOwn: string;
  noFootageNone: string;
  yourVideo: string;
  yourPhoto: string;
  photoBadge: string;

  // stage
  loadingFootageAria: string;
  untreatedUploadError: string;
  untreatedSampleError: string;
  pause: string;
  play: string;
  pauseTitle: string;
  playTitle: string;
  fpsUnit: (fps: string) => string;
  msPerFrame: (ms: string) => string;
  paused: string;
  stageStatusTitle: string;
  fitPicture: string;
  fillSpace: string;
  dropToApply: string;
  compareOff: string;
  compareWipe: string;
  compareBefore: string;
  compareTitle: string;
  compareBeforePill: string;
  compareAfterPill: string;
  compareHandleAria: string;
  prevFrameAria: string;
  prevFrameTitle: string;
  nextFrameAria: string;
  nextFrameTitle: string;
  scrubberAria: string;
  snapshotAria: string;
  snapshotTitle: string;
  snapshotSavedHead: (name: string) => string;
  snapshotFailedHead: string;

  // audio & tape ambience
  audioMuteAria: string;
  audioUnmuteAria: string;
  audioMuteTitle: string;
  audioUnmuteTitle: string;
  audioPanelButton: string;
  audioPanelTitle: string;
  audioPanelCloseAria: string;
  audioSourceSection: string;
  audioSourceVolumeLabel: string;
  audioNoSourceNote: string;
  audioAmbienceSection: string;
  audioAmbienceVolumeLabel: string;
  audioAmbienceNames: Record<"off" | "vhs-hiss" | "crt-hum" | "projector" | "vinyl-rain" | "camcorder", string>;
  audioAmbienceDescs: Record<"off" | "vhs-hiss" | "crt-hum" | "projector" | "vinyl-rain" | "camcorder", string>;
  audioMusicSection: string;
  audioMusicLoadButton: string;
  audioMusicLoading: string;
  audioMusicRemove: string;
  audioMusicVolumeLabel: string;
  audioMusicPrivacy: string;
  audioMusicLoadedHead: (name: string, duration: string) => string;
  audioMusicRemovedHead: string;
  audioMusicFailedHead: string;
  audioMusicNotAudioText: string;
  audioExportAutoNote: string;
  audioExportMixSummary: (parts: string[]) => string;
  audioExportSourceTag: string;

  // upload & drop overlay
  notKeptHead: string;
  notKeptText: string;
  unknownAddress: (id: string) => string;
  addedToLayersHead: string;
  addedToLayersText: (count: number) => string;
  waitExportHead: string;
  waitExportText: string;
  notVideoHead: string;
  notVideoText: string;
  readingYourVideoHead: string;
  cannotReadVideoHead: string;
  noShowablePicture: string;
  oneVideoAtATime: string;
  longerThanLimit: (limit: string) => string;
  videoReplacedHead: (facts: string) => string;
  videoLoadedHead: (facts: string) => string;
  videoRemovedHead: string;
  photoLoadedHead: (facts: string) => string;
  photoReplacedHead: (facts: string) => string;
  photoRemovedHead: string;
  dropYourVideo: string;
  dropStaysOnDevice: string;
  browserNoReason: string;
  withSound: string;
  noSound: string;

  // export panel
  exportLoadFailed: string;
  exportCancelledHead: string;
  stagePreparing: string;
  stageFinishing: string;
  stageRendering: (frame: number, total: number) => string;
  aboutTimeLeft: (time: string) => string;
  renderingAria: string;
  cancel: string;
  keepTabFront: string;
  closeExportAria: string;
  close: string;
  exportReady: string;
  exportStopped: string;
  fileFactLabel: string;
  mp4Fps: (fps: number) => string;
  sizeLabel: string;
  stretchLabel: string;
  maxLimitNote: (limit: string) => string;
  lengthLabel: string;
  lengthValue: (seconds: string, frames: number) => string;
  exportWholePicture: string;
  soundLabel: string;
  exportLayersLabel: string;
  exportLayersNone: string;
  exportDeviceNote: string;
  render: string;
  exportStillSection: string;
  exportStillPng: string;
  exportStillJpg: string;
  gettingReady: string;
  exportRunningNote: string;
  download: string;
  backToEditing: string;
  tryAgain: string;
  encodingCreditBefore: string;
  encodingCreditAfter: string;

  // time / units
  durationMinSec: (m: number, s: number) => string;
  durationMin: (m: number) => string;
  durationSec: (s: number) => string;

  // stack rules (stack.ts)
  subjectOwn: string;
  subjectFootage: string;
  joinList: (items: string[]) => string;
  whyAfterShaders: (before: string[], id: string) => string;
  whyAfterShadersGeneric: (id: string) => string;
  whyBeforeFilters: (id: string, after: string[]) => string;
  whyBeforeFiltersGeneric: (id: string) => string;
  whyAfterFirst: (firstName: string, subject: string, id: string) => string;
  whyToStart: (name: string, subject: string) => string;
  whyFirstRefused: (name: string, subject: string) => string;
  whyShaderRefused: (firstName: string, subject: string, id: string) => string;
  whyUnknown: (id: string) => string;
  standInOwn: (name: string, isUpload: boolean) => string;
  standInCannot: (name: string, isUpload: boolean) => string;

  // common runtime/export error phrases
  runtime: {
    autoplayBlocked: string;
    safariExport: (names: string) => string;
    needsHttps: string;
    noWebCodecsEncoder: string;
    noWebCodecsDecoder: string;
    browserTooOld: string;
    noCanvas: string;
    hevcDecode: string;
    proresDecode: string;
    noWebGL2: string;
    contextLost: string;
    noFloatBuffers: string;
  };
};

export type LocalePack = {
  ui: UiStrings;
  groups: Record<string, string>;
  filters: Record<string, FilterLocale>;
  footage: Record<string, string>;
  paramLabels: Record<string, string>;
  optionLabels: Record<string, string>;
  paramHints: Record<string, string>;
};
