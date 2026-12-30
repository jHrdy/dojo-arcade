import { LOGICAL_HEIGHT, LOGICAL_WIDTH, createLogicalCanvas } from '../../core/canvas';
import { EffectsManager } from '../../core/fx';
import { tr } from '../../core/i18n';
import { InputManager } from '../../core/input';
import { GameLoop } from '../../core/loop';
import type { GameContext, GameInstance, GameModule } from '../../core/types';
import { createTouchOverlay } from '../../ui/TouchOverlay';
import {
  CUSTOMER_Y,
  LANE_YS,
  VESPA_LEVELS,
  VESPA_X,
  buildVespaShareText,
  computeVespaRank,
  evaluatePizzaDelivery,
  generateDailyVespaLevel,
  type ObstacleKind
} from './logic';

const GAME_ID = 'vespa-pizza';

const ICON_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="18" cy="46" r="8" fill="#1E293B" stroke="#E2E8F0" stroke-width="3"/>
  <circle cx="48" cy="46" r="8" fill="#1E293B" stroke="#E2E8F0" stroke-width="3"/>
  <path d="M16 42 Q26 24 44 36 L52 44 H14 Z" fill="#EF4444"/>
  <rect x="10" y="22" width="18" height="12" rx="3" fill="#F59E0B"/>
  <path d="M40 20 L48 34" stroke="#E2E8F0" stroke-width="4" stroke-linecap="round"/>
</svg>`;

interface RoadObstacle {
  id: number;
  kind: ObstacleKind;
  lane: number;
  x: number;
  width: number;
  jumpable: boolean;
}

interface StreetCustomer {
  id: number;
  x: number;
  served: boolean;
  shirtColor: string;
}

interface ThrownPizza {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
}

export const vespaPizzaGame: GameModule = {
  meta: {
    id: GAME_ID,
    title: { cs: 'Vespa Pizza Express', en: 'Vespa Pizza Express' },
    subtitle: { cs: 'Rozvážka pizzy italskými uličkami', en: 'Italian Street Pizza Delivery' },
    description: {
      cs: 'Proháněj se na červené Vespě Neapolí, Amalfi i Římem. Vyhýbej se překážkám, dělej wheelie a házej horkou pizzu hladovým zákazníkům!',
      en: 'Zip through Naples, Amalfi, and Rome on a red Vespa. Dodge obstacles, pop wheelies, and toss hot pizza boxes to waving customers!'
    },
    category: 'action',
    region: 'it',
    tags: [
      { cs: 'Vespa', en: 'Vespa' },
      { cs: 'Pizza', en: 'Pizza' },
      { cs: '2D Arkáda', en: '2D Arcade' }
    ],
    accentColor: '#ef4444',
    iconSvg: ICON_SVG,
    supportsDaily: true,
    supportsCampaign: true,
    supportsEndless: true,
    totalLevels: VESPA_LEVELS.length,
    controls: {
      desktop: {
        cs: 'W / S (nebo ↑/↓) změna pruhu • Space / Levý klik hodit pizzu • Shift wheelie turbo (přeskočí výmoly i kočky)',
        en: 'W / S (or ↑/↓) switch lanes • Space / Left Click toss pizza • Shift wheelie boost (hops over potholes & cats)'
      },
      mobile: {
        cs: 'Vlevo šipky nahoru/dolů pro pruhy, vpravo tlačítka Pizza a Wheelie.',
        en: 'Up/Down arrows on left for lanes; Pizza toss & Wheelie buttons on right.'
      }
    },
    howToPlay: [
      {
        cs: 'Měň pruhy (W/S) a vyhýbej se kočkám, výmolům, kuželům a autům.',
        en: 'Switch lanes (W/S) to dodge cats, potholes, cones, and cars.'
      },
      {
        cs: 'Když míjíš mávajícího zákazníka na chodníku, stiskni Space / klikni a hoď mu krabici s pizzou!',
        en: 'When passing a waving customer on the sidewalk, press Space / Click to toss a pizza box!'
      },
      {
        cs: 'Shift spustí Wheelie turbo — přeskočíš nízké překážky (kočky, výmoly). Doruč všechny pizzy dřív, než vychladnou!',
        en: 'Shift triggers Wheelie boost to hop over low hazards (cats & potholes). Deliver all pizzas before they get cold!'
      }
    ]
  },

  getDailyStatus(storage, dateKey) {
    const rec = storage.getDailyResult(GAME_ID, dateKey);
    if (!rec) {
      return { completed: false, label: { cs: 'Denní rozvážka', en: 'Daily Delivery' } };
    }
    return {
      completed: true,
      won: rec.won,
      label: rec.won
        ? { cs: `Doručeno • ${rec.summary}`, en: `Delivered • ${rec.summary}` }
        : { cs: `Vychladlo`, en: `Cold Pizza` }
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
      [
        { label: { cs: '▲ Pruh', en: '▲ Lane' }, code: 'ArrowUp' },
        { label: { cs: '▼ Pruh', en: '▼ Lane' }, code: 'ArrowDown' }
      ],
      [
        { label: { cs: '🍕 Hod', en: '🍕 Toss' }, code: 'Space', accent: true },
        { label: { cs: '⚡ Wheelie', en: '⚡ Wheelie' }, code: 'ShiftLeft' }
      ],
      {
        leftMode: 'dpad-ud',
        hint: {
          cs: 'Táhni prstem nahoru/dolů na silnici nebo použij ▲ ▼ • 🍕 hází pizzu',
          en: 'Swipe up/down on road or use ▲ ▼ • 🍕 tosses pizza'
        }
      }
    );

    let swipeStartY: number | null = null;
    const onSwipeDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') swipeStartY = e.clientY;
    };
    const onSwipeMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || swipeStartY === null) return;
      const dy = e.clientY - swipeStartY;
      if (Math.abs(dy) >= 28) {
        lane = Math.max(0, Math.min(2, lane + (dy > 0 ? 1 : -1)));
        ctx.audio.play('uiClick');
        swipeStartY = e.clientY;
      }
    };
    const onSwipeUp = () => {
      swipeStartY = null;
    };
    canvasHandle.canvas.addEventListener('pointerdown', onSwipeDown);
    canvasHandle.canvas.addEventListener('pointermove', onSwipeMove);
    window.addEventListener('pointerup', onSwipeUp);

    const config =
      ctx.mode === 'daily'
        ? generateDailyVespaLevel(ctx.rng)
        : ctx.mode === 'campaign'
          ? VESPA_LEVELS[Math.min(ctx.level - 1, VESPA_LEVELS.length - 1)]!
          : {
              ...VESPA_LEVELS[1]!,
              title: { cs: 'Nekonečná Itálie', en: 'Endless Italy' },
              targetDeliveries: 999,
              heatDecayPerSec: 1.9
            };

    let lane = 1;
    let vespaY: number = LANE_YS[1];
    let wheelieTimer = 0;
    let wheelieCooldown = 0;
    let throwCooldown = 0;
    let invulnTimer = 0;

    let lives = 3;
    let heat = 100;
    let delivered = 0;
    let perfects = 0;
    let combo = 0;
    let score = 0;
    let scrollX = 0;
    let finished = false;

    let obstacles: RoadObstacle[] = [];
    let customers: StreetCustomer[] = [];
    let pizzas: ThrownPizza[] = [];
    let nextId = 1;
    let obsSpawnTimer = 1.1;
    let custSpawnTimer = 1.6;

    const resetRun = () => {
      lane = 1;
      vespaY = LANE_YS[1];
      wheelieTimer = 0;
      wheelieCooldown = 0;
      throwCooldown = 0;
      invulnTimer = 0;
      lives = 3;
      heat = 100;
      delivered = 0;
      perfects = 0;
      combo = 0;
      score = 0;
      scrollX = 0;
      finished = false;
      obstacles = [];
      customers = [];
      pizzas = [];
      obsSpawnTimer = 1.0;
      custSpawnTimer = 1.4;
    };

    resetRun();

    const finishRun = (won: boolean) => {
      if (finished) return;
      finished = true;
      loop.setPaused(true);
      const finalScore = score + (won ? Math.round(heat * 5) + lives * 150 : 0);
      const rank = computeVespaRank(won, lives, perfects, heat);
      const summary = `${delivered}/${ctx.mode === 'endless' ? '∞' : config.targetDeliveries}`;

      ctx.onComplete({
        won,
        mode: ctx.mode,
        level: ctx.level,
        score: finalScore,
        rank,
        summary,
        stats: [
          { label: { cs: 'Doručeno', en: 'Delivered' }, value: String(delivered) },
          { label: { cs: 'Mamma Mia! (Perfektní)', en: 'Mamma Mia! (Perfect)' }, value: String(perfects) },
          { label: { cs: 'Teplota pizzy', en: 'Pizza Heat' }, value: `${Math.round(heat)} %` }
        ],
        shareText: buildVespaShareText(
          ctx.mode,
          ctx.dailyNumber,
          ctx.level,
          won,
          delivered,
          perfects,
          finalScore,
          ctx.lang
        )
      });
    };

    const spawnObstacle = () => {
      const kinds: ObstacleKind[] = ['pothole', 'cat', 'cone', 'fiat'];
      const kind = ctx.rng.pick(kinds);
      const obsLane = ctx.rng.int(0, 2);
      obstacles.push({
        id: nextId++,
        kind,
        lane: obsLane,
        x: LOGICAL_WIDTH + 60,
        width: kind === 'fiat' ? 76 : 42,
        jumpable: kind === 'pothole' || kind === 'cat'
      });
    };

    const spawnCustomer = () => {
      const colors = ['#10b981', '#f43f5e', '#38bdf8', '#a855f7', '#f59e0b'];
      customers.push({
        id: nextId++,
        x: LOGICAL_WIDTH + 45,
        served: false,
        shirtColor: ctx.rng.pick(colors)
      });
    };

    const loop = new GameLoop({
      update(dt) {
        if (finished) return;

        const speedMult = wheelieTimer > 0 ? 1.32 : 1;
        const curSpeed = (config.baseSpeed + (ctx.mode === 'endless' ? delivered * 6 : 0)) * speedMult;
        scrollX += curSpeed * dt;

        if (wheelieTimer > 0) wheelieTimer = Math.max(0, wheelieTimer - dt);
        if (wheelieCooldown > 0) wheelieCooldown = Math.max(0, wheelieCooldown - dt);
        if (throwCooldown > 0) throwCooldown = Math.max(0, throwCooldown - dt);
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

        // Heat decay
        heat = Math.max(0, heat - config.heatDecayPerSec * dt);
        if (heat <= 0) {
          finishRun(false);
          return;
        }

        // Lane controls
        if (input.wasAnyPressed(['KeyW', 'ArrowUp'])) {
          lane = Math.max(0, lane - 1);
          ctx.audio.play('uiClick');
        }
        if (input.wasAnyPressed(['KeyS', 'ArrowDown'])) {
          lane = Math.min(2, lane + 1);
          ctx.audio.play('uiClick');
        }
        vespaY += (LANE_YS[lane]! - vespaY) * Math.min(1, dt * 16);

        // Wheelie boost
        if (input.wasAnyPressed(['ShiftLeft', 'ShiftRight']) && wheelieCooldown <= 0) {
          wheelieTimer = 0.55;
          wheelieCooldown = 1.65;
          ctx.audio.play('pop');
          fx.spawnBurst(VESPA_X - 24, vespaY + 12, '#fde047', 10, 160, 200);
        }

        // Throw pizza box upward toward sidewalk
        if ((input.wasPressed('Space') || input.pointerJustDown) && throwCooldown <= 0) {
          throwCooldown = 0.34;
          pizzas.push({
            x: VESPA_X + 12,
            y: vespaY - 22,
            vx: 110,
            vy: -520,
            rot: 0
          });
          ctx.audio.play('slice');
        }

        // Spawn timers
        obsSpawnTimer -= dt;
        if (obsSpawnTimer <= 0) {
          spawnObstacle();
          obsSpawnTimer = config.obstacleInterval * ctx.rng.float(0.78, 1.22);
        }

        custSpawnTimer -= dt;
        if (custSpawnTimer <= 0) {
          spawnCustomer();
          custSpawnTimer = config.customerInterval * ctx.rng.float(0.85, 1.15);
        }

        // Move & check customers
        for (let i = customers.length - 1; i >= 0; i--) {
          const c = customers[i]!;
          c.x -= curSpeed * dt;
          if (c.x < -70) {
            if (!c.served) combo = 0;
            customers.splice(i, 1);
          }
        }

        // Move thrown pizza boxes
        for (let i = pizzas.length - 1; i >= 0; i--) {
          const p = pizzas[i]!;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += 11 * dt;

          if (p.y <= CUSTOMER_Y + 14) {
            // Evaluate against nearest unserved customer
            let bestCust: StreetCustomer | null = null;
            let bestDist = 999;
            for (const c of customers) {
              if (c.served) continue;
              const d = Math.abs(p.x - c.x);
              if (d < bestDist) {
                bestDist = d;
                bestCust = c;
              }
            }

            if (bestCust) {
              const ev = evaluatePizzaDelivery(p.x, bestCust.x);
              if (ev.hit) {
                bestCust.served = true;
                delivered += 1;
                combo += 1;
                if (ev.perfect) perfects += 1;
                const pts = ev.points + combo * 25;
                score += pts;
                heat = Math.min(100, heat + (ev.perfect ? 10 : 6));
                ctx.audio.play(ev.perfect ? 'parry' : 'pop');
                fx.spawnBurst(bestCust.x, CUSTOMER_Y, '#fbbf24', 14, 210);
                fx.spawnText(
                  bestCust.x,
                  CUSTOMER_Y - 26,
                  ev.perfect ? `🍕 MAMMA MIA! +${pts}` : `🍕 +${pts}`,
                  ev.perfect ? '#fde047' : '#6ee7b7',
                  ev.perfect ? 20 : 17
                );
                if (ctx.mode !== 'endless' && delivered >= config.targetDeliveries) {
                  finishRun(true);
                  return;
                }
              } else {
                combo = 0;
                ctx.audio.play('bounce');
                fx.spawnText(p.x, CUSTOMER_Y - 12, ctx.lang === 'cs' ? 'Vedle!' : 'Miss!', '#94a3b8', 15);
              }
            }
            pizzas.splice(i, 1);
          }
        }

        // Move & check road obstacles
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i]!;
          o.x -= (curSpeed + (o.kind === 'fiat' ? 45 : 0)) * dt;

          const sameLane = Math.abs(vespaY - LANE_YS[o.lane]!) < 28;
          const xOverlap = Math.abs(o.x - VESPA_X) < o.width * 0.48 + 26;

          if (sameLane && xOverlap && invulnTimer <= 0) {
            if (wheelieTimer > 0 && o.jumpable) {
              // Cleared with wheelie!
              score += 50;
              fx.spawnText(VESPA_X, vespaY - 46, '⚡ WHEELIE +50', '#38bdf8', 15);
              obstacles.splice(i, 1);
              continue;
            }
            lives -= 1;
            combo = 0;
            heat = Math.max(0, heat - 14);
            invulnTimer = 1.1;
            ctx.audio.play('hitHeavy');
            fx.shake(10, 0.22);
            fx.spawnBurst(VESPA_X + 10, vespaY, '#ef4444', 18, 250);
            fx.spawnText(VESPA_X, vespaY - 48, '💥 -1 ❤️', '#fb7185', 20);
            obstacles.splice(i, 1);
            if (lives <= 0) {
              finishRun(false);
              return;
            }
            continue;
          }

          if (o.x < -90) obstacles.splice(i, 1);
        }

        fx.update(dt);
        input.endFrame(dt);
      },

      render() {
        const g = canvasHandle.ctx;
        g.save();
        g.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Sky
        const sky = g.createLinearGradient(0, 0, 0, 230);
        sky.addColorStop(0, config.skyTop);
        sky.addColorStop(1, config.skyBot);
        g.fillStyle = sky;
        g.fillRect(0, 0, LOGICAL_WIDTH, 235);

        fx.applyShake(g);

        // Scrolling Italian buildings backdrop
        const bldgW = 140;
        const offset = -(scrollX * 0.45) % bldgW;
        for (let bx = offset - bldgW; bx < LOGICAL_WIDTH + bldgW; bx += bldgW) {
          const idx = Math.abs(Math.floor((bx - offset) / bldgW));
          const h = 115 + (idx % 3) * 20;
          g.fillStyle = idx % 2 === 0 ? config.buildingTint : '#b45309';
          g.fillRect(bx + 4, 225 - h, bldgW - 8, h);

          // Windows
          g.fillStyle = '#fef3c7';
          g.fillRect(bx + 24, 225 - h + 22, 24, 28);
          g.fillRect(bx + 88, 225 - h + 22, 24, 28);

          // Italian green-white-red trattoria awning
          g.fillStyle = '#16a34a';
          g.fillRect(bx + 14, 178, 36, 12);
          g.fillStyle = '#ffffff';
          g.fillRect(bx + 50, 178, 36, 12);
          g.fillStyle = '#dc2626';
          g.fillRect(bx + 86, 178, 36, 12);
        }

        // Sidewalk
        g.fillStyle = '#cbd5e1';
        g.fillRect(0, 218, LOGICAL_WIDTH, 34);
        g.fillStyle = '#94a3b8';
        g.fillRect(0, 248, LOGICAL_WIDTH, 6);

        // 3-lane Asphalt Road
        g.fillStyle = '#334155';
        g.fillRect(0, 254, LOGICAL_WIDTH, LOGICAL_HEIGHT - 254);

        // Dashed lane markings
        g.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        g.lineWidth = 4;
        g.setLineDash([28, 24]);
        g.lineDashOffset = scrollX;
        for (const ly of [333, 411]) {
          g.beginPath();
          g.moveTo(0, ly);
          g.lineTo(LOGICAL_WIDTH, ly);
          g.stroke();
        }
        g.setLineDash([]);

        // Sidewalk Customers
        for (const c of customers) {
          drawCustomer(g, c);
        }

        // Road Obstacles
        for (const o of obstacles) {
          drawObstacle(g, o);
        }

        // Player Red Vespa
        if (invulnTimer <= 0 || Math.floor(invulnTimer * 16) % 2 === 0) {
          drawVespa(g, VESPA_X, vespaY, wheelieTimer > 0);
        }

        // Thrown Pizzas
        for (const p of pizzas) {
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.rot);
          g.fillStyle = '#fef3c7';
          g.fillRect(-16, -11, 32, 22);
          g.strokeStyle = '#dc2626';
          g.lineWidth = 2;
          g.strokeRect(-16, -11, 32, 22);
          g.fillStyle = '#16a34a';
          g.beginPath();
          g.arc(0, 0, 5, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }

        // Top HUD
        g.fillStyle = 'rgba(11, 15, 23, 0.8)';
        g.fillRect(0, 0, LOGICAL_WIDTH, 62);

        g.textAlign = 'left';
        g.fillStyle = '#f8fafc';
        g.font = '800 16px system-ui, sans-serif';
        g.fillText(`❤️ ${'●'.repeat(Math.max(0, lives))}${'○'.repeat(Math.max(0, 3 - lives))}`, 22, 26);
        g.fillStyle = '#fbbf24';
        g.font = '800 14px monospace';
        g.fillText(
          `🍕 ${delivered}/${ctx.mode === 'endless' ? '∞' : config.targetDeliveries}  •  Score ${score}`,
          22,
          49
        );

        g.textAlign = 'center';
        g.fillStyle = '#f8fafc';
        g.font = '800 16px system-ui, sans-serif';
        g.fillText(tr(config.title, ctx.lang), LOGICAL_WIDTH / 2, 26);
        g.font = '700 12px monospace';
        g.fillStyle = wheelieCooldown <= 0 ? '#38bdf8' : '#64748b';
        g.fillText(
          wheelieCooldown <= 0
            ? ctx.lang === 'cs'
              ? '⚡ WHEELIE READY [Shift]'
              : '⚡ WHEELIE READY [Shift]'
            : `⚡ ${wheelieCooldown.toFixed(1)}s`,
          LOGICAL_WIDTH / 2,
          48
        );

        // Pizza Heat Bar
        g.textAlign = 'right';
        g.fillStyle = heat < 25 ? '#fb7185' : '#fde047';
        g.font = '800 13px system-ui, sans-serif';
        g.fillText(ctx.lang === 'cs' ? '🔥 Teplota pizzy' : '🔥 Pizza Heat', LOGICAL_WIDTH - 22, 23);
        const barW = 170;
        const barX = LOGICAL_WIDTH - 22 - barW;
        g.fillStyle = 'rgba(255,255,255,0.14)';
        g.fillRect(barX, 31, barW, 13);
        g.fillStyle = heat < 25 ? '#ef4444' : '#f59e0b';
        g.fillRect(barX, 31, (heat / 100) * barW, 13);

        fx.render(g);
        g.restore();
      }
    });

    loop.start();

    return {
      destroy() {
        loop.stop();
        canvasHandle.canvas.removeEventListener('pointerdown', onSwipeDown);
        canvasHandle.canvas.removeEventListener('pointermove', onSwipeMove);
        window.removeEventListener('pointerup', onSwipeUp);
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

function drawVespa(g: CanvasRenderingContext2D, x: number, y: number, wheelie: boolean): void {
  g.save();
  g.translate(x, y);
  if (wheelie) {
    g.translate(0, -14);
    g.rotate(-0.32);
  }

  // Shadow
  g.fillStyle = 'rgba(0,0,0,0.32)';
  g.beginPath();
  g.ellipse(0, 18, 34, 7, 0, 0, Math.PI * 2);
  g.fill();

  // Wheels
  for (const wx of [-22, 24]) {
    g.fillStyle = '#0f172a';
    g.beginPath();
    g.arc(wx, 12, 11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#cbd5e1';
    g.beginPath();
    g.arc(wx, 12, 5, 0, Math.PI * 2);
    g.fill();
  }

  // Red Vespa Body
  g.fillStyle = '#ef4444';
  g.beginPath();
  g.moveTo(-28, 6);
  g.quadraticCurveTo(-24, -14, -4, -10);
  g.lineTo(14, 2);
  g.lineTo(24, -16);
  g.lineTo(30, 8);
  g.closePath();
  g.fill();

  // Headlight
  g.fillStyle = '#fef08a';
  g.beginPath();
  g.arc(27, -14, 4.5, 0, Math.PI * 2);
  g.fill();

  // Stacked pizza boxes on rear rack
  g.fillStyle = '#fef3c7';
  g.fillRect(-34, -22, 22, 12);
  g.strokeStyle = '#dc2626';
  g.lineWidth = 1.5;
  g.strokeRect(-34, -22, 22, 12);

  // Driver + helmet + fluttering green scarf
  g.fillStyle = '#1e293b';
  g.fillRect(-8, -32, 14, 20);
  g.fillStyle = '#f8fafc';
  g.beginPath();
  g.arc(2, -38, 9, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#16a34a';
  g.fillRect(-20, -32, 14, 4);

  g.restore();
}

function drawCustomer(g: CanvasRenderingContext2D, c: StreetCustomer): void {
  g.save();
  g.translate(c.x, CUSTOMER_Y);

  if (!c.served) {
    // Glowing target zone on sidewalk
    g.fillStyle = 'rgba(253, 224, 71, 0.25)';
    g.strokeStyle = '#fde047';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(0, 26, 36, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // Body
  g.fillStyle = c.served ? '#64748b' : c.shirtColor;
  g.fillRect(-10, -6, 20, 26);
  // Head
  g.fillStyle = '#fde68a';
  g.beginPath();
  g.arc(0, -15, 9, 0, Math.PI * 2);
  g.fill();

  // Order bubble
  if (!c.served) {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(16, -28, 12, 0, Math.PI * 2);
    g.fill();
    g.font = '14px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🍕', 16, -27);
  } else {
    g.font = '15px system-ui';
    g.textAlign = 'center';
    g.fillText('😋', 0, -30);
  }

  g.restore();
}

function drawObstacle(g: CanvasRenderingContext2D, o: RoadObstacle): void {
  const y = LANE_YS[o.lane]!;
  g.save();
  g.translate(o.x, y);

  if (o.kind === 'pothole') {
    g.fillStyle = '#0f172a';
    g.beginPath();
    g.ellipse(0, 10, 24, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#64748b';
    g.lineWidth = 2;
    g.stroke();
  } else if (o.kind === 'cat') {
    g.fillStyle = '#f97316';
    g.beginPath();
    g.ellipse(0, 6, 16, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(-12, -2, 7, 0, Math.PI * 2);
    g.fill();
  } else if (o.kind === 'cone') {
    g.fillStyle = '#f97316';
    g.beginPath();
    g.moveTo(-14, 14);
    g.lineTo(0, -18);
    g.lineTo(14, 14);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(-7, -2, 14, 5);
  } else {
    // Classic little Italian Fiat car
    g.fillStyle = '#38bdf8';
    g.beginPath();
    g.roundRect(-36, -18, 72, 30, 10);
    g.fill();
    g.fillStyle = '#bae6fd';
    g.fillRect(-20, -13, 36, 12);
    g.fillStyle = '#0f172a';
    g.beginPath();
    g.arc(-20, 14, 8, 0, Math.PI * 2);
    g.arc(20, 14, 8, 0, Math.PI * 2);
    g.fill();
  }

  g.restore();
}
