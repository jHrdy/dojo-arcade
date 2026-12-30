import { LOGICAL_HEIGHT, LOGICAL_WIDTH, createLogicalCanvas } from '../../core/canvas';
import { EffectsManager } from '../../core/fx';
import { tr } from '../../core/i18n';
import { InputManager } from '../../core/input';
import { GameLoop } from '../../core/loop';
import type { GameContext, GameInstance, GameModule } from '../../core/types';
import { createTouchOverlay } from '../../ui/TouchOverlay';
import {
  ARENA_CX,
  ARENA_CY,
  ARENA_LEVELS,
  ARENA_RX,
  ARENA_RY,
  buildArenaShareText,
  clampToArena,
  computeArenaRank,
  generateDailyArenaLevel,
  isPointInSlashArc,
  type EnemyKind
} from './logic';

const GAME_ID = 'arena-roma';
const MAX_HP = 100;

const ICON_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="8" y="22" width="48" height="32" rx="6" fill="#D97706"/>
  <path d="M16 54V36a6 6 0 0 1 12 0v18M36 54V36a6 6 0 0 1 12 0v18" fill="#1E293B"/>
  <path d="M18 14L46 42M46 14L18 42" stroke="#F8FAFC" stroke-width="4" stroke-linecap="round"/>
</svg>`;

interface GladiatorEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  attackCd: number;
  stunTimer: number;
}

interface ArenaProj {
  owner: 'player' | 'enemy';
  kind: 'pilum' | 'arrow' | 'net';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
}

interface ArenaGift {
  kind: 'laurel' | 'pizza';
  x: number;
  y: number;
  ttl: number;
}

interface SpikeTrap {
  x: number;
  y: number;
  phase: number; // cycles 0..4s (active when 2.8..3.8)
}

export const arenaRomaGame: GameModule = {
  meta: {
    id: GAME_ID,
    title: { cs: 'Arena Roma: Gladiátor', en: 'Arena Roma: Gladiator' },
    subtitle: { cs: 'Souboj o přízeň davu v Koloseu', en: 'Colosseum Arena Survival' },
    description: {
      cs: 'Braň se vlnám gladiátorů uprostřed Kolosea! Sekej gladiem, házej oštepy, odrážej šípy štítem a získej přízeň císaře pro mocné dary.',
      en: 'Survive waves of gladiators inside the Colosseum! Slash with your gladius, throw pilum javelins, shield-bash arrows, and win the Emperor’s favor.'
    },
    category: 'fighting',
    region: 'it',
    tags: [
      { cs: 'Gladiátor', en: 'Gladiator' },
      { cs: 'Koloseum', en: 'Colosseum' },
      { cs: 'Top-Down', en: 'Top-Down' }
    ],
    accentColor: '#d97706',
    iconSvg: ICON_SVG,
    supportsDaily: true,
    supportsCampaign: true,
    supportsEndless: true,
    totalLevels: ARENA_LEVELS.length,
    controls: {
      desktop: {
        cs: 'W A S D (nebo šipky) pohyb • Myš míření • Levý klik / J sek gladiem • Pravý klik / K hod oštepem • Space / Shift Shield Bash',
        en: 'W A S D (or arrows) move • Mouse aim • Left Click / J gladius slash • Right Click / K throw pilum • Space / Shift Shield Bash'
      },
      mobile: {
        cs: 'Vlevo analogový joystick (360° pohyb), vpravo Sek, Oštep a Štít (automaticky míří na nejbližšího soupeře).',
        en: 'Left 360° analog joystick; right Slash, Javelin, and Shield Bash (auto-aims nearest enemy).'
      }
    },
    howToPlay: [
      {
        cs: 'Pohybuj se v písku Kolosea (WASD) a poraz všechny vlny nepřátel — kopijníky, lučištníky, síťaře i obrněného šampiona.',
        en: 'Move across the Colosseum sand (WASD) and defeat all enemy waves — spearmen, archers, net-throwers, and the champion boss.'
      },
      {
        cs: 'Levý klik (J) = sek mečem, Pravý klik (K) = hod oštepem, Space = Shield Bash (omráčí a odrazí nepřátelské šípy!).',
        en: 'Left Click (J) = sword slash, Right Click (K) = javelin throw, Space = Shield Bash (stuns foes & reflects arrows!).'
      },
      {
        cs: 'Plň ukazatel Přízně davu — při 100 % císař hodí do arény vavřínový věnec (+35 HP) nebo horkou římskou pizzu (Turbo)!',
        en: 'Fill the Crowd Hype meter — at 100% the Emperor drops a healing laurel wreath (+35 HP) or hot Roman pizza (Turbo)!'
      }
    ]
  },

  getDailyStatus(storage, dateKey) {
    const rec = storage.getDailyResult(GAME_ID, dateKey);
    if (!rec) {
      return { completed: false, label: { cs: 'Denní Koloseum', en: 'Daily Colosseum' } };
    }
    return {
      completed: true,
      won: rec.won,
      label: rec.won
        ? { cs: `Šampion • ${rec.summary}`, en: `Champion • ${rec.summary}` }
        : { cs: `Padl v aréně`, en: `Fallen` }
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
      [
        { label: { cs: '⚔️ Sek', en: '⚔️ Slash' }, code: 'KeyJ' },
        { label: { cs: '🔱 Oštep', en: '🔱 Spear' }, code: 'KeyK' },
        { label: { cs: '🛡️ Štít', en: '🛡️ Bash' }, code: 'Space', accent: true }
      ],
      {
        leftMode: 'joystick',
        hint: {
          cs: 'Táhni levý joystick do libovolného směru • Gladiátor automaticky míří na nejbližšího nepřítele',
          en: 'Drag left joystick in any direction • Gladiator auto-aims nearest enemy'
        }
      }
    );

    const config =
      ctx.mode === 'daily'
        ? generateDailyArenaLevel(ctx.rng)
        : ctx.mode === 'campaign'
          ? ARENA_LEVELS[Math.min(ctx.level - 1, ARENA_LEVELS.length - 1)]!
          : {
              level: 1,
              title: { cs: 'Nekonečné Koloseum', en: 'Endless Colosseum' },
              hasSpikeTraps: true,
              waves: ARENA_LEVELS[2]!.waves
            };

    let px = ARENA_CX;
    let py = ARENA_CY;
    let hp = MAX_HP;
    let aimAngle = 0;
    let mouseMoved = false;
    let aimX = ARENA_CX + 80;
    let aimY = ARENA_CY;

    let slashCd = 0;
    let slashVisual = 0;
    let pilumCd = 0;
    let bashTimer = 0;
    let bashCd = 0;
    let bashVx = 0;
    let bashVy = 0;
    let slowTimer = 0;
    let turboTimer = 0;
    let invulnTimer = 0;

    let hype = 0;
    let emperorThumbs = 0;
    let waveIdx = 0;
    let kills = 0;
    let score = 0;
    let finished = false;
    let nextEnemyId = 1;

    let enemies: GladiatorEnemy[] = [];
    let projs: ArenaProj[] = [];
    let gifts: ArenaGift[] = [];
    let traps: SpikeTrap[] = [];

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const pt = canvasHandle.toLogical(e.clientX, e.clientY);
      aimX = pt.x;
      aimY = pt.y;
      mouseMoved = true;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (finished || loop.isPaused() || e.pointerType === 'touch') return;
      const pt = canvasHandle.toLogical(e.clientX, e.clientY);
      aimX = pt.x;
      aimY = pt.y;
      mouseMoved = true;
      if (e.button === 0) triggerSlash();
      if (e.button === 2) triggerPilum();
    };

    canvasHandle.canvas.addEventListener('contextmenu', onContextMenu);
    canvasHandle.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);

    const spawnWave = (kinds: EnemyKind[]) => {
      kinds.forEach((kind, i) => {
        const ang = (Math.PI * 2 * i) / kinds.length + ctx.rng.float(-0.2, 0.2);
        const sx = ARENA_CX + Math.cos(ang) * (ARENA_RX - 42);
        const sy = ARENA_CY + Math.sin(ang) * (ARENA_RY - 36);
        const maxHp = kind === 'murmillo' ? 140 : kind === 'retiarius' ? 60 : 52;
        enemies.push({
          id: nextEnemyId++,
          kind,
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          hp: maxHp,
          maxHp,
          radius: kind === 'murmillo' ? 22 : 16,
          speed: kind === 'murmillo' ? 88 : kind === 'archer' ? 105 : 122,
          attackCd: ctx.rng.float(0.8, 1.8),
          stunTimer: 0
        });
      });
    };

    const resetRun = () => {
      px = ARENA_CX;
      py = ARENA_CY;
      hp = MAX_HP;
      slashCd = 0;
      slashVisual = 0;
      pilumCd = 0;
      bashTimer = 0;
      bashCd = 0;
      slowTimer = 0;
      turboTimer = 0;
      invulnTimer = 0;
      hype = 0;
      emperorThumbs = 0;
      waveIdx = 0;
      kills = 0;
      score = 0;
      finished = false;
      enemies = [];
      projs = [];
      gifts = [];
      traps = config.hasSpikeTraps
        ? [
            { x: ARENA_CX - 165, y: ARENA_CY - 65, phase: 0 },
            { x: ARENA_CX + 165, y: ARENA_CY + 65, phase: 2.0 },
            { x: ARENA_CX, y: ARENA_CY + 85, phase: 1.0 }
          ]
        : [];
      spawnWave(config.waves[0]!);
    };

    resetRun();

    const addHype = (amount: number) => {
      hype = Math.min(100, hype + amount);
      if (hype >= 100) {
        hype = 0;
        emperorThumbs = 2.4;
        const kind: 'laurel' | 'pizza' = hp < 75 ? 'laurel' : 'pizza';
        gifts.push({
          kind,
          x: ARENA_CX + ctx.rng.float(-150, 150),
          y: ARENA_CY + ctx.rng.float(-70, 70),
          ttl: 11
        });
        ctx.audio.play('win');
        fx.spawnText(
          ARENA_CX,
          115,
          ctx.lang === 'cs' ? '👍 CÍSAŘŮV DAR V ARÉNĚ!' : "👍 EMPEROR'S GIFT DROPPED!",
          '#fde047',
          20
        );
      }
    };

    const damageEnemy = (e: GladiatorEnemy, dmg: number, knockX: number, knockY: number) => {
      e.hp -= dmg;
      e.vx += knockX;
      e.vy += knockY;
      fx.spawnBurst(e.x, e.y, '#fb7185', 8, 170, 0);
      fx.spawnText(e.x, e.y - 22, `-${dmg}`, '#fde047', 16);
      if (e.hp <= 0) {
        kills += 1;
        score += e.kind === 'murmillo' ? 350 : 120;
        addHype(e.kind === 'murmillo' ? 38 : 22);
        fx.spawnBurst(e.x, e.y, '#f59e0b', 16, 220, 0);
      }
    };

    const triggerSlash = () => {
      if (slashCd > 0) return;
      slashCd = turboTimer > 0 ? 0.19 : 0.34;
      slashVisual = 0.14;
      ctx.audio.play('slice');

      for (const e of enemies) {
        if (isPointInSlashArc(px, py, aimAngle, e.x, e.y, 74 + e.radius)) {
          const ang = Math.atan2(e.y - py, e.x - px);
          damageEnemy(e, turboTimer > 0 ? 40 : 32, Math.cos(ang) * 280, Math.sin(ang) * 280);
          loop.triggerHitStop(25);
        }
      }
      enemies = enemies.filter((e) => e.hp > 0);
    };

    const triggerPilum = () => {
      if (pilumCd > 0) return;
      pilumCd = turboTimer > 0 ? 0.45 : 0.85;
      ctx.audio.play('pop');
      projs.push({
        owner: 'player',
        kind: 'pilum',
        x: px + Math.cos(aimAngle) * 18,
        y: py + Math.sin(aimAngle) * 18,
        vx: Math.cos(aimAngle) * 560,
        vy: Math.sin(aimAngle) * 560,
        radius: 8,
        damage: 28
      });
    };

    const triggerShieldBash = () => {
      if (bashCd > 0) return;
      bashTimer = 0.2;
      bashCd = 1.2;
      bashVx = Math.cos(aimAngle) * 540;
      bashVy = Math.sin(aimAngle) * 540;
      ctx.audio.play('parry');
      fx.spawnBurst(px, py, '#fbbf24', 10, 180, 0);
    };

    const finishRun = (won: boolean) => {
      if (finished) return;
      finished = true;
      loop.setPaused(true);
      const finalScore = score + (won ? Math.round(hp * 8) : 0);
      const rank = computeArenaRank(won, hp, kills);
      const summary = won ? `${kills} KO • ${Math.round(hp)} HP` : `${kills} KO`;

      ctx.onComplete({
        won,
        mode: ctx.mode,
        level: ctx.level,
        score: finalScore,
        rank,
        summary,
        stats: [
          { label: { cs: 'Poražení soupeři', en: 'Foes Defeated' }, value: String(kills) },
          { label: { cs: 'Zbývající HP', en: 'HP Left' }, value: `${Math.max(0, Math.round(hp))}` }
        ],
        shareText: buildArenaShareText(
          ctx.mode,
          ctx.dailyNumber,
          ctx.level,
          won,
          kills,
          hp,
          ctx.lang
        )
      });
    };

    const loop = new GameLoop({
      update(dt) {
        if (finished) return;

        if (slashCd > 0) slashCd = Math.max(0, slashCd - dt);
        if (slashVisual > 0) slashVisual = Math.max(0, slashVisual - dt);
        if (pilumCd > 0) pilumCd = Math.max(0, pilumCd - dt);
        if (bashCd > 0) bashCd = Math.max(0, bashCd - dt);
        if (slowTimer > 0) slowTimer = Math.max(0, slowTimer - dt);
        if (turboTimer > 0) turboTimer = Math.max(0, turboTimer - dt);
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (emperorThumbs > 0) emperorThumbs = Math.max(0, emperorThumbs - dt);

        // Aim angle (mouse on desktop, auto-nearest enemy if keyboard/touch only)
        if (mouseMoved) {
          aimAngle = Math.atan2(aimY - py, aimX - px);
        } else if (enemies.length > 0) {
          let nearest = enemies[0]!;
          let bestD = Infinity;
          for (const e of enemies) {
            const d = Math.hypot(e.x - px, e.y - py);
            if (d < bestD) {
              bestD = d;
              nearest = e;
            }
          }
          aimAngle = Math.atan2(nearest.y - py, nearest.x - px);
        }

        // Actions via keyboard/touch
        if (input.wasPressed('KeyJ')) triggerSlash();
        if (input.wasPressed('KeyK')) triggerPilum();
        if (input.wasAnyPressed(['Space', 'ShiftLeft', 'ShiftRight'])) triggerShieldBash();

        // Movement
        if (bashTimer > 0) {
          bashTimer = Math.max(0, bashTimer - dt);
          px += bashVx * dt;
          py += bashVy * dt;
        } else {
          let mx = input.analogX;
          let my = input.analogY;
          if (input.isAnyDown(['KeyA', 'ArrowLeft'])) mx -= 1;
          if (input.isAnyDown(['KeyD', 'ArrowRight'])) mx += 1;
          if (input.isAnyDown(['KeyW', 'ArrowUp'])) my -= 1;
          if (input.isAnyDown(['KeyS', 'ArrowDown'])) my += 1;
          if (mx !== 0 || my !== 0) {
            const len = Math.max(1, Math.hypot(mx, my));
            const spd = (turboTimer > 0 ? 295 : 225) * (slowTimer > 0 ? 0.52 : 1);
            px += (mx / len) * spd * dt;
            py += (my / len) * spd * dt;
          }
        }
        const clampedP = clampToArena(px, py, 22);
        px = clampedP.x;
        py = clampedP.y;

        // Gifts pickup
        for (let i = gifts.length - 1; i >= 0; i--) {
          const gf = gifts[i]!;
          gf.ttl -= dt;
          if (Math.hypot(gf.x - px, gf.y - py) < 32) {
            ctx.audio.play('win');
            if (gf.kind === 'laurel') {
              hp = Math.min(MAX_HP, hp + 35);
              fx.spawnText(px, py - 28, '🌿 +35 HP!', '#6ee7b7', 20);
            } else {
              turboTimer = 6.5;
              fx.spawnText(px, py - 28, '🍕 PIZZA TURBO!', '#fde047', 20);
            }
            gifts.splice(i, 1);
            continue;
          }
          if (gf.ttl <= 0) gifts.splice(i, 1);
        }

        // Spike traps
        for (const t of traps) {
          t.phase = (t.phase + dt) % 4.0;
          const active = t.phase >= 2.8 && t.phase <= 3.7;
          if (active && invulnTimer <= 0 && bashTimer <= 0 && Math.hypot(px - t.x, py - t.y) < 30) {
            hp -= 14;
            invulnTimer = 0.75;
            ctx.audio.play('hitHeavy');
            fx.shake(7, 0.16);
            fx.spawnText(px, py - 26, '-14', '#fb7185', 18);
          }
        }

        // Enemies update
        for (const e of enemies) {
          e.vx *= 0.86;
          e.vy *= 0.86;

          if (e.stunTimer > 0) {
            e.stunTimer = Math.max(0, e.stunTimer - dt);
          } else {
            const dx = px - e.x;
            const dy = py - e.y;
            const dist = Math.max(1, Math.hypot(dx, dy));

            if (e.kind === 'archer') {
              const desired = 210;
              const moveSign = dist > desired + 25 ? 1 : dist < desired - 25 ? -1 : 0;
              e.x += (dx / dist) * e.speed * moveSign * dt;
              e.y += (dy / dist) * e.speed * moveSign * dt;
              e.attackCd -= dt;
              if (e.attackCd <= 0) {
                e.attackCd = 1.9;
                projs.push({
                  owner: 'enemy',
                  kind: 'arrow',
                  x: e.x,
                  y: e.y,
                  vx: (dx / dist) * 320,
                  vy: (dy / dist) * 320,
                  radius: 6,
                  damage: 14
                });
              }
            } else if (e.kind === 'retiarius') {
              e.x += (dx / dist) * e.speed * 0.85 * dt;
              e.y += (dy / dist) * e.speed * 0.85 * dt;
              e.attackCd -= dt;
              if (e.attackCd <= 0 && dist < 270) {
                e.attackCd = 2.6;
                projs.push({
                  owner: 'enemy',
                  kind: 'net',
                  x: e.x,
                  y: e.y,
                  vx: (dx / dist) * 260,
                  vy: (dy / dist) * 260,
                  radius: 12,
                  damage: 8
                });
              }
            } else {
              e.x += (dx / dist) * e.speed * dt;
              e.y += (dy / dist) * e.speed * dt;
            }
          }

          e.x += e.vx * dt;
          e.y += e.vy * dt;
          const ce = clampToArena(e.x, e.y, e.radius + 6);
          e.x = ce.x;
          e.y = ce.y;

          // Contact with player
          const distP = Math.hypot(e.x - px, e.y - py);
          if (distP < e.radius + 18) {
            if (bashTimer > 0) {
              // Shield bash stuns & damages enemy!
              const ang = Math.atan2(e.y - py, e.x - px);
              e.stunTimer = 1.1;
              damageEnemy(e, 18, Math.cos(ang) * 420, Math.sin(ang) * 420);
              ctx.audio.play('hitHeavy');
              fx.shake(6, 0.14);
            } else if (invulnTimer <= 0 && e.stunTimer <= 0) {
              const dmg = e.kind === 'murmillo' ? 22 : 14;
              hp -= dmg;
              invulnTimer = 0.75;
              ctx.audio.play('hitHeavy');
              fx.shake(8, 0.16);
              fx.spawnText(px, py - 26, `-${dmg}`, '#f43f5e', 18);
            }
          }
        }
        enemies = enemies.filter((e) => e.hp > 0);

        // Projectiles
        for (let i = projs.length - 1; i >= 0; i--) {
          const pr = projs[i]!;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;

          // Out of arena
          const norm =
            ((pr.x - ARENA_CX) / ARENA_RX) ** 2 + ((pr.y - ARENA_CY) / ARENA_RY) ** 2;
          if (norm > 1.05) {
            projs.splice(i, 1);
            continue;
          }

          if (pr.owner === 'player') {
            let hit = false;
            for (const e of enemies) {
              if (Math.hypot(pr.x - e.x, pr.y - e.y) <= pr.radius + e.radius) {
                damageEnemy(e, pr.damage, pr.vx * 0.35, pr.vy * 0.35);
                ctx.audio.play('hitLight');
                hit = true;
                break;
              }
            }
            if (hit) {
              enemies = enemies.filter((e) => e.hp > 0);
              projs.splice(i, 1);
            }
          } else {
            if (Math.hypot(pr.x - px, pr.y - py) <= pr.radius + 18) {
              if (bashTimer > 0) {
                // Reflect projectile back at enemies!
                pr.owner = 'player';
                pr.vx = -pr.vx * 1.4;
                pr.vy = -pr.vy * 1.4;
                pr.damage = 30;
                addHype(16);
                ctx.audio.play('parry');
                fx.spawnText(px, py - 28, '🛡️ REFLECT!', '#fde047', 16);
              } else {
                if (invulnTimer <= 0) {
                  hp -= pr.damage;
                  invulnTimer = 0.5;
                  ctx.audio.play('hitLight');
                  fx.spawnText(px, py - 26, `-${pr.damage}`, '#fb7185', 16);
                }
                if (pr.kind === 'net') {
                  slowTimer = 2.2;
                  fx.spawnText(px, py - 42, ctx.lang === 'cs' ? 'SÍŤ!' : 'NETTED!', '#94a3b8', 15);
                }
                projs.splice(i, 1);
              }
            }
          }
        }

        if (hp <= 0) {
          hp = 0;
          finishRun(false);
          return;
        }

        // Next wave check
        if (enemies.length === 0) {
          waveIdx += 1;
          if (ctx.mode === 'endless') {
            const endlessWave: EnemyKind[] = Array.from(
              { length: Math.min(8, 3 + waveIdx) },
              () => ctx.rng.pick(['spearman', 'retiarius', 'archer', 'murmillo'] as EnemyKind[])
            );
            spawnWave(endlessWave);
            hp = Math.min(MAX_HP, hp + 15);
            fx.spawnText(ARENA_CX, 165, `⚔️ WAVE ${waveIdx + 1}`, '#fde047', 24);
          } else if (waveIdx >= config.waves.length) {
            finishRun(true);
            return;
          } else {
            spawnWave(config.waves[waveIdx]!);
            ctx.audio.play('whistle');
            fx.spawnText(ARENA_CX, 165, `⚔️ WAVE ${waveIdx + 1}`, '#fde047', 24);
          }
        }

        fx.update(dt);
        input.endFrame(dt);
      },

      render() {
        const g = canvasHandle.ctx;
        g.save();
        g.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Colosseum Stone Stands Background
        g.fillStyle = '#44403c';
        g.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Concentric stone rings
        g.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        g.lineWidth = 14;
        g.beginPath();
        g.ellipse(ARENA_CX, ARENA_CY, ARENA_RX + 36, ARENA_RY + 28, 0, 0, Math.PI * 2);
        g.stroke();

        fx.applyShake(g);

        // Sandy Arena Floor
        const sand = g.createRadialGradient(ARENA_CX, ARENA_CY, 40, ARENA_CX, ARENA_CY, ARENA_RX);
        sand.addColorStop(0, '#fde68a');
        sand.addColorStop(0.82, '#d97706');
        sand.addColorStop(1, '#92400e');
        g.fillStyle = sand;
        g.beginPath();
        g.ellipse(ARENA_CX, ARENA_CY, ARENA_RX, ARENA_RY, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#78350f';
        g.lineWidth = 6;
        g.stroke();

        // Spike traps
        for (const t of traps) {
          const warning = t.phase >= 2.0 && t.phase < 2.8;
          const active = t.phase >= 2.8 && t.phase <= 3.7;
          g.fillStyle = active ? '#ef4444' : warning ? 'rgba(239, 68, 68, 0.35)' : 'rgba(15, 23, 42, 0.25)';
          g.beginPath();
          g.arc(t.x, t.y, 24, 0, Math.PI * 2);
          g.fill();
          if (active) {
            g.fillStyle = '#e2e8f0';
            for (const sx of [-10, 0, 10]) {
              for (const sy of [-8, 8]) {
                g.beginPath();
                g.arc(t.x + sx, t.y + sy, 3.5, 0, Math.PI * 2);
                g.fill();
              }
            }
          }
        }

        // Emperor's Gifts
        for (const gf of gifts) {
          g.fillStyle = 'rgba(253, 224, 71, 0.35)';
          g.beginPath();
          g.arc(gf.x, gf.y, 20, 0, Math.PI * 2);
          g.fill();
          g.font = '22px system-ui';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(gf.kind === 'laurel' ? '🌿' : '🍕', gf.x, gf.y);
        }

        // Slash visual arc
        if (slashVisual > 0) {
          g.strokeStyle = turboTimer > 0 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(248, 250, 252, 0.82)';
          g.lineWidth = 10;
          g.beginPath();
          g.arc(px, py, 56, aimAngle - 1.0, aimAngle + 1.0);
          g.stroke();
        }

        // Enemies
        for (const e of enemies) {
          drawArenaEnemy(g, e);
        }

        // Player Gladiator
        drawGladiator(g, px, py, aimAngle, bashTimer > 0, turboTimer > 0, slowTimer > 0);

        // Projectiles
        for (const pr of projs) {
          g.save();
          g.translate(pr.x, pr.y);
          g.rotate(Math.atan2(pr.vy, pr.vx));
          if (pr.kind === 'pilum') {
            g.strokeStyle = '#f8fafc';
            g.lineWidth = 3.5;
            g.beginPath();
            g.moveTo(-16, 0);
            g.lineTo(14, 0);
            g.stroke();
            g.fillStyle = '#fbbf24';
            g.beginPath();
            g.moveTo(18, 0);
            g.lineTo(10, -4);
            g.lineTo(10, 4);
            g.closePath();
            g.fill();
          } else if (pr.kind === 'arrow') {
            g.strokeStyle = '#ef4444';
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(-12, 0);
            g.lineTo(10, 0);
            g.stroke();
          } else {
            g.strokeStyle = '#cbd5e1';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(0, 0, 12, 0, Math.PI * 2);
            g.stroke();
          }
          g.restore();
        }

        // Top HUD
        g.fillStyle = 'rgba(11, 15, 23, 0.84)';
        g.fillRect(0, 0, LOGICAL_WIDTH, 62);

        g.textAlign = 'left';
        g.fillStyle = '#10b981';
        g.font = '800 13px system-ui, sans-serif';
        g.fillText(`❤️ GLADIÁTOR (${Math.ceil(hp)}/${MAX_HP})`, 22, 22);
        g.fillStyle = 'rgba(255,255,255,0.14)';
        g.fillRect(22, 30, 180, 13);
        g.fillStyle = hp < 30 ? '#ef4444' : '#10b981';
        g.fillRect(22, 30, (Math.max(0, hp) / MAX_HP) * 180, 13);

        // Emperor Box Center
        g.textAlign = 'center';
        g.fillStyle = '#fde047';
        g.font = '800 16px system-ui, sans-serif';
        g.fillText(
          `${emperorThumbs > 0 ? '👍 ' : '🏛️ '}${tr(config.title, ctx.lang)}`,
          LOGICAL_WIDTH / 2,
          24
        );
        g.font = '700 12px monospace';
        g.fillStyle = '#cbd5e1';
        g.fillText(
          `Wave ${waveIdx + 1}/${ctx.mode === 'endless' ? '∞' : config.waves.length}  •  KO: ${kills}  •  Score ${score}`,
          LOGICAL_WIDTH / 2,
          46
        );

        // Crowd Hype Meter Right
        g.textAlign = 'right';
        g.fillStyle = '#fbbf24';
        g.font = '800 13px system-ui, sans-serif';
        g.fillText(
          ctx.lang === 'cs' ? '👏 Přízeň davu' : '👏 Crowd Hype',
          LOGICAL_WIDTH - 22,
          22
        );
        const hw = 170;
        const hx = LOGICAL_WIDTH - 22 - hw;
        g.fillStyle = 'rgba(255,255,255,0.14)';
        g.fillRect(hx, 30, hw, 13);
        g.fillStyle = '#f59e0b';
        g.fillRect(hx, 30, (hype / 100) * hw, 13);

        fx.render(g);
        g.restore();
      }
    });

    loop.start();

    return {
      destroy() {
        loop.stop();
        canvasHandle.canvas.removeEventListener('contextmenu', onContextMenu);
        canvasHandle.canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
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

function drawGladiator(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  bashing: boolean,
  turbo: boolean,
  slowed: boolean
): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);

  if (bashing || turbo) {
    g.strokeStyle = bashing ? '#fbbf24' : '#f97316';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 24, 0, Math.PI * 2);
    g.stroke();
  }

  // Scutum Roman Shield (front-left)
  g.fillStyle = '#dc2626';
  g.fillRect(8, -18, 8, 22);
  g.strokeStyle = '#fbbf24';
  g.lineWidth = 2;
  g.strokeRect(8, -18, 8, 22);

  // Gladius Sword (front-right)
  g.fillStyle = '#e2e8f0';
  g.fillRect(6, 7, 22, 4);

  // Body & Galea Plumed Helmet
  g.fillStyle = '#94a3b8';
  g.beginPath();
  g.arc(0, 0, 15, 0, Math.PI * 2);
  g.fill();
  // Red crest plume
  g.fillStyle = '#ef4444';
  g.fillRect(-10, -4, 18, 8);

  if (slowed) {
    g.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 20, 0, Math.PI * 2);
    g.stroke();
  }

  g.restore();
}

function drawArenaEnemy(g: CanvasRenderingContext2D, e: GladiatorEnemy): void {
  g.save();
  g.translate(e.x, e.y);

  const color =
    e.kind === 'murmillo'
      ? '#7c2d12'
      : e.kind === 'retiarius'
        ? '#0284c7'
        : e.kind === 'archer'
          ? '#15803d'
          : '#334155';

  g.fillStyle = e.stunTimer > 0 ? '#94a3b8' : color;
  g.beginPath();
  g.arc(0, 0, e.radius, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = e.kind === 'murmillo' ? '#fbbf24' : '#f8fafc';
  g.lineWidth = 2.5;
  g.stroke();

  // HP bar
  const bw = e.radius * 2;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(-e.radius, -e.radius - 10, bw, 5);
  g.fillStyle = '#ef4444';
  g.fillRect(-e.radius, -e.radius - 10, bw * Math.max(0, e.hp / e.maxHp), 5);

  g.restore();
}
