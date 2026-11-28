import React, { useEffect, useRef } from 'react';
import type { PuzzleVisualKind } from '../data/puzzles';

interface PuzzleVisualCanvasProps {
  puzzleId: number;
  visualKind: PuzzleVisualKind;
}

const LOGICAL_W = 560;
const LOGICAL_H = 280;

function drawBackgroundGrid(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#070914';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Anti-OCR grid and subtle diagonal scanlines
  ctx.strokeStyle = 'rgba(139, 159, 245, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= LOGICAL_W; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, LOGICAL_H);
    ctx.stroke();
  }
  for (let y = 0; y <= LOGICAL_H; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LOGICAL_W, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(0, 229, 255, 0.04)';
  for (let x = -LOGICAL_H; x < LOGICAL_W + LOGICAL_H; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + LOGICAL_H, LOGICAL_H);
    ctx.stroke();
  }
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke: string,
  lineWidth = 1.6
) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

function drawMastermindLock(ctx: CanvasRenderingContext2D) {
  const rows = [
    { digits: ['6', '8', '2'], clue: '1 цифра верна и на своём месте', color: '#22ff99' },
    { digits: ['6', '1', '4'], clue: '1 цифра верна, но не на месте', color: '#ffd154' },
    { digits: ['2', '0', '6'], clue: '2 цифры верны, но обе не на месте', color: '#00e5ff' },
    { digits: ['7', '3', '8'], clue: 'Все 3 цифры неверны', color: '#ff2e63' },
    { digits: ['3', '8', '0'], clue: '1 цифра верна, но не на месте', color: '#ffd154' },
  ];

  rows.forEach((row, idx) => {
    const y = 18 + idx * 50;
    drawRoundedBox(ctx, 22, y, 516, 42, 10, '#101733', 'rgba(139,159,245,0.3)', 1.2);

    row.digits.forEach((d, dIdx) => {
      const dx = 34 + dIdx * 36;
      drawRoundedBox(ctx, dx, y + 6, 30, 30, 7, '#070914', 'rgba(0,229,255,0.5)', 1.4);
      ctx.fillStyle = '#f6f8ff';
      ctx.font = '700 17px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d, dx + 15, y + 22);
    });

    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(156, y + 21, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e7ecf8';
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(row.clue, 170, y + 22);
  });
}

function drawTruthLiars(ctx: CanvasRenderingContext2D) {
  drawRoundedBox(ctx, 110, 14, 340, 32, 9, '#192047', '#ffd154', 1.6);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Условие: ровно ОДИН говорит правду, двое лгут', 280, 31);

  const cards = [
    { name: 'АЛИЯ', line1: '«Я не брала', line2: 'ключ!»', color: '#00e5ff' },
    { name: 'БОРИС', line1: '«Ключ взяла', line2: 'Дана!»', color: '#ff3df0' },
    { name: 'ДАНА', line1: '«Борис говорит', line2: 'неправду!»', color: '#22ff99' },
  ];

  cards.forEach((c, idx) => {
    const x = 24 + idx * 176;
    drawRoundedBox(ctx, x, 64, 160, 194, 14, '#101733', c.color, 2);

    // Avatar circle
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(x + 80, 102, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = c.color;
    ctx.font = '700 16px sans-serif';
    ctx.fillText(c.name, x + 80, 142);

    drawRoundedBox(ctx, x + 12, 162, 136, 76, 10, '#070914', 'rgba(139,159,245,0.35)', 1.2);
    ctx.fillStyle = '#f6f8ff';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(c.line1, x + 80, 190);
    ctx.fillText(c.line2, x + 80, 212);
  });
}

function drawMislabelledBoxes(ctx: CanvasRenderingContext2D) {
  drawRoundedBox(ctx, 64, 14, 432, 32, 9, '#192047', '#ff2e63', 1.6);
  ctx.fillStyle = '#ff9fb4';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Все 3 таблички перепутаны — ни одна не совпадает!', 280, 31);

  const boxes = [
    { num: '1', label: 'МОНЕТЫ', color: '#ffd154' },
    { num: '2', label: 'КЛЮЧИ', color: '#00e5ff' },
    { num: '3', label: 'МОНЕТЫ + КЛЮЧИ', color: '#ff3df0' },
  ];

  boxes.forEach((b, idx) => {
    const x = 22 + idx * 176;
    drawRoundedBox(ctx, x, 64, 164, 126, 12, '#101733', b.color, 2);
    ctx.fillStyle = '#9eb0db';
    ctx.font = '700 12px monospace';
    ctx.fillText(`КОРОБКА №${b.num}`, x + 82, 86);

    drawRoundedBox(ctx, x + 10, 106, 144, 44, 8, '#070914', b.color, 1.5);
    ctx.fillStyle = b.color;
    ctx.font = '700 12px sans-serif';
    ctx.fillText(b.label, x + 82, 129);

    ctx.fillStyle = '#7280a6';
    ctx.font = '600 11px sans-serif';
    ctx.fillText('(ложная табличка)', x + 82, 169);
  });

  // Clue on box 3
  drawRoundedBox(ctx, 76, 208, 408, 52, 12, 'rgba(34,255,153,0.1)', '#22ff99', 1.8);
  ctx.fillStyle = '#80ffc4';
  ctx.font = '700 14px sans-serif';
  ctx.fillText('Из коробки №3 вы достали вслепую 1 МОНЕТУ', 280, 227);
  ctx.fillStyle = '#d4def7';
  ctx.font = '500 12px sans-serif';
  ctx.fillText('В какой коробке лежат ТОЛЬКО КЛЮЧИ?', 280, 247);
}

function drawLilyPond(ctx: CanvasRenderingContext2D) {
  const cards = [
    { day: 'День 1', pct: 0.08, desc: 'старт' },
    { day: 'День 2', pct: 0.16, desc: '× 2' },
    { day: 'День 3', pct: 0.32, desc: '× 2' },
    { day: 'День ?', pct: 0.5, desc: 'ПОЛОВИНА (50%)', highlight: true },
    { day: 'День 30', pct: 1.0, desc: 'ВСЁ ОЗЕРО (100%)' },
  ];

  cards.forEach((c, idx) => {
    const x = 18 + idx * 106;
    const stroke = c.highlight ? '#ffd154' : '#00e5ff';
    drawRoundedBox(ctx, x, 36, 98, 204, 12, '#101733', stroke, c.highlight ? 2.4 : 1.5);

    ctx.fillStyle = c.highlight ? '#ffd154' : '#f6f8ff';
    ctx.font = '700 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.day, x + 49, 60);

    // Pond circle
    const cx = x + 49;
    const cy = 132;
    const r = 34;
    ctx.fillStyle = '#070914';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,229,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Lily fill sector
    ctx.fillStyle = c.highlight ? 'rgba(255,209,84,0.75)' : 'rgba(34,255,153,0.72)';
    ctx.beginPath();
    if (c.pct >= 1) {
      ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    } else {
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * c.pct);
      ctx.closePath();
    }
    ctx.fill();

    ctx.fillStyle = c.highlight ? '#ffd154' : '#80ffc4';
    ctx.font = '700 11px sans-serif';
    if (c.desc.includes(' ')) {
      const [l1, l2] = c.desc.split(' ');
      ctx.fillText(l1, x + 49, 194);
      ctx.fillText(l2, x + 49, 212);
    } else {
      ctx.fillText(c.desc, x + 49, 202);
    }
  });
}

function drawMirrorClock(ctx: CanvasRenderingContext2D) {
  const cx = 195;
  const cy = 140;
  const r = 92;

  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0e132b';
  ctx.fill();

  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6 - Math.PI / 2;
    const inner = i % 3 === 0 ? r - 18 : r - 11;
    ctx.strokeStyle = i % 3 === 0 ? '#ffd154' : '#8b9ff5';
    ctx.lineWidth = i % 3 === 0 ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * (r - 4), cy + Math.sin(angle) * (r - 4));
    ctx.stroke();
  }

  // Minute hand pointing straight up (12)
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - 68);
  ctx.stroke();

  // Hour hand pointing to 4 o'clock (+30 deg below horizontal right)
  const hourAngle = Math.PI / 6;
  ctx.strokeStyle = '#ff2e63';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(hourAngle) * 48, cy + Math.sin(hourAngle) * 48);
  ctx.stroke();

  ctx.fillStyle = '#f6f8ff';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();

  // Mirror line
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = '#ffd154';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(340, 26);
  ctx.lineTo(340, 254);
  ctx.stroke();
  ctx.setLineDash([]);

  drawRoundedBox(ctx, 370, 82, 162, 116, 14, '#101733', '#ffd154', 2);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('В ЗЕРКАЛЕ', 451, 112);
  ctx.fillStyle = '#f6f8ff';
  ctx.font = '700 38px monospace';
  ctx.fillText('? : 00', 451, 160);
}

function drawBridgeTorch(ctx: CanvasRenderingContext2D) {
  const people = [
    { name: 'Артём', time: '1 мин', color: '#22ff99' },
    { name: 'Бек', time: '2 мин', color: '#00e5ff' },
    { name: 'Вера', time: '5 мин', color: '#ffd154' },
    { name: 'Глеб', time: '10 мин', color: '#ff2e63' },
  ];

  people.forEach((p, idx) => {
    const y = 26 + idx * 58;
    drawRoundedBox(ctx, 22, y, 162, 46, 10, '#101733', p.color, 1.8);
    ctx.fillStyle = '#f6f8ff';
    ctx.font = '700 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.name, 36, y + 23);

    ctx.fillStyle = p.color;
    ctx.font = '700 14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(p.time, 170, y + 23);
  });

  // Bridge drawing
  ctx.strokeStyle = '#ffd154';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(205, 140);
  ctx.lineTo(425, 140);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,209,84,0.45)';
  ctx.lineWidth = 2;
  for (let px = 215; px <= 415; px += 25) {
    ctx.beginPath();
    ctx.moveTo(px, 128);
    ctx.lineTo(px, 140);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(205, 128);
  ctx.lineTo(425, 128);
  ctx.stroke();

  // Rules badge above bridge
  drawRoundedBox(ctx, 212, 34, 216, 70, 12, '#101733', '#00e5ff', 1.6);
  ctx.fillStyle = '#7ef3ff';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Максимум 2 человека', 320, 56);
  ctx.fillStyle = '#ffd154';
  ctx.font = '600 12px sans-serif';
  ctx.fillText('1 фонарик на всех', 320, 78);

  // Rules badge below bridge
  drawRoundedBox(ctx, 212, 168, 216, 70, 12, '#101733', 'rgba(139,159,245,0.4)', 1.4);
  ctx.fillStyle = '#d4def7';
  ctx.font = '600 12px sans-serif';
  ctx.fillText('Вдвоём идут со скоростью', 320, 192);
  ctx.fillStyle = '#ff9fb4';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('более медленного!', 320, 214);

  // Target bank
  drawRoundedBox(ctx, 444, 62, 94, 156, 14, 'rgba(34,255,153,0.1)', '#22ff99', 2);
  ctx.fillStyle = '#80ffc4';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('ФИНИШ', 491, 108);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 22px monospace';
  ctx.fillText('? мин', 491, 152);
}

function drawMatchSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  ctx.strokeStyle = '#ffd154';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.fillStyle = '#ff2e63';
  ctx.beginPath();
  ctx.arc(x1, y1, 4.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawMatchDigit(
  ctx: CanvasRenderingContext2D,
  digit: string,
  x: number,
  y: number,
  w = 54,
  h = 104
) {
  const segs: Record<string, string[]> = {
    '2': ['a', 'b', 'g', 'e', 'd'],
    '3': ['a', 'b', 'g', 'c', 'd'],
    '6': ['a', 'f', 'g', 'e', 'c', 'd'],
  };
  const active = segs[digit] ?? [];
  const half = h / 2;
  const pad = 7;
  if (active.includes('a')) drawMatchSegment(ctx, x + pad, y, x + w - pad, y);
  if (active.includes('g')) drawMatchSegment(ctx, x + pad, y + half, x + w - pad, y + half);
  if (active.includes('d')) drawMatchSegment(ctx, x + pad, y + h, x + w - pad, y + h);
  if (active.includes('f')) drawMatchSegment(ctx, x, y + pad, x, y + half - pad);
  if (active.includes('e')) drawMatchSegment(ctx, x, y + half + pad, x, y + h - pad);
  if (active.includes('b')) drawMatchSegment(ctx, x + w, y + pad, x + w, y + half - pad);
  if (active.includes('c')) drawMatchSegment(ctx, x + w, y + half + pad, x + w, y + h - pad);
}

function drawMatchsticks(ctx: CanvasRenderingContext2D) {
  // 6 - 2 = 3
  drawMatchDigit(ctx, '6', 58, 76);

  // Minus
  drawMatchSegment(ctx, 152, 128, 198, 128);

  drawMatchDigit(ctx, '2', 238, 76);

  // Equals
  drawMatchSegment(ctx, 336, 114, 382, 114);
  drawMatchSegment(ctx, 336, 142, 382, 142);

  drawMatchDigit(ctx, '3', 422, 76);

  ctx.fillStyle = '#00e5ff';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Переложите всего 1 спичку, чтобы равенство стало верным', 280, 232);
}

function drawThreeDoors(ctx: CanvasRenderingContext2D) {
  drawRoundedBox(ctx, 90, 14, 380, 32, 9, '#192047', '#ffd154', 1.6);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Правдива ровно ОДНА табличка, две другие лгут', 280, 31);

  const doors = [
    { num: '1', l1: 'Приз', l2: 'ЗДЕСЬ', color: '#00e5ff' },
    { num: '2', l1: 'Приз', l2: 'НЕ ЗДЕСЬ', color: '#ff3df0' },
    { num: '3', l1: 'Приз НЕ за', l2: 'дверью 1', color: '#22ff99' },
  ];

  doors.forEach((d, idx) => {
    const x = 36 + idx * 174;
    drawRoundedBox(ctx, x, 64, 140, 192, 14, '#101733', d.color, 2.2);

    ctx.fillStyle = d.color;
    ctx.font = '700 26px monospace';
    ctx.fillText(`№ ${d.num}`, x + 70, 96);

    drawRoundedBox(ctx, x + 12, 126, 116, 78, 10, '#070914', 'rgba(139,159,245,0.4)', 1.3);
    ctx.fillStyle = '#f6f8ff';
    ctx.font = '700 14px sans-serif';
    ctx.fillText(d.l1, x + 70, 154);
    ctx.fillText(d.l2, x + 70, 178);

    // Door handle
    ctx.fillStyle = '#ffd154';
    ctx.beginPath();
    ctx.arc(x + 118, 228, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawDigitLoops(ctx: CanvasRenderingContext2D) {
  const rows = [
    { left: '8 8 0 9', right: '6' },
    { left: '7 1 1 1', right: '0' },
    { left: '2 1 7 2', right: '0' },
    { left: '6 6 6 6', right: '4' },
    { left: '9 3 1 2', right: '1' },
    { left: '8 0 9 6', right: '?', target: true },
  ];

  rows.forEach((r, idx) => {
    const col = idx % 2;
    const rowIdx = Math.floor(idx / 2);
    const x = 34 + col * 260;
    const y = 26 + rowIdx * 78;
    const border = r.target ? '#ffd154' : 'rgba(0,229,255,0.45)';
    drawRoundedBox(ctx, x, y, 232, 60, 12, '#101733', border, r.target ? 2.4 : 1.5);

    ctx.fillStyle = '#f6f8ff';
    ctx.font = '700 22px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${r.left}  =`, x + 22, y + 31);

    ctx.fillStyle = r.target ? '#ffd154' : '#22ff99';
    ctx.font = '700 26px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(r.right, x + 210, y + 31);
  });
}

function drawDarkSocks(ctx: CanvasRenderingContext2D) {
  drawRoundedBox(ctx, 32, 26, 496, 228, 16, '#0d1226', '#8b9ff5', 2);

  ctx.fillStyle = '#d4def7';
  ctx.font = '700 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Тёмный ящик (вы берёте носки вслепую)', 280, 56);

  const piles = [
    { label: '6 красных', color: '#ff2e63', x: 112 },
    { label: '8 синих', color: '#00e5ff', x: 280 },
    { label: '10 белых', color: '#f6f8ff', x: 448 },
  ];

  piles.forEach((p) => {
    drawRoundedBox(ctx, p.x - 66, 86, 132, 108, 12, '#070914', p.color, 2);

    // Draw stylized sock shape
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(p.x - 16, 100, 22, 42, 6);
    ctx.roundRect(p.x - 16, 132, 36, 18, 8);
    ctx.fill();

    ctx.fillStyle = p.color;
    ctx.font = '700 14px sans-serif';
    ctx.fillText(p.label, p.x, 174);
  });

  ctx.fillStyle = '#ffd154';
  ctx.font = '700 14px sans-serif';
  ctx.fillText('Минимум носков для 100% пары одного цвета: ?', 280, 226);
}

function drawCoinScale(ctx: CanvasRenderingContext2D) {
  // 9 coins on left
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = 64 + col * 58;
    const cy = 64 + row * 62;
    ctx.fillStyle = '#ffb800';
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe494';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#070914';
    ctx.font = '700 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), cx, cy + 1);
  }

  ctx.fillStyle = '#ffd154';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('1 из 9 — чуть легче', 122, 244);

  // Scale on right
  drawRoundedBox(ctx, 260, 28, 272, 222, 14, '#101733', '#00e5ff', 1.8);
  ctx.strokeStyle = '#7ef3ff';
  ctx.lineWidth = 3;
  // Pillar
  ctx.beginPath();
  ctx.moveTo(396, 198);
  ctx.lineTo(396, 86);
  ctx.moveTo(344, 198);
  ctx.lineTo(448, 198);
  // Tilted beam
  ctx.moveTo(306, 98);
  ctx.lineTo(486, 74);
  ctx.stroke();

  // Left pan (lower)
  ctx.beginPath();
  ctx.moveTo(286, 150);
  ctx.lineTo(326, 150);
  ctx.moveTo(306, 98);
  ctx.lineTo(286, 150);
  ctx.moveTo(306, 98);
  ctx.lineTo(326, 150);
  ctx.stroke();

  // Right pan (higher)
  ctx.beginPath();
  ctx.moveTo(466, 126);
  ctx.lineTo(506, 126);
  ctx.moveTo(486, 74);
  ctx.lineTo(466, 126);
  ctx.moveTo(486, 74);
  ctx.lineTo(506, 126);
  ctx.stroke();

  ctx.fillStyle = '#80ffc4';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('Чашечные весы без гирь', 396, 226);
}

function drawSnailWell(ctx: CanvasRenderingContext2D) {
  // Well shaft
  drawRoundedBox(ctx, 64, 24, 140, 232, 8, '#0d1226', '#00e5ff', 2);

  // Depth markers
  for (let m = 0; m <= 10; m += 2) {
    const y = 242 - m * 20;
    ctx.strokeStyle = 'rgba(139,159,245,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(84, y);
    ctx.stroke();

    ctx.fillStyle = m === 10 ? '#22ff99' : '#9eb0db';
    ctx.font = '700 11px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${m}м`, 54, y);
  }

  // Snail at bottom
  ctx.fillStyle = '#ffd154';
  ctx.beginPath();
  ctx.arc(134, 224, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff2e63';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#22ff99';
  ctx.font = '700 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ВЕРХ (10 м)', 134, 14);

  // Rules cards on right
  drawRoundedBox(ctx, 236, 36, 296, 60, 12, '#101733', '#ffd154', 1.8);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Днём:  + 3 метра вверх', 260, 67);

  drawRoundedBox(ctx, 236, 110, 296, 60, 12, '#101733', '#38bdf8', 1.8);
  ctx.fillStyle = '#7ef3ff';
  ctx.font = '700 16px sans-serif';
  ctx.fillText('Ночью: − 2 метра вниз', 260, 141);

  drawRoundedBox(ctx, 236, 184, 296, 60, 12, 'rgba(34,255,153,0.1)', '#22ff99', 1.8);
  ctx.fillStyle = '#80ffc4';
  ctx.font = '700 14px sans-serif';
  ctx.fillText('На какой день достигнет 10 м?', 260, 215);
}

function drawDiamondPattern(ctx: CanvasRenderingContext2D) {
  const items = [
    { top: '4', left: '3', right: '5', center: '17', color: '#00e5ff' },
    { top: '6', left: '2', right: '7', center: '19', color: '#ff3df0' },
    { top: '5', left: '4', right: '9', center: '?', color: '#ffd154' },
  ];

  items.forEach((d, idx) => {
    const cx = 104 + idx * 176;
    const cy = 140;

    // Diamond lines
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 72);
    ctx.lineTo(cx + 62, cy);
    ctx.lineTo(cx, cy + 72);
    ctx.lineTo(cx - 62, cy);
    ctx.closePath();
    ctx.stroke();

    const nodes = [
      { x: cx, y: cy - 72, val: d.top, r: 22, bg: '#101733', fg: '#f6f8ff' },
      { x: cx - 54, y: cy, val: d.left, r: 22, bg: '#101733', fg: '#f6f8ff' },
      { x: cx + 54, y: cy, val: d.right, r: 22, bg: '#101733', fg: '#f6f8ff' },
      {
        x: cx,
        y: cy,
        val: d.center,
        r: 26,
        bg: d.center === '?' ? 'rgba(255,209,84,0.2)' : '#070914',
        fg: d.color,
      },
    ];

    nodes.forEach((n) => {
      ctx.fillStyle = n.bg;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = n.fg;
      ctx.font = '700 18px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.val, n.x, n.y + 1);
    });
  });
}

function drawFourHouses(ctx: CanvasRenderingContext2D) {
  for (let i = 1; i <= 4; i++) {
    const x = 32 + (i - 1) * 130;
    const isTarget = i === 3;
    const border = isTarget ? '#ffd154' : '#00e5ff';

    // Roof
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.2;
    ctx.fillStyle = '#101733';
    ctx.beginPath();
    ctx.moveTo(x + 54, 24);
    ctx.lineTo(x + 108, 62);
    ctx.lineTo(x, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawRoundedBox(ctx, x + 8, 62, 92, 76, 8, '#101733', border, isTarget ? 2.4 : 1.6);
    ctx.fillStyle = isTarget ? '#ffd154' : '#7ef3ff';
    ctx.font = '700 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`№ ${i}`, x + 54, 88);

    ctx.fillStyle = isTarget ? '#ffd154' : '#9eb0db';
    ctx.font = '700 14px sans-serif';
    ctx.fillText(isTarget ? 'КТО?' : '—', x + 54, 118);
  }

  drawRoundedBox(ctx, 26, 158, 508, 46, 10, '#101733', '#22ff99', 1.6);
  ctx.fillStyle = '#80ffc4';
  ctx.font = '600 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('1) Ева живёт левее Даши, но правее Амира.', 44, 182);

  drawRoundedBox(ctx, 26, 214, 508, 46, 10, '#101733', '#ff3df0', 1.6);
  ctx.fillStyle = '#ffb3fa';
  ctx.fillText('2) Тимур не рядом с Амиром; его дом чётный, но НЕ №2.', 44, 238);
}

function drawTournamentGraph(ctx: CanvasRenderingContext2D) {
  const cx = 175;
  const cy = 140;
  const r = 92;
  const pts: { x: number; y: number }[] = [];

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }

  // Draw all 15 handshake/match edges
  ctx.strokeStyle = 'rgba(0,229,255,0.42)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[j].x, pts[j].y);
      ctx.stroke();
    }
  }

  pts.forEach((p, idx) => {
    ctx.fillStyle = '#101733';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = idx % 2 === 0 ? '#ffd154' : '#ff3df0';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = '#f6f8ff';
    ctx.font = '700 15px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), p.x, p.y + 1);
  });

  drawRoundedBox(ctx, 310, 62, 224, 156, 14, '#101733', '#ffd154', 2);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 16px sans-serif';
  ctx.fillText('6 шахматистов', 422, 98);
  ctx.fillStyle = '#d4def7';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('Каждый с каждым', 422, 128);
  ctx.fillText('ровно по 1 партии', 422, 148);
  ctx.fillStyle = '#22ff99';
  ctx.font = '700 20px monospace';
  ctx.fillText('Всего: ? игр', 422, 186);
}

function drawRocketIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.fillStyle = '#ff2e63';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.lineTo(cx + 10, cy + 6);
  ctx.lineTo(cx - 10, cy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd154';
  ctx.fillRect(cx - 4, cy + 6, 8, 7);
}

function drawBatteryIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  drawRoundedBox(ctx, cx - 10, cy - 12, 20, 26, 4, '#070914', '#22ff99', 2);
  ctx.fillStyle = '#22ff99';
  ctx.fillRect(cx - 5, cy - 16, 10, 4);
  ctx.fillRect(cx - 6, cy - 5, 12, 14);
}

function drawBoltIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.fillStyle = '#00e5ff';
  ctx.beginPath();
  ctx.moveTo(cx + 2, cy - 14);
  ctx.lineTo(cx - 8, cy + 2);
  ctx.lineTo(cx, cy + 2);
  ctx.lineTo(cx - 3, cy + 14);
  ctx.lineTo(cx + 8, cy - 2);
  ctx.lineTo(cx, cy - 2);
  ctx.closePath();
  ctx.fill();
}

function drawIconAlgebra(ctx: CanvasRenderingContext2D) {
  const rowYs = [42, 104, 166, 228];
  rowYs.forEach((y, idx) => {
    drawRoundedBox(
      ctx,
      30,
      y - 24,
      500,
      48,
      10,
      '#101733',
      idx === 3 ? '#ffd154' : 'rgba(139,159,245,0.35)',
      idx === 3 ? 2.2 : 1.3
    );
  });

  ctx.fillStyle = '#f6f8ff';
  ctx.font = '700 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Row 1: Rocket + Rocket + Rocket = 30
  drawRocketIcon(ctx, 90, rowYs[0]);
  ctx.fillText('+', 135, rowYs[0]);
  drawRocketIcon(ctx, 180, rowYs[0]);
  ctx.fillText('+', 225, rowYs[0]);
  drawRocketIcon(ctx, 270, rowYs[0]);
  ctx.fillText('=   30', 390, rowYs[0]);

  // Row 2: Rocket + Battery + Battery = 18
  drawRocketIcon(ctx, 90, rowYs[1]);
  ctx.fillText('+', 135, rowYs[1]);
  drawBatteryIcon(ctx, 180, rowYs[1]);
  ctx.fillText('+', 225, rowYs[1]);
  drawBatteryIcon(ctx, 270, rowYs[1]);
  ctx.fillText('=   18', 390, rowYs[1]);

  // Row 3: Battery - 2 Bolts = 2
  drawBatteryIcon(ctx, 90, rowYs[2]);
  ctx.fillText('−', 135, rowYs[2]);
  drawBoltIcon(ctx, 174, rowYs[2]);
  drawBoltIcon(ctx, 196, rowYs[2]);
  ctx.fillText('=    2', 390, rowYs[2]);

  // Row 4: 1 Bolt + Rocket * Battery = ?
  drawBoltIcon(ctx, 90, rowYs[3]);
  ctx.fillText('+', 135, rowYs[3]);
  drawRocketIcon(ctx, 180, rowYs[3]);
  ctx.fillStyle = '#ff3df0';
  ctx.fillText('×', 225, rowYs[3]);
  drawBatteryIcon(ctx, 270, rowYs[3]);
  ctx.fillStyle = '#ffd154';
  ctx.fillText('=    ?', 390, rowYs[3]);
}

function drawBrothersAge(ctx: CanvasRenderingContext2D) {
  drawRoundedBox(ctx, 28, 52, 224, 172, 14, '#101733', '#00e5ff', 2);
  ctx.fillStyle = '#7ef3ff';
  ctx.font = '700 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('СЕЙЧАС', 140, 84);
  ctx.fillStyle = '#f6f8ff';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('Брат 1 + Брат 2', 140, 128);
  ctx.fillStyle = '#22ff99';
  ctx.font = '700 28px monospace';
  ctx.fillText('= 14 лет', 140, 174);

  // Arrow +5 years
  ctx.strokeStyle = '#ffd154';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(260, 138);
  ctx.lineTo(298, 138);
  ctx.lineTo(288, 128);
  ctx.moveTo(298, 138);
  ctx.lineTo(288, 148);
  ctx.stroke();

  ctx.fillStyle = '#ffd154';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('+5 лет', 279, 112);

  drawRoundedBox(ctx, 308, 52, 224, 172, 14, '#101733', '#ffd154', 2.2);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 15px sans-serif';
  ctx.fillText('ЧЕРЕЗ 5 ЛЕТ', 420, 84);
  ctx.fillStyle = '#f6f8ff';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('Сумма их возрастов', 420, 128);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 28px monospace';
  ctx.fillText('= ? лет', 420, 174);
}

function drawRopeCuts(ctx: CanvasRenderingContext2D) {
  drawRoundedBox(ctx, 46, 86, 468, 56, 10, '#161d38', '#00e5ff', 2.2);

  for (let i = 1; i <= 5; i++) {
    const cx = 46 + i * 78;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#ff2e63';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, 66);
    ctx.lineTo(cx, 162);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (let p = 0; p < 6; p++) {
    ctx.fillStyle = '#7ef3ff';
    ctx.font = '700 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${p + 1}`, 46 + p * 78 + 39, 114);
  }

  drawRoundedBox(ctx, 90, 188, 380, 56, 12, '#101733', '#ffd154', 1.8);
  ctx.fillStyle = '#ffd154';
  ctx.font = '700 14px sans-serif';
  ctx.fillText('6 равных частей · 1 разрез = 4 минуты', 280, 208);
  ctx.fillStyle = '#f6f8ff';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('Сколько минут займёт вся работа?', 280, 229);
}

function drawCryptarithm(ctx: CanvasRenderingContext2D) {
  drawRoundedBox(ctx, 95, 22, 370, 234, 16, '#101733', '#ff3df0', 2);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 36px monospace';

  // First row: А Б
  ctx.fillStyle = '#00e5ff';
  ctx.fillText('А', 260, 74);
  ctx.fillStyle = '#ffd154';
  ctx.fillText('Б', 312, 74);

  // Second row: + Б
  ctx.fillStyle = '#f6f8ff';
  ctx.fillText('+', 206, 126);
  ctx.fillStyle = '#ffd154';
  ctx.fillText('Б', 312, 126);

  // Line
  ctx.strokeStyle = '#8b9ff5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(186, 156);
  ctx.lineTo(348, 156);
  ctx.stroke();

  // Result row: Б А
  ctx.fillStyle = '#ffd154';
  ctx.fillText('Б', 260, 192);
  ctx.fillStyle = '#00e5ff';
  ctx.fillText('А', 312, 192);

  ctx.fillStyle = '#80ffc4';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('А ≠ Б (разные цифры от 1 до 9). Найдите АБ!', 280, 234);
}

export default function PuzzleVisualCanvas({
  puzzleId,
  visualKind,
}: PuzzleVisualCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawBackgroundGrid(ctx);

    switch (visualKind) {
      case 'mastermindLock':
        drawMastermindLock(ctx);
        break;
      case 'truthLiars':
        drawTruthLiars(ctx);
        break;
      case 'mislabelledBoxes':
        drawMislabelledBoxes(ctx);
        break;
      case 'lilyPond':
        drawLilyPond(ctx);
        break;
      case 'mirrorClock':
        drawMirrorClock(ctx);
        break;
      case 'bridgeTorch':
        drawBridgeTorch(ctx);
        break;
      case 'matchsticks':
        drawMatchsticks(ctx);
        break;
      case 'threeDoors':
        drawThreeDoors(ctx);
        break;
      case 'digitLoops':
        drawDigitLoops(ctx);
        break;
      case 'darkSocks':
        drawDarkSocks(ctx);
        break;
      case 'coinScale':
        drawCoinScale(ctx);
        break;
      case 'snailWell':
        drawSnailWell(ctx);
        break;
      case 'diamondPattern':
        drawDiamondPattern(ctx);
        break;
      case 'fourHouses':
        drawFourHouses(ctx);
        break;
      case 'tournamentGraph':
        drawTournamentGraph(ctx);
        break;
      case 'iconAlgebra':
        drawIconAlgebra(ctx);
        break;
      case 'brothersAge':
        drawBrothersAge(ctx);
        break;
      case 'ropeCuts':
        drawRopeCuts(ctx);
        break;
      case 'cryptarithm':
        drawCryptarithm(ctx);
        break;
    }
  }, [puzzleId, visualKind]);

  return (
    <div className="mb-4 select-none">
      <div className="overflow-hidden rounded-xl border border-[#00e5ff]/45 bg-[#070914] shadow-[inset_0_0_24px_rgba(0,229,255,0.1)]">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          aria-label={`Схема логической головоломки №${puzzleId}`}
          className="block aspect-[2/1] w-full select-none"
        />
      </div>
    </div>
  );
}
