<!--
  A brief message at the foot of the window, for what was just done, with an action that undoes it, say: announced
  politely, as a status, and gone by itself after a few seconds, unless the pointer or the focus is on it, or at once
  when dismissed or its action is taken. Its words, its action's and its dismissing button's, are the application's.
-->
<script lang="ts">
  interface Props {
    /** Whether it shows. */
    open?: boolean;
    /** What it says, such as "Saved Filter 2 deleted". */
    message: string;
    /** What can be done about it, such as undoing it; it closes the toast. */
    action?: { readonly label: string; readonly onAction: () => void } | undefined;
    /** What the button that dismisses it says to a screen reader, such as "Dismiss". */
    dismissLabel: string;
    /** How long it shows, in milliseconds, while nothing is on it. */
    duration?: number;
  }

  let { open = $bindable(false), message, action, dismissLabel, duration = 6000 }: Props = $props();

  /** Whether the pointer or the focus is on it, which keeps it. */
  let held = $state(false);

  $effect(() => {
    if (!open || held) return;
    const timer = setTimeout(() => {
      open = false;
    }, duration);
    return () => {
      clearTimeout(timer);
    };
  });
</script>

<!-- The status is there before its message, so that a screen reader announces the message as it comes. -->
<div class="region" role="status">
  {#if open}
    <div
      class="toast"
      role="presentation"
      onpointerenter={() => {
        held = true;
      }}
      onpointerleave={() => {
        held = false;
      }}
      onfocusin={() => {
        held = true;
      }}
      onfocusout={() => {
        held = false;
      }}>
      <span class="message">{message}</span>
      {#if action}
        <button
          type="button"
          class="action"
          onclick={() => {
            open = false;
            held = false;
            action.onAction();
          }}>
          {action.label}
        </button>
      {/if}
      <button
        type="button"
        class="dismiss"
        aria-label={dismissLabel}
        title={dismissLabel}
        onclick={() => {
          open = false;
          held = false;
        }}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.75" />
        </svg>
      </button>
    </div>
  {/if}
</div>

<style>
  /* At the foot of the window, in the middle, over the page. */
  .region {
    position: fixed;
    z-index: 10;
    inset-inline: 0;
    bottom: var(--mdr-space-5);
    display: flex;
    justify-content: center;
    pointer-events: none;
  }

  .toast {
    display: flex;
    gap: var(--mdr-space-3);
    align-items: center;
    max-width: min(32rem, calc(100% - 2 * var(--mdr-space-4)));
    padding: var(--mdr-space-2) var(--mdr-space-2) var(--mdr-space-2) var(--mdr-space-4);
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-text);
    color: var(--mdr-color-background);
    pointer-events: auto;
  }

  .message {
    flex: 1;
  }

  .action,
  .dismiss {
    padding: var(--mdr-space-1) var(--mdr-space-2);
    border: none;
    border-radius: var(--mdr-radius-small);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .action {
    font-weight: var(--mdr-font-weight-strong);
    text-decoration: underline;
  }

  .dismiss {
    display: inline-grid;
    place-items: center;
  }

  .action:hover,
  .dismiss:hover {
    background: color-mix(in srgb, currentColor 15%, transparent);
  }

  .action:focus-visible,
  .dismiss:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }
</style>
