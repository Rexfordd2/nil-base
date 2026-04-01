export const nilBaseTokens = {
  color: {
    shell: {
      canvas: "var(--nb-color-shell-canvas)",
      panel: "var(--nb-color-shell-panel)",
      panelMuted: "var(--nb-color-shell-panel-muted)",
      border: "var(--nb-color-shell-border)",
      text: "var(--nb-color-shell-text)",
      textMuted: "var(--nb-color-shell-text-muted)",
    },
    document: {
      canvas: "var(--nb-color-doc-canvas)",
      panel: "var(--nb-color-doc-panel)",
      border: "var(--nb-color-doc-border)",
      text: "var(--nb-color-doc-text)",
      textMuted: "var(--nb-color-doc-text-muted)",
    },
    status: {
      success: "var(--nb-color-status-success)",
      warning: "var(--nb-color-status-warning)",
      danger: "var(--nb-color-status-danger)",
      neutral: "var(--nb-color-status-neutral)",
      info: "var(--nb-color-status-info)",
    },
  },
  typography: {
    body: "var(--nb-font-body)",
    mono: "var(--nb-font-mono)",
    textXs: "var(--nb-font-size-xs)",
    textSm: "var(--nb-font-size-sm)",
    textMd: "var(--nb-font-size-md)",
    textLg: "var(--nb-font-size-lg)",
    trackingKicker: "var(--nb-tracking-kicker)",
  },
  spacing: {
    "1": "var(--nb-space-1)",
    "2": "var(--nb-space-2)",
    "3": "var(--nb-space-3)",
    "4": "var(--nb-space-4)",
    "5": "var(--nb-space-5)",
    "6": "var(--nb-space-6)",
  },
  radii: {
    sm: "var(--nb-radius-sm)",
    md: "var(--nb-radius-md)",
    lg: "var(--nb-radius-lg)",
  },
  shadow: {
    panel: "var(--nb-shadow-panel)",
    lift: "var(--nb-shadow-lift)",
  },
  border: {
    subtle: "var(--nb-border-subtle)",
    strong: "var(--nb-border-strong)",
  },
  statusSemantics: {
    draft: "neutral",
    review: "warning",
    ready: "success",
    blocked: "danger",
    submitted: "info",
  } as const,
} as const;

export type NilBaseStatusTone = keyof typeof nilBaseTokens.color.status;
