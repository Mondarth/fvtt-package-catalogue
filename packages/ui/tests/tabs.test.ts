import { describe, expect, it } from 'vitest';

import { enhanceTabs, tabMovedTo } from '../src/tabs.js';

describe('the tab a key moves to', () => {
  it('is the next or previous, wrapping, or the first or last', () => {
    expect(tabMovedTo('ArrowRight', 0, 3)).toBe(1);
    expect(tabMovedTo('ArrowRight', 2, 3)).toBe(0);
    expect(tabMovedTo('ArrowLeft', 0, 3)).toBe(2);
    expect(tabMovedTo('Home', 2, 3)).toBe(0);
    expect(tabMovedTo('End', 0, 3)).toBe(2);
  });

  it('is none for any other key, or where there are no tabs', () => {
    expect(tabMovedTo('Enter', 0, 3)).toBeUndefined();
    expect(tabMovedTo('ArrowRight', 0, 0)).toBeUndefined();
  });
});

/** Tabs as Tabs renders them on the server, with no script run: every panel shown. */
function staticTabs(selected = 0): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = `<div data-mdr-tabs>
    <div role="tablist">${['pnpm', 'npm', 'yarn']
      .map(
        (name, i) => `<button role="tab" aria-selected="${String(i === selected)}" id="t${String(i)}">${name}</button>`,
      )
      .join('')}</div>
    ${['pnpm', 'npm', 'yarn'].map((name, i) => `<div role="tabpanel" aria-labelledby="t${String(i)}">${name} install</div>`).join('')}
  </div>`;
  document.body.append(root);
  return root;
}

const tabsOf = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[role="tab"]')];
const panelsOf = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')];

describe('tabs rendered as HTML, enhanced', () => {
  it('show the selected panel alone, marked enhanced, its tab the one the keyboard reaches', () => {
    const root = staticTabs(1);
    expect(enhanceTabs(root)).toBe(1);
    expect(root.querySelector('[data-mdr-tabs]')?.hasAttribute('data-enhanced')).toBe(true);
    expect(panelsOf(root).map(panel => panel.hidden)).toEqual([true, false, true]);
    expect(tabsOf(root).map(tab => tab.tabIndex)).toEqual([-1, 0, -1]);
  });

  it('show a tab clicked, and move with the keys, selecting and focusing the tab moved to', () => {
    const root = staticTabs();
    enhanceTabs(root);
    const [pnpm, npm, yarn] = tabsOf(root);
    npm?.click();
    expect(panelsOf(root).map(panel => panel.hidden)).toEqual([true, false, true]);
    expect(npm?.getAttribute('aria-selected')).toBe('true');
    npm?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(yarn);
    expect(panelsOf(root).map(panel => panel.hidden)).toEqual([true, true, false]);
    yarn?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(pnpm);
    pnpm?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(pnpm?.getAttribute('aria-selected')).toBe('true');
  });

  it('are enhanced once: a second call leaves them as they are', () => {
    const root = staticTabs();
    enhanceTabs(root);
    expect(enhanceTabs(root)).toBe(0);
  });

  it('show the first panel where none is marked selected', () => {
    const root = staticTabs(-1);
    enhanceTabs(root);
    expect(panelsOf(root).map(panel => panel.hidden)).toEqual([false, true, true]);
  });
});

describe('tabs anywhere on the page', () => {
  it('are enhanced from the document, where no element is given', () => {
    const root = staticTabs();
    expect(enhanceTabs()).toBeGreaterThanOrEqual(1);
    expect(root.querySelector('[data-mdr-tabs]')?.hasAttribute('data-enhanced')).toBe(true);
  });
});
