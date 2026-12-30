import { LOGICAL_HEIGHT, LOGICAL_WIDTH, createLogicalCanvas } from '../../core/canvas';
import { EffectsManager } from '../../core/fx';
import { tr, type LocalizedText } from '../../core/i18n';
import { InputManager } from '../../core/input';
import { GameLoop } from '../../core/loop';
import type { GameContext, GameInstance, GameModule, RankGrade } from '../../core/types';
import { createTouchOverlay } from '../../ui/TouchOverlay';
import { BeachAdaptiveAI } from './ai';
import {
  BEACH_FIGHTERS,
  BALL_RADIUS,
  GROUND_Y,
  NET_HALF_W,
  NET_X,
  PLAYER_RADIUS,
  resolvePlayerBallCollision,
  stepBallPhysics,
  type BallState,
  type BeachPlayer,
  type FighterClassId
} from './physics';

const GAME_ID = 'beach-dojo';

const ICON_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="32" cy="24" r="14" fill="#FDE047"/>
  <path d="M19 20c8 2 18 2 26 0M22 32c6-4 14-4 20 0" stroke="#0B0F17" stroke-width="2.5"/>
  <path d="M6 48c16-6 36-6 52 0v8H6v-8z" fill="#06B6D4"/>
</svg>`;

interface BeachStage {
  level: number;
  title: LocalizedText;
  enemyClass: FighterClassId;
  enemyName: LocalizedText;
  skyTop: string;
  skyBot: string;
  sandColor: string;
  windAccel: number;
  netHeight: number;
  gravity: number;
}

const BEACH_STAGES: BeachStage[] = [
  {
    level: 1,
    title: { cs: 'Slunečná zátoka', en: 'Sunny Cove' },
    enemyClass: 'samurai',
    enemyName: { cs: 'Plážový Ken', en: 'Beach Ken' },
    skyTop: '#0ea5e9',
    skyBot: '#bae6fd',
    sandColor: '#fcd34d',
    windAccel: 0,
    netHeight: 142,
    gravity: 900
  },
  {
    level: 2,
    title: { cs: 'Větrný útes', en: 'Windy Cliff' },
    enemyClass: 'judoka',
    enemyName: { cs: 'Taro', en: 'Taro' },
    skyTop: '#0369a1',
    skyBot: '#7dd3fc',
    sandColor: '#fbbf24',
    windAccel: -95,
    netHeight: 145,
    gravity: 900
  },
  {
    level: 3,
    title: { cs: 'Deštivé molo', en: 'Rainy Pier' },
    enemyClass: 'muaythai',
    enemyName: { cs: 'Kru Som', en: 'Kru Som' },
    skyTop: '#1e293b',
    skyBot: '#475569',
    sandColor: '#d97706',
    windAccel: 85,
    netHeight: 148,
    gravity: 920
  },
  {
    level: 4,
    title: { cs: 'Západ slunce Dojo', en: 'Sunset Dojo' },
    enemyClass: 'samurai',
    enemyName: { cs: 'Ronin Kai', en: 'Ronin Kai' },
    skyTop: '#7c2d12',
    skyBot: '#fb7185',
    sandColor: '#f59e0b',
    windAccel: 0,
    netHeight: 154,
    gravity: 920
  },
  {
    level: 5,
    title: { cs: 'Měsíční laguna', en: 'Moonlit Lagoon' },
    enemyClass: 'judoka',
    enemyName: { cs: 'Mistr Yuki', en: 'Master Yuki' },
    skyTop: '#0f172a',
    skyBot: '#1e3a8a',
    sandColor: '#cbd5e1',
    windAccel: -120,
    netHeight: 152,
    gravity: 860
  },
  {
    level: 6,
    title: { cs: 'Neonový stadion', en: 'Neon Stadium' },
    enemyClass: 'cyberbot',
    enemyName: { cs: 'AI Nexus-9', en: 'AI Nexus-9' },
    skyTop: '#1e1b4b',
    skyBot: '#701a75',
    sandColor: '#38bdf8',
    windAccel: 110,
    netHeight: 155,
    gravity: 920
  }
];

export const beachDojoGame: GameModule = {
  meta: {
    id: GAME_ID,
    title: { cs: 'Beach Dojo', en: 'Beach Dojo' },
    subtitle: { cs: 'Plážový volejbal × bojová umění', en: 'Beach Volleyball × Martial Arts' },
    description: {
      cs: '1v1 plážový volejbal se smeč-kopy, šmykem do písku, Ki Parry odrazy a adaptivní AI na 6 plážích. Max 3 dotyky na straně!',
      en: '1v1 beach volleyball with smash kicks, sand dashes, Ki Parry blocks, and adaptive AI across 6 beaches. Max 3 touches per side!'
    },
    category: 'sports',
    region: 'jp',
    tags: [
      { cs: 'Plážový volejbal', en: 'Beach Volleyball' },
      { cs: 'Bojové sporty', en: 'Combat Sports' },
      { cs: 'AI', en: 'AI' }
    ],
    accentColor: '#06b6d4',
    iconSvg: ICON_SVG,
    supportsDaily: true,
    supportsCampaign: true,
    supportsEndless: true,
    totalLevels: BEACH_STAGES.length,
    controls: {
      desktop: {
        cs: 'A / D pohyb • W skok • Space / J smeč-kop (ve vzduchu) • Shift / K dash • L parry (nabíjí Ki)',
        en: 'A / D move • W jump • Space / J smash kick (airborne) • Shift / K sand dash • L parry (charges Ki)'
      },
      mobile: {
        cs: 'Vlevo šipky do stran, vpravo Skok, Smeč, Dash a Parry.',
        en: 'Left/Right arrows on left; Jump, Smash, Dash, and Parry on right.'
      }
    },
    howToPlay: [
      {
        cs: 'Hraje se do 7 bodů (v koncovce o 2). Na své straně máš maximálně 3 dotyky!',
        en: 'First to 7 points (win by 2). You have a maximum of 3 touches per side!'
      },
      {
        cs: 'Ve vzduchu u míče stiskni Space / J pro tvrdý smeč-kop přes síť.',
        en: 'Press Space / J while airborne near the ball for a fierce smash kick.'
      },
      {
        cs: 'Parry (L) tlumí smeče a nabíjí Ki bar — při 100 % spustíš speciální Ki úder.',
        en: 'Parry (L) softens smashes and charges your Ki bar — at 100%, smash unleashes a Ki Special.'
      }
    ]
  },

  getDailyStatus(storage, dateKey) {
    const rec = storage.getDailyResult(GAME_ID, dateKey);
    if (!rec) {
      return { completed: false, label: { cs: 'Denní Boss', en: 'Daily Boss' } };
    }
    return {
      completed: true,
      won: rec.won,
      label: rec.won
        ? { cs: `Výhra • ${rec.summary}`, en: `Won • ${rec.summary}` }
        : { cs: `Prohra • ${rec.summary}`, en: `Lost • ${rec.summary}` }
    };
  },

  mount(ctx: GameContext): GameInstance {
    // Compact fighter selector bar above canvas
    const pickerBar = document.createElement('div');
    pickerBar.style.display = 'flex';
    pickerBar.style.flexWrap = 'wrap';
    pickerBar.style.gap = '6px';
    pickerBar.style.justifyContent = 'center';

    let selectedClass: FighterClassId = 'samurai';
    const classButtons = new Map<FighterClassId, HTMLButtonElement>();

    for (const id of Object.keys(BEACH_FIGHTERS) as FighterClassId[]) {
      const prof = BEACH_FIGHTERS[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pill-btn${id === selectedClass ? ' active' : ''}`;
      btn.textContent = `${tr(prof.name, ctx.lang)} (${tr(prof.kiName, ctx.lang)})`;
      btn.addEventListener('click', () => {
        selectedClass = id;
        player.profile = BEACH_FIGHTERS[id];
        for (const [k, b] of classButtons) {
          b.classList.toggle('active', k === id);
        }
        ctx.audio.play('uiClick');
      });
      classButtons.set(id, btn);
      pickerBar.appendChild(btn);
    }
    ctx.container.appendChild(pickerBar);

    const canvasHandle = createLogicalCanvas(ctx.container);
    const input = new InputManager();
    const fx = new EffectsManager();
    const ai = new BeachAdaptiveAI();

    const touchOverlay = createTouchOverlay(
      ctx.container,
      input,
      ctx.lang,
      [
        { label: { cs: '◀', en: '◀' }, code: 'ArrowLeft' },
        { label: { cs: '▶', en: '▶' }, code: 'ArrowRight' },
        { label: { cs: 'Skok', en: 'Jump' }, code: 'KeyW' }
      ],
      [
        { label: { cs: 'Smeč', en: 'Smash' }, code: 'Space', accent: true },
        { label: { cs: 'Dash', en: 'Dash' }, code: 'ShiftLeft' },
        { label: { cs: 'Parry', en: 'Parry' }, code: 'KeyL' }
      ]
    );

    const stage: BeachStage = (() => {
      if (ctx.mode === 'daily') {
        const classes: FighterClassId[] = ['samurai', 'muaythai', 'judoka', 'cyberbot'];
        const ec = ctx.rng.pick(classes);
        const modRoll = ctx.rng.int(0, 2);
        return {
          level: 0,
          title: { cs: 'Denní Boss Aréna', en: 'Daily Boss Arena' },
          enemyClass: ec,
          enemyName: {
            cs: `Boss ${tr(BEACH_FIGHTERS[ec].name, 'cs')}`,
            en: `Boss ${tr(BEACH_FIGHTERS[ec].name, 'en')}`
          },
          skyTop: '#0f172a',
          skyBot: '#0284c7',
          sandColor: '#fcd34d',
          windAccel: modRoll === 2 ? (ctx.rng.chance(0.5) ? 130 : -130) : ctx.rng.int(-60, 60),
          netHeight: modRoll === 0 ? 175 : 148,
          gravity: modRoll === 1 ? 760 : 900
        };
      }
      if (ctx.mode === 'campaign') {
        return BEACH_STAGES[Math.min(ctx.level - 1, BEACH_STAGES.length - 1)]!;
      }
      return BEACH_STAGES[0]!;
    })();

    const targetPoints = 7;
    let playerScore = 0;
    let enemyScore = 0;
    let smashesLanded = 0;
    let rallyPause = 0.7;
    let finished = false;
    let endlessStreak = 0;

    const player: BeachPlayer = {
      side: 'left',
      profile: BEACH_FIGHTERS[selectedClass],
      x: 220,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      grounded: true,
      ki: 0,
      dashFrames: 0,
      dashCooldown: 0,
      parryFrames: 0,
      smashCooldown: 0
    };

    const enemy: BeachPlayer = {
      side: 'right',
      profile: BEACH_FIGHTERS[stage.enemyClass],
      x: 740,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      grounded: true,
      ki: 0,
      dashFrames: 0,
      dashCooldown: 0,
      parryFrames: 0,
      smashCooldown: 0
    };

    const ball: BallState = {
      x: 220,
      y: 200,
      vx: 0,
      vy: 0,
      spin: 0,
      isSmashed: false,
      kiType: null,
      glitchUsed: false,
      lastTouchSide: null,
      touchesLeft: 0,
      touchesRight: 0
    };

    const serveBall = (server: 'left' | 'right') => {
      player.x = 220;
      player.y = GROUND_Y;
      player.vx = 0;
      player.vy = 0;
      player.grounded = true;

      enemy.x = 740;
      enemy.y = GROUND_Y;
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.grounded = true;

      ball.x = server === 'left' ? 220 : 740;
      ball.y = 185;
      ball.vx = 0;
      ball.vy = -80;
      ball.isSmashed = false;
      ball.kiType = null;
      ball.glitchUsed = false;
      ball.lastTouchSide = null;
      ball.touchesLeft = 0;
      ball.touchesRight = 0;
      rallyPause = 0.65;
    };

    const resetMatch = () => {
      playerScore = 0;
      enemyScore = 0;
      smashesLanded = 0;
      player.ki = 0;
      enemy.ki = 0;
      finished = false;
      serveBall('left');
    };

    resetMatch();

    const finishMatch = (won: boolean) => {
      if (finished) return;
      finished = true;
      loop.setPaused(true);

      const diff = playerScore - enemyScore;
      const totalScore = Math.max(0, playerScore * 160 + diff * 90 + smashesLanded * 40);
      const rank: RankGrade = !won ? 'C' : diff >= 4 ? 'S' : diff >= 2 ? 'A' : 'B';
      const summary = `${playerScore}:${enemyScore}`;

      const shareTitle =
        ctx.mode === 'daily'
          ? `🏐🥋 Beach Dojo #${ctx.dailyNumber}`
          : `🏐🥋 Beach Dojo Lv.${ctx.level}`;

      ctx.onComplete({
        won,
        mode: ctx.mode,
        level: ctx.level,
        score: totalScore,
        rank,
        summary,
        stats: [
          { label: { cs: 'Skóre setu', en: 'Set Score' }, value: summary },
          { label: { cs: 'Smeče', en: 'Smashes' }, value: String(smashesLanded) }
        ],
        shareText: [
          `${shareTitle} — ${summary}`,
          `⚡ Rank ${rank} | 💥 Smashes: ${smashesLanded}`,
          won ? '🏐🔥🥋' : '🏐💨'
        ].join('\n')
      });
    };

    const awardPoint = (winner: 'left' | 'right', reasonText: string) => {
      ctx.audio.play('whistle');
      if (winner === 'left') {
        playerScore += 1;
        fx.spawnText(LOGICAL_WIDTH / 2, 180, reasonText, '#6ee7b7', 24);
      } else {
        enemyScore += 1;
        fx.spawnText(LOGICAL_WIDTH / 2, 180, reasonText, '#fda4af', 24);
      }

      const someoneReached = playerScore >= targetPoints || enemyScore >= targetPoints;
      const leadTwo = Math.abs(playerScore - enemyScore) >= 2;

      if (someoneReached && leadTwo) {
        if (ctx.mode === 'endless' && playerScore > enemyScore) {
          endlessStreak += 1;
          playerScore = 0;
          enemyScore = 0;
          enemy.profile =
            BEACH_FIGHTERS[
              (['samurai', 'muaythai', 'judoka', 'cyberbot'] as FighterClassId[])[
                endlessStreak % 4
              ]!
            ];
          serveBall('left');
          return;
        }
        finishMatch(playerScore > enemyScore);
      } else {
        serveBall(winner);
      }
    };

    const updatePlayer = (
      p: BeachPlayer,
      moveDir: number,
      jump: boolean,
      dash: boolean,
      parry: boolean,
      dt: number
    ) => {
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      if (p.smashCooldown > 0) p.smashCooldown = Math.max(0, p.smashCooldown - dt);
      if (p.parryFrames > 0) p.parryFrames--;

      if (parry && p.parryFrames <= 0) {
        p.parryFrames = p.profile.parryFrames;
      }

      if (dash && p.dashCooldown <= 0) {
        p.dashFrames = 10;
        p.dashCooldown = 1.15;
        const dir = moveDir !== 0 ? moveDir : p.side === 'left' ? 1 : -1;
        p.vx = dir * p.profile.dashSpeed;
        fx.spawnBurst(p.x, GROUND_Y - 4, '#fde68a', 8, 150, 260);
      }

      if (p.dashFrames > 0) {
        p.dashFrames--;
      } else {
        p.vx = moveDir * p.profile.moveSpeed;
      }

      if (jump && p.grounded) {
        p.vy = p.profile.jumpVel;
        p.grounded = false;
        ctx.audio.play('pop');
      }

      p.vy += 1550 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.y >= GROUND_Y) {
        p.y = GROUND_Y;
        p.vy = 0;
        p.grounded = true;
      }

      const minX = p.side === 'left' ? PLAYER_RADIUS : NET_X + NET_HALF_W + PLAYER_RADIUS;
      const maxX = p.side === 'left' ? NET_X - NET_HALF_W - PLAYER_RADIUS : LOGICAL_WIDTH - PLAYER_RADIUS;
      p.x = Math.max(minX, Math.min(maxX, p.x));
    };

    const loop = new GameLoop({
      update(dt) {
        if (finished) return;

        if (rallyPause > 0) {
          rallyPause -= dt;
          fx.update(dt);
          input.endFrame(dt);
          return;
        }

        let pMove = 0;
        if (input.isAnyDown(['KeyA', 'ArrowLeft'])) pMove -= 1;
        if (input.isAnyDown(['KeyD', 'ArrowRight'])) pMove += 1;

        const pJump = input.isAnyDown(['KeyW', 'ArrowUp']);
        const pSmash = input.isAnyDown(['Space', 'KeyJ']);
        const pDash = input.wasAnyPressed(['ShiftLeft', 'ShiftRight', 'KeyK']);
        const pParry = input.wasPressed('KeyL');

        updatePlayer(player, pMove, pJump, pDash, pParry, dt);

        const aiDiff = ctx.mode === 'campaign' ? ctx.level : ctx.mode === 'daily' ? 5 : 3 + endlessStreak;
        const aiCmd = ai.decide(
          enemy,
          ball,
          { gravity: stage.gravity, windAccel: stage.windAccel, netHeight: stage.netHeight },
          Math.min(6, aiDiff),
          dt
        );
        updatePlayer(enemy, aiCmd.moveDir, aiCmd.jump, aiCmd.dash, aiCmd.parry, dt);

        const ev = stepBallPhysics(ball, dt, {
          gravity: stage.gravity,
          windAccel: stage.windAccel,
          netHeight: stage.netHeight
        });

        if (ev.type === 'net_bounce' || ev.type === 'wall_bounce') {
          ctx.audio.play('bounce');
        } else if (ev.type === 'ground') {
          fx.spawnBurst(ball.x, GROUND_Y, '#fcd34d', 12, 180);
          if (ev.side === 'left') {
            ai.recordPlayerHitZone(ball.x);
            awardPoint('right', ctx.lang === 'cs' ? 'Bod pro soupeře!' : 'Point for Opponent!');
          } else {
            awardPoint('left', ctx.lang === 'cs' ? 'Bod pro tebe!' : 'Your Point!');
          }
          input.endFrame(dt);
          return;
        }

        const pCol = resolvePlayerBallCollision(player, ball, pSmash);
        if (pCol === 'foul_3touches') {
          awardPoint('right', ctx.lang === 'cs' ? '4 dotyky! Bod soupeře' : '4 Touches! Opponent Pt');
          input.endFrame(dt);
          return;
        } else if (pCol !== 'none') {
          if (pCol === 'ki_special') {
            smashesLanded += 1;
            ctx.audio.play('hitHeavy');
            loop.triggerHitStop(65);
            fx.shake(8, 0.16);
            fx.spawnBurst(ball.x, ball.y, '#fbbf24', 20, 290);
            fx.spawnText(player.x, player.y - 82, `⚡ ${tr(player.profile.kiName, ctx.lang)}!`, '#fde047', 20);
          } else if (pCol === 'smash') {
            smashesLanded += 1;
            ctx.audio.play('hitHeavy');
            loop.triggerHitStop(40);
            fx.shake(5, 0.12);
            fx.spawnBurst(ball.x, ball.y, '#fb7185', 14, 240);
          } else if (pCol === 'parry') {
            ctx.audio.play('parry');
            fx.spawnText(player.x, player.y - 76, '🛡️ KI PARRY +35%', '#38bdf8', 17);
          } else {
            ctx.audio.play('bounce');
          }
        }

        const eCol = resolvePlayerBallCollision(enemy, ball, aiCmd.smash);
        if (eCol === 'foul_3touches') {
          awardPoint('left', ctx.lang === 'cs' ? '4 dotyky soupeře!' : 'Opponent 4 Touches!');
          input.endFrame(dt);
          return;
        } else if (eCol !== 'none') {
          if (eCol === 'smash' || eCol === 'ki_special') {
            ctx.audio.play('hitHeavy');
            fx.spawnBurst(ball.x, ball.y, '#fda4af', 14, 240);
          } else if (eCol === 'parry') {
            ctx.audio.play('parry');
          } else {
            ctx.audio.play('bounce');
          }
        }

        fx.update(dt);
        input.endFrame(dt);
      },

      render() {
        const g = canvasHandle.ctx;
        g.save();
        g.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Sky
        const sky = g.createLinearGradient(0, 0, 0, GROUND_Y);
        sky.addColorStop(0, stage.skyTop);
        sky.addColorStop(1, stage.skyBot);
        g.fillStyle = sky;
        g.fillRect(0, 0, LOGICAL_WIDTH, GROUND_Y);

        // Sun / Moon
        g.fillStyle = 'rgba(253, 224, 71, 0.35)';
        g.beginPath();
        g.arc(760, 110, 44, 0, Math.PI * 2);
        g.fill();

        // Ocean strip
        g.fillStyle = 'rgba(14, 116, 144, 0.55)';
        g.fillRect(0, GROUND_Y - 36, LOGICAL_WIDTH, 36);

        fx.applyShake(g);

        // Sand ground
        g.fillStyle = stage.sandColor;
        g.fillRect(0, GROUND_Y, LOGICAL_WIDTH, LOGICAL_HEIGHT - GROUND_Y);

        // Net
        const netTopY = GROUND_Y - stage.netHeight;
        g.fillStyle = '#e2e8f0';
        g.fillRect(NET_X - NET_HALF_W, netTopY + NET_HALF_W, NET_HALF_W * 2, stage.netHeight - NET_HALF_W);
        g.beginPath();
        g.arc(NET_X, netTopY + NET_HALF_W, NET_HALF_W, 0, Math.PI * 2);
        g.fill();

        // Players
        drawBeachPlayer(g, player);
        drawBeachPlayer(g, enemy);

        // Touch indicators above active side
        const activeSide = ball.lastTouchSide;
        if (activeSide) {
          const count = activeSide === 'left' ? ball.touchesLeft : ball.touchesRight;
          const baseX = activeSide === 'left' ? 180 : LOGICAL_WIDTH - 180;
          for (let i = 0; i < 3; i++) {
            g.fillStyle = i < count ? '#f43f5e' : 'rgba(255,255,255,0.25)';
            g.beginPath();
            g.arc(baseX + (i - 1) * 18, 92, 5.5, 0, Math.PI * 2);
            g.fill();
          }
        }

        // Ball
        if (ball.isSmashed) {
          g.fillStyle = ball.kiType ? 'rgba(251, 191, 36, 0.45)' : 'rgba(244, 63, 94, 0.35)';
          g.beginPath();
          g.arc(ball.x - ball.vx * 0.02, ball.y - ball.vy * 0.02, BALL_RADIUS + 4, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#fef08a';
        g.beginPath();
        g.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#0f172a';
        g.lineWidth = 2.2;
        g.stroke();

        // Scoreboard & Ki bars
        g.fillStyle = 'rgba(11, 15, 23, 0.72)';
        g.fillRect(0, 0, LOGICAL_WIDTH, 72);

        g.textAlign = 'left';
        g.fillStyle = player.profile.color;
        g.font = '800 15px system-ui, sans-serif';
        g.fillText(tr(player.profile.name, ctx.lang), 24, 26);
        drawKiBar(g, 24, 38, 160, player.ki);

        g.textAlign = 'center';
        g.fillStyle = '#f8fafc';
        g.font = '900 28px monospace';
        g.fillText(`${playerScore}  :  ${enemyScore}`, LOGICAL_WIDTH / 2, 34);
        g.font = '700 12px system-ui, sans-serif';
        g.fillStyle = '#cbd5e1';
        const windStr =
          stage.windAccel === 0
            ? ''
            : stage.windAccel > 0
              ? ' • 💨 >>>'
              : ' • 💨 <<<';
        g.fillText(`${tr(stage.title, ctx.lang)}${windStr}`, LOGICAL_WIDTH / 2, 56);

        g.textAlign = 'right';
        g.fillStyle = enemy.profile.color;
        g.font = '800 15px system-ui, sans-serif';
        g.fillText(tr(stage.enemyName, ctx.lang), LOGICAL_WIDTH - 24, 26);
        drawKiBar(g, LOGICAL_WIDTH - 184, 38, 160, enemy.ki);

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
        pickerBar.remove();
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

function drawBeachPlayer(g: CanvasRenderingContext2D, p: BeachPlayer): void {
  g.save();
  g.translate(p.x, p.y);

  // Shadow on sand
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.beginPath();
  g.ellipse(0, 2, 26, 6, 0, 0, Math.PI * 2);
  g.fill();

  // Slime / Dojo Dome Fighter
  g.fillStyle = p.profile.color;
  g.beginPath();
  g.arc(0, 0, PLAYER_RADIUS, Math.PI, 0);
  g.closePath();
  g.fill();

  // Headband
  g.fillStyle = '#f43f5e';
  g.fillRect(-PLAYER_RADIUS + 4, -22, (PLAYER_RADIUS - 4) * 2, 5);

  // Eye
  const eyeX = p.side === 'left' ? 12 : -12;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(eyeX, -13, 6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#0f172a';
  g.beginPath();
  g.arc(eyeX + (p.side === 'left' ? 2 : -2), -13, 3, 0, Math.PI * 2);
  g.fill();

  if (p.parryFrames > 0) {
    g.strokeStyle = '#38bdf8';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, -14, PLAYER_RADIUS + 7, Math.PI, 0);
    g.stroke();
  }

  g.restore();
}

function drawKiBar(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  ki: number
): void {
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(x, y, w, 10);
  g.fillStyle = ki >= 100 ? '#fde047' : '#38bdf8';
  g.fillRect(x, y, (Math.min(100, ki) / 100) * w, 10);
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.strokeRect(x, y, w, 10);
}
