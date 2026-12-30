import { LOGICAL_HEIGHT, LOGICAL_WIDTH, createLogicalCanvas } from '../../core/canvas';
import { EffectsManager } from '../../core/fx';
import { tr } from '../../core/i18n';
import { InputManager } from '../../core/input';
import { GameLoop } from '../../core/loop';
import type { GameContext, GameInstance, GameModule } from '../../core/types';
import { createTouchOverlay } from '../../ui/TouchOverlay';
import {
  BURGER_GRAVITY,
  BURGER_SHOT_LEVELS,
  LEFT_MAX_X,
  LEFT_MIN_X,
  MAX_CHARGE_SEC,
  PLAYER_MAX_HP,
  RIGHT_MAX_X,
  RIGHT_MIN_X,
  THROW_COOLDOWN_SEC,
  buildBurgerShotShareText,
  computeBurgerShotRank,
  computeThrowSpeed,
  createBurgerProjectile,
  generateDailyBurgerShotLevel,
  getTerrainSlope,
  getTerrainY,
  predictBallisticVelocity,
  resolveProjectileClashes,
  splitChickenBurger,
  type BurgerProjectile,
  type BurgerShotLevel
} from './logic';

const GAME_ID = 'burger-shot';

const ICON_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M6 52 Q24 34 36 42 T58 46 V58 H6 Z" fill="#10B981"/>
  <path d="M16 36 Q32 10 48 26" stroke="#F59E0B" stroke-width="3" stroke-dasharray="4 4" fill="none"/>
  <circle cx="46" cy="24" r="9" fill="#F59E0B"/>
  <rect x="38" y="23" width="16" height="4" rx="2" fill="#991B1B"/>
</svg>`;

export const burgerShotGame: GameModule = {
  meta: {
    id: GAME_ID,
    title: { cs: 'Burger Shot', en: 'Burger Shot' },
    subtitle: { cs: 'Samurajská burger dělostřelba na kopcích', en: 'Samurai Hilltop Burger Artillery' },
    description: {
      cs: 'Současně se vyhýbej po kopcovitém terénu a házej po botovi hovězí a kuřecí burgre. Srážka dvou burgerů ve vzduchu oba zneutralizuje!',
      en: 'Simultaneously dodge across hilly terrain and hurl beef & splitting chicken burgers at a samurai bot. Mid-air burger collisions neutralize both!'
    },
    category: 'action',
    region: 'jp',
    tags: [
      { cs: 'Samuraj', en: 'Samurai' },
      { cs: 'Burgery', en: 'Burgers' },
      { cs: 'Artilérie', en: 'Artillery' }
    ],
    accentColor: '#f59e0b',
    iconSvg: ICON_SVG,
    supportsDaily: true,
    supportsCampaign: true,
    supportsEndless: true,
    totalLevels: BURGER_SHOT_LEVELS.length,
    controls: {
      desktop: {
        cs: 'A / D (nebo ←/→) pohyb po kopcích • Myš míření • Levé tlačítko (držet) = Hovězí burger • Pravé tlačítko (držet) = Kuřecí burger',
        en: 'A / D (or ←/→) move along hills • Mouse aim • Hold Left Click = Beef Burger • Hold Right Click = Chicken Burger'
      },
      mobile: {
        cs: 'Vlevo tahací D-pad (◀ ▶) • Klepnutím na obrazovku zamíř • Vpravo podrž 🥩 Hovězí nebo 🍗 Kuřecí (tahem nahoru/dolů dolaď úhel) a pusť!',
        en: 'Left slide D-pad (◀ ▶) • Tap screen to set aim • Right hold 🥩 Beef or 🍗 Chicken (slide up/down to adjust angle) and release!'
      }
    },
    howToPlay: [
      {
        cs: 'Hraje se současně v reálném čase: uhýbej po kopcovitém terénu a zároveň házej burgre na bota.',
        en: 'Real-time simultaneous duel: dodge across the hilly terrain while throwing burgers at the bot.'
      },
      {
        cs: 'Levé tlačítko myši = Hovězí burger (dopadne na jedno místo s vyšším poškozením).',
        en: 'Left Click = Beef Burger (single impact with higher damage).'
      },
      {
        cs: 'Pravé tlačítko myši = Kuřecí burger (na vrcholu oblouku se rozpadne do 3 kusů — čím výše letí, tím širší rozptyl!).',
        en: 'Right Click = Chicken Burger (splits into 3 pieces at its peak — higher arc means wider spread!).'
      },
      {
        cs: 'Čím déle držíš tlačítko, tím větší síla hodu (až do stropu 100 %). Srážka dvou projektilů ve vzduchu oba smaže!',
        en: 'Hold longer for more throw power (capped at 100%). Two colliding burgers in mid-air neutralize each other!'
      }
    ]
  },

  getDailyStatus(storage, dateKey) {
    const rec = storage.getDailyResult(GAME_ID, dateKey);
    if (!rec) {
      return { completed: false, label: { cs: 'Denní duel', en: 'Daily Duel' } };
    }
    return {
      completed: true,
      won: rec.won,
      label: rec.won
        ? { cs: `Výhra • ${rec.summary}`, en: `Won • ${rec.summary}` }
        : { cs: `Prohra`, en: `Defeat` }
    };
  },

  mount(ctx: GameContext): GameInstance {
    // Ammo indicator / mobile toggle bar
    const ammoBar = document.createElement('div');
    ammoBar.style.display = 'flex';
    ammoBar.style.flexWrap = 'wrap';
    ammoBar.style.gap = '8px';
    ammoBar.style.justifyContent = 'center';

    let touchAmmo: 'beef' | 'chicken' = 'beef';

    const beefPill = document.createElement('button');
    beefPill.type = 'button';
    beefPill.className = 'pill-btn active';
    beefPill.textContent =
      ctx.lang === 'cs' ? '🥩 Hovězí (LMB • vyšší DMG)' : '🥩 Beef (LMB • High DMG)';

    const chickenPill = document.createElement('button');
    chickenPill.type = 'button';
    chickenPill.className = 'pill-btn';
    chickenPill.textContent =
      ctx.lang === 'cs' ? '🍗 Kuřecí (RMB • rozpad ve vzduchu)' : '🍗 Chicken (RMB • Air Split)';

    const syncPills = () => {
      beefPill.classList.toggle('active', touchAmmo === 'beef');
      chickenPill.classList.toggle('active', touchAmmo === 'chicken');
    };
    beefPill.addEventListener('click', () => {
      touchAmmo = 'beef';
      syncPills();
    });
    chickenPill.addEventListener('click', () => {
      touchAmmo = 'chicken';
      syncPills();
    });

    ammoBar.append(beefPill, chickenPill);
    ctx.container.appendChild(ammoBar);

    const canvasHandle = createLogicalCanvas(ctx.container);
    const input = new InputManager();
    const fx = new EffectsManager();

    let touchHoldBaseAimY = 240;

    const startButtonCharge = (ammo: 'beef' | 'chicken') => {
      if (finished || loop.isPaused()) return;
      touchAmmo = ammo;
      syncPills();
      chargingAmmo = ammo;
      chargeSec = 0;
      touchHoldBaseAimY = aimY;
    };

    const adjustAimFromButtonSlide = (_dx: number, dy: number) => {
      if (!chargingAmmo) return;
      aimY = Math.max(40, Math.min(440, touchHoldBaseAimY + dy * 2.2));
    };

    const releaseButtonCharge = () => {
      if (!chargingAmmo) return;
      launchPlayerBurger();
    };

    const touchOverlay = createTouchOverlay(
      ctx.container,
      input,
      ctx.lang,
      [],
      [
        {
          label: { cs: '🥩 Hovězí', en: '🥩 Beef' },
          code: 'KeyJ',
          accent: true,
          onHoldStart: () => startButtonCharge('beef'),
          onHoldMove: adjustAimFromButtonSlide,
          onHoldEnd: releaseButtonCharge
        },
        {
          label: { cs: '🍗 Kuřecí', en: '🍗 Chicken' },
          code: 'KeyK',
          onHoldStart: () => startButtonCharge('chicken'),
          onHoldMove: adjustAimFromButtonSlide,
          onHoldEnd: releaseButtonCharge
        }
      ],
      {
        leftMode: 'dpad-lr',
        hint: {
          cs: 'Klepni na arénu pro zamíření • Podrž 🥩 / 🍗 pro sílu hodu (tah nahoru/dolů mění úhel)',
          en: 'Tap arena to aim • Hold 🥩 / 🍗 to charge throw (slide up/down adjusts angle)'
        }
      }
    );

    let endlessWave = 0;
    const resolveLevel = (): BurgerShotLevel => {
      if (ctx.mode === 'daily') {
        return generateDailyBurgerShotLevel(ctx.rng);
      }
      if (ctx.mode === 'campaign') {
        return BURGER_SHOT_LEVELS[Math.min(ctx.level - 1, BURGER_SHOT_LEVELS.length - 1)]!;
      }
      return BURGER_SHOT_LEVELS[endlessWave % BURGER_SHOT_LEVELS.length]!;
    };

    let levelCfg = resolveLevel();
    let nextProjId = 1;

    let playerX = 180;
    let playerHp = PLAYER_MAX_HP;
    let playerCooldown = 0;

    let botX = 780;
    let botHp = levelCfg.botHp;
    let botMaxHp = levelCfg.botHp;
    let botFireTimer = 1.2;
    let botDodgeDir = 0;
    let botWanderTarget = 740;

    let aimX = 640;
    let aimY = 240;
    let chargingAmmo: 'beef' | 'chicken' | null = null;
    let chargingFromCanvas = false;
    let chargeSec = 0;

    let projectiles: BurgerProjectile[] = [];
    let clashesCount = 0;
    let hitsLanded = 0;
    let score = 0;
    let finished = false;

    const sakuraPetals = Array.from({ length: 18 }, (_, idx) => ({
      x: (idx * 57) % LOGICAL_WIDTH,
      y: 70 + ((idx * 41) % 260),
      vx: 14 + (idx % 3) * 8,
      vy: 18 + (idx % 4) * 6,
      rot: idx * 0.7,
      size: 3 + (idx % 3)
    }));

    const resetMatch = () => {
      endlessWave = 0;
      levelCfg = resolveLevel();
      playerX = 180;
      playerHp = PLAYER_MAX_HP;
      playerCooldown = 0;
      botX = 780;
      botHp = levelCfg.botHp;
      botMaxHp = levelCfg.botHp;
      botFireTimer = 1.1;
      botDodgeDir = 0;
      botWanderTarget = 740;
      chargingAmmo = null;
      chargeSec = 0;
      projectiles = [];
      clashesCount = 0;
      hitsLanded = 0;
      score = 0;
      finished = false;
    };

    resetMatch();

    // Mouse / Touch aiming & LMB/RMB charge listeners
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerMove = (e: PointerEvent) => {
      const pt = canvasHandle.toLogical(e.clientX, e.clientY);
      aimX = pt.x;
      aimY = pt.y;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (finished || loop.isPaused()) return;
      const pt = canvasHandle.toLogical(e.clientX, e.clientY);
      aimX = pt.x;
      aimY = pt.y;

      if (e.pointerType === 'touch') {
        chargingAmmo = touchAmmo;
        chargingFromCanvas = true;
        chargeSec = 0;
        return;
      }

      if (e.button === 0) {
        chargingAmmo = 'beef';
        chargingFromCanvas = true;
        chargeSec = 0;
      } else if (e.button === 2) {
        chargingAmmo = 'chicken';
        chargingFromCanvas = true;
        chargeSec = 0;
      }
    };

    const launchPlayerBurger = () => {
      if (!chargingAmmo || finished || loop.isPaused()) return;
      if (playerCooldown > 0) {
        chargingAmmo = null;
        chargingFromCanvas = false;
        chargeSec = 0;
        return;
      }

      const py = getTerrainY(playerX, levelCfg.terrain) - 34;
      const angle = Math.atan2(aimY - py, aimX - playerX);
      const speed = computeThrowSpeed(chargeSec);
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;

      projectiles.push(
        createBurgerProjectile(nextProjId++, 'player', chargingAmmo, playerX + 10, py, vx, vy)
      );
      ctx.audio.play('pop');
      playerCooldown = THROW_COOLDOWN_SEC;
      chargingAmmo = null;
      chargingFromCanvas = false;
      chargeSec = 0;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!chargingAmmo || !chargingFromCanvas) return;
      if (e.pointerType !== 'touch') {
        if (chargingAmmo === 'beef' && e.button !== 0) return;
        if (chargingAmmo === 'chicken' && e.button !== 2) return;
      }
      launchPlayerBurger();
    };

    canvasHandle.canvas.addEventListener('contextmenu', onContextMenu);
    canvasHandle.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const finishRun = (won: boolean) => {
      if (finished) return;
      finished = true;
      loop.setPaused(true);
      const finalScore = Math.max(
        0,
        score + (won ? Math.round(playerHp * 10) + clashesCount * 75 : 0)
      );
      const rank = computeBurgerShotRank(playerHp, won, clashesCount);
      const summary = won
        ? `${Math.max(1, Math.round(playerHp))} HP`
        : ctx.lang === 'cs'
          ? 'Porážka'
          : 'KO';

      ctx.onComplete({
        won,
        mode: ctx.mode,
        level: ctx.level,
        score: finalScore,
        rank,
        summary,
        stats: [
          {
            label: { cs: 'Zbývající HP', en: 'HP Left' },
            value: `${Math.max(0, Math.round(playerHp))} / ${PLAYER_MAX_HP}`
          },
          {
            label: { cs: 'Srážky ve vzduchu', en: 'Mid-Air Clashes' },
            value: String(clashesCount)
          },
          {
            label: { cs: 'Zásahy', en: 'Hits Landed' },
            value: String(hitsLanded)
          }
        ],
        shareText: buildBurgerShotShareText(
          ctx.mode,
          ctx.dailyNumber,
          ctx.level,
          won,
          playerHp,
          clashesCount,
          ctx.lang
        )
      });
    };

    const updateBot = (dt: number) => {
      // 1. Dodge incoming player projectiles predicted near botX
      let threatX: number | null = null;
      let nearestTime = 99;
      for (const p of projectiles) {
        if (p.owner !== 'player') continue;
        if (p.x < 340 || p.vx < -20) continue;
        const botY = getTerrainY(botX, levelCfg.terrain) - 24;
        if (p.vy > -120 && Math.abs(p.x - botX) < 160) {
          const tEst = Math.max(0.05, (botY - p.y) / Math.max(120, p.vy + 180));
          const predX = p.x + p.vx * tEst;
          if (Math.abs(predX - botX) < 68 && tEst < nearestTime) {
            nearestTime = tEst;
            threatX = predX;
          }
        }
      }

      if (threatX !== null) {
        botDodgeDir = botX >= threatX ? 1 : -1;
        if (botX > RIGHT_MAX_X - 35) botDodgeDir = -1;
        if (botX < RIGHT_MIN_X + 35) botDodgeDir = 1;
        botX += botDodgeDir * levelCfg.botMoveSpeed * dt;
      } else {
        const dx = botWanderTarget - botX;
        if (Math.abs(dx) < 14) {
          botWanderTarget = ctx.rng.float(RIGHT_MIN_X + 30, RIGHT_MAX_X - 30);
        } else {
          botX += Math.sign(dx) * levelCfg.botMoveSpeed * 0.58 * dt;
        }
      }

      botX = Math.max(RIGHT_MIN_X, Math.min(RIGHT_MAX_X, botX));

      // 2. Shoot burgers back simultaneously
      botFireTimer -= dt;
      if (botFireTimer <= 0) {
        botFireTimer = levelCfg.botFireInterval * ctx.rng.float(0.82, 1.18);
        const by = getTerrainY(botX, levelCfg.terrain) - 34;
        const py = getTerrainY(playerX, levelCfg.terrain) - 24;
        const useChicken = ctx.rng.chance(0.45);
        const jitter = ctx.rng.float(-levelCfg.botAimJitter, levelCfg.botAimJitter);
        const targetX = Math.max(LEFT_MIN_X, Math.min(LEFT_MAX_X, playerX + jitter));
        const flightTime = useChicken ? ctx.rng.float(1.45, 1.85) : ctx.rng.float(1.05, 1.4);

        const vel = predictBallisticVelocity(
          botX - 10,
          by,
          targetX,
          py,
          levelCfg.windAccel,
          flightTime
        );

        projectiles.push(
          createBurgerProjectile(
            nextProjId++,
            'bot',
            useChicken ? 'chicken' : 'beef',
            botX - 10,
            by,
            vel.vx,
            vel.vy
          )
        );
        ctx.audio.play('pop');
      }
    };

    const loop = new GameLoop({
      update(dt) {
        if (finished) return;

        if (playerCooldown > 0) playerCooldown = Math.max(0, playerCooldown - dt);

        // Player horizontal movement along terrain
        let moveDir = 0;
        if (input.isAnyDown(['KeyA', 'ArrowLeft'])) moveDir -= 1;
        if (input.isAnyDown(['KeyD', 'ArrowRight'])) moveDir += 1;
        playerX += moveDir * 215 * dt;
        playerX = Math.max(LEFT_MIN_X, Math.min(LEFT_MAX_X, playerX));

        // Charge power up to cap
        if (chargingAmmo) {
          chargeSec = Math.min(MAX_CHARGE_SEC, chargeSec + dt);
        }

        // Bot simultaneous movement + shooting
        updateBot(dt);

        // Step projectiles & handle Chicken mid-air split at apex
        const spawnedSplits: BurgerProjectile[] = [];
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i]!;
          p.vx += levelCfg.windAccel * dt;
          p.vy += BURGER_GRAVITY * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += (p.vx >= 0 ? 1 : -1) * 5.2 * dt;
          if (p.y < p.minY) p.minY = p.y;

          // Chicken Burger splits at apex (when starting to fall)
          if (p.kind === 'chicken' && !p.hasSplit && p.vy >= 0) {
            p.hasSplit = true;
            const pieces = splitChickenBurger(p, () => nextProjId++);
            spawnedSplits.push(...pieces);
            ctx.audio.play('slice');
            fx.spawnBurst(p.x, Math.max(76, p.y), '#fde047', 12, 190, 260);
            fx.spawnText(p.x, Math.max(92, p.y - 16), '🍗 SPLIT!', '#fde047', 15);
            projectiles.splice(i, 1);
            continue;
          }

          // Out of bounds horizontally (wide margin so wind can curve high lobs back in)
          if (p.x < -160 || p.x > LOGICAL_WIDTH + 160 || p.y > LOGICAL_HEIGHT + 60) {
            projectiles.splice(i, 1);
            continue;
          }
        }
        if (spawnedSplits.length > 0) {
          projectiles.push(...spawnedSplits);
        }

        // Mid-air projectile-vs-projectile neutralization
        const clashRes = resolveProjectileClashes(projectiles);
        projectiles = clashRes.remaining;
        for (const c of clashRes.clashes) {
          clashesCount += 1;
          score += 90;
          ctx.audio.play('parry');
          loop.triggerHitStop(32);
          fx.shake(5, 0.12);
          fx.spawnBurst(c.x, c.y, '#fde047', 16, 230, 280);
          fx.spawnBurst(c.x, c.y, '#f43f5e', 10, 180, 280);
          fx.spawnText(
            c.x,
            c.y - 14,
            ctx.lang === 'cs' ? '💥 ZRUŠENO!' : '💥 NEUTRALIZED!',
            '#fde047',
            16
          );
        }

        // Direct hit & terrain impact checks
        const playerY = getTerrainY(playerX, levelCfg.terrain) - 26;
        const botY = getTerrainY(botX, levelCfg.terrain) - 26;

        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i]!;
          const terrainY = getTerrainY(p.x, levelCfg.terrain);

          const distToBot = Math.hypot(p.x - botX, p.y - botY);
          const distToPlayer = Math.hypot(p.x - playerX, p.y - playerY);
          const hitBotDirectly = p.owner === 'player' && distToBot <= p.radius + 20;
          const hitPlayerDirectly = p.owner === 'bot' && distToPlayer <= p.radius + 20;
          const hitGround = p.y + p.radius >= terrainY;

          if (hitBotDirectly || hitPlayerDirectly || hitGround) {
            const impactX = p.x;
            const impactY = hitGround ? terrainY : p.y;
            const burstColor = p.kind === 'beef' ? '#ef4444' : '#fbbf24';
            fx.spawnBurst(impactX, impactY, burstColor, p.kind === 'beef' ? 16 : 9, 210);

            // Apply damage if within splash radius of opponent
            if (p.owner === 'player') {
              const d = Math.hypot(impactX - botX, impactY - botY);
              if (hitBotDirectly || d <= p.splashRadius) {
                const factor = hitBotDirectly ? 1 : Math.max(0.45, 1 - d / (p.splashRadius * 1.3));
                const dmg = Math.round(p.damage * factor);
                botHp = Math.max(0, botHp - dmg);
                hitsLanded += 1;
                score += dmg * 8;
                ctx.audio.play(p.kind === 'beef' ? 'hitHeavy' : 'hitLight');
                fx.shake(p.kind === 'beef' ? 8 : 4, 0.14);
                fx.spawnText(botX, botY - 42, `-${dmg}`, '#fb7185', p.kind === 'beef' ? 22 : 17);
              } else {
                ctx.audio.play('bounce');
              }
            } else {
              const d = Math.hypot(impactX - playerX, impactY - playerY);
              if (hitPlayerDirectly || d <= p.splashRadius) {
                const factor = hitPlayerDirectly ? 1 : Math.max(0.45, 1 - d / (p.splashRadius * 1.3));
                const dmg = Math.round(p.damage * factor);
                playerHp = Math.max(0, playerHp - dmg);
                ctx.audio.play(p.kind === 'beef' ? 'hitHeavy' : 'hitLight');
                fx.shake(p.kind === 'beef' ? 9 : 5, 0.16);
                fx.spawnText(playerX, playerY - 42, `-${dmg}`, '#f43f5e', p.kind === 'beef' ? 22 : 17);
              } else {
                ctx.audio.play('bounce');
              }
            }

            projectiles.splice(i, 1);

            if (botHp <= 0) {
              if (ctx.mode === 'endless') {
                endlessWave += 1;
                score += 400;
                levelCfg = resolveLevel();
                botMaxHp = levelCfg.botHp + endlessWave * 10;
                botHp = botMaxHp;
                playerHp = Math.min(PLAYER_MAX_HP, playerHp + 35);
                projectiles = [];
                ctx.audio.play('win');
                fx.spawnText(
                  LOGICAL_WIDTH / 2,
                  180,
                  ctx.lang === 'cs' ? `🏆 VLNA ${endlessWave + 1}! +35 HP` : `🏆 WAVE ${endlessWave + 1}! +35 HP`,
                  '#6ee7b7',
                  24
                );
                break;
              }
              finishRun(true);
              return;
            }
            if (playerHp <= 0) {
              finishRun(false);
              return;
            }
          }
        }

        fx.update(dt);
        for (const petal of sakuraPetals) {
          petal.x += (petal.vx + levelCfg.windAccel * 0.25) * dt;
          petal.y += petal.vy * dt;
          petal.rot += 1.8 * dt;
          if (petal.y > LOGICAL_HEIGHT - 80) {
            petal.y = 72;
            petal.x = ((petal.x + 190) % LOGICAL_WIDTH + LOGICAL_WIDTH) % LOGICAL_WIDTH;
          }
          if (petal.x < -10) petal.x = LOGICAL_WIDTH + 8;
          if (petal.x > LOGICAL_WIDTH + 10) petal.x = -8;
        }
        input.endFrame(dt);
      },

      render() {
        const g = canvasHandle.ctx;
        g.save();
        g.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Sky gradient
        const sky = g.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
        sky.addColorStop(0, levelCfg.skyTop);
        sky.addColorStop(1, levelCfg.skyBot);
        g.fillStyle = sky;
        g.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Distant mountain silhouettes
        g.fillStyle = 'rgba(15, 23, 42, 0.35)';
        g.beginPath();
        g.moveTo(0, LOGICAL_HEIGHT);
        g.lineTo(0, 310);
        g.lineTo(180, 195);
        g.lineTo(360, 290);
        g.lineTo(540, 170);
        g.lineTo(740, 270);
        g.lineTo(960, 185);
        g.lineTo(960, LOGICAL_HEIGHT);
        g.closePath();
        g.fill();

        // Corner Sakura branches & blossoms (framing left & right)
        drawSakuraCorner(g, 0, 68, 1);
        drawSakuraCorner(g, LOGICAL_WIDTH, 68, -1);

        // Drifting Sakura petals
        for (const petal of sakuraPetals) {
          g.save();
          g.translate(petal.x, petal.y);
          g.rotate(petal.rot);
          g.fillStyle = 'rgba(251, 207, 232, 0.72)';
          g.beginPath();
          g.ellipse(0, 0, petal.size, petal.size * 0.55, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }

        fx.applyShake(g);

        // Hilly Terrain
        const terrGrad = g.createLinearGradient(0, 260, 0, LOGICAL_HEIGHT);
        terrGrad.addColorStop(0, levelCfg.groundTop);
        terrGrad.addColorStop(1, levelCfg.groundBot);

        g.beginPath();
        g.moveTo(0, LOGICAL_HEIGHT);
        for (let x = 0; x <= LOGICAL_WIDTH; x += 6) {
          g.lineTo(x, getTerrainY(x, levelCfg.terrain));
        }
        g.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
        g.closePath();
        g.fillStyle = terrGrad;
        g.fill();

        // Mt. Fuji snow cap on the central dividing hill
        drawFujiSnowCap(g, levelCfg.terrain);

        // Terrain crest line
        g.strokeStyle = 'rgba(255,255,255,0.28)';
        g.lineWidth = 3;
        g.beginPath();
        for (let x = 0; x <= LOGICAL_WIDTH; x += 6) {
          const y = getTerrainY(x, levelCfg.terrain);
          if (x === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();

        // Aiming preview line & charge meter from player
        const pGroundY = getTerrainY(playerX, levelCfg.terrain);
        const launchX = playerX + 10;
        const launchY = pGroundY - 34;
        const aimAngle = Math.atan2(aimY - launchY, aimX - launchX);
        const previewSpeed = chargingAmmo ? computeThrowSpeed(chargeSec) : 520;
        const pvx = Math.cos(aimAngle) * previewSpeed;
        const pvy = Math.sin(aimAngle) * previewSpeed;

        g.fillStyle =
          chargingAmmo === 'chicken'
            ? 'rgba(253, 224, 71, 0.8)'
            : chargingAmmo === 'beef'
              ? 'rgba(244, 63, 94, 0.85)'
              : 'rgba(248, 250, 252, 0.45)';
        for (let step = 1; step <= 9; step++) {
          const t = step * 0.055;
          const dx = launchX + pvx * t + 0.5 * levelCfg.windAccel * t * t;
          const dy = launchY + pvy * t + 0.5 * BURGER_GRAVITY * t * t;
          g.beginPath();
          g.arc(dx, dy, chargingAmmo ? 3.5 : 2.3, 0, Math.PI * 2);
          g.fill();
        }

        // Crosshair at cursor
        g.strokeStyle = 'rgba(248, 250, 252, 0.7)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(aimX, aimY, 9, 0, Math.PI * 2);
        g.moveTo(aimX - 13, aimY);
        g.lineTo(aimX + 13, aimY);
        g.moveTo(aimX, aimY - 13);
        g.lineTo(aimX, aimY + 13);
        g.stroke();

        // Samurais
        drawSamurai(
          g,
          playerX,
          pGroundY,
          getTerrainSlope(playerX, levelCfg.terrain),
          1,
          '#38bdf8',
          '#f43f5e'
        );
        const bGroundY = getTerrainY(botX, levelCfg.terrain);
        drawSamurai(
          g,
          botX,
          bGroundY,
          getTerrainSlope(botX, levelCfg.terrain),
          -1,
          '#f43f5e',
          '#fde047'
        );

        // Charge power gauge above player while holding mouse button
        if (chargingAmmo) {
          const pct = Math.min(1, chargeSec / MAX_CHARGE_SEC);
          const barW = 68;
          const bx = playerX - barW / 2;
          const by = pGroundY - 82;
          g.fillStyle = 'rgba(11, 15, 23, 0.85)';
          g.fillRect(bx - 2, by - 2, barW + 4, 13);
          g.fillStyle =
            pct >= 0.99 ? '#fde047' : chargingAmmo === 'beef' ? '#f43f5e' : '#38bdf8';
          g.fillRect(bx, by, barW * pct, 9);
          g.font = '800 11px system-ui';
          g.textAlign = 'center';
          g.fillStyle = '#ffffff';
          g.fillText(
            chargingAmmo === 'beef' ? '🥩' : '🍗',
            playerX,
            by - 5
          );
        }

        // Projectiles + top-of-screen offscreen altitude markers
        for (const p of projectiles) {
          if (p.y < 68 && p.x >= 14 && p.x <= LOGICAL_WIDTH - 14) {
            const markerColor =
              p.kind === 'beef' ? '#f43f5e' : p.kind === 'chicken' ? '#38bdf8' : '#fbbf24';
            g.save();
            g.fillStyle = markerColor;
            g.beginPath();
            g.moveTo(p.x, 71);
            g.lineTo(p.x - 7, 82);
            g.lineTo(p.x + 7, 82);
            g.closePath();
            g.fill();
            g.font = '800 10px monospace';
            g.textAlign = 'center';
            g.fillStyle = '#f8fafc';
            g.fillText(`${Math.round(68 - p.y)}`, p.x, 93);
            g.restore();
          } else {
            drawBurgerProjectile(g, p);
          }
        }

        // Top HUD
        g.fillStyle = 'rgba(11, 15, 23, 0.78)';
        g.fillRect(0, 0, LOGICAL_WIDTH, 68);

        // Player HP
        g.textAlign = 'left';
        g.fillStyle = '#38bdf8';
        g.font = '800 14px system-ui, sans-serif';
        g.fillText(ctx.lang === 'cs' ? 'TY (SAMURAJ)' : 'YOU (SAMURAI)', 22, 24);
        drawHpBar(g, 22, 34, 210, playerHp, PLAYER_MAX_HP, '#10b981');

        // Center Info (Stage + Wind + Clashes)
        g.textAlign = 'center';
        g.fillStyle = '#f8fafc';
        g.font = '800 16px system-ui, sans-serif';
        g.fillText(tr(levelCfg.title, ctx.lang), LOGICAL_WIDTH / 2, 26);
        g.font = '700 12px monospace';
        g.fillStyle = '#cbd5e1';
        const windLabel =
          levelCfg.windAccel === 0
            ? ctx.lang === 'cs'
              ? 'Bezvětří'
              : 'Calm Wind'
            : levelCfg.windAccel > 0
              ? `💨 >>> ${Math.round(levelCfg.windAccel)}`
              : `💨 <<< ${Math.round(Math.abs(levelCfg.windAccel))}`;
        g.fillText(`${windLabel}  •  💥 ${clashesCount}`, LOGICAL_WIDTH / 2, 48);

        // Bot HP
        g.textAlign = 'right';
        g.fillStyle = '#fb7185';
        g.font = '800 14px system-ui, sans-serif';
        g.fillText(tr(levelCfg.botName, ctx.lang).toUpperCase(), LOGICAL_WIDTH - 22, 24);
        drawHpBar(g, LOGICAL_WIDTH - 232, 34, 210, botHp, botMaxHp, '#f43f5e');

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
        window.removeEventListener('pointerup', onPointerUp);
        input.destroy();
        touchOverlay.destroy();
        canvasHandle.destroy();
        ammoBar.remove();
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

function drawFujiSnowCap(
  g: CanvasRenderingContext2D,
  terrain: BurgerShotLevel['terrain']
): void {
  const startX = 390;
  const endX = 570;
  let peakY = LOGICAL_HEIGHT;
  for (let x = startX; x <= endX; x += 4) {
    peakY = Math.min(peakY, getTerrainY(x, terrain));
  }
  const snowLineBase = peakY + 46;

  g.save();
  g.beginPath();
  g.moveTo(startX, getTerrainY(startX, terrain));
  for (let x = startX; x <= endX; x += 4) {
    g.lineTo(x, getTerrainY(x, terrain));
  }
  // Jagged Mt. Fuji snowline underneath
  const teeth = 6;
  for (let i = teeth; i >= 0; i--) {
    const tx = startX + ((endX - startX) * i) / teeth;
    const edgeFade = 1 - Math.abs((tx - 480) / 95);
    const jag = i % 2 === 0 ? 8 : -7;
    const ty = Math.max(getTerrainY(tx, terrain), snowLineBase - (1 - edgeFade) * 18 + jag);
    g.lineTo(tx, ty);
  }
  g.closePath();

  const snowGrad = g.createLinearGradient(0, peakY, 0, snowLineBase + 10);
  snowGrad.addColorStop(0, '#ffffff');
  snowGrad.addColorStop(0.75, '#e2e8f0');
  snowGrad.addColorStop(1, '#cbd5e1');
  g.fillStyle = snowGrad;
  g.fill();
  g.restore();
}

function drawSakuraCorner(
  g: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  dir: 1 | -1
): void {
  g.save();
  g.translate(originX, originY);
  g.scale(dir, 1);

  // Dark gnarled branch
  g.strokeStyle = '#3f2321';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-6, 18);
  g.quadraticCurveTo(48, 34, 118, 22);
  g.moveTo(38, 28);
  g.quadraticCurveTo(72, 54, 96, 74);
  g.stroke();

  // Blossom clusters
  const clusters = [
    { x: 30, y: 20, r: 22 },
    { x: 68, y: 24, r: 26 },
    { x: 110, y: 20, r: 19 },
    { x: 92, y: 66, r: 18 },
    { x: 16, y: 48, r: 16 }
  ];
  for (const c of clusters) {
    g.fillStyle = 'rgba(244, 114, 182, 0.38)';
    g.beginPath();
    g.arc(c.x, c.y, c.r + 4, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = 'rgba(251, 207, 232, 0.85)';
    g.beginPath();
    g.arc(c.x - 4, c.y - 2, c.r * 0.65, 0, Math.PI * 2);
    g.arc(c.x + 6, c.y + 3, c.r * 0.55, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#f472b6';
    g.beginPath();
    g.arc(c.x + 2, c.y - 3, 4, 0, Math.PI * 2);
    g.fill();
  }

  g.restore();
}

function drawSamurai(
  g: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  slope: number,
  facing: 1 | -1,
  armorColor: string,
  accentColor: string
): void {
  g.save();
  g.translate(x, groundY);
  g.rotate(slope * 0.45);
  g.scale(facing, 1);

  // Shadow
  g.fillStyle = 'rgba(0,0,0,0.34)';
  g.beginPath();
  g.ellipse(0, 1, 20, 5.5, 0, 0, Math.PI * 2);
  g.fill();

  // Katana sheath & hilt at hip
  g.save();
  g.translate(-6, -24);
  g.rotate(-0.32);
  g.fillStyle = '#0f172a';
  g.fillRect(-20, -2, 30, 4);
  g.fillStyle = '#fbbf24';
  g.fillRect(8, -4, 3, 8); // tsuba guard
  g.fillStyle = accentColor;
  g.fillRect(11, -2, 10, 4); // tsuka handle
  g.restore();

  // Hakama wide samurai trousers
  g.fillStyle = '#0f172a';
  g.beginPath();
  g.moveTo(-13, -18);
  g.lineTo(-16, 0);
  g.lineTo(-3, 0);
  g.lineTo(0, -14);
  g.lineTo(3, 0);
  g.lineTo(16, 0);
  g.lineTo(13, -18);
  g.closePath();
  g.fill();

  // Kusazuri (armor skirt plates)
  g.fillStyle = armorColor;
  g.fillRect(-14, -24, 12, 8);
  g.fillRect(2, -24, 12, 8);

  // Do (layered chestplate)
  g.fillStyle = armorColor;
  g.fillRect(-13, -46, 26, 23);
  g.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  g.lineWidth = 1.5;
  for (let py = -41; py <= -29; py += 6) {
    g.beginPath();
    g.moveTo(-13, py);
    g.lineTo(13, py);
    g.stroke();
  }

  // Obi sash
  g.fillStyle = accentColor;
  g.fillRect(-13, -27, 26, 4);

  // Sode (shoulder armor guards)
  g.fillStyle = '#1e293b';
  g.fillRect(-18, -47, 7, 13);
  g.fillRect(11, -47, 7, 13);
  g.strokeStyle = accentColor;
  g.lineWidth = 1.2;
  g.strokeRect(-18, -47, 7, 13);
  g.strokeRect(11, -47, 7, 13);

  // Head + Menpo (samurai face mask)
  g.fillStyle = '#fde68a';
  g.beginPath();
  g.arc(0, -56, 9.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1e293b';
  g.beginPath();
  g.arc(0, -55, 9.5, 0.1, Math.PI - 0.1);
  g.fill();
  // Eyes
  g.fillStyle = '#0f172a';
  g.fillRect(3, -58, 3, 2);

  // Kabuto helmet + Shikoro neck guard
  g.fillStyle = '#1e293b';
  g.beginPath();
  g.arc(0, -58, 12, Math.PI, 0);
  g.closePath();
  g.fill();
  // Neck guard flaps
  g.fillStyle = armorColor;
  g.beginPath();
  g.moveTo(-15, -57);
  g.lineTo(-10, -58);
  g.lineTo(-12, -49);
  g.lineTo(-18, -50);
  g.closePath();
  g.fill();

  // Gold Kuwagata crescent horns
  g.strokeStyle = '#fbbf24';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(2, -66);
  g.quadraticCurveTo(-5, -78, -9, -82);
  g.moveTo(2, -66);
  g.quadraticCurveTo(10, -78, 14, -82);
  g.stroke();

  g.restore();
}

function drawSesameSeeds(g: CanvasRenderingContext2D, r: number, yTop: number): void {
  g.fillStyle = '#fef9c3';
  const seeds = [
    { x: -r * 0.45, y: yTop + 3 },
    { x: -r * 0.1, y: yTop + 1.5 },
    { x: r * 0.25, y: yTop + 3.5 },
    { x: r * 0.52, y: yTop + 5 },
    { x: -r * 0.28, y: yTop + 5.5 }
  ];
  for (const s of seeds) {
    g.beginPath();
    g.ellipse(s.x, s.y, 1.6, 0.9, 0.3, 0, Math.PI * 2);
    g.fill();
  }
}

function drawBurgerProjectile(g: CanvasRenderingContext2D, p: BurgerProjectile): void {
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot);

  const r = p.radius;

  if (p.kind === 'beef') {
    // Sesame top bun
    g.fillStyle = '#f59e0b';
    g.beginPath();
    g.arc(0, -4, r, Math.PI, 0);
    g.fill();
    drawSesameSeeds(g, r, -r - 2);

    // Crispy Bacon strip (wavy crimson/pink)
    g.strokeStyle = '#be123c';
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(-r + 1, -3);
    g.quadraticCurveTo(-r * 0.4, -6, 0, -3);
    g.quadraticCurveTo(r * 0.4, 0, r - 1, -3);
    g.stroke();

    // Melted Cheddar cheese slice
    g.fillStyle = '#facc15';
    g.beginPath();
    g.moveTo(-r - 1, -1);
    g.lineTo(r + 1, -1);
    g.lineTo(r - 2, 3);
    g.lineTo(2, 6);
    g.lineTo(-4, 2);
    g.lineTo(-r + 2, 3);
    g.closePath();
    g.fill();

    // Thick Beef patty
    g.fillStyle = '#782218';
    g.fillRect(-r, 2, r * 2, 6);

    // Bottom bun
    g.fillStyle = '#d97706';
    g.fillRect(-r + 1, 8, r * 2 - 2, 4.5);
  } else if (p.kind === 'chicken') {
    // Subtle sky-blue aura for splitting chicken burger
    g.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, r + 4, 0, Math.PI * 2);
    g.stroke();

    // Sesame top bun
    g.fillStyle = '#fbbf24';
    g.beginPath();
    g.arc(0, -3, r, Math.PI, 0);
    g.fill();
    drawSesameSeeds(g, r, -r - 1);

    // Fresh ruffled lettuce
    g.strokeStyle = '#22c55e';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(-r - 1, -1);
    g.quadraticCurveTo(-r * 0.5, -4, 0, -1);
    g.quadraticCurveTo(r * 0.5, 2, r + 1, -1);
    g.stroke();

    // Crispy Golden Chicken Strip
    g.fillStyle = '#ea580c';
    g.beginPath();
    g.roundRect(-r - 1, 1, (r + 1) * 2, 6.5, 3);
    g.fill();
    g.fillStyle = '#fde047';
    g.fillRect(-r + 3, 2.5, r * 1.2, 2);

    // Bottom bun
    g.fillStyle = '#d97706';
    g.fillRect(-r + 1, 8, r * 2 - 2, 4);
  } else {
    // Split Chicken Burger pieces: distinct bun, crispy chicken strip, or lettuce
    if (p.pieceType === 'bun') {
      g.fillStyle = '#fbbf24';
      g.beginPath();
      g.arc(0, 2, r + 1, Math.PI, 0);
      g.closePath();
      g.fill();
      drawSesameSeeds(g, r + 1, -r + 2);
    } else if (p.pieceType === 'lettuce') {
      g.fillStyle = '#22c55e';
      g.beginPath();
      g.moveTo(-r - 2, 2);
      g.quadraticCurveTo(-r * 0.4, -8, 0, -3);
      g.quadraticCurveTo(r * 0.5, -9, r + 2, 1);
      g.quadraticCurveTo(0, 7, -r - 2, 2);
      g.fill();
      g.strokeStyle = '#86efac';
      g.lineWidth = 1.4;
      g.stroke();
    } else {
      // Crispy Chicken Strip
      g.fillStyle = '#ea580c';
      g.beginPath();
      g.moveTo(-r - 3, 0);
      g.lineTo(-r * 0.4, -5);
      g.lineTo(r * 0.3, -4);
      g.lineTo(r + 3, 0);
      g.lineTo(r * 0.5, 5);
      g.lineTo(-r * 0.5, 4);
      g.closePath();
      g.fill();
      g.strokeStyle = '#fde047';
      g.lineWidth = 1.8;
      g.stroke();
    }
  }

  g.restore();
}

function drawHpBar(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  hp: number,
  maxHp: number,
  color: string
): void {
  const pct = Math.max(0, Math.min(1, hp / maxHp));
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(x, y, w, 13);
  g.fillStyle = color;
  g.fillRect(x, y, w * pct, 13);
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.strokeRect(x, y, w, 13);

  g.fillStyle = '#ffffff';
  g.font = '800 10px monospace';
  g.textAlign = 'center';
  g.fillText(`${Math.ceil(hp)} / ${maxHp}`, x + w / 2, y + 10);
}
