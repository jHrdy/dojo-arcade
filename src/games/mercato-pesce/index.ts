import { LOGICAL_HEIGHT, LOGICAL_WIDTH, createLogicalCanvas } from '../../core/canvas';
import { EffectsManager } from '../../core/fx';
import { tr } from '../../core/i18n';
import { InputManager } from '../../core/input';
import { GameLoop } from '../../core/loop';
import type { GameContext, GameInstance, GameModule } from '../../core/types';
import { createTouchOverlay } from '../../ui/TouchOverlay';
import {
  CATCH_SPECS,
  MERCATO_LEVELS,
  buildMercatoShareText,
  computeMercatoRank,
  evaluateBasketCatch,
  generateDailyMercatoLevel,
  generateMarketOrder,
  type CatchKind,
  type MarketOrder,
  type OrderFishKind
} from './logic';

const GAME_ID = 'mercato-pesce';
const PIER_Y = 468;
const BASKET_HALF_W = 46;

const ICON_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M12 34 C22 18, 42 18, 52 34 C42 46, 22 46, 12 34 Z" fill="#38BDF8"/>
  <path d="M50 34 L60 24 V44 Z" fill="#0284C7"/>
  <circle cx="22" cy="31" r="3" fill="#0F172A"/>
  <path d="M6 52 Q20 46 32 52 T58 52 V58 H6 Z" fill="#06B6D4"/>
</svg>`;

interface TossedCatch {
  kind: CatchKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
}

export const mercatoPesceGame: GameModule = {
  meta: {
    id: GAME_ID,
    title: { cs: 'Mercato del Pesce', en: 'Mercato del Pesce' },
    subtitle: { cs: 'Italský rybí trh na benátském molu', en: 'Italian Harbor Fish Market' },
    description: {
      cs: 'Rybáři hází z loděk čerstvý úlovek. Chytej do koše správné ryby podle objednávek Nonny a šéfkuchařů, vyhni se botám a inkoustu chobotnic!',
      en: 'Fishermen toss fresh catch from harbor boats. Catch the right seafood for Nonna & chefs, dodge old boots, and watch out for octopus ink!'
    },
    category: 'action',
    region: 'it',
    tags: [
      { cs: 'Rybí trh', en: 'Fish Market' },
      { cs: 'Benátky', en: 'Venice' },
      { cs: 'Reflexy', en: 'Reflex' }
    ],
    accentColor: '#0ea5e9',
    iconSvg: ICON_SVG,
    supportsDaily: true,
    supportsCampaign: true,
    supportsEndless: true,
    totalLevels: MERCATO_LEVELS.length,
    controls: {
      desktop: {
        cs: 'A / D (nebo ←/→) či pohyb myši = posun koše po molu.',
        en: 'A / D (or ←/→) or move mouse to slide your basket along the pier.'
      },
      mobile: {
        cs: 'Táhni prstem po obrazovce nebo použij šipky ◀ ▶ dole.',
        en: 'Drag finger across screen or use ◀ ▶ buttons below.'
      }
    },
    howToPlay: [
      {
        cs: 'Nahoře vidíš aktuální objednávku zákazníka — chytej do koše přesně tyto ryby a plody moře!',
        en: 'Watch the current buyer order at the top — catch those exact fish & seafood in your basket!'
      },
      {
        cs: 'Zlatý tuňák doplní jakoukoliv chybějící položku za €45. Dokončená objednávka dává spropitné +€50.',
        en: 'Golden Tuna fills any missing order slot for €45. Completing an order awards a +€50 tip.'
      },
      {
        cs: 'Staré boty a mořští ježci ubírají život. Nechtěná chobotnice vystříkne černý inkoust na obrazovku!',
        en: 'Old boots and sea urchins cost a life. Catching an unwanted octopus splashes ink on screen!'
      }
    ]
  },

  getDailyStatus(storage, dateKey) {
    const rec = storage.getDailyResult(GAME_ID, dateKey);
    if (!rec) {
      return { completed: false, label: { cs: 'Denní úlovek', en: 'Daily Catch' } };
    }
    return {
      completed: true,
      won: rec.won,
      label: rec.won
        ? { cs: `Splněno • ${rec.summary}`, en: `Cleared • ${rec.summary}` }
        : { cs: `Trh zavřel`, en: `Market Closed` }
    };
  },

  mount(ctx: GameContext): GameInstance {
    const canvasHandle = createLogicalCanvas(ctx.container);
    const input = new InputManager(canvasHandle.toLogical, canvasHandle.canvas);
    const fx = new EffectsManager();

    const touchOverlay = createTouchOverlay(
      ctx.container,
      input,
      ctx.lang,
      [],
      [],
      {
        leftMode: 'dpad-lr',
        hint: {
          cs: 'Táhni prstem přímo po obrazovce nebo posouvej ◀ ▶ pro pohyb koše',
          en: 'Drag finger directly on screen or slide ◀ ▶ to move your basket'
        }
      }
    );

    const config =
      ctx.mode === 'daily'
        ? generateDailyMercatoLevel(ctx.rng)
        : ctx.mode === 'campaign'
          ? MERCATO_LEVELS[Math.min(ctx.level - 1, MERCATO_LEVELS.length - 1)]!
          : {
              ...MERCATO_LEVELS[1]!,
              title: { cs: 'Nekonečný trh', en: 'Endless Market' },
              targetEur: 99999,
              timeLimitSec: 999
            };

    let basketX = LOGICAL_WIDTH / 2;
    let useMouseFollow = false;
    let eur = 0;
    let lives = 3;
    let ordersDone = 0;
    let combo = 0;
    let timeLeft = config.timeLimitSec;
    let inkTimer = 0;
    let waterPhase = 0;
    let spawnTimer = 0.5;
    let finished = false;
    let order: MarketOrder = generateMarketOrder(ctx.rng, config.orderSize);
    let catches: TossedCatch[] = [];

    const onPointerControl = (e: PointerEvent) => {
      const pt = canvasHandle.toLogical(e.clientX, e.clientY);
      if (pt.y > 70) {
        useMouseFollow = true;
        basketX = Math.max(60, Math.min(LOGICAL_WIDTH - 60, pt.x));
      }
    };
    canvasHandle.canvas.addEventListener('pointerdown', onPointerControl);
    canvasHandle.canvas.addEventListener('pointermove', onPointerControl);

    const resetRun = () => {
      basketX = LOGICAL_WIDTH / 2;
      eur = 0;
      lives = 3;
      ordersDone = 0;
      combo = 0;
      timeLeft = config.timeLimitSec;
      inkTimer = 0;
      spawnTimer = 0.45;
      finished = false;
      order = generateMarketOrder(ctx.rng, config.orderSize);
      catches = [];
    };

    resetRun();

    const finishRun = (won: boolean) => {
      if (finished) return;
      finished = true;
      loop.setPaused(true);
      const rank = computeMercatoRank(won, eur, config.targetEur);
      const summary = `€${eur}`;

      ctx.onComplete({
        won,
        mode: ctx.mode,
        level: ctx.level,
        score: eur * 5 + ordersDone * 100,
        rank,
        summary,
        stats: [
          { label: { cs: 'Tržba', en: 'Earnings' }, value: `€${eur}` },
          { label: { cs: 'Splněné objednávky', en: 'Orders Filled' }, value: String(ordersDone) }
        ],
        shareText: buildMercatoShareText(
          ctx.mode,
          ctx.dailyNumber,
          ctx.level,
          won,
          eur,
          ordersDone,
          ctx.lang
        )
      });
    };

    const spawnCatch = () => {
      const missing = order.items.filter((i) => !i.filled).map((i) => i.kind);
      let kind: CatchKind;
      const roll = ctx.rng.next();
      if (roll < config.hazardChance) {
        kind = ctx.rng.chance(0.55) ? 'boot' : 'urchin';
      } else if (roll < config.hazardChance + 0.06) {
        kind = 'golden_tuna';
      } else if (missing.length > 0 && ctx.rng.chance(0.58)) {
        kind = ctx.rng.pick(missing);
      } else {
        const pool: OrderFishKind[] = ['tuna', 'sardine', 'shrimp', 'octopus'];
        kind = ctx.rng.pick(pool);
      }

      const fromLeftBoat = ctx.rng.chance(0.5);
      const startX = fromLeftBoat ? 115 : LOGICAL_WIDTH - 115;
      const startY = 235;
      const targetX = ctx.rng.float(110, LOGICAL_WIDTH - 110);
      const flightTime = ctx.rng.float(1.25, 1.65);
      const grav = 460;
      const vx = (targetX - startX) / flightTime;
      const vy = (PIER_Y - startY - 0.5 * grav * flightTime * flightTime) / flightTime;

      catches.push({
        kind,
        x: startX,
        y: startY,
        vx,
        vy,
        rot: 0,
        vrot: ctx.rng.float(-4, 4)
      });
    };

    const loop = new GameLoop({
      update(dt) {
        if (finished) return;
        waterPhase += dt * 2.2;
        if (inkTimer > 0) inkTimer = Math.max(0, inkTimer - dt);

        if (ctx.mode !== 'endless') {
          timeLeft -= dt;
          if (timeLeft <= 0) {
            timeLeft = 0;
            finishRun(eur >= config.targetEur);
            return;
          }
        }

        // Keyboard movement overrides mouse follow when pressed
        let moveDir = 0;
        if (input.isAnyDown(['KeyA', 'ArrowLeft'])) moveDir -= 1;
        if (input.isAnyDown(['KeyD', 'ArrowRight'])) moveDir += 1;
        if (moveDir !== 0) {
          useMouseFollow = false;
          basketX += moveDir * 440 * dt;
        } else if (useMouseFollow && input.pointerDown) {
          basketX = input.pointerX;
        }
        basketX = Math.max(60, Math.min(LOGICAL_WIDTH - 60, basketX));

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnCatch();
          spawnTimer = config.spawnInterval * ctx.rng.float(0.75, 1.2);
        }

        for (let i = catches.length - 1; i >= 0; i--) {
          const c = catches[i]!;
          c.vy += 460 * dt;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.rot += c.vrot * dt;

          // Basket collision
          const inBasketY = c.y >= PIER_Y - 26 && c.y <= PIER_Y + 14 && c.vy > 0;
          const inBasketX = Math.abs(c.x - basketX) <= BASKET_HALF_W + 10;

          if (inBasketY && inBasketX) {
            const outcome = evaluateBasketCatch(c.kind, order);
            if (outcome.type === 'hazard') {
              lives -= 1;
              combo = 0;
              ctx.audio.play('hitHeavy');
              fx.shake(9, 0.2);
              fx.spawnBurst(c.x, PIER_Y - 12, '#ef4444', 16, 220);
              fx.spawnText(c.x, PIER_Y - 38, '💥 -1 ❤️', '#fb7185', 20);
              if (lives <= 0) {
                finishRun(false);
                return;
              }
            } else if (outcome.type === 'order_match') {
              combo += 1;
              const gained = outcome.eur + Math.min(15, combo * 2);
              eur += gained;
              ctx.audio.play(c.kind === 'golden_tuna' ? 'parry' : 'pop');
              fx.spawnBurst(c.x, PIER_Y - 10, CATCH_SPECS[c.kind].color, 12, 180);
              fx.spawnText(c.x, PIER_Y - 36, `+€${gained}`, '#6ee7b7', 19);

              if (outcome.orderCompleted) {
                ordersDone += 1;
                eur += 50;
                ctx.audio.play('win');
                fx.spawnBurst(LOGICAL_WIDTH / 2, 110, '#fde047', 20, 240);
                fx.spawnText(
                  LOGICAL_WIDTH / 2,
                  150,
                  ctx.lang === 'cs' ? '🇮🇹 OBJEDNÁVKA HOTOVA! +€50' : '🇮🇹 ORDER FILLED! +€50',
                  '#fde047',
                  22
                );
                order = generateMarketOrder(ctx.rng, config.orderSize);
              }

              if (ctx.mode !== 'endless' && eur >= config.targetEur) {
                finishRun(true);
                return;
              }
            } else if (outcome.type === 'octopus_ink') {
              inkTimer = 2.6;
              combo = 0;
              ctx.audio.play('sizzle');
              fx.spawnText(
                c.x,
                PIER_Y - 36,
                ctx.lang === 'cs' ? '🦑 INKOUST!' : '🦑 INK SPLAT!',
                '#c084fc',
                19
              );
            } else {
              combo = 0;
              ctx.audio.play('bounce');
              fx.spawnText(
                c.x,
                PIER_Y - 32,
                ctx.lang === 'cs' ? 'Není v objednávce' : 'Not ordered',
                '#94a3b8',
                14
              );
            }

            catches.splice(i, 1);
            continue;
          }

          if (c.y > LOGICAL_HEIGHT + 40) {
            catches.splice(i, 1);
          }
        }

        fx.update(dt);
        input.endFrame(dt);
      },

      render() {
        const g = canvasHandle.ctx;
        g.save();
        g.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Sunrise harbor sky
        const sky = g.createLinearGradient(0, 0, 0, 260);
        sky.addColorStop(0, config.skyTop);
        sky.addColorStop(1, config.skyBot);
        g.fillStyle = sky;
        g.fillRect(0, 0, LOGICAL_WIDTH, 265);

        // Venetian pastel waterfront buildings
        const facades = ['#fb923c', '#facc15', '#f87171', '#fbbf24', '#f472b6', '#fb923c'];
        for (let i = 0; i < 6; i++) {
          const bx = i * 160;
          g.fillStyle = facades[i]!;
          g.fillRect(bx + 6, 128 + (i % 2) * 14, 148, 130);
          g.fillStyle = 'rgba(15, 23, 42, 0.45)';
          g.fillRect(bx + 30, 158, 22, 32);
          g.fillRect(bx + 102, 158, 22, 32);
        }

        fx.applyShake(g);

        // Mediterranean Water
        g.fillStyle = '#0369a1';
        g.fillRect(0, 240, LOGICAL_WIDTH, 240);
        g.strokeStyle = 'rgba(186, 230, 253, 0.25)';
        g.lineWidth = 2;
        for (let wy = 265; wy < 440; wy += 28) {
          g.beginPath();
          for (let x = 0; x <= LOGICAL_WIDTH; x += 24) {
            const y = wy + Math.sin(x * 0.03 + waterPhase + wy) * 4;
            if (x === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }

        // Two bobbing fishing boats on left & right
        drawBoat(g, 110, 248 + Math.sin(waterPhase) * 4, 1);
        drawBoat(g, LOGICAL_WIDTH - 110, 248 + Math.cos(waterPhase) * 4, -1);

        // Wooden Pier
        g.fillStyle = '#78350f';
        g.fillRect(0, PIER_Y + 8, LOGICAL_WIDTH, LOGICAL_HEIGHT - PIER_Y);
        g.fillStyle = '#92400e';
        g.fillRect(0, PIER_Y + 8, LOGICAL_WIDTH, 10);

        // Wicker Basket
        drawBasket(g, basketX, PIER_Y);

        // Flying Seafood & Hazards
        for (const c of catches) {
          drawCatchItem(g, c);
        }

        // Octopus Ink Splat Overlay
        if (inkTimer > 0) {
          const alpha = Math.min(0.84, inkTimer * 0.45);
          g.fillStyle = `rgba(15, 10, 28, ${alpha})`;
          g.beginPath();
          g.arc(320, 290, 95, 0, Math.PI * 2);
          g.arc(440, 260, 75, 0, Math.PI * 2);
          g.arc(620, 310, 88, 0, Math.PI * 2);
          g.fill();
        }

        // Top HUD + Order Ticket
        g.fillStyle = 'rgba(11, 15, 23, 0.86)';
        g.fillRect(0, 0, LOGICAL_WIDTH, 82);

        g.textAlign = 'left';
        g.fillStyle = '#f8fafc';
        g.font = '800 16px system-ui, sans-serif';
        g.fillText(`❤️ ${'●'.repeat(Math.max(0, lives))}${'○'.repeat(Math.max(0, 3 - lives))}`, 22, 30);
        g.fillStyle = '#6ee7b7';
        g.font = '800 16px monospace';
        g.fillText(
          `€${eur}${ctx.mode === 'endless' ? '' : ` / €${config.targetEur}`}`,
          22,
          58
        );

        // Current Buyer Order Center
        g.textAlign = 'center';
        g.fillStyle = '#fde047';
        g.font = '800 13px system-ui, sans-serif';
        g.fillText(tr(order.buyer, ctx.lang), LOGICAL_WIDTH / 2, 22);

        const chipW = 78;
        const totalW = order.items.length * (chipW + 8);
        let cx = LOGICAL_WIDTH / 2 - totalW / 2;
        for (const it of order.items) {
          const spec = CATCH_SPECS[it.kind];
          g.fillStyle = it.filled ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255,255,255,0.08)';
          g.strokeStyle = it.filled ? '#10b981' : spec.color;
          g.lineWidth = 2;
          g.beginPath();
          g.roundRect(cx, 30, chipW, 42, 8);
          g.fill();
          g.stroke();

          g.fillStyle = it.filled ? '#6ee7b7' : '#f8fafc';
          g.font = '800 12px system-ui, sans-serif';
          g.fillText(it.filled ? '✓' : tr(spec.label, ctx.lang), cx + chipW / 2, 56);
          cx += chipW + 8;
        }

        g.textAlign = 'right';
        g.fillStyle = timeLeft < 12 ? '#fb7185' : '#e2e8f0';
        g.font = '800 18px monospace';
        g.fillText(
          ctx.mode === 'endless' ? `📦 ${ordersDone}` : `⏱ ${Math.ceil(timeLeft)}s`,
          LOGICAL_WIDTH - 22,
          34
        );
        g.font = '700 12px system-ui, sans-serif';
        g.fillStyle = '#94a3b8';
        g.fillText(tr(config.title, ctx.lang), LOGICAL_WIDTH - 22, 58);

        fx.render(g);
        g.restore();
      }
    });

    loop.start();

    return {
      destroy() {
        loop.stop();
        canvasHandle.canvas.removeEventListener('pointerdown', onPointerControl);
        canvasHandle.canvas.removeEventListener('pointermove', onPointerControl);
        input.destroy();
        touchOverlay.destroy();
        canvasHandle.destroy();
      },
      pause() {
        loop.setPaused(true);
      },
      resume() {
        loop.setPaused(false);
      },
      restart() {
        resetRun();
        loop.setPaused(false);
      }
    };
  }
};

function drawBoat(g: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1): void {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = '#f8fafc';
  g.beginPath();
  g.moveTo(-54, -8);
  g.lineTo(54, -8);
  g.lineTo(38, 16);
  g.lineTo(-42, 16);
  g.closePath();
  g.fill();
  g.fillStyle = '#dc2626';
  g.fillRect(-48, -2, 92, 6);
  // Fisherman silhouette
  g.fillStyle = '#1e293b';
  g.fillRect(-10, -28, 18, 20);
  g.fillStyle = '#fde68a';
  g.beginPath();
  g.arc(-1, -34, 8, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawBasket(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#d97706';
  g.beginPath();
  g.moveTo(-BASKET_HALF_W, -18);
  g.lineTo(BASKET_HALF_W, -18);
  g.lineTo(BASKET_HALF_W - 10, 14);
  g.lineTo(-BASKET_HALF_W + 10, 14);
  g.closePath();
  g.fill();
  g.strokeStyle = '#78350f';
  g.lineWidth = 3;
  g.stroke();
  // Rim
  g.fillStyle = '#f59e0b';
  g.fillRect(-BASKET_HALF_W - 4, -22, (BASKET_HALF_W + 4) * 2, 7);
  g.restore();
}

function drawCatchItem(g: CanvasRenderingContext2D, c: TossedCatch): void {
  const spec = CATCH_SPECS[c.kind];
  g.save();
  g.translate(c.x, c.y);
  g.rotate(c.rot);

  if (c.kind === 'tuna' || c.kind === 'golden_tuna' || c.kind === 'sardine') {
    const len = c.kind === 'sardine' ? 16 : 24;
    const h = c.kind === 'sardine' ? 8 : 12;
    g.fillStyle = spec.color;
    g.beginPath();
    g.ellipse(0, 0, len, h, 0, 0, Math.PI * 2);
    g.fill();
    // Tail
    g.fillStyle = spec.accent;
    g.beginPath();
    g.moveTo(-len + 2, 0);
    g.lineTo(-len - 10, -8);
    g.lineTo(-len - 10, 8);
    g.closePath();
    g.fill();
    // Eye
    g.fillStyle = '#0f172a';
    g.beginPath();
    g.arc(len - 7, -2, 2.5, 0, Math.PI * 2);
    g.fill();
  } else if (c.kind === 'shrimp') {
    g.strokeStyle = spec.color;
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0, 12, -Math.PI * 0.8, Math.PI * 0.55);
    g.stroke();
  } else if (c.kind === 'octopus') {
    g.fillStyle = spec.color;
    g.beginPath();
    g.arc(0, -6, 13, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = spec.accent;
    g.lineWidth = 3;
    for (const tx of [-9, -3, 3, 9]) {
      g.beginPath();
      g.moveTo(tx, 4);
      g.lineTo(tx + (tx > 0 ? 4 : -4), 16);
      g.stroke();
    }
  } else if (c.kind === 'boot') {
    g.fillStyle = '#78350f';
    g.fillRect(-8, -14, 14, 22);
    g.fillRect(-8, 2, 24, 10);
  } else {
    // Spiky sea urchin
    g.fillStyle = '#1e1b4b';
    g.beginPath();
    g.arc(0, 0, 13, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#e11d48';
    g.lineWidth = 2.5;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
      g.beginPath();
      g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      g.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
      g.stroke();
    }
  }

  g.restore();
}
