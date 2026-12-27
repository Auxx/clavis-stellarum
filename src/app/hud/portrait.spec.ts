import { TestBed } from '@angular/core/testing';
import { PEOPLE, type PersonId } from '../../game/story/people';
import { Texts } from '../i18n/texts';
import { personName } from './names';
import { Portrait } from './portrait';

const EVERYBODY = Object.keys(PEOPLE) as PersonId[];
const CLOSED: PersonId[] = ['you', 'mandato'];
const OF_MANDATO: PersonId[] = ['mandato', 'broadcast'];
const OF_SHINSEI: PersonId[] = ['seo'];

describe('Portrait', () => {
  function draw(who: PersonId) {
    const fixture = TestBed.createComponent(Portrait);
    fixture.componentRef.setInput('who', who);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const svg = root.querySelector('svg');
    if (!svg) throw new Error('nothing was drawn');
    return { fixture, root, svg };
  }

  /** Red, green and blue of the colour behind the person. */
  function background(svg: SVGElement) {
    const fill = svg.querySelector('.background')?.getAttribute('fill') ?? '';
    const parts = /^#(..)(..)(..)$/.exec(fill)?.slice(1) ?? [];
    expect(parts, fill).toHaveLength(3);
    const [red = 0, green = 0, blue = 0] = parts.map((part) => parseInt(part, 16));
    return { red, green, blue };
  }

  it.each(EVERYBODY)('draws %s, with their name for screen readers (AC-STO-005.4)', (who) => {
    const { svg } = draw(who);
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(personName(who, TestBed.inject(Texts)));
    const shapes = svg.querySelectorAll('path, circle, ellipse, rect');
    expect(shapes.length).toBeGreaterThan(5);
    // Or the browser would draw nothing.
    for (const shape of shapes) expect(shape.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });

  it('calls the protagonist "You" (D-32.2)', () => {
    expect(draw('you').svg.getAttribute('aria-label')).toBe('You');
  });

  it('draws everybody differently', () => {
    const drawings = EVERYBODY.map((who) => draw(who).svg.innerHTML);
    expect(new Set(drawings).size).toBe(EVERYBODY.length);
  });

  it.each(EVERYBODY)(
    'shows the face of %s only without a closed helmet (AC-STO-005.4, D-32.2)',
    (who) => {
      const { svg } = draw(who);
      const closed = CLOSED.includes(who);
      // A loudspeaker has neither.
      const isPerson = who !== 'broadcast';
      expect(svg.querySelectorAll('.eye')).toHaveLength(isPerson && !closed ? 2 : 0);
      expect(svg.querySelectorAll('.visor')).toHaveLength(closed ? 1 : 0);
    },
  );

  it.each(OF_MANDATO)('puts red behind %s, which is from El Mandato (AC-STO-002.9)', (who) => {
    const { red, green, blue } = background(draw(who).svg);
    expect(red).toBeGreaterThan(2 * green);
    expect(red).toBeGreaterThan(2 * blue);
  });

  it.each(OF_SHINSEI)('puts green behind %s, who is from Shinsei Biotech (AC-STO-002.9)', (who) => {
    const { red, green, blue } = background(draw(who).svg);
    expect(green).toBeGreaterThan(2 * red);
    expect(green).toBeGreaterThan(1.2 * blue);
  });

  it.each(EVERYBODY.filter((who) => ![...OF_MANDATO, ...OF_SHINSEI].includes(who)))(
    'puts grey behind %s (AC-STO-002.9)',
    (who) => {
      const { red, green, blue } = background(draw(who).svg);
      expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThan(24);
    },
  );

  it.each(EVERYBODY)('draws %s without pure white or black (D-35.1)', (who) => {
    const { svg } = draw(who);
    for (const shape of svg.querySelectorAll('*')) {
      for (const paint of ['fill', 'stroke']) {
        expect(shape.getAttribute(paint) ?? '').not.toMatch(
          /^(#fff(fff)?|#000(000)?|white|black)$/i,
        );
      }
    }
  });

  it('draws somebody else when the person changes', () => {
    const { fixture, svg } = draw('brandt');
    fixture.componentRef.setInput('who', 'mandato');
    fixture.detectChanges();
    expect(svg.getAttribute('aria-label')).toBe('El Mandato patrol');
    expect(svg.querySelectorAll('.eye')).toHaveLength(0);
  });
});
