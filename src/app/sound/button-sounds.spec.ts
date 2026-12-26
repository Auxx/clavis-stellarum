import { isHeardButton } from './button-sounds';

describe('isHeardButton (AC-SND-001.4)', () => {
  function element(html: string): HTMLElement {
    const host = document.createElement('div');
    host.innerHTML = html;
    const found = host.querySelector<HTMLElement>('[data-at]');
    if (!found) throw new Error('nothing to press');
    return found;
  }

  it('takes a button, and what is inside one', () => {
    expect(isHeardButton(element('<button data-at>Go</button>'))).toBe(true);
    expect(isHeardButton(element('<button><span data-at>Go</span></button>'))).toBe(true);
    expect(isHeardButton(element('<button><svg><path data-at></path></svg></button>'))).toBe(true);
  });

  it('takes nothing that is no button', () => {
    expect(isHeardButton(element('<div data-at>Go</div>'))).toBe(false);
    expect(isHeardButton(element('<input type="checkbox" data-at />'))).toBe(false);
    expect(isHeardButton(null)).toBe(false);
    expect(isHeardButton(window)).toBe(false);
  });

  it('leaves out a button that is disabled, or only looks it', () => {
    expect(isHeardButton(element('<button disabled><span data-at></span></button>'))).toBe(false);
    expect(isHeardButton(element('<button aria-disabled="true" data-at></button>'))).toBe(false);
    expect(isHeardButton(element('<button aria-disabled="false" data-at></button>'))).toBe(true);
  });

  it('leaves out a button with a sound of its own', () => {
    expect(isHeardButton(element('<button data-sound="none"><b data-at></b></button>'))).toBe(
      false,
    );
  });
});
