import { LOGICAL_HEIGHT, LOGICAL_WIDTH, createLogicalCanvas } from '../../core/canvas';
import { EffectsManager } from '../../core/fx';
import { tr } from '../../core/i18n';
import { InputManager } from '../../core/input';
import { GameLoop } from '../../core/loop';
import type { GameContext, GameInstance, GameModule } from '../../core/types';
import { createTouchOverlay } from '../../ui/TouchOverlay';
import {
  FRAME_DATA,
  ONE_HIT_ARENAS,
  buildOneHitShareText,
  computeOneHitRank,
  createFighter,
  generateDailyGauntlet,
  resolveAttackInteraction,
  setFighterState,
  type ArenaConfig,
  type DailyDojoMod,
  type Fighter
} from './logic';

const GAME_ID = 'one-hit-dojo';
const FLOOR_Y = 432;

const ICON_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="32" cy="18" r="8" fill="#F8FAFC"/>
  <path d="M22 30h20l-4 18H26l-4-18z" fill="#8B5CF6"/>
  <path d="M10 24l24 8M54 20L30 32" stroke="#F43F5E" stroke-width="4" stroke-linecap="round"/>
</svg>`;

const MOD_LABELS: Record<DailyDojoMod, { cs: string; en: string }> = {
  slipperyRain: { cs: 'Kluzký déšť', en: 'Slippery Rain' },
  parryCounterOnly: { cs: 'Jen protiútok po Parry!', en: 'Parry Counters Only!' },
  narrowArena: { cs: 'Zúžená aréna', en: 'Narrow Arena' },
  turbo15: { cs: 'Turbo tempo 1.15×', en: 'Turbo 1.15×' }
};

export const oneHitDojoGame: GameModule = {
  meta: {
    id: GAME_ID,
    title: { cs: '1-Hit Dojo', en: '1-Hit Dojo' },
    subtitle: { cs: 'Taktická 2D bojovka na 1 zásah', en: '1-Hit Tactical 2D Fighter' },
    description: {
      cs: 'Čti pohyby soupeře, načasuj vzdálenost a rozhodni jediným čistým zásahem. Rychlý sek porazí těžký výpad, těžký rozbije kryt a Parry omráčí.',
      en: 'Read your opponent, control spacing, and win with one clean strike. Light beats Heavy, Heavy breaks Block, and Perfect Parry stuns.'
    },
    category: 'fighting',
    region: 'jp',
    tags: [
      { cs: 'Bojové sporty', en: 'Combat Sports' },
      { cs: 'Samuraj', en: 'Samurai' },
      { cs: 'AI Soupeř', en: 'AI Opponent' }
    ],
    accentColor: '#8b5cf6',
    iconSvg: ICON_SVG,
    supportsDaily: true,
    supportsCampaign: true,
    supportsEndless: true,
    totalLevels: ONE_HIT_ARENAS.length,
    controls: {
      desktop: {
        cs: 'A / D (nebo ←/→) pohyb • J rychlý sek • K těžký výpad • L / Space kryt & parry • Shift úskok',
        en: 'A / D (or ←/→) move • J light strike • K heavy lunge • L / Space block & parry • Shift dash'
      },
      mobile: {
        cs: 'Dotykové šipky vlevo + akční tlačítka vpravo (Sek, Výpad, Parry, Úskok).',
        en: 'On-screen arrows left + action buttons right (Light, Heavy, Parry, Dash).'
      }
    },
    howToPlay: [
      {
        cs: 'Rozhoduje 1 čistý zásah — hlídej si vzdálenost a čti záblesky soupeře.',
        en: 'One clean hit decides the round — control spacing and read enemy telegraphs.'
      },
      {
        cs: 'Rychlý sek (J) přeruší pomalý Těžký výpad (K). Těžký výpad rozbije držený Kryt (L).',
        en: 'Light strike (J) interrupts Heavy lunge (K). Heavy lunge breaks held Block (L).'
      },
      {
        cs: 'Přesné stisknutí L těsně před zásahem spustí Perfect Parry a omráčí soupeře.',
        en: 'Pressing L right before impact triggers Perfect Parry and stuns the opponent.'
      }
    ]
  },

  getDailyStatus(storage, dateKey) {
    const rec = storage.getDailyResult(GAME_ID, dateKey);
    if (!rec) {
      return { completed: false, label: { cs: 'Denní Gauntlet', en: 'Daily Gauntlet' } };
    }
    return {
      completed: true,
      won: rec.won,
      label: rec.won
        ? { cs: `Splněno • ${rec.summary}`, en: `Cleared • ${rec.summary}` }
        : { cs: `KO • ${rec.summary}`, en: `KO • ${rec.summary}` }
    };
  },

  mount(ctx: GameContext): GameInstance {
    const canvasHandle = createLogicalCanvas(ctx.container);
    const input = new InputManager();
    const fx = new EffectsManager();

    const touchOverlay = createTouchOverlay(
      ctx.container,
      input,
      ctx.lang,
      [
        { label: { cs: '◀', en: '◀' }, code: 'ArrowLeft' },
        { label: { cs: '▶', en: '▶' }, code: 'ArrowRight' }
      ],
      [
        { label: { cs: 'Sek', en: 'Light' }, code: 'KeyJ' },
        { label: { cs: 'Výpad', en: 'Heavy' }, code: 'KeyK', accent: true },
        { label: { cs: 'Parry', en: 'Parry' }, code: 'KeyL' },
        { label: { cs: 'Úskok', en: 'Dash' }, code: 'ShiftLeft' }
      ]
    );

    const gauntlet = ctx.mode === 'daily' ? generateDailyGauntlet(ctx.rng) : null;
    const dailyMod: DailyDojoMod | null = gauntlet ? gauntlet.modifier : null;

    let stageIndex = 0;
    let playerWins = 0;
    let enemyWins = 0;
    let lives = 3; // used in daily gauntlet & endless
    let score = 0;
    let parries = 0;
    let roundTimer = 30;
    let roundEndDelay = 0;
    let finished = false;

    let wallLeft = dailyMod === 'narrowArena' ? 160 : 70;
    let wallRight = dailyMod === 'narrowArena' ? LOGICAL_WIDTH - 160 : LOGICAL_WIDTH - 70;

    let playerHistory: Array<'light' | 'heavy' | 'block'> = [];
    let aiThinkFrames = 14;

    const getArena = (): ArenaConfig => {
      if (ctx.mode === 'daily' && gauntlet) {
        return gauntlet.arenas[Math.min(stageIndex, gauntlet.arenas.length - 1)]!;
      }
      if (ctx.mode === 'campaign') {
        return ONE_HIT_ARENAS[Math.min(ctx.level - 1, ONE_HIT_ARENAS.length - 1)]!;
      }
      return ONE_HIT_ARENAS[stageIndex % ONE_HIT_ARENAS.length]!;
    };

    let arena = getArena();
    let player = createFighter('player', 300, 1, 'ronin', '#38bdf8', '#f8fafc');
    let enemy = createFighter('enemy', 660, -1, arena.archetype, arena.enemyColor, '#fda4af');

    const resetRound = () => {
      arena = getArena();
      wallLeft = dailyMod === 'narrowArena' ? 160 : 70;
      wallRight = dailyMod === 'narrowArena' ? LOGICAL_WIDTH - 160 : LOGICAL_WIDTH - 70;
      player = createFighter('player', 300, 1, 'ronin', '#38bdf8', '#f8fafc');
      enemy = createFighter('enemy', 660, -1, arena.archetype, arena.enemyColor, '#fda4af');
      roundTimer = 30;
      roundEndDelay = 0;
      aiThinkFrames = 18;
    };

    const resetMatch = () => {
      stageIndex = 0;
      playerWins = 0;
      enemyWins = 0;
      lives = 3;
      score = 0;
      parries = 0;
      playerHistory = [];
      finished = false;
      resetRound();
    };

    resetMatch();

    const finishMatch = (won: boolean) => {
      if (finished) return;
      finished = true;
      loop.setPaused(true);
      const rank = computeOneHitRank(score, won, parries);
      const stagesCleared = ctx.mode === 'daily' ? stageIndex + (won ? 1 : 0) : playerWins;
      const summary =
        ctx.mode === 'daily'
          ? `${stagesCleared}/5`
          : ctx.mode === 'campaign'
            ? `${playerWins}:${enemyWins}`
            : `${stageIndex} KO`;

      ctx.onComplete({
        won,
        mode: ctx.mode,
        level: ctx.level,
        score,
        rank,
        summary,
        stats: [
          { label: { cs: 'Parry odrazy', en: 'Parries' }, value: String(parries) },
          { label: { cs: 'Výsledek', en: 'Result' }, value: summary }
        ],
        shareText: buildOneHitShareText(
          ctx.mode,
          ctx.dailyNumber,
          ctx.level,
          won,
          score,
          parries,
          stagesCleared,
          ctx.lang
        )
      });
    };

    const updateFighterStateMachine = (f: Fighter, moveDir: number, wantBlock: boolean, dt: number) => {
      const friction = dailyMod === 'slipperyRain' ? 0.94 : 0.78;
      if (f.dashCooldownFrames > 0) f.dashCooldownFrames--;
      if (f.iFrames > 0) f.iFrames--;

      if (f.state === 'IDLE' || f.state === 'WALK') {
        const speed = dailyMod === 'turbo15' ? 305 : 265;
        if (moveDir !== 0) {
          f.vx = moveDir * speed;
          f.state = 'WALK';
        } else {
          f.vx *= friction;
          f.state = 'IDLE';
        }
      } else if (f.state === 'DASH') {
        f.stateFrames--;
        if (f.stateFrames <= 0) {
          setFighterState(f, 'IDLE');
        }
      } else if (f.state === 'PARRY_WINDOW') {
        f.vx *= friction;
        f.stateFrames--;
        if (f.stateFrames <= 0) {
          setFighterState(f, wantBlock ? 'BLOCK' : 'IDLE');
        }
      } else if (f.state === 'BLOCK') {
        f.vx *= friction;
        if (!wantBlock) {
          setFighterState(f, 'IDLE');
        }
      } else if (f.state === 'STUNNED') {
        f.vx *= friction;
        f.stateFrames--;
        if (f.stateFrames <= 0) {
          setFighterState(f, 'IDLE');
        }
      } else if (f.state === 'DEAD') {
        f.vx *= 0.85;
      } else {
        // Attack phases
        f.vx *= 0.82;
        f.stateFrames--;
        if (f.state === 'LIGHT_STARTUP' && f.stateFrames <= 0) {
          ctx.audio.play('slice');
          f.vx = f.facing * 140;
          setFighterState(f, 'LIGHT_ACTIVE', FRAME_DATA.LIGHT_ACTIVE);
        } else if (f.state === 'LIGHT_ACTIVE' && f.stateFrames <= 0) {
          setFighterState(f, 'LIGHT_RECOVERY', FRAME_DATA.LIGHT_RECOVERY);
        } else if (f.state === 'LIGHT_RECOVERY' && f.stateFrames <= 0) {
          setFighterState(f, 'IDLE');
        } else if (f.state === 'HEAVY_STARTUP' && f.stateFrames <= 0) {
          ctx.audio.play('slice');
          f.vx = f.facing * 260;
          setFighterState(f, 'HEAVY_ACTIVE', FRAME_DATA.HEAVY_ACTIVE);
        } else if (f.state === 'HEAVY_ACTIVE' && f.stateFrames <= 0) {
          setFighterState(f, 'HEAVY_RECOVERY', FRAME_DATA.HEAVY_RECOVERY);
        } else if (f.state === 'HEAVY_RECOVERY' && f.stateFrames <= 0) {
          setFighterState(f, 'IDLE');
        }
      }

      f.x += f.vx * dt;
      f.x = Math.max(wallLeft, Math.min(wallRight, f.x));
    };

    const runAI = (): { moveDir: number; wantBlock: boolean } => {
      const dist = Math.abs(player.x - enemy.x);
      let moveDir = 0;
      let wantBlock = enemy.state === 'BLOCK';

      if (enemy.state !== 'IDLE' && enemy.state !== 'WALK' && enemy.state !== 'BLOCK') {
        return { moveDir: 0, wantBlock: false };
      }

      if (aiThinkFrames > 0) {
        aiThinkFrames--;
        if (dist > 118) moveDir = enemy.facing;
        return { moveDir, wantBlock };
      }

      const pace = ctx.mode === 'campaign' ? Math.max(10, 22 - ctx.level * 2) : 14;
      aiThinkFrames = ctx.rng.int(pace, pace + 12);
      wantBlock = false;

      // Shadow adaptive read
      const lastTwoLight =
        playerHistory.length >= 2 &&
        playerHistory[playerHistory.length - 1] === 'light' &&
        playerHistory[playerHistory.length - 2] === 'light';

      if (dist <= 122) {
        if (
          enemy.archetype === 'shadow' &&
          (player.state === 'LIGHT_STARTUP' || player.state === 'HEAVY_STARTUP' || lastTwoLight) &&
          ctx.rng.chance(0.52)
        ) {
          setFighterState(enemy, 'PARRY_WINDOW', FRAME_DATA.PARRY_WINDOW);
          return { moveDir: 0, wantBlock: true };
        }

        if (player.state === 'BLOCK' && ctx.rng.chance(0.65)) {
          setFighterState(enemy, 'HEAVY_STARTUP', FRAME_DATA.HEAVY_STARTUP);
          return { moveDir: 0, wantBlock: false };
        }

        const roll = ctx.rng.next();
        if (enemy.archetype === 'boxer') {
          if (roll < 0.52 && dist <= 96) {
            setFighterState(enemy, 'LIGHT_STARTUP', FRAME_DATA.LIGHT_STARTUP);
          } else if (roll < 0.72) {
            setFighterState(enemy, 'HEAVY_STARTUP', FRAME_DATA.HEAVY_STARTUP);
          } else if (roll < 0.88) {
            setFighterState(enemy, 'PARRY_WINDOW', FRAME_DATA.PARRY_WINDOW);
            wantBlock = true;
          } else if (enemy.dashCooldownFrames === 0) {
            setFighterState(enemy, 'DASH', FRAME_DATA.DASH_FRAMES);
            enemy.iFrames = FRAME_DATA.DASH_IFRAMES;
            enemy.dashCooldownFrames = FRAME_DATA.DASH_COOLDOWN;
            enemy.vx = -enemy.facing * 430;
          }
        } else if (enemy.archetype === 'muaythai') {
          if (roll < 0.48) {
            setFighterState(enemy, 'HEAVY_STARTUP', FRAME_DATA.HEAVY_STARTUP);
          } else if (roll < 0.76 && dist <= 95) {
            setFighterState(enemy, 'LIGHT_STARTUP', FRAME_DATA.LIGHT_STARTUP);
          } else {
            moveDir = -enemy.facing;
          }
        } else if (enemy.archetype === 'judoka') {
          if (roll < 0.45) {
            setFighterState(enemy, 'PARRY_WINDOW', FRAME_DATA.PARRY_WINDOW);
            wantBlock = true;
          } else if (roll < 0.75) {
            setFighterState(enemy, 'LIGHT_STARTUP', FRAME_DATA.LIGHT_STARTUP);
          } else {
            setFighterState(enemy, 'HEAVY_STARTUP', FRAME_DATA.HEAVY_STARTUP);
          }
        } else {
          if (roll < 0.42 && dist <= 96) {
            setFighterState(enemy, 'LIGHT_STARTUP', FRAME_DATA.LIGHT_STARTUP);
          } else if (roll < 0.68) {
            setFighterState(enemy, 'HEAVY_STARTUP', FRAME_DATA.HEAVY_STARTUP);
          } else if (roll < 0.84) {
            setFighterState(enemy, 'PARRY_WINDOW', FRAME_DATA.PARRY_WINDOW);
            wantBlock = true;
          } else {
            moveDir = -enemy.facing;
          }
        }
      } else {
        moveDir = enemy.facing;
      }

      return { moveDir, wantBlock };
    };

    const handleInteraction = (res: ReturnType<typeof resolveAttackInteraction>, defender: Fighter) => {
      if (res === 'none') return;

      if (res === 'ko') {
        ctx.audio.play('hitHeavy');
        loop.triggerHitStop(95);
        fx.shake(12, 0.25);
        fx.spawnBurst(defender.x, FLOOR_Y - 58, '#f43f5e', 24, 300);
        fx.spawnText(defender.x, FLOOR_Y - 120, '⚡ K.O.!', '#fde047', 28);
        roundEndDelay = 1.15;
      } else if (res === 'parried') {
        ctx.audio.play('parry');
        loop.triggerHitStop(80);
        fx.shake(6, 0.14);
        fx.spawnBurst((player.x + enemy.x) / 2, FLOOR_Y - 62, '#fbbf24', 18, 250);
        fx.spawnText(defender.x, FLOOR_Y - 115, '🛡️ PARRY!', '#fbbf24', 22);
        if (defender.id === 'player') {
          parries += 1;
          score += 180;
        }
      } else if (res === 'guard_break') {
        ctx.audio.play('hitHeavy');
        loop.triggerHitStop(60);
        fx.shake(9, 0.18);
        fx.spawnText(defender.x, FLOOR_Y - 115, '💥 GUARD BREAK!', '#fb7185', 20);
      } else if (res === 'blocked') {
        ctx.audio.play('hitLight');
        const push = defender.facing * -180;
        defender.vx = push;
        fx.spawnBurst((player.x + enemy.x) / 2, FLOOR_Y - 58, '#94a3b8', 8, 150);
      } else if (res === 'clash') {
        ctx.audio.play('parry');
        loop.triggerHitStop(55);
        player.vx = -player.facing * 260;
        enemy.vx = -enemy.facing * 260;
        setFighterState(player, 'IDLE');
        setFighterState(enemy, 'IDLE');
        fx.spawnText((player.x + enemy.x) / 2, FLOOR_Y - 115, '⚔️ CLASH!', '#e2e8f0', 22);
      }
    };

    const loop = new GameLoop({
      update(dt) {
        if (finished) return;

        if (roundEndDelay > 0) {
          roundEndDelay -= dt;
          updateFighterStateMachine(player, 0, false, dt);
          updateFighterStateMachine(enemy, 0, false, dt);
          fx.update(dt);
          if (roundEndDelay <= 0) {
            const pAlive = player.state !== 'DEAD';
            const eAlive = enemy.state !== 'DEAD';
            if (pAlive && !eAlive) {
              score += 350 + Math.round(roundTimer * 10);
              if (ctx.mode === 'daily') {
                if (stageIndex >= 4) {
                  finishMatch(true);
                } else {
                  stageIndex += 1;
                  resetRound();
                }
              } else if (ctx.mode === 'campaign') {
                playerWins += 1;
                if (playerWins >= 2) {
                  finishMatch(true);
                } else {
                  resetRound();
                }
              } else {
                stageIndex += 1;
                resetRound();
              }
            } else {
              if (ctx.mode === 'campaign') {
                enemyWins += 1;
                if (enemyWins >= 2) {
                  finishMatch(false);
                } else {
                  resetRound();
                }
              } else {
                lives -= 1;
                if (lives <= 0) {
                  finishMatch(false);
                } else {
                  resetRound();
                }
              }
            }
          }
          input.endFrame(dt);
          return;
        }

        roundTimer -= dt;
        if (roundTimer <= 10) {
          // Arena walls close in slightly during sudden death
          wallLeft = Math.min(280, wallLeft + 18 * dt);
          wallRight = Math.max(LOGICAL_WIDTH - 280, wallRight - 18 * dt);
        }
        if (roundTimer <= 0) {
          roundTimer = 0;
          // Closer to center wins timeout
          const pDist = Math.abs(player.x - LOGICAL_WIDTH / 2);
          const eDist = Math.abs(enemy.x - LOGICAL_WIDTH / 2);
          if (pDist <= eDist) {
            setFighterState(enemy, 'DEAD', 60);
          } else {
            setFighterState(player, 'DEAD', 60);
          }
          roundEndDelay = 1.0;
          input.endFrame(dt);
          return;
        }

        // Update facings when idle/walking
        if (player.state === 'IDLE' || player.state === 'WALK') {
          player.facing = enemy.x >= player.x ? 1 : -1;
        }
        if (enemy.state === 'IDLE' || enemy.state === 'WALK') {
          enemy.facing = player.x >= enemy.x ? 1 : -1;
        }

        // Player controls
        let pMove = 0;
        if (input.isAnyDown(['KeyA', 'ArrowLeft'])) pMove -= 1;
        if (input.isAnyDown(['KeyD', 'ArrowRight'])) pMove += 1;

        const wantBlock = input.isAnyDown(['KeyL', 'Space']);
        const canAct = player.state === 'IDLE' || player.state === 'WALK' || player.state === 'BLOCK';

        if (canAct) {
          if (input.wasPressed('KeyJ')) {
            setFighterState(player, 'LIGHT_STARTUP', FRAME_DATA.LIGHT_STARTUP);
            playerHistory.push('light');
            if (playerHistory.length > 4) playerHistory.shift();
          } else if (input.wasPressed('KeyK')) {
            setFighterState(player, 'HEAVY_STARTUP', FRAME_DATA.HEAVY_STARTUP);
            playerHistory.push('heavy');
            if (playerHistory.length > 4) playerHistory.shift();
          } else if (input.wasAnyPressed(['KeyL', 'Space'])) {
            setFighterState(player, 'PARRY_WINDOW', FRAME_DATA.PARRY_WINDOW);
            playerHistory.push('block');
            if (playerHistory.length > 4) playerHistory.shift();
          } else if (input.wasAnyPressed(['ShiftLeft', 'ShiftRight']) && player.dashCooldownFrames === 0) {
            setFighterState(player, 'DASH', FRAME_DATA.DASH_FRAMES);
            player.iFrames = FRAME_DATA.DASH_IFRAMES;
            player.dashCooldownFrames = FRAME_DATA.DASH_COOLDOWN;
            player.vx = (pMove !== 0 ? pMove : -player.facing) * 460;
          }
        }

        const aiCmd = runAI();

        updateFighterStateMachine(player, pMove, wantBlock, dt);
        updateFighterStateMachine(enemy, aiCmd.moveDir, aiCmd.wantBlock, dt);

        // Prevent overlap
        const minSep = 42;
        const diff = enemy.x - player.x;
        if (Math.abs(diff) < minSep && player.state !== 'DEAD' && enemy.state !== 'DEAD') {
          const push = (minSep - Math.abs(diff)) * 0.5;
          const sign = diff >= 0 ? 1 : -1;
          player.x = Math.max(wallLeft, player.x - sign * push);
          enemy.x = Math.min(wallRight, enemy.x + sign * push);
        }

        // Resolve attacks
        const pHit = resolveAttackInteraction(player, enemy, dailyMod === 'parryCounterOnly');
        handleInteraction(pHit, enemy);

        if (enemy.state !== 'DEAD') {
          const eHit = resolveAttackInteraction(enemy, player, dailyMod === 'parryCounterOnly');
          handleInteraction(eHit, player);
        }

        fx.update(dt);
        input.endFrame(dt);
      },

      render() {
        const g = canvasHandle.ctx;
        g.save();
        g.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Arena Sky
        const sky = g.createLinearGradient(0, 0, 0, FLOOR_Y);
        sky.addColorStop(0, arena.skyTop);
        sky.addColorStop(1, arena.skyBot);
        g.fillStyle = sky;
        g.fillRect(0, 0, LOGICAL_WIDTH, FLOOR_Y);

        // Sun / Moon silhouette
        g.fillStyle = 'rgba(244, 63, 94, 0.22)';
        g.beginPath();
        g.arc(LOGICAL_WIDTH / 2, 230, 115, 0, Math.PI * 2);
        g.fill();

        fx.applyShake(g);

        // Floor
        g.fillStyle = arena.floorColor;
        g.fillRect(0, FLOOR_Y, LOGICAL_WIDTH, LOGICAL_HEIGHT - FLOOR_Y);
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.fillRect(0, FLOOR_Y, LOGICAL_WIDTH, 3);

        // Arena boundary markers
        g.fillStyle = 'rgba(244, 63, 94, 0.22)';
        g.fillRect(0, 0, wallLeft, FLOOR_Y);
        g.fillRect(wallRight, 0, LOGICAL_WIDTH - wallRight, FLOOR_Y);

        // Draw Fighters
        drawFighter(g, player);
        drawFighter(g, enemy);

        // HUD
        g.textAlign = 'left';
        g.fillStyle = '#38bdf8';
        g.font = '800 18px system-ui, sans-serif';
        g.fillText(ctx.lang === 'cs' ? 'TY (RONIN)' : 'YOU (RONIN)', 28, 36);
        g.fillStyle = '#e2e8f0';
        g.font = '700 14px monospace';
        g.fillText(
          ctx.mode === 'campaign'
            ? `${'●'.repeat(playerWins)}${'○'.repeat(2 - playerWins)}`
            : `❤️ ${'●'.repeat(Math.max(0, lives))}`,
          28,
          60
        );

        g.textAlign = 'center';
        g.fillStyle = '#f8fafc';
        g.font = '900 28px monospace';
        g.fillText(String(Math.ceil(roundTimer)), LOGICAL_WIDTH / 2, 42);
        g.font = '700 13px system-ui, sans-serif';
        g.fillStyle = '#cbd5e1';
        const subHud =
          ctx.mode === 'daily' && dailyMod
            ? `${stageIndex + 1}/5 • ${tr(MOD_LABELS[dailyMod], ctx.lang)}`
            : `${tr(arena.title, ctx.lang)} • Score ${score}`;
        g.fillText(subHud, LOGICAL_WIDTH / 2, 66);

        g.textAlign = 'right';
        g.fillStyle = arena.enemyColor;
        g.font = '800 18px system-ui, sans-serif';
        g.fillText(tr(arena.enemyName, ctx.lang).toUpperCase(), LOGICAL_WIDTH - 28, 36);
        g.fillStyle = '#e2e8f0';
        g.font = '700 14px monospace';
        g.fillText(
          ctx.mode === 'campaign'
            ? `${'●'.repeat(enemyWins)}${'○'.repeat(2 - enemyWins)}`
            : `Score: ${score}`,
          LOGICAL_WIDTH - 28,
          60
        );

        fx.render(g);
        g.restore();
      }
    });

    loop.start();

    return {
      destroy() {
        loop.stop();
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
        resetMatch();
        loop.setPaused(false);
      }
    };
  }
};

function drawFighter(g: CanvasRenderingContext2D, f: Fighter): void {
  g.save();
  g.translate(f.x, FLOOR_Y);
  if (f.state === 'DEAD') {
    g.rotate(-f.facing * 1.35);
    g.translate(0, -18);
  }
  g.scale(f.facing, 1);

  // Shadow
  if (f.state !== 'DEAD') {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(0, 0, 26, 7, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Lean during heavy
  if (f.state === 'HEAVY_STARTUP') g.rotate(-0.22);
  if (f.state === 'HEAVY_ACTIVE') g.rotate(0.24);
  if (f.state === 'STUNNED') g.rotate(-0.14);

  // Body
  g.fillStyle = f.state === 'STUNNED' ? '#94a3b8' : f.color;
  g.fillRect(-16, -74, 32, 50);

  // Legs
  g.fillStyle = '#0f172a';
  g.fillRect(-14, -24, 10, 24);
  g.fillRect(4, -24, 10, 24);

  // Head + Headband
  g.fillStyle = '#f8fafc';
  g.beginPath();
  g.arc(0, -88, 13, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = f.accent;
  g.fillRect(-13, -94, 26, 5);

  // Telegraph flashes
  if (f.state === 'LIGHT_STARTUP') {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(16, -54, 9, 0, Math.PI * 2);
    g.fill();
  } else if (f.state === 'HEAVY_STARTUP') {
    g.fillStyle = '#ef4444';
    g.beginPath();
    g.arc(14, -56, 13, 0, Math.PI * 2);
    g.fill();
  }

  // Blade / Strike arcs
  if (f.state === 'LIGHT_ACTIVE') {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(14, -56);
    g.lineTo(FRAME_DATA.LIGHT_REACH - 4, -56);
    g.stroke();
  } else if (f.state === 'HEAVY_ACTIVE') {
    g.strokeStyle = '#f43f5e';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(14, -60);
    g.lineTo(FRAME_DATA.HEAVY_REACH - 4, -48);
    g.stroke();
  } else if (f.state === 'PARRY_WINDOW') {
    g.strokeStyle = '#fbbf24';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(16, -56, 26, -1.2, 1.2);
    g.stroke();
  } else if (f.state === 'BLOCK') {
    g.strokeStyle = '#38bdf8';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(22, -82);
    g.lineTo(22, -32);
    g.stroke();
  } else if (f.state === 'STUNNED') {
    g.fillStyle = '#fde047';
    g.font = '800 16px system-ui';
    g.textAlign = 'center';
    g.fillText('💫', 0, -110);
  }

  g.restore();
}
