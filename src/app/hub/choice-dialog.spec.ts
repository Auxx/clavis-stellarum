import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ChoiceCard } from './choice-card';
import { ChoiceDialog } from './choice-dialog';

@Component({
  selector: 'app-probe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChoiceCard, ChoiceDialog],
  template: `
    <button type="button" data-testid="opener" (click)="open.set(true)">Open</button>
    @if (open()) {
      <app-choice-dialog
        heading="Title"
        lead="Lead"
        cancel="Cancel"
        confirm="Do it"
        [ready]="picked()"
        (confirmed)="end('confirmed')"
        (left)="end('left')"
      >
        <app-choice-card testId="card" [picked]="picked()" (chosen)="picked.set(true)">
          One
        </app-choice-card>
      </app-choice-dialog>
    }
  `,
})
class Probe {
  readonly open = signal(false);
  readonly picked = signal(false);
  readonly heard: string[] = [];
  end(how: string): void {
    this.heard.push(how);
    this.open.set(false);
  }
}

describe('ChoiceDialog', () => {
  function open() {
    const fixture = TestBed.createComponent(Probe);
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    onTestFinished(() => root.remove());
    fixture.detectChanges();
    const find = (id: string) => {
      const button = root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
      if (!button) throw new Error(`no ${id}`);
      return button;
    };
    const press = (id: string) => {
      find(id).click();
      fixture.detectChanges();
    };
    const key = (init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      (document.activeElement ?? document.body).dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    find('opener').focus();
    press('opener');
    return { root, find, press, key, heard: fixture.componentInstance.heard };
  }

  it('is a dialog with a name, which has the focus', () => {
    const { root } = open();
    const dialog = root.querySelector('[role="dialog"]');
    expect(document.activeElement).toBe(dialog);
    expect(root.querySelector(`#${dialog?.getAttribute('aria-labelledby')}`)?.textContent).toBe(
      'Title',
    );
  });

  it('confirms only once something is picked, which is told by more than a colour (AC-HUB-005.5)', () => {
    const { find, press, heard } = open();
    expect(find('choice-confirm').disabled).toBe(true);
    expect(find('card').getAttribute('aria-pressed')).toBe('false');
    expect(find('card').querySelector('.tick')).toBeNull();
    press('card');
    expect(find('card').getAttribute('aria-pressed')).toBe('true');
    expect(find('card').querySelector('.tick')).not.toBeNull();
    press('choice-confirm');
    expect(heard).toEqual(['confirmed']);
  });

  it('takes a press at once, as it asks nothing about the one that opened it', () => {
    const { find, press, heard } = open();
    press('card');
    find('choice-confirm').dispatchEvent(new PointerEvent('click', { pointerType: 'touch' }));
    expect(heard).toEqual(['confirmed']);
  });

  it('is left with Cancel and Escape, and gives the focus back', () => {
    for (const leave of ['button', 'key']) {
      const { find, press, key, heard } = open();
      press('card');
      if (leave === 'button') press('choice-cancel');
      else key({ key: 'Escape' });
      expect(heard).toEqual(['left']);
      expect(document.activeElement).toBe(find('opener'));
    }
  });

  it('keeps Tab on the buttons that can be pressed', () => {
    const { find, press, key } = open();
    const at = () => (document.activeElement as HTMLElement).dataset['testid'];
    key({ key: 'Tab', shiftKey: true });
    expect(at()).toBe('choice-cancel');
    key({ key: 'Tab' });
    expect(at()).toBe('card');
    press('card');
    key({ key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(find('choice-confirm'));
  });

  it('starts with the first button from its title', () => {
    const { key, find } = open();
    key({ key: 'Tab' });
    expect(document.activeElement).toBe(find('card'));
  });

  it('takes no Enter that is held down', () => {
    const { key } = open();
    expect(key({ key: 'Enter', repeat: true }).defaultPrevented).toBe(true);
    expect(key({ key: 'Enter' }).defaultPrevented).toBe(false);
  });
});
