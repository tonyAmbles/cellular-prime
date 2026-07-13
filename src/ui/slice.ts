// 2D cross-section view of the 3D grid, with click/drag painting.

export type Axis = 0 | 1 | 2; // slice perpendicular to x, y, or z

export interface SliceCell {
  x: number;
  y: number;
  z: number;
}

/**
 * Maps (u, v) canvas coordinates within the slice plane to grid coordinates.
 * u runs right, v runs up (flipped when drawing).
 */
function planeToGrid(axis: Axis, depth: number, u: number, v: number): SliceCell {
  switch (axis) {
    case 0: return { x: depth, y: v, z: u };
    case 1: return { x: u, y: depth, z: v };
    case 2: return { x: u, y: v, z: depth };
  }
}

export class SliceView {
  axis: Axis = 2;
  depth = 0;
  private painting = false;
  private paintValue = 0;

  /** Called when the user paints a cell; receiver applies it to the engine. */
  onPaint: ((cell: SliceCell, value: number) => void) | null = null;
  /** Should return the alive-state value used when painting a cell on. */
  getAliveState: (() => number) = () => 1;

  constructor(private canvas: HTMLCanvasElement, private getSize: () => number,
    private getCell: (x: number, y: number, z: number) => number) {
    canvas.addEventListener('pointerdown', (e) => {
      const cell = this.eventCell(e);
      if (!cell) return;
      this.painting = true;
      canvas.setPointerCapture(e.pointerId);
      this.paintValue = this.getCell(cell.x, cell.y, cell.z) > 0 ? 0 : this.getAliveState();
      this.onPaint?.(cell, this.paintValue);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.painting) return;
      const cell = this.eventCell(e);
      if (cell) this.onPaint?.(cell, this.paintValue);
    });
    const stop = () => (this.painting = false);
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
  }

  private eventCell(e: PointerEvent): SliceCell | null {
    const n = this.getSize();
    const rect = this.canvas.getBoundingClientRect();
    const u = Math.floor(((e.clientX - rect.left) / rect.width) * n);
    const vFlipped = Math.floor(((e.clientY - rect.top) / rect.height) * n);
    const v = n - 1 - vFlipped;
    if (u < 0 || u >= n || v < 0 || v >= n) return null;
    return planeToGrid(this.axis, Math.min(this.depth, n - 1), u, v);
  }

  draw(states: number): void {
    const n = this.getSize();
    const canvas = this.canvas;
    if (canvas.width !== canvas.clientWidth) {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientWidth;
    }
    const ctx = canvas.getContext('2d')!;
    const px = canvas.width / n;
    ctx.fillStyle = '#10141d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const maxS = states - 1;
    const depth = Math.min(this.depth, n - 1);
    for (let v = 0; v < n; v++) {
      for (let u = 0; u < n; u++) {
        const { x, y, z } = planeToGrid(this.axis, depth, u, v);
        const s = this.getCell(x, y, z);
        if (s === 0) continue;
        if (s === maxS) ctx.fillStyle = '#4dd2ff';
        else {
          const t = maxS > 1 ? (s - 1) / Math.max(1, maxS - 1) : 0;
          ctx.fillStyle = `rgb(${Math.round(60 + 160 * t)}, ${Math.round(30 + 60 * t)}, ${Math.round(90 - 30 * t)})`;
        }
        ctx.fillRect(u * px, (n - 1 - v) * px, Math.ceil(px) - (px > 4 ? 1 : 0), Math.ceil(px) - (px > 4 ? 1 : 0));
      }
    }
  }
}
