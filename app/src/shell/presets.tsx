import React, { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { findPresetByName, normalizePresetName, type CuratedPreset, type SavedPreset } from "../presets";
import { cls, keyboardFocus } from "./controls";

/**
 * Saved presets panel: sits directly under the layers in the left column.
 * Supports naming & saving the current filter stack, one-click apply, overwriting
 * an existing preset with the current stack, two-click safe delete, and JSON import/export.
 */

const Chevron: React.FC = () => (
  <svg className="chevron" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true" focusable="false">
    <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Cross: React.FC = () => (
  <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" focusable="false">
    <path d="M1 1l6 6M7 1L1 7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const OverwriteIcon: React.FC = () => (
  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
    <path
      d="M9.8 6A3.8 3.8 0 1 1 8.7 3.3M9.8 1.8v2.4H7.4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ImportIcon: React.FC = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
    <path
      d="M6 1.5v6M3.5 5.2L6 7.7l2.5-2.5M2 9.8h8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ExportIcon: React.FC = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
    <path
      d="M6 7.7v-6M3.5 4L6 1.5 8.5 4M2 9.8h8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const summaryOf = (ids: readonly string[]) => (ids.length <= 2 ? ids.join("+") : `${ids.slice(0, 2).join("+")} +${ids.length - 2}`);

export const PresetsPanel: React.FC<{
  presets: readonly SavedPreset[];
  curated: readonly CuratedPreset[];
  activeId: string | null;
  activeCuratedId: string | null;
  canSave: boolean;
  defaultName: string;
  onApply: (preset: SavedPreset) => void;
  onApplyCurated: (preset: CuratedPreset) => void;
  onSaveNew: (name: string) => boolean;
  onOverwrite: (preset: SavedPreset) => void;
  onDelete: (preset: SavedPreset) => void;
  onExport: () => void;
  onImport: (file: File) => void;
}> = React.memo(({ presets, curated, activeId, activeCuratedId, canSave, defaultName, onApply, onApplyCurated, onSaveNew, onOverwrite, onDelete, onExport, onImport }) => {
  const { ui, lang } = useI18n();
  const [open, setOpen] = useState(() => presets.length > 0);
  const [mode, setMode] = useState<"curated" | "saved">(() => (presets.length > 0 ? "saved" : "curated"));
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const confirmTimer = useRef(0);

  // auto-clear inline delete confirmation after 3.5 s
  useEffect(() => {
    window.clearTimeout(confirmTimer.current);
    if (!confirmDeleteId) return;
    confirmTimer.current = window.setTimeout(() => setConfirmDeleteId(null), 3500);
    return () => window.clearTimeout(confirmTimer.current);
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!adding) return;
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [adding]);

  const startAdding = () => {
    if (!canSave) return;
    setOpen(true);
    setMode("saved");
    setConfirmDeleteId(null);
    setDraft(defaultName);
    setAdding(true);
  };

  const cancelAdding = () => {
    setAdding(false);
    setDraft("");
  };

  const submitSave = (ev?: React.FormEvent) => {
    ev?.preventDefault();
    if (!canSave) return;
    const finalName = normalizePresetName(draft) || defaultName;
    if (onSaveNew(finalName)) {
      setAdding(false);
      setDraft("");
      setMode("saved");
      setOpen(true);
    }
  };

  const matchingExisting = adding ? findPresetByName(presets, draft || defaultName) : undefined;
  const totalCount = presets.length + curated.length;

  return (
    <section className={cls("panel", "panel-presets", open && "is-open")} data-presets="" aria-label={ui.presetsAria}>
      <header className="presets-head">
        <button
          type="button"
          className={cls("presets-toggle", open && "is-open")}
          aria-expanded={open}
          aria-label={ui.presetToggleAria}
          data-presets-toggle=""
          onClick={() => {
            setConfirmDeleteId(null);
            setOpen((v) => !v);
          }}
        >
          <span className="list-label">{ui.presets}</span>
          <span className="list-count" data-presets-count="">
            {totalCount}
          </span>
          <Chevron />
        </button>

        <div className="presets-actions">
          <button
            type="button"
            className="text-button"
            data-preset-save-open=""
            disabled={!canSave}
            title={canSave ? ui.presetSaveTitle : ui.presetSaveEmptyTitle}
            onClick={adding ? cancelAdding : startAdding}
          >
            {adding ? ui.presetCancel : ui.presetSave}
          </button>
          <button
            type="button"
            className="presets-icon-btn"
            data-preset-import=""
            aria-label={ui.presetImportTitle}
            title={ui.presetImportTitle}
            onClick={() => fileRef.current?.click()}
          >
            <ImportIcon />
          </button>
          <button
            type="button"
            className="presets-icon-btn"
            data-preset-export=""
            disabled={!presets.length}
            aria-label={ui.presetExportTitle}
            title={ui.presetExportTitle}
            onClick={onExport}
          >
            <ExportIcon />
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          className="upload-input"
          accept=".json,application/json"
          data-preset-file=""
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) {
              setMode("saved");
              setOpen(true);
              onImport(f);
            }
          }}
        />
      </header>

      {open ? (
        <div className="presets-tabs" role="tablist" data-presets-tabs="">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "curated"}
            className={cls("presets-tab", mode === "curated" && "is-on")}
            data-presets-tab="curated"
            onClick={() => {
              setConfirmDeleteId(null);
              setMode("curated");
            }}
          >
            <span>{ui.presetsTabCurated}</span>
            <span className="presets-tab-count">{curated.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "saved"}
            className={cls("presets-tab", mode === "saved" && "is-on")}
            data-presets-tab="saved"
            onClick={() => {
              setConfirmDeleteId(null);
              setMode("saved");
            }}
          >
            <span>{ui.presetsTabSaved}</span>
            <span className="presets-tab-count">{presets.length}</span>
          </button>
        </div>
      ) : null}

      {adding ? (
        <form className="preset-form" data-preset-form="" onSubmit={submitSave}>
          <input
            ref={inputRef}
            type="text"
            className="bar search preset-input"
            value={draft}
            maxLength={48}
            placeholder={ui.presetNamePlaceholder}
            aria-label={ui.presetNameAria}
            data-preset-name=""
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelAdding();
              }
            }}
          />
          <button type="submit" className="preset-submit" data-preset-save-confirm="" disabled={!canSave}>
            {matchingExisting ? ui.presetOverwriteShort : ui.presetSave}
          </button>
        </form>
      ) : null}

      {open ? (
        <div className="presets-rows" data-presets-list={mode}>
          {mode === "curated" ? (
            curated.map((pr) => {
              const isSelected = pr.id === activeCuratedId;
              const title = pr.names[lang] ?? pr.names.en;
              const subtitle = pr.notes[lang] ?? pr.notes.en;
              return (
                <div key={pr.id} className={cls("preset-row", "is-curated", isSelected && "is-selected")} data-curated-row={pr.id}>
                  <div
                    className="preset-main"
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    data-curated-preset={pr.id}
                    title={`${title} · ${subtitle} (${pr.ids.join(" + ")})`}
                    onClick={() => onApplyCurated(pr)}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" || (ev.key === " " && keyboardFocus(ev.currentTarget))) {
                        ev.preventDefault();
                        onApplyCurated(pr);
                      }
                    }}
                  >
                    <span className="preset-name">{title}</span>
                    <span className="preset-summary">{summaryOf(pr.ids)}</span>
                  </div>
                </div>
              );
            })
          ) : presets.length ? (
            presets.map((pr) => {
              const isSelected = pr.id === activeId;
              const isConfirming = confirmDeleteId === pr.id;
              return (
                <div key={pr.id} className={cls("preset-row", isSelected && "is-selected", isConfirming && "is-confirming")} data-preset-row={pr.id}>
                  <div
                    className="preset-main"
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    data-preset={pr.id}
                    title={`${pr.name} (${pr.ids.join(" + ")})`}
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onApply(pr);
                    }}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" || (ev.key === " " && keyboardFocus(ev.currentTarget))) {
                        ev.preventDefault();
                        setConfirmDeleteId(null);
                        onApply(pr);
                      }
                    }}
                  >
                    <span className="preset-name">{pr.name}</span>
                    <span className="preset-summary">{summaryOf(pr.ids)}</span>
                  </div>

                  {isConfirming ? (
                    <button
                      type="button"
                      className="preset-confirm"
                      data-preset-confirm={pr.id}
                      aria-label={ui.presetConfirmDeleteAria(pr.name)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(null);
                        onDelete(pr);
                      }}
                    >
                      {ui.presetConfirmDelete}
                    </button>
                  ) : (
                    <div className="preset-row-actions">
                      <button
                        type="button"
                        className="preset-act"
                        tabIndex={-1}
                        disabled={!canSave}
                        data-preset-overwrite={pr.id}
                        aria-label={ui.presetOverwriteTitle(pr.name)}
                        title={canSave ? ui.presetOverwriteTitle(pr.name) : ui.presetSaveEmptyTitle}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOverwrite(pr);
                        }}
                      >
                        <OverwriteIcon />
                      </button>
                      <button
                        type="button"
                        className="preset-act"
                        tabIndex={-1}
                        data-preset-delete={pr.id}
                        aria-label={ui.presetDeleteAria(pr.name)}
                        title={ui.presetDeleteAria(pr.name)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(pr.id);
                        }}
                      >
                        <Cross />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <p className="presets-empty">{ui.presetsEmpty}</p>
          )}
        </div>
      ) : null}
    </section>
  );
});
