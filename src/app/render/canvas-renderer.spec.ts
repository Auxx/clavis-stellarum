import { loadMap } from '../../game/map/load-map';
import { TEST_MAP } from '../../game/map/test-map';
import { createMission } from '../../game/mission';
import { CanvasRenderer } from './canvas-renderer';
import { fakeCanvas, fakeCanvasFactory } from './testing/fake-canvas';

describe('CanvasRenderer', () => {
  const state = createMission({ map: loadMap(TEST_MAP, 1), seed: 1 });
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp() {
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined);
    return { ...screen, renderer };
  }

  it('sizes the canvas in whole device pixels', () => {
    const { canvas, renderer } = setUp();
    renderer.resize(160, 120, 1);
    expect([canvas.width, canvas.height]).toEqual([160, 120]);
    renderer.resize(161, 121, 1.5);
    expect([canvas.width, canvas.height]).toEqual([242, 182]);
  });

  it('scales drawing by the device pixel ratio', () => {
    const { images, renderer } = setUp();
    renderer.resize(160, 120, 1);
    renderer.render({ camera, state, alpha: 0 });
    expect(images).toMatchObject([{ x: -80, y: -100, width: 320, height: 320 }]);

    images.length = 0;
    renderer.resize(160, 120, 3);
    renderer.render({ camera, state, alpha: 0 });
    expect(images).toMatchObject([{ x: -240, y: -300, width: 960, height: 960 }]);
  });
});
